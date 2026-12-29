interface CloudflarePagesEnv {
  BACKEND_ORIGIN?: string;
}

interface CloudflarePagesContext {
  request: Request;
  env: CloudflarePagesEnv;
}

const DEFAULT_BACKEND_ORIGIN = 'https://degira.onrender.com';

const HOP_BY_HOP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
]);

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function resolveBackendOrigin(raw?: string): string {
  const candidate = (raw || DEFAULT_BACKEND_ORIGIN).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Fall through to default production origin
  }
  return DEFAULT_BACKEND_ORIGIN;
}

function isAllowedBrowserOrigin(request: Request, requestHost: string): boolean {
  const originHeader = request.headers.get('origin') || request.headers.get('referer');
  if (!originHeader) {
    // Allow direct GET/HEAD requests (e.g. MP4/flyer downloads, webhooks, health checks)
    return !MUTATING_METHODS.has(request.method.toUpperCase());
  }
  try {
    const parsed = new URL(originHeader);
    return parsed.host.toLowerCase() === requestHost.toLowerCase();
  } catch {
    return false;
  }
}

export async function onRequest(context: CloudflarePagesContext): Promise<Response> {
  const { request, env } = context;
  const incomingUrl = new URL(request.url);

  // Never proxy dev-only endpoints through the public Cloudflare edge
  if (incomingUrl.pathname.startsWith('/api/dev/')) {
    return new Response(JSON.stringify({ ok: false, error: 'Not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Only allow same-origin browser calls for mutations and cross-site-sensitive APIs
  if (!isAllowedBrowserOrigin(request, incomingUrl.host)) {
    return new Response(JSON.stringify({ ok: false, error: 'Origen no autorizado.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const backendOrigin = resolveBackendOrigin(env.BACKEND_ORIGIN);
  const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, backendOrigin);

  const forwardHeaders = new Headers();
  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_REQUEST_HEADERS.has(lower) || lower.startsWith('cf-')) {
      return;
    }
    if (lower === 'origin' || lower === 'referer') {
      return;
    }
    forwardHeaders.set(key, value);
  });

  // Preserve origin validation on the Render backend only after verifying same-origin above
  forwardHeaders.set('origin', backendOrigin);
  forwardHeaders.set('x-forwarded-host', incomingUrl.host);
  forwardHeaders.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));

  const method = request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  const upstreamResponse = await fetch(targetUrl.toString(), {
    method,
    headers: forwardHeaders,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
  });

  const responseHeaders = new Headers(upstreamResponse.headers);
  responseHeaders.delete('content-encoding');
  responseHeaders.delete('content-length');

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
}
