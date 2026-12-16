import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { ADMIN_SETTLEMENT_RECIPIENTS } from '../src/config/platformConfig.ts';

export type EmailProviderKind = 'smtp' | 'resend' | 'none';

export const ALLOWED_EMAIL_TYPES = new Set([
  'qr_ticket',
  'payment_alert_bar',
  'event_published_musician',
  'review_reminder',
  'proposal_to_bar',
  'negotiation_update_musician',
  'reservation_created',
  'reservation_expired',
  'event_cancelled_notice',
  'negotiation_annulled_publish',
  'admin_urgency',
  'post_show_confirmation',
  'test_email',
] as const);

export type AllowedEmailType =
  typeof ALLOWED_EMAIL_TYPES extends Set<infer T> ? T : string;

export const SYNTHETIC_DEMO_EMAILS = new Set([
  'bar1@degira.com.ar',
  'bar2@degira.com.ar',
  'musico1@degira.com.ar',
  'musico2@degira.com.ar',
  'publico1@degira.com.ar',
  'publico2@degira.com.ar',
]);

const SINGLE_EMAIL_REGEX =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

const HEADER_INJECTION_REGEX = /[\r\n\0]/;
const MAX_EMAIL_LENGTH = 254;
const MAX_SUBJECT_LENGTH = 200;
const MAX_BODY_LENGTH = 10_000;
const MAX_QR_URL_LENGTH = 600;
const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_RESEND_FROM = 'DeGira <onboarding@resend.dev>';

export class EmailHttpError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.name = 'EmailHttpError';
    this.statusCode = statusCode;
  }
}

export interface EmailPublicStatus {
  configured: boolean;
  provider: EmailProviderKind;
  hasFrom: boolean;
  mode: 'live' | 'local_only';
}

export interface ResolvedSmtpConfig {
  provider: 'smtp';
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface ResolvedResendConfig {
  provider: 'resend';
  apiKey: string;
  from: string;
}

export interface ResolvedNoneConfig {
  provider: 'none';
}

export type ResolvedEmailConfig =
  | ResolvedSmtpConfig
  | ResolvedResendConfig
  | ResolvedNoneConfig;

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export interface SendEmailInput {
  to: unknown;
  subject: unknown;
  bodyText: unknown;
  type?: unknown;
  replyTo?: unknown;
  qrCodeUrl?: unknown;
  bearerToken?: string;
  clientIp?: string;
}

export interface SendEmailResult {
  ok: true;
  delivered: boolean;
  provider: EmailProviderKind;
  mode: 'live' | 'local_only';
  skipped?: boolean;
  messageId?: string;
  reason?: string;
}

export interface SmtpSendOptions {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}

export interface MinimalSmtpTransport {
  sendMail(options: SmtpSendOptions): Promise<{ messageId?: string }>;
}

export interface EmailRuntimeDeps {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  createSmtpTransport?: (config: ResolvedSmtpConfig) => MinimalSmtpTransport;
  verifyToken?: (token: string) => Promise<VerifiedFirebaseCaller | null>;
  rateLimiter?: EmailRateLimiter;
  now?: () => number;
}

function cleanEnv(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeHeader(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw || '').split(',')[0].trim().toLowerCase();
}

export function isValidEmailAddress(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_EMAIL_LENGTH) return false;
  if (HEADER_INJECTION_REGEX.test(trimmed)) return false;
  if (/[,\s;<>]/.test(trimmed)) return false;
  return SINGLE_EMAIL_REGEX.test(trimmed);
}

export function sanitizeHeaderText(raw: string, maxLength: number): string {
  return raw
    .replace(/[\r\n\0\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeQrCodeUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_QR_URL_LENGTH) return undefined;
  if (HEADER_INJECTION_REGEX.test(trimmed)) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'api.qrserver.com' &&
      parsed.pathname === '/v1/create-qr-code/' &&
      parsed.searchParams.get('data')
    ) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderEmailHtml(params: {
  subject: string;
  bodyText: string;
  qrCodeUrl?: string;
}): string {
  const safeSubject = escapeHtml(params.subject);
  const safeBody = escapeHtml(params.bodyText).replace(/\r\n|\r|\n/g, '<br />');
  const safeQr = sanitizeQrCodeUrl(params.qrCodeUrl);

  const qrBlock = safeQr
    ? `<div style="margin-top:20px;padding:16px;background:#020617;border:1px solid #1e293b;border-radius:12px;text-align:center;">
        <p style="margin:0 0 10px 0;font-size:12px;font-weight:700;color:#fbbf24;">Pase QR de acceso</p>
        <img src="${escapeHtml(safeQr)}" alt="Código QR de acceso" width="180" height="180" style="display:inline-block;background:#ffffff;padding:8px;border-radius:10px;border:1px solid #334155;" />
      </div>`
    : '';

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${safeSubject}</title>
  </head>
  <body style="margin:0;padding:24px;background:#020617;color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#0f172a;border:1px solid #1e293b;border-radius:16px;overflow:hidden;">
      <div style="padding:18px 22px;border-bottom:1px solid #1e293b;background:#0b1220;">
        <span style="font-size:18px;font-weight:900;color:#ffffff;letter-spacing:-0.02em;">De</span><span style="font-size:18px;font-weight:900;color:#f59e0b;letter-spacing:-0.02em;">Gira</span>
        <span style="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:rgba(245,158,11,0.15);border:1px solid rgba(245,158,11,0.35);font-size:10px;font-weight:800;color:#fbbf24;text-transform:uppercase;">Música en vivo</span>
      </div>
      <div style="padding:22px;">
        <h1 style="margin:0 0 14px 0;font-size:17px;line-height:1.35;color:#ffffff;">${safeSubject}</h1>
        <div style="font-size:14px;line-height:1.6;color:#cbd5e1;white-space:normal;word-break:break-word;">${safeBody}</div>
        ${qrBlock}
      </div>
      <div style="padding:14px 22px;border-top:1px solid #1e293b;background:#0b1220;font-size:11px;color:#64748b;">
        Notificación automática enviada desde DeGira.
      </div>
    </div>
  </body>
</html>`;
}

export function getAdminEmailAllowlist(env: NodeJS.ProcessEnv = process.env): string[] {
  const matias = cleanEnv(
    env.MATIAS_NOTIFICATION_EMAIL ||
      env.VITE_MATIAS_NOTIFICATION_EMAIL ||
      ADMIN_SETTLEMENT_RECIPIENTS.matias
  ).toLowerCase();
  const ariel = cleanEnv(
    env.ARIEL_NOTIFICATION_EMAIL || ADMIN_SETTLEMENT_RECIPIENTS.ariel
  ).toLowerCase();
  return Array.from(new Set([ariel, matias].filter((e) => isValidEmailAddress(e))));
}

export function resolveEmailConfig(env: NodeJS.ProcessEnv = process.env): ResolvedEmailConfig {
  const smtpHost = cleanEnv(env.SMTP_HOST);
  const smtpUser = cleanEnv(env.SMTP_USER);
  const smtpPass = cleanEnv(env.SMTP_PASS);
  const explicitFrom = sanitizeHeaderText(cleanEnv(env.EMAIL_FROM), MAX_EMAIL_LENGTH + 80);

  if (
    smtpHost &&
    smtpUser &&
    smtpPass &&
    !/\s/.test(smtpHost) &&
    !HEADER_INJECTION_REGEX.test(smtpHost) &&
    !HEADER_INJECTION_REGEX.test(smtpUser)
  ) {
    const rawPort = parseInt(cleanEnv(env.SMTP_PORT), 10);
    const secureEnv = cleanEnv(env.SMTP_SECURE).toLowerCase();
    const port = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535
      ? rawPort
      : secureEnv === 'true'
      ? 465
      : 587;
    const secure = secureEnv === 'true' || (secureEnv === '' && port === 465);
    const from =
      explicitFrom && !HEADER_INJECTION_REGEX.test(explicitFrom)
        ? explicitFrom
        : isValidEmailAddress(smtpUser)
        ? `DeGira <${smtpUser}>`
        : '';

    if (from) {
      return {
        provider: 'smtp',
        host: smtpHost,
        port,
        secure,
        user: smtpUser,
        pass: smtpPass,
        from,
      };
    }
  }

  const resendApiKey = cleanEnv(env.RESEND_API_KEY);
  if (resendApiKey && !/\s/.test(resendApiKey) && !HEADER_INJECTION_REGEX.test(resendApiKey)) {
    const from =
      explicitFrom && !HEADER_INJECTION_REGEX.test(explicitFrom)
        ? explicitFrom
        : DEFAULT_RESEND_FROM;
    return {
      provider: 'resend',
      apiKey: resendApiKey,
      from,
    };
  }

  return { provider: 'none' };
}

export function getEmailPublicStatus(env: NodeJS.ProcessEnv = process.env): EmailPublicStatus {
  const resolved = resolveEmailConfig(env);
  return {
    configured: resolved.provider !== 'none',
    provider: resolved.provider,
    hasFrom: resolved.provider !== 'none' && Boolean(resolved.from),
    mode: resolved.provider !== 'none' ? 'live' : 'local_only',
  };
}

export function isSameOriginEmailRequest(
  headers: Record<string, string | string[] | undefined>
): boolean {
  const requestedWith = normalizeHeader(headers['x-requested-with']);
  if (requestedWith !== 'degira-email') {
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

export class EmailRateLimiter {
  private buckets = new Map<string, number[]>();

  checkAndRecord(key: string, maxRequests: number, windowMs: number, nowMs: number = Date.now()): boolean {
    const cutoff = nowMs - windowMs;
    const prev = (this.buckets.get(key) || []).filter((ts) => ts > cutoff);
    if (prev.length >= maxRequests) {
      this.buckets.set(key, prev);
      return false;
    }
    prev.push(nowMs);
    this.buckets.set(key, prev);

    // Periodic bound to prevent unbounded memory growth
    if (this.buckets.size > 2000) {
      for (const [k, list] of this.buckets.entries()) {
        if (list.length === 0 || list[list.length - 1] <= cutoff) {
          this.buckets.delete(k);
        }
      }
    }
    return true;
  }

  reset(): void {
    this.buckets.clear();
  }
}

const defaultRateLimiter = new EmailRateLimiter();

let cachedFirebaseApiKey: string | null | undefined;
function getFirebaseWebApiKey(env: NodeJS.ProcessEnv = process.env): string | null {
  const fromEnv = cleanEnv(env.FIREBASE_WEB_API_KEY);
  if (fromEnv) return fromEnv;
  if (cachedFirebaseApiKey !== undefined) return cachedFirebaseApiKey;
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    cachedFirebaseApiKey = typeof parsed.apiKey === 'string' && parsed.apiKey.trim() ? parsed.apiKey.trim() : null;
  } catch {
    cachedFirebaseApiKey = null;
  }
  return cachedFirebaseApiKey;
}

export async function verifyFirebaseIdToken(
  token: string,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env
): Promise<VerifiedFirebaseCaller | null> {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 8192 || /\s/.test(trimmed)) return null;
  const apiKey = getFirebaseWebApiKey(env);
  if (!apiKey) return null;

  try {
    const response = await fetchImpl(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: trimmed }),
      }
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; disabled?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user || user.disabled || !user.localId || !user.email) return null;
    return {
      uid: String(user.localId),
      email: String(user.email).trim().toLowerCase(),
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

let cachedTransportKey: string | null = null;
let cachedTransport: Transporter | null = null;

function getOrCreateSmtpTransport(config: ResolvedSmtpConfig): MinimalSmtpTransport {
  const key = crypto
    .createHash('sha256')
    .update(`${config.host}|${config.port}|${config.secure}|${config.user}|${config.pass}`)
    .digest('hex');

  if (cachedTransport && cachedTransportKey === key) {
    return cachedTransport;
  }

  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });

  cachedTransport = transport;
  cachedTransportKey = key;
  return transport;
}

async function sendViaResend(
  config: ResolvedResendConfig,
  payload: SmtpSendOptions,
  fetchImpl: typeof fetch
): Promise<{ messageId?: string }> {
  const response = await fetchImpl(RESEND_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: payload.from,
      to: [payload.to],
      ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    }),
  });

  const rawText = await response.text();
  let parsed: { id?: string; message?: string } = {};
  try {
    parsed = rawText ? (JSON.parse(rawText) as { id?: string; message?: string }) : {};
  } catch {
    parsed = {};
  }

  if (!response.ok) {
    const detail = parsed.message ? sanitizeHeaderText(parsed.message, 180) : `HTTP ${response.status}`;
    throw new EmailHttpError(`No se pudo enviar el correo vía Resend (${detail}).`, 502);
  }

  return { messageId: parsed.id };
}

export async function sendEmailOnServer(
  input: SendEmailInput,
  deps: EmailRuntimeDeps = {}
): Promise<SendEmailResult> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const rateLimiter = deps.rateLimiter ?? defaultRateLimiter;
  const nowMs = (deps.now ?? Date.now)();

  if (!isValidEmailAddress(input.to)) {
    throw new EmailHttpError('Dirección de correo destinataria inválida.', 400);
  }
  const to = input.to.trim().toLowerCase();

  if (typeof input.subject !== 'string' || !input.subject.trim()) {
    throw new EmailHttpError('El asunto del correo es obligatorio.', 400);
  }
  if (HEADER_INJECTION_REGEX.test(input.subject)) {
    throw new EmailHttpError('El asunto contiene caracteres no permitidos.', 400);
  }
  const subject = sanitizeHeaderText(input.subject, MAX_SUBJECT_LENGTH);
  if (!subject) {
    throw new EmailHttpError('El asunto del correo es obligatorio.', 400);
  }

  if (typeof input.bodyText !== 'string' || !input.bodyText.trim()) {
    throw new EmailHttpError('El contenido del correo es obligatorio.', 400);
  }
  const bodyText = input.bodyText.replace(/\0/g, '').trim().slice(0, MAX_BODY_LENGTH);
  if (!bodyText) {
    throw new EmailHttpError('El contenido del correo es obligatorio.', 400);
  }

  const emailType = typeof input.type === 'string' && input.type.trim() ? input.type.trim() : 'qr_ticket';
  if (!ALLOWED_EMAIL_TYPES.has(emailType as AllowedEmailType) || emailType === 'test_email') {
    throw new EmailHttpError('Tipo de notificación de correo no permitido.', 400);
  }

  let replyTo: string | undefined;
  if (input.replyTo !== undefined && input.replyTo !== null && String(input.replyTo).trim() !== '') {
    if (!isValidEmailAddress(input.replyTo)) {
      throw new EmailHttpError('Dirección de respuesta (replyTo) inválida.', 400);
    }
    const candidate = input.replyTo.trim().toLowerCase();
    if (!SYNTHETIC_DEMO_EMAILS.has(candidate)) {
      replyTo = candidate;
    }
  }

  const qrCodeUrl = sanitizeQrCodeUrl(input.qrCodeUrl);

  const config = resolveEmailConfig(env);

  // Skip built-in synthetic demo addresses to avoid bouncing real SMTP/Resend quotas
  const sendToDemo = cleanEnv(env.EMAIL_SEND_TO_DEMO_ACCOUNTS).toLowerCase() === 'true';
  if (!sendToDemo && SYNTHETIC_DEMO_EMAILS.has(to)) {
    return {
      ok: true,
      delivered: false,
      skipped: true,
      provider: config.provider,
      mode: config.provider === 'none' ? 'local_only' : 'live',
      reason: 'Cuenta de prueba interna (guardado solo en la bandeja de la app).',
    };
  }
  if (config.provider === 'none') {
    return {
      ok: true,
      delivered: false,
      provider: 'none',
      mode: 'local_only',
      reason: 'Servidor de correo sin configurar. Guardado en la bandeja local.',
    };
  }

  // Require verified Firebase Auth session before transmitting external emails
  const token = typeof input.bearerToken === 'string' ? input.bearerToken.trim() : '';
  if (!token) {
    throw new EmailHttpError(
      'Conectá tu cuenta Google (Conectar Nube) para despachar correos reales.',
      401
    );
  }
  const verifyFn =
    deps.verifyToken ?? ((t: string) => verifyFirebaseIdToken(t, fetchImpl, env));
  const caller = await verifyFn(token);
  if (!caller) {
    throw new EmailHttpError('Sesión inválida o expirada. Volvé a conectar tu cuenta Google.', 401);
  }

  // Sliding-window rate limiting (per verified user, per IP, and per recipient)
  const ipKey = sanitizeHeaderText(String(input.clientIp || 'unknown'), 64) || 'unknown';
  if (!rateLimiter.checkAndRecord(`uid:${caller.uid}`, 20, 5 * 60_000, nowMs)) {
    throw new EmailHttpError('Demasiados correos enviados desde esta cuenta. Esperá unos minutos.', 429);
  }
  if (!rateLimiter.checkAndRecord(`ip:${ipKey}`, 40, 5 * 60_000, nowMs)) {
    throw new EmailHttpError('Límite temporal de envíos alcanzado. Esperá unos minutos.', 429);
  }
  if (!rateLimiter.checkAndRecord(`to:${to}`, 5, 60_000, nowMs)) {
    throw new EmailHttpError('Ya se enviaron varios correos recientes a ese destinatario. Esperá un minuto.', 429);
  }

  const html = renderEmailHtml({ subject, bodyText, qrCodeUrl });
  const mailPayload: SmtpSendOptions = {
    from: config.from,
    to,
    replyTo,
    subject,
    text: bodyText,
    html,
  };

  if (config.provider === 'smtp') {
    try {
      const transport = (deps.createSmtpTransport ?? getOrCreateSmtpTransport)(config);
      const info = await transport.sendMail(mailPayload);
      return {
        ok: true,
        delivered: true,
        provider: 'smtp',
        mode: 'live',
        messageId: info?.messageId,
      };
    } catch (err: any) {
      const code = err?.code ? ` (${sanitizeHeaderText(String(err.code), 40)})` : '';
      throw new EmailHttpError(`No se pudo enviar el correo vía SMTP${code}. Verificá las credenciales configuradas.`, 502);
    }
  }

  const resendInfo = await sendViaResend(config, mailPayload, fetchImpl);
  return {
    ok: true,
    delivered: true,
    provider: 'resend',
    mode: 'live',
    messageId: resendInfo.messageId,
  };
}

export async function sendAdminTestEmailOnServer(
  input: { to?: unknown; bearerToken?: string; clientIp?: string },
  deps: EmailRuntimeDeps = {}
): Promise<SendEmailResult & { sentTo: string }> {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const rateLimiter = deps.rateLimiter ?? defaultRateLimiter;
  const nowMs = (deps.now ?? Date.now)();

  const config = resolveEmailConfig(env);
  if (config.provider === 'none') {
    throw new EmailHttpError(
      'Todavía no hay servidor de correo configurado (cargá SMTP_* o RESEND_API_KEY en Secrets).',
      503
    );
  }

  const token = typeof input.bearerToken === 'string' ? input.bearerToken.trim() : '';
  if (!token) {
    throw new EmailHttpError('Iniciá sesión con Google (cuenta administradora) para enviar un correo de prueba.', 401);
  }
  const verifyFn =
    deps.verifyToken ?? ((t: string) => verifyFirebaseIdToken(t, fetchImpl, env));
  const caller = await verifyFn(token);
  if (!caller) {
    throw new EmailHttpError('Sesión inválida o expirada.', 401);
  }

  const admins = getAdminEmailAllowlist(env);
  if (!caller.emailVerified || !admins.includes(caller.email)) {
    throw new EmailHttpError('Solo los administradores de DeGira pueden ejecutar el envío de prueba.', 403);
  }

  const requestedTo =
    input.to !== undefined && input.to !== null && String(input.to).trim() !== ''
      ? String(input.to).trim().toLowerCase()
      : caller.email;

  if (!isValidEmailAddress(requestedTo) || !admins.includes(requestedTo)) {
    throw new EmailHttpError('El correo de prueba solo puede enviarse a los destinatarios administradores configurados.', 400);
  }

  if (!rateLimiter.checkAndRecord(`test:${caller.uid}`, 3, 10 * 60_000, nowMs)) {
    throw new EmailHttpError('Límite de correos de prueba alcanzado. Esperá unos minutos.', 429);
  }

  const subject = 'DeGira · Correo de prueba del servidor';
  const bodyText = `Hola,\n\nEste es un correo de prueba enviado desde el servidor de DeGira.\n- Proveedor activo: ${config.provider.toUpperCase()}\n- Solicitado por: ${caller.email}\n- Fecha (UTC): ${new Date(nowMs).toISOString()}\n\nSi recibiste este mensaje, el servidor de correo está funcionando correctamente.`;
  const html = renderEmailHtml({ subject, bodyText });

  const payload: SmtpSendOptions = {
    from: config.from,
    to: requestedTo,
    subject,
    text: bodyText,
    html,
  };

  if (config.provider === 'smtp') {
    try {
      const transport = (deps.createSmtpTransport ?? getOrCreateSmtpTransport)(config);
      const info = await transport.sendMail(payload);
      return {
        ok: true,
        delivered: true,
        provider: 'smtp',
        mode: 'live',
        messageId: info?.messageId,
        sentTo: requestedTo,
      };
    } catch (err: any) {
      const code = err?.code ? ` (${sanitizeHeaderText(String(err.code), 40)})` : '';
      throw new EmailHttpError(`Error SMTP al enviar la prueba${code}.`, 502);
    }
  }

  const info = await sendViaResend(config, payload, fetchImpl);
  return {
    ok: true,
    delivered: true,
    provider: 'resend',
    mode: 'live',
    messageId: info.messageId,
    sentTo: requestedTo,
  };
}
