import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { isAdminEmail } from '../src/config/platformConfig.ts';
import { verifyFirebaseIdToken } from './email.ts';
import { InstagramHttpError } from './instagram.ts';

const FLYERS_DIR = path.resolve(process.cwd(), '.runtime-flyers');
const MAX_FLYER_BYTES = 2.5 * 1024 * 1024;
const MAX_STORED_FLYERS = 200;
const FLYER_TTL_MS = 48 * 60 * 60 * 1000;
const MAX_UPLOADS_PER_USER_PER_24H = 20;
const WINDOW_24H_MS = 24 * 60 * 60 * 1000;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SAFE_EVENT_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;
const SAFE_FLYER_FILENAME_RE = /^[a-zA-Z0-9_-]{3,95}\.(png|jpg)$/;

const uploadTimestampsByUser = new Map<string, number[]>();

function ensureFlyersDir(): void {
  if (!fs.existsSync(FLYERS_DIR)) {
    fs.mkdirSync(FLYERS_DIR, { recursive: true });
  }
}

function isNonPublicHost(host: string): boolean {
  const clean = host.toLowerCase().split(':')[0];
  return (
    !clean ||
    clean === 'localhost' ||
    clean === '127.0.0.1' ||
    clean === '0.0.0.0' ||
    clean === '::1' ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    /^10\./.test(clean) ||
    /^192\.168\./.test(clean) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(clean) ||
    /^169\.254\./.test(clean) ||
    // AI Studio dev/preview URLs redirect unauthenticated crawlers (Meta/Instagram) with HTTP 302
    /^ais-dev-/.test(clean)
  );
}

export function resolvePublicFlyerBaseUrl(
  headers: Record<string, string | string[] | undefined>,
  env: NodeJS.ProcessEnv = process.env
): string | null {
  const explicitCandidates = [
    env.FLYER_PUBLIC_BASE_URL,
    env.RENDER_EXTERNAL_URL,
    env.PUBLIC_APP_URL,
    env.APP_URL,
  ];

  for (const raw of explicitCandidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (!trimmed || trimmed === 'MY_APP_URL') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && !isNonPublicHost(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL candidate
    }
  }

  const forwardedHostRaw = headers['x-forwarded-host'] || headers.host;
  const forwardedHost = Array.isArray(forwardedHostRaw)
    ? forwardedHostRaw[0]
    : typeof forwardedHostRaw === 'string'
    ? forwardedHostRaw.split(',')[0].trim()
    : '';
  const forwardedProtoRaw = headers['x-forwarded-proto'];
  const forwardedProto = Array.isArray(forwardedProtoRaw)
    ? forwardedProtoRaw[0]
    : typeof forwardedProtoRaw === 'string'
    ? forwardedProtoRaw.split(',')[0].trim().toLowerCase()
    : '';

  if (forwardedHost && forwardedProto === 'https' && !isNonPublicHost(forwardedHost)) {
    try {
      const parsed = new URL(`https://${forwardedHost}`);
      if (!isNonPublicHost(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      return null;
    }
  }

  return null;
}

function pruneFlyerFiles(nowMs: number = Date.now()): void {
  try {
    ensureFlyersDir();
    const entries = fs
      .readdirSync(FLYERS_DIR)
      .filter((name) => SAFE_FLYER_FILENAME_RE.test(name))
      .map((name) => {
        const fullPath = path.join(FLYERS_DIR, name);
        const stat = fs.statSync(fullPath);
        return { name, fullPath, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    entries.forEach((entry, index) => {
      if (index >= MAX_STORED_FLYERS || nowMs - entry.mtimeMs > FLYER_TTL_MS) {
        try {
          fs.unlinkSync(entry.fullPath);
        } catch {
          // ignore concurrent unlink
        }
      }
    });
  } catch {
    // ignore pruning errors
  }
}

function checkAndRecordUploadLimit(userKey: string, isAdmin: boolean): void {
  if (isAdmin) return;
  const now = Date.now();
  const list = (uploadTimestampsByUser.get(userKey) || []).filter(
    (ts) => now - ts <= WINDOW_24H_MS
  );
  if (list.length >= MAX_UPLOADS_PER_USER_PER_24H) {
    throw new InstagramHttpError(
      `Se alcanzó el límite diario de flyers (${MAX_UPLOADS_PER_USER_PER_24H}).`,
      429
    );
  }
  list.push(now);
  uploadTimestampsByUser.set(userKey, list);
}

export function validateAndDecodeFlyerDataUrl(raw: unknown): {
  buffer: Buffer;
  ext: 'png' | 'jpg';
  mimeType: 'image/png' | 'image/jpeg';
} {
  if (typeof raw !== 'string') {
    throw new InstagramHttpError('La imagen del flyer es obligatoria.', 400);
  }
  const match = raw.trim().match(/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new InstagramHttpError('El flyer debe ser una imagen PNG o JPEG válida.', 400);
  }

  const mimeType = match[1] as 'image/png' | 'image/jpeg';
  const base64Data = match[2];
  const estimatedBytes = Math.ceil((base64Data.length * 3) / 4);
  if (estimatedBytes > MAX_FLYER_BYTES + 1024) {
    throw new InstagramHttpError('El flyer supera el tamaño máximo permitido (2.5 MB).', 413);
  }

  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length < 32 || buffer.length > MAX_FLYER_BYTES) {
    throw new InstagramHttpError('El tamaño de la imagen del flyer no es válido.', 400);
  }

  if (mimeType === 'image/png') {
    if (!buffer.subarray(0, 8).equals(PNG_MAGIC)) {
      throw new InstagramHttpError('La firma del archivo PNG no es válida.', 400);
    }
    return { buffer, ext: 'png', mimeType };
  }

  if (buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
    throw new InstagramHttpError('La firma del archivo JPEG no es válida.', 400);
  }
  return { buffer, ext: 'jpg', mimeType };
}

export async function uploadFlyerOnServer(params: {
  eventId: unknown;
  dataUrl: unknown;
  bearerToken?: string;
  headers: Record<string, string | string[] | undefined>;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}): Promise<{ ok: true; publicUrl: string; filename: string; mimeType: string }> {
  const token = typeof params.bearerToken === 'string' ? params.bearerToken.trim() : '';
  if (!token) {
    throw new InstagramHttpError('Iniciá sesión para subir el flyer del evento.', 401);
  }

  const caller = await verifyFirebaseIdToken(
    token,
    params.fetchImpl || fetch,
    params.env || process.env
  );
  if (!caller || !caller.emailVerified) {
    throw new InstagramHttpError('Tu cuenta necesita un correo verificado para subir flyers.', 403);
  }

  const eventId = typeof params.eventId === 'string' ? params.eventId.trim() : '';
  if (!SAFE_EVENT_ID_RE.test(eventId)) {
    throw new InstagramHttpError('Identificador de evento inválido para el flyer.', 400);
  }

  const callerIsAdmin = isAdminEmail(caller.email);
  if (!callerIsAdmin && !eventId.startsWith('ev-promo-')) {
    throw new InstagramHttpError('Solo se permiten flyers automáticos para publicaciones de difusión.', 403);
  }

  const publicBase = resolvePublicFlyerBaseUrl(params.headers, params.env || process.env);
  if (!publicBase) {
    throw new InstagramHttpError(
      'Este entorno no tiene una URL https:// pública accesible por Instagram todavía.',
      503
    );
  }

  checkAndRecordUploadLimit(caller.email.toLowerCase(), callerIsAdmin);

  const decoded = validateAndDecodeFlyerDataUrl(params.dataUrl);
  ensureFlyersDir();
  pruneFlyerFiles();

  const randomSuffix = crypto.randomBytes(5).toString('hex');
  const safeBase = eventId.slice(0, 70);
  const filename = `${safeBase}-${randomSuffix}.${decoded.ext}`;
  if (!SAFE_FLYER_FILENAME_RE.test(filename)) {
    throw new InstagramHttpError('No se pudo generar un nombre seguro para el flyer.', 400);
  }

  const targetPath = path.join(FLYERS_DIR, filename);
  fs.writeFileSync(targetPath, decoded.buffer);

  return {
    ok: true,
    publicUrl: `${publicBase}/api/instagram/flyer/${filename}`,
    filename,
    mimeType: decoded.mimeType,
  };
}

export function readStoredFlyerFile(rawFilename: string): {
  buffer: Buffer;
  contentType: 'image/png' | 'image/jpeg';
} | null {
  const filename = path.basename(String(rawFilename || '').trim());
  if (!SAFE_FLYER_FILENAME_RE.test(filename)) {
    return null;
  }
  const targetPath = path.join(FLYERS_DIR, filename);
  if (!fs.existsSync(targetPath)) {
    return null;
  }
  try {
    const stat = fs.statSync(targetPath);
    if (!stat.isFile() || Date.now() - stat.mtimeMs > FLYER_TTL_MS) {
      return null;
    }
    const buffer = fs.readFileSync(targetPath);
    const contentType = filename.endsWith('.jpg') ? 'image/jpeg' : 'image/png';
    return { buffer, contentType };
  } catch {
    return null;
  }
}
