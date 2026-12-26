import { isAdminEmail } from '../src/config/platformConfig.ts';
import { verifyFirebaseIdToken } from './email.ts';

const DEFAULT_INSTAGRAM_HANDLE = 'degiraoficial';
const DEFAULT_GRAPH_VERSION = 'v21.0';
const MAX_CAPTION_LENGTH = 2200;
const MAX_IMAGE_URL_LENGTH = 1000;
const MAX_PUBLISH_PER_24H = 25;
const WINDOW_24H_MS = 24 * 60 * 60 * 1000;

export class InstagramHttpError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.name = 'InstagramHttpError';
    this.statusCode = statusCode;
  }
}

export interface InstagramPublicStatus {
  configured: boolean;
  handle: string;
  graphApiVersion: string;
  mode: 'live' | 'manual_ready';
}

export interface PublishInstagramInput {
  imageUrl: unknown;
  caption: unknown;
  bearerToken?: string;
  clientIp?: string;
}

export interface PublishInstagramResult {
  ok: true;
  mediaId: string;
  creationId: string;
  permalink?: string;
  handle: string;
}

function cleanEnv(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeHeader(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] || '').trim().toLowerCase();
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw.replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
  return cleaned || DEFAULT_INSTAGRAM_HANDLE;
}

function resolveGraphVersion(raw: string): string {
  const trimmed = raw.trim();
  return /^v\d{2}\.\d$/.test(trimmed) ? trimmed : DEFAULT_GRAPH_VERSION;
}

export function resolveInstagramConfig(env: NodeJS.ProcessEnv = process.env): {
  configured: boolean;
  igUserId: string;
  accessToken: string;
  handle: string;
  graphApiVersion: string;
} {
  const igUserId = cleanEnv(env.INSTAGRAM_BUSINESS_ACCOUNT_ID);
  const accessToken = cleanEnv(env.INSTAGRAM_ACCESS_TOKEN);
  const handle = sanitizeHandle(cleanEnv(env.INSTAGRAM_HANDLE) || DEFAULT_INSTAGRAM_HANDLE);
  const graphApiVersion = resolveGraphVersion(cleanEnv(env.META_GRAPH_API_VERSION));
  const validUserId = /^\d{5,30}$/.test(igUserId);
  const validToken = accessToken.length >= 20 && !/\s/.test(accessToken);

  return {
    configured: validUserId && validToken,
    igUserId: validUserId ? igUserId : '',
    accessToken: validToken ? accessToken : '',
    handle,
    graphApiVersion,
  };
}

export function getInstagramPublicStatus(
  env: NodeJS.ProcessEnv = process.env
): InstagramPublicStatus {
  const cfg = resolveInstagramConfig(env);
  return {
    configured: cfg.configured,
    handle: cfg.handle,
    graphApiVersion: cfg.graphApiVersion,
    mode: cfg.configured ? 'live' : 'manual_ready',
  };
}

export function isSameOriginInstagramRequest(
  headers: Record<string, string | string[] | undefined>
): boolean {
  const requestedWith = normalizeHeader(headers['x-requested-with']);
  if (requestedWith !== 'degira-instagram') {
    return false;
  }

  const secFetchSite = normalizeHeader(headers['sec-fetch-site']);
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const forwardedHost = normalizeHeader(headers['x-forwarded-host']);
  const hostHeader = normalizeHeader(headers.host);
  const originRaw = normalizeHeader(headers.origin) || normalizeHeader(headers.referer);

  if (!originRaw) {
    return true;
  }

  try {
    const parsed = new URL(originRaw);
    const originHost = parsed.host.toLowerCase();
    if (forwardedHost && originHost === forwardedHost) return true;
    if (hostHeader && originHost === hostHeader) return true;

    const isLoopbackTarget =
      !hostHeader ||
      hostHeader.startsWith('localhost') ||
      hostHeader.startsWith('127.0.0.1') ||
      hostHeader.startsWith('0.0.0.0');
    if (isLoopbackTarget && parsed.protocol === 'https:' && parsed.hostname.endsWith('.run.app')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function validatePublicHttpsImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new InstagramHttpError('La URL de la imagen es obligatoria.', 400);
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_URL_LENGTH) {
    throw new InstagramHttpError('La URL de la imagen no es válida o supera el largo permitido.', 400);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new InstagramHttpError('La URL de la imagen debe ser un enlace https:// válido.', 400);
  }
  if (parsed.protocol !== 'https:') {
    throw new InstagramHttpError('Instagram requiere una imagen pública con protocolo https://.', 400);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    throw new InstagramHttpError('La URL de la imagen no puede apuntar a direcciones privadas o locales.', 400);
  }
  return parsed.toString();
}

export function validateInstagramCaption(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new InstagramHttpError('El texto de la publicación es obligatorio.', 400);
  }
  const trimmed = raw.replace(/\0/g, '').trim();
  if (!trimmed) {
    throw new InstagramHttpError('El texto de la publicación no puede estar vacío.', 400);
  }
  if (trimmed.length > MAX_CAPTION_LENGTH) {
    throw new InstagramHttpError(
      `El texto supera el límite de ${MAX_CAPTION_LENGTH} caracteres de Instagram.`,
      400
    );
  }
  return trimmed;
}

const publishTimestamps: number[] = [];

function checkAndRecordRateLimit(nowMs: number = Date.now()): void {
  while (publishTimestamps.length > 0 && nowMs - publishTimestamps[0] > WINDOW_24H_MS) {
    publishTimestamps.shift();
  }
  if (publishTimestamps.length >= MAX_PUBLISH_PER_24H) {
    throw new InstagramHttpError(
      `Se alcanzó el límite de seguridad (${MAX_PUBLISH_PER_24H} publicaciones cada 24 hs).`,
      429
    );
  }
  publishTimestamps.push(nowMs);
}

export async function publishToInstagramOnServer(
  input: PublishInstagramInput,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env
): Promise<PublishInstagramResult> {
  const token = typeof input.bearerToken === 'string' ? input.bearerToken.trim() : '';
  if (!token) {
    throw new InstagramHttpError(
      'Necesitás iniciar sesión con una cuenta Google de administrador para publicar en Instagram.',
      401
    );
  }

  const caller = await verifyFirebaseIdToken(token, fetchImpl, env);
  if (!caller || !caller.emailVerified || !isAdminEmail(caller.email)) {
    throw new InstagramHttpError(
      'Solo los administradores verificados de DeGira pueden publicar automáticamente en @degiraoficial.',
      403
    );
  }

  const cfg = resolveInstagramConfig(env);
  if (!cfg.configured) {
    throw new InstagramHttpError(
      'Faltan configurar INSTAGRAM_BUSINESS_ACCOUNT_ID e INSTAGRAM_ACCESS_TOKEN en el servidor. Mientras tanto podés copiar el texto y descargar el flyer.',
      503
    );
  }

  const imageUrl = validatePublicHttpsImageUrl(input.imageUrl);
  const caption = validateInstagramCaption(input.caption);

  checkAndRecordRateLimit();

  const graphBase = `https://graph.facebook.com/${cfg.graphApiVersion}`;
  const authHeaders = {
    Authorization: `Bearer ${cfg.accessToken}`,
    'Content-Type': 'application/json',
  };

  // Step 1: Create media container
  const createResp = await fetchImpl(`${graphBase}/${cfg.igUserId}/media`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      image_url: imageUrl,
      caption,
    }),
  });
  const createData = (await createResp.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!createResp.ok || !createData.id) {
    throw new InstagramHttpError(
      createData.error?.message || 'Meta no pudo crear el borrador de la publicación en Instagram.',
      502
    );
  }

  // Step 2: Publish container
  const publishResp = await fetchImpl(`${graphBase}/${cfg.igUserId}/media_publish`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      creation_id: createData.id,
    }),
  });
  const publishData = (await publishResp.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string };
  };
  if (!publishResp.ok || !publishData.id) {
    throw new InstagramHttpError(
      publishData.error?.message || 'Meta creó el borrador pero no pudo publicarlo en Instagram.',
      502
    );
  }

  // Step 3: Best-effort permalink lookup
  let permalink: string | undefined;
  try {
    const infoResp = await fetchImpl(
      `${graphBase}/${encodeURIComponent(publishData.id)}?fields=permalink`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${cfg.accessToken}` },
      }
    );
    if (infoResp.ok) {
      const infoData = (await infoResp.json().catch(() => ({}))) as { permalink?: string };
      if (typeof infoData.permalink === 'string' && infoData.permalink.startsWith('https://')) {
        permalink = infoData.permalink;
      }
    }
  } catch {
    // permalink lookup is optional
  }

  return {
    ok: true,
    mediaId: String(publishData.id),
    creationId: String(createData.id),
    permalink,
    handle: cfg.handle,
  };
}
