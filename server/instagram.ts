import { isAdminEmail } from '../src/config/platformConfig.ts';
import { verifyFirebaseIdToken } from './email.ts';

const DEFAULT_INSTAGRAM_HANDLE = 'degiraoficial';
const DEFAULT_GRAPH_VERSION = 'v21.0';
const MAX_CAPTION_LENGTH = 2200;
const MAX_IMAGE_URL_LENGTH = 1000;
const MAX_WEBHOOK_URL_LENGTH = 1000;
const MAX_META_PUBLISH_PER_24H = 25;
const MAX_WEBHOOK_PUBLISH_PER_24H = 120;
const MAX_AUTO_PUBLISH_PER_USER_PER_24H = 10;
const MAX_DEDUP_EVENT_IDS = 2000;
const MIN_CAROUSEL_SLIDES = 2;
const MAX_CAROUSEL_SLIDES = 10;
const WINDOW_24H_MS = 24 * 60 * 60 * 1000;
const OUTBOUND_TIMEOUT_MS = 12000;

const ALLOWED_WEBHOOK_HOST_SUFFIXES = [
  '.make.com',
  '.integromat.com',
  '.zapier.com',
  '.n8n.cloud',
  '.pipedream.net',
];

const ALLOWED_WEBHOOK_EXACT_HOSTS = new Set([
  'hooks.zapier.com',
]);

export type InstagramProvider = 'webhook' | 'meta' | 'none';
export type InstagramTriggerSource = 'manual' | 'initial_batch' | 'new_event';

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
  provider: InstagramProvider;
  webhookConfigured: boolean;
  metaConfigured: boolean;
  handle: string;
  graphApiVersion: string;
  mode: 'live' | 'manual_ready';
}

export interface InstagramEventMetadata {
  eventId?: unknown;
  title?: unknown;
  date?: unknown;
  startTime?: unknown;
  endTime?: unknown;
  venueName?: unknown;
  venueNeighborhood?: unknown;
  venueAddress?: unknown;
  lineup?: unknown;
  genres?: unknown;
  youtubeUrl?: unknown;
  spotifyUrl?: unknown;
  promoNote?: unknown;
  contributorName?: unknown;
  trigger?: unknown;
  instagramPublishedAt?: unknown;
  allowRepublish?: unknown;
  mediaType?: unknown;
  videoUrl?: unknown;
  imageUrls?: unknown;
}

export interface PublishInstagramInput extends InstagramEventMetadata {
  imageUrl: unknown;
  caption: unknown;
  bearerToken?: string;
  clientIp?: string;
}

export interface PublishInstagramResult {
  ok: true;
  provider: 'webhook' | 'meta';
  mediaId: string;
  creationId: string;
  permalink?: string;
  handle: string;
  duplicate?: boolean;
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

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\0/g, '').trim().slice(0, maxLen);
}

function isPrivateOrLocalHost(host: string): boolean {
  return (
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
  );
}

export function validateWebhookUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_WEBHOOK_URL_LENGTH) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHost(host)) return null;
  const allowedHost =
    ALLOWED_WEBHOOK_EXACT_HOSTS.has(host) ||
    ALLOWED_WEBHOOK_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
  if (!allowedHost) return null;
  return parsed.toString();
}

export function resolveInstagramConfig(env: NodeJS.ProcessEnv = process.env): {
  configured: boolean;
  provider: InstagramProvider;
  webhookConfigured: boolean;
  webhookUrl: string;
  webhookSecret: string;
  metaConfigured: boolean;
  igUserId: string;
  accessToken: string;
  handle: string;
  graphApiVersion: string;
} {
  const webhookUrlRaw = cleanEnv(env.INSTAGRAM_WEBHOOK_URL);
  const validatedWebhookUrl = validateWebhookUrl(webhookUrlRaw);
  const webhookSecret = cleanEnv(env.INSTAGRAM_WEBHOOK_SECRET);

  const igUserId = cleanEnv(env.INSTAGRAM_BUSINESS_ACCOUNT_ID);
  const accessToken = cleanEnv(env.INSTAGRAM_ACCESS_TOKEN);
  const handle = sanitizeHandle(cleanEnv(env.INSTAGRAM_HANDLE) || DEFAULT_INSTAGRAM_HANDLE);
  const graphApiVersion = resolveGraphVersion(cleanEnv(env.META_GRAPH_API_VERSION));

  const validUserId = /^\d{5,30}$/.test(igUserId);
  const validToken = accessToken.length >= 20 && !/\s/.test(accessToken);

  const webhookConfigured = Boolean(validatedWebhookUrl);
  const metaConfigured = validUserId && validToken;
  const provider: InstagramProvider = webhookConfigured
    ? 'webhook'
    : metaConfigured
    ? 'meta'
    : 'none';

  return {
    configured: provider !== 'none',
    provider,
    webhookConfigured,
    webhookUrl: validatedWebhookUrl || '',
    webhookSecret,
    metaConfigured,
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
    provider: cfg.provider,
    webhookConfigured: cfg.webhookConfigured,
    metaConfigured: cfg.metaConfigured,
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
  if (isPrivateOrLocalHost(host)) {
    throw new InstagramHttpError('La URL de la imagen no puede apuntar a direcciones privadas o locales.', 400);
  }
  return parsed.toString();
}

export function validateCarouselImageUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    throw new InstagramHttpError(
      'El carrusel requiere una lista válida de imágenes (entre 2 y 10 URLs https://).',
      400
    );
  }
  if (raw.length < MIN_CAROUSEL_SLIDES || raw.length > MAX_CAROUSEL_SLIDES) {
    throw new InstagramHttpError(
      `El carrusel de Instagram permite entre ${MIN_CAROUSEL_SLIDES} y ${MAX_CAROUSEL_SLIDES} imágenes (recibidas: ${raw.length}).`,
      400
    );
  }
  return raw.map((item) => validatePublicHttpsImageUrl(item));
}

function sanitizeOptionalPublicUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_IMAGE_URL_LENGTH) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    if (isPrivateOrLocalHost(parsed.hostname.toLowerCase())) return '';
    return parsed.toString();
  } catch {
    return '';
  }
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

function sanitizeTrigger(raw: unknown, fallback: InstagramTriggerSource): InstagramTriggerSource {
  if (raw === 'initial_batch' || raw === 'new_event' || raw === 'manual') return raw;
  return fallback;
}

function sanitizeEventId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{3,100}$/.test(trimmed)) return '';
  return trimmed;
}

const metaPublishTimestamps: number[] = [];
const webhookPublishTimestamps: number[] = [];
const autoPublishByUserTimestamps = new Map<string, number[]>();
const autoSentEventIds = new Set<string>();

function pruneTimestamps(list: number[], nowMs: number): void {
  while (list.length > 0 && nowMs - list[0] > WINDOW_24H_MS) {
    list.shift();
  }
}

function checkAndRecordGlobalRateLimit(
  provider: 'webhook' | 'meta',
  nowMs: number = Date.now()
): void {
  const list = provider === 'webhook' ? webhookPublishTimestamps : metaPublishTimestamps;
  const max = provider === 'webhook' ? MAX_WEBHOOK_PUBLISH_PER_24H : MAX_META_PUBLISH_PER_24H;
  pruneTimestamps(list, nowMs);
  if (list.length >= max) {
    throw new InstagramHttpError(
      `Se alcanzó el límite de seguridad (${max} envíos cada 24 hs).`,
      429
    );
  }
  list.push(nowMs);
}

function checkAndRecordUserAutoLimit(userKey: string, isAdmin: boolean, nowMs: number = Date.now()): void {
  if (isAdmin) return;
  const list = autoPublishByUserTimestamps.get(userKey) || [];
  pruneTimestamps(list, nowMs);
  if (list.length >= MAX_AUTO_PUBLISH_PER_USER_PER_24H) {
    throw new InstagramHttpError(
      `Se alcanzó el límite automático diario por cuenta (${MAX_AUTO_PUBLISH_PER_USER_PER_24H} publicaciones).`,
      429
    );
  }
  list.push(nowMs);
  autoPublishByUserTimestamps.set(userKey, list);
}

function recordAutoSentEventId(eventId: string): void {
  if (!eventId) return;
  if (autoSentEventIds.size >= MAX_DEDUP_EVENT_IDS) {
    const first = autoSentEventIds.values().next().value;
    if (first) autoSentEventIds.delete(first);
  }
  autoSentEventIds.add(eventId);
}

/** Exported for automated unit tests to inspect or reset server-side duplicate tracking. */
export function hasInstagramEventBeenSent(eventId: string): boolean {
  const clean = sanitizeEventId(eventId);
  return Boolean(clean && autoSentEventIds.has(clean));
}

export function resetInstagramDuplicateCacheForTests(): void {
  autoSentEventIds.clear();
  metaPublishTimestamps.length = 0;
  webhookPublishTimestamps.length = 0;
  autoPublishByUserTimestamps.clear();
}

const DUPLICATE_PUBLISH_ERROR_MESSAGE =
  'Este evento ya fue publicado en @degiraoficial anteriormente. No se permite publicarlo dos veces.';

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OUTBOUND_TIMEOUT_MS);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function verifyReachableImageForInstagram(
  imageUrl: string,
  fetchImpl: typeof fetch
): Promise<void> {
  if (!imageUrl || !imageUrl.includes('/api/instagram/flyer/')) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const checkResp = await fetchImpl(imageUrl, {
      method: 'HEAD',
      signal: controller.signal,
    });
    if (!checkResp.ok) {
      throw new InstagramHttpError(
        `El flyer ya no está disponible públicamente (HTTP ${checkResp.status}). Volvé a tocar Enviar para regenerarlo.`,
        502
      );
    }
    const contentType = (checkResp.headers?.get?.('content-type') || '').toLowerCase();
    if (contentType && !contentType.startsWith('image/jpeg') && !contentType.startsWith('image/png')) {
      throw new InstagramHttpError(
        `La URL del flyer devolvió "${contentType}" en lugar de una imagen JPEG/PNG.`,
        502
      );
    }
  } catch (err: any) {
    if (err instanceof InstagramHttpError) throw err;
    // Ignore transient AbortError/network issues during pre-flight HEAD check
  } finally {
    clearTimeout(timer);
  }
}

async function dispatchToWebhook(
  cfg: ReturnType<typeof resolveInstagramConfig>,
  payload: Record<string, unknown>,
  fetchImpl: typeof fetch
): Promise<PublishInstagramResult> {
  if (Array.isArray(payload.imageUrls)) {
    const urls = payload.imageUrls.filter((u): u is string => typeof u === 'string');
    await Promise.all(urls.map((url) => verifyReachableImageForInstagram(url, fetchImpl)));
  } else if (typeof payload.imageUrl === 'string') {
    await verifyReachableImageForInstagram(payload.imageUrl, fetchImpl);
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (cfg.webhookSecret) {
    headers['X-DeGira-Webhook-Secret'] = cfg.webhookSecret;
  }

  let resp: Response;
  try {
    resp = await fetchWithTimeout(fetchImpl, cfg.webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new InstagramHttpError('El webhook de Make/Zapier tardó demasiado en responder.', 504);
    }
    throw new InstagramHttpError('No se pudo conectar con el webhook de Make/Zapier.', 502);
  }

  if (!resp.ok) {
    throw new InstagramHttpError(
      `El webhook de Make/Zapier respondió con error (HTTP ${resp.status}). Revisá que el escenario/Zap esté encendido.`,
      502
    );
  }

  const eventId = typeof payload.eventId === 'string' && payload.eventId ? payload.eventId : `wh-${Date.now()}`;
  return {
    ok: true,
    provider: 'webhook',
    mediaId: eventId,
    creationId: eventId,
    handle: cfg.handle,
  };
}

async function dispatchToMetaGraph(
  cfg: ReturnType<typeof resolveInstagramConfig>,
  imageUrl: string,
  caption: string,
  fetchImpl: typeof fetch
): Promise<PublishInstagramResult> {
  const graphBase = `https://graph.facebook.com/${cfg.graphApiVersion}`;
  const authHeaders = {
    Authorization: `Bearer ${cfg.accessToken}`,
    'Content-Type': 'application/json',
  };

  // Step 1: Create media container
  const createResp = await fetchWithTimeout(fetchImpl, `${graphBase}/${cfg.igUserId}/media`, {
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
  const publishResp = await fetchWithTimeout(fetchImpl, `${graphBase}/${cfg.igUserId}/media_publish`, {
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
    const infoResp = await fetchWithTimeout(
      fetchImpl,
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
    provider: 'meta',
    mediaId: String(publishData.id),
    creationId: String(createData.id),
    permalink,
    handle: cfg.handle,
  };
}

function buildWebhookPayload(
  input: PublishInstagramInput,
  imageUrl: string,
  caption: string,
  handle: string,
  trigger: InstagramTriggerSource
): Record<string, unknown> {
  const genres = Array.isArray(input.genres)
    ? input.genres
        .filter((g): g is string => typeof g === 'string')
        .map((g) => g.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 8)
    : [];

  return {
    eventId: sanitizeEventId(input.eventId),
    title: sanitizeText(input.title, 180),
    caption,
    imageUrl,
    date: sanitizeText(input.date, 32),
    startTime: sanitizeText(input.startTime, 16),
    endTime: sanitizeText(input.endTime, 16),
    venueName: sanitizeText(input.venueName, 140),
    venueNeighborhood: sanitizeText(input.venueNeighborhood, 80),
    venueAddress: sanitizeText(input.venueAddress, 180),
    lineup: sanitizeText(input.lineup, 280),
    genres,
    youtubeUrl: sanitizeOptionalPublicUrl(input.youtubeUrl),
    spotifyUrl: sanitizeOptionalPublicUrl(input.spotifyUrl),
    promoNote: sanitizeText(input.promoNote, 400),
    contributorName: sanitizeText(input.contributorName, 100),
    handle,
    source: 'degira',
    trigger,
    mediaType:
      input.mediaType === 'reel'
        ? 'reel'
        : input.mediaType === 'carousel'
        ? 'carousel'
        : 'image',
    ...(input.mediaType === 'carousel' && Array.isArray(input.imageUrls)
      ? { imageUrls: input.imageUrls }
      : {}),
    ...(typeof input.videoUrl === 'string' && input.videoUrl.startsWith('https://')
      ? { videoUrl: input.videoUrl }
      : {}),
    ...(input.allowRepublish === true ? { republished: true } : {}),
    sentAt: new Date().toISOString(),
  };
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
      'Solo los administradores verificados de DeGira pueden enviar publicaciones a @degiraoficial.',
      403
    );
  }

  const cfg = resolveInstagramConfig(env);
  if (!cfg.configured || cfg.provider === 'none') {
    throw new InstagramHttpError(
      'Falta configurar INSTAGRAM_WEBHOOK_URL (Make.com o Zapier) en Settings → Secrets.',
      503
    );
  }

  const eventId = sanitizeEventId(input.eventId);
  const allowRepublish = input.allowRepublish === true;
  const alreadyMarkedInCloud =
    typeof input.instagramPublishedAt === 'string' && input.instagramPublishedAt.trim().length > 0;
  if (!allowRepublish && (alreadyMarkedInCloud || (eventId && autoSentEventIds.has(eventId)))) {
    throw new InstagramHttpError(DUPLICATE_PUBLISH_ERROR_MESSAGE, 409);
  }

  const isReel = input.mediaType === 'reel';
  const isCarousel = input.mediaType === 'carousel';
  if (isCarousel && cfg.provider !== 'webhook') {
    throw new InstagramHttpError(
      'El carrusel semanal requiere configurar INSTAGRAM_WEBHOOK_URL (Make.com o Zapier).',
      400
    );
  }
  const carouselImageUrls = isCarousel ? validateCarouselImageUrls(input.imageUrls) : undefined;
  const imageUrl = carouselImageUrls
    ? carouselImageUrls[0]
    : validatePublicHttpsImageUrl(input.imageUrl);
  const videoUrl = isReel ? validatePublicHttpsImageUrl(input.videoUrl) : undefined;
  const caption = validateInstagramCaption(input.caption);
  const trigger = sanitizeTrigger(input.trigger, 'manual');

  checkAndRecordGlobalRateLimit(cfg.provider);

  const normalizedInput: PublishInstagramInput = isReel
    ? { ...input, mediaType: 'reel', videoUrl }
    : isCarousel
    ? { ...input, mediaType: 'carousel', imageUrls: carouselImageUrls }
    : { ...input, mediaType: 'image' };

  const result =
    cfg.provider === 'webhook'
      ? await dispatchToWebhook(
          cfg,
          buildWebhookPayload(normalizedInput, imageUrl, caption, cfg.handle, trigger),
          fetchImpl
        )
      : await dispatchToMetaGraph(cfg, imageUrl, caption, fetchImpl);

  if (eventId) {
    recordAutoSentEventId(eventId);
  }
  return result;
}

export async function autoPublishNewPromoToInstagramOnServer(
  input: PublishInstagramInput,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env
): Promise<PublishInstagramResult> {
  const token = typeof input.bearerToken === 'string' ? input.bearerToken.trim() : '';
  if (!token) {
    throw new InstagramHttpError('Iniciá sesión para automatizar la difusión en Instagram.', 401);
  }

  const caller = await verifyFirebaseIdToken(token, fetchImpl, env);
  if (!caller || !caller.emailVerified) {
    throw new InstagramHttpError('Tu cuenta necesita un correo verificado.', 403);
  }

  const cfg = resolveInstagramConfig(env);
  if (!cfg.configured || cfg.provider === 'none') {
    throw new InstagramHttpError(
      'Webhook de Instagram no configurado en el servidor.',
      503
    );
  }

  const eventId = sanitizeEventId(input.eventId);
  if (!eventId.startsWith('ev-promo-')) {
    throw new InstagramHttpError('Identificador de publicación de difusión inválido.', 400);
  }

  if (autoSentEventIds.has(eventId)) {
    return {
      ok: true,
      provider: cfg.provider,
      mediaId: eventId,
      creationId: eventId,
      handle: cfg.handle,
      duplicate: true,
    };
  }

  const callerIsAdmin = isAdminEmail(caller.email);
  if (cfg.provider === 'meta' && !callerIsAdmin) {
    throw new InstagramHttpError(
      'La publicación directa por Meta está reservada para administradores.',
      403
    );
  }

  const imageUrl = validatePublicHttpsImageUrl(input.imageUrl);
  const caption = validateInstagramCaption(input.caption);

  checkAndRecordUserAutoLimit(caller.email.toLowerCase(), callerIsAdmin);
  checkAndRecordGlobalRateLimit(cfg.provider);

  const result =
    cfg.provider === 'webhook'
      ? await dispatchToWebhook(
          cfg,
          buildWebhookPayload(input, imageUrl, caption, cfg.handle, 'new_event'),
          fetchImpl
        )
      : await dispatchToMetaGraph(cfg, imageUrl, caption, fetchImpl);

  recordAutoSentEventId(eventId);
  return result;
}
