import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import webpush from 'web-push';
import { createServer as createViteServer } from 'vite';
import { analyzePaymentReceiptOnServer, GeminiHttpError } from './server/gemini.ts';
import {
  createMercadoPagoPreferenceOnServer,
  getMercadoPagoPublicConfig,
  handleMercadoPagoWebhookOnServer,
  MercadoPagoHttpError,
  processMercadoPagoPaymentOnServer,
  refundMercadoPagoPaymentOnServer,
  verifyMercadoPagoPaymentForReservationOnServer,
} from './server/mercadopago.ts';
import {
  DEFAULT_GITHUB_BRANCH,
  DEFAULT_GITHUB_WEB_URL,
  GitHubPushHttpError,
  isSameOriginDevRequest,
  runGitHubPushOnServer,
} from './server/githubPush.ts';
import {
  handleConfirmBilateralProposal,
  handleValidateCounterProposal,
  handleValidateCreateOpportunity,
  handleValidatePublishOpportunity,
  handleValidateSubmitBarProposal,
} from './server/opportunitiesApi.ts';
import {
  EmailHttpError,
  getEmailPublicStatus,
  isSameOriginEmailRequest,
  sendAdminTestEmailOnServer,
  sendEmailOnServer,
} from './server/email.ts';
import {
  autoPublishNewPromoToInstagramOnServer,
  getInstagramPublicStatus,
  InstagramHttpError,
  isSameOriginInstagramRequest,
  publishToInstagramOnServer,
} from './server/instagram.ts';
import {
  readStoredFlyerFile,
  resolvePublicFlyerBaseUrl,
  uploadFlyerOnServer,
} from './server/instagramFlyers.ts';
import {
  generateReelOnServer,
  readStoredReelFile,
  REEL_TRACKS,
} from './server/reels.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '16mb' }));

// VAPID keys for Web Push
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBKr3qBUYIHBQFLXYp5Nksh8U';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || 'UUxI4O84qEw_1q1WpL4gR63B0g03gK9M54P_w0Z8k0c';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:notificaciones@degira.com.ar';

try {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
} catch (e) {
  console.warn('VAPID setup warning (fallback used):', e);
}

// In-memory Push Subscription store
interface StoredSubscription {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userId?: string;
  userRole?: string;
  userAgent?: string;
  createdAt: string;
}

const pushSubscriptions: Map<string, StoredSubscription> = new Map();

// API Endpoints for Web Push
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'DeGira Backend API',
    time: new Date().toISOString(),
    pushSubscriptionsCount: pushSubscriptions.size,
  });
});

app.get('/api/push/vapid-public-key', (_req, res) => {
  res.json({
    publicKey: VAPID_PUBLIC_KEY,
  });
});

app.get('/api/push/subscriptions', (_req, res) => {
  const list = Array.from(pushSubscriptions.values()).map((s) => ({
    id: s.id,
    endpoint: s.endpoint.slice(0, 40) + '...',
    userRole: s.userRole || 'espectador',
    userId: s.userId || 'anon',
    createdAt: s.createdAt,
  }));
  res.json({ count: pushSubscriptions.size, subscriptions: list });
});

// Endpoint que recibe y registra Subscription Objects de los clientes
app.post('/api/push/subscribe', (req, res) => {
  const { subscription, userId, userRole, userAgent } = req.body;

  if (!subscription || !subscription.endpoint) {
    return res.status(400).json({ error: 'Subscription object with endpoint is required' });
  }

  const endpoint = subscription.endpoint;
  const p256dh = subscription.keys?.p256dh || '';
  const auth = subscription.keys?.auth || '';

  const stored: StoredSubscription = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    endpoint,
    keys: { p256dh, auth },
    userId: userId || 'anon',
    userRole: userRole || 'espectador',
    userAgent: userAgent || req.headers['user-agent'] || '',
    createdAt: new Date().toISOString(),
  };

  pushSubscriptions.set(endpoint, stored);
  console.log(`[Push] Nueva suscripción registrada (${userRole || 'espectador'}). Total: ${pushSubscriptions.size}`);

  res.status(201).json({
    success: true,
    message: 'Subscription registered successfully',
    id: stored.id,
    totalSubscribers: pushSubscriptions.size,
  });
});

app.post('/api/push/unsubscribe', (req, res) => {
  const { endpoint } = req.body;
  if (!endpoint) {
    return res.status(400).json({ error: 'Endpoint is required' });
  }
  const deleted = pushSubscriptions.delete(endpoint);
  res.json({ success: deleted });
});

// Endpoint para enviar notificaciones push a través del Service Worker
app.post('/api/push/send', async (req, res) => {
  const { title, body, url, tag, targetRole, userId } = req.body;

  if (!title || !body) {
    return res.status(400).json({ error: 'Title and body are required' });
  }

  const payload = JSON.stringify({
    title,
    body,
    url: url || '/',
    tag: tag || `degira-${Date.now()}`,
  });

  let sentCount = 0;
  const errors: any[] = [];

  const targets = Array.from(pushSubscriptions.values()).filter((sub) => {
    if (targetRole && sub.userRole && sub.userRole !== targetRole) return false;
    if (userId && sub.userId && sub.userId !== userId) return false;
    return true;
  });

  for (const sub of targets) {
    try {
      const pushSub = {
        endpoint: sub.endpoint,
        keys: sub.keys,
      };
      await webpush.sendNotification(pushSub, payload);
      sentCount++;
    } catch (err: any) {
      console.warn(`[Push Error] Failed to send to ${sub.endpoint.slice(0, 30)}:`, err?.message || err);
      if (err?.statusCode === 410 || err?.statusCode === 404) {
        // Expired subscription
        pushSubscriptions.delete(sub.endpoint);
      }
      errors.push(err?.message || 'Push error');
    }
  }

  res.json({
    success: true,
    sentCount,
    targetedCount: targets.length,
    errorsCount: errors.length,
  });
});

// Server-side Gemini API endpoint for multimodal payment receipt validation
app.post('/api/gemini/analyze-receipt', async (req, res) => {
  const { imageDataUrl, expectedEventCode, expectedAmountARS } = req.body || {};

  if (!imageDataUrl || !expectedEventCode) {
    return res.status(400).json({
      error: 'imageDataUrl y expectedEventCode son obligatorios.',
    });
  }

  try {
    const result = await analyzePaymentReceiptOnServer({
      imageDataUrl,
      expectedEventCode,
      expectedAmountARS:
        expectedAmountARS !== undefined && expectedAmountARS !== null
          ? Number(expectedAmountARS)
          : undefined,
    });
    res.json(result);
  } catch (err: any) {
    const status =
      err instanceof GeminiHttpError
        ? err.statusCode
        : typeof err?.status === 'number'
        ? err.status
        : 500;
    const message = err?.message || 'Error al analizar el comprobante con Gemini.';
    res.status(status).json({ error: message });
  }
});

// Server-side email delivery endpoints (SMTP via nodemailer or Resend)
app.get('/api/email/status', (_req, res) => {
  res.json(getEmailPublicStatus());
});

app.post('/api/email/send', async (req, res) => {
  if (!isSameOriginEmailRequest(req.headers)) {
    return res.status(403).json({
      ok: false,
      error: 'Solicitud de envío bloqueada por validación de origen.',
    });
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const clientIp =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';

  const { to, subject, bodyText, type, replyTo, qrCodeUrl } = req.body || {};

  try {
    const result = await sendEmailOnServer({
      to,
      subject,
      bodyText,
      type,
      replyTo,
      qrCodeUrl,
      bearerToken,
      clientIp,
    });
    return res.json(result);
  } catch (err: any) {
    const isHttpErr = err instanceof EmailHttpError;
    return res.status(isHttpErr ? err.statusCode : 500).json({
      ok: false,
      delivered: false,
      error: isHttpErr ? err.message : 'Error al despachar el correo.',
    });
  }
});

app.post('/api/email/test', async (req, res) => {
  if (!isSameOriginEmailRequest(req.headers)) {
    return res.status(403).json({
      ok: false,
      error: 'Solicitud bloqueada por validación de origen.',
    });
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const clientIp =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';

  const { to } = req.body || {};

  try {
    const result = await sendAdminTestEmailOnServer({ to, bearerToken, clientIp });
    return res.json(result);
  } catch (err: any) {
    const isHttpErr = err instanceof EmailHttpError;
    return res.status(isHttpErr ? err.statusCode : 500).json({
      ok: false,
      delivered: false,
      error: isHttpErr ? err.message : 'No se pudo enviar el correo de prueba.',
    });
  }
});

// Server-side validation & atomic confirmation endpoints for Musician Opportunities (BRD v1.1)
app.post('/api/opportunities/validate-create', handleValidateCreateOpportunity);
app.post('/api/opportunities/validate-publish', handleValidatePublishOpportunity);
app.post('/api/opportunities/validate-proposal', handleValidateSubmitBarProposal);
app.post('/api/opportunities/validate-counter', handleValidateCounterProposal);
app.post('/api/opportunities/confirm-bilateral', handleConfirmBilateralProposal);

// Mercado Pago API endpoints (Checkout Bricks & Webhooks)
app.get('/api/mercadopago/config', (_req, res) => {
  res.json(getMercadoPagoPublicConfig());
});

app.post('/api/mercadopago/process-payment', async (req, res) => {
  const {
    reservationId,
    eventId,
    eventTitle,
    partySize,
    unitPriceARS,
    payerEmail,
    paymentType,
    formData,
  } = req.body || {};

  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const forwardedProto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const inferredAppUrl =
    process.env.APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    (forwardedHost && !forwardedHost.startsWith('localhost') && !forwardedHost.startsWith('127.0.0.1')
      ? `${forwardedProto}://${forwardedHost}`
      : undefined);

  try {
    const result = await processMercadoPagoPaymentOnServer({
      reservationId: String(reservationId || ''),
      eventId: String(eventId || ''),
      eventTitle: typeof eventTitle === 'string' ? eventTitle : undefined,
      partySize: Number(partySize),
      unitPriceARS: unitPriceARS !== undefined ? Number(unitPriceARS) : undefined,
      payerEmail: typeof payerEmail === 'string' ? payerEmail : undefined,
      paymentType: typeof paymentType === 'string' ? paymentType : undefined,
      formData: formData || {},
      bearerToken,
      appUrl: inferredAppUrl,
    });
    res.json(result);
  } catch (err: any) {
    const status =
      err instanceof MercadoPagoHttpError
        ? err.statusCode
        : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
    res.status(status).json({
      ok: false,
      error: err?.message || 'Error al procesar el pago con Mercado Pago.',
    });
  }
});

app.post('/api/mercadopago/create-preference', async (req, res) => {
  const { reservationId, eventId, eventTitle, partySize, unitPriceARS, payerEmail } =
    req.body || {};

  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const forwardedProto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const inferredAppUrl =
    process.env.APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    (forwardedHost && !forwardedHost.startsWith('localhost') && !forwardedHost.startsWith('127.0.0.1')
      ? `${forwardedProto}://${forwardedHost}`
      : undefined);

  try {
    const result = await createMercadoPagoPreferenceOnServer({
      reservationId: String(reservationId || ''),
      eventId: String(eventId || ''),
      eventTitle: typeof eventTitle === 'string' ? eventTitle : undefined,
      partySize: Number(partySize),
      unitPriceARS: unitPriceARS !== undefined ? Number(unitPriceARS) : undefined,
      payerEmail: typeof payerEmail === 'string' ? payerEmail : undefined,
      bearerToken,
      appUrl: inferredAppUrl,
    });
    res.json(result);
  } catch (err: any) {
    const status =
      err instanceof MercadoPagoHttpError
        ? err.statusCode
        : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
    res.status(status).json({
      ok: false,
      error: err?.message || 'Error al generar preferencia de pago en Mercado Pago.',
    });
  }
});

app.post('/api/mercadopago/webhook', async (req, res) => {
  try {
    const result = await handleMercadoPagoWebhookOnServer({
      headers: req.headers,
      query: req.query as Record<string, any>,
      body: req.body || {},
    });
    res.status(200).json(result);
  } catch (err: any) {
    const status =
      err instanceof MercadoPagoHttpError ? err.statusCode : 500;
    res.status(status).json({
      received: false,
      error: err?.message || 'Error procesando webhook de Mercado Pago.',
    });
  }
});

app.get('/api/mercadopago/payment-status/:reservationId', async (req, res) => {
  const reservationId = String(req.params.reservationId || '').trim();
  const paymentId =
    typeof req.query.paymentId === 'string' ? req.query.paymentId.trim() : undefined;

  try {
    const result = await verifyMercadoPagoPaymentForReservationOnServer({
      reservationId,
      paymentId,
    });
    return res.json(result);
  } catch (err: any) {
    const status =
      err instanceof MercadoPagoHttpError ? err.statusCode : 500;
    return res.status(status).json({
      found: false,
      reservationId,
      error: err?.message || 'Error consultando el estado del pago en Mercado Pago.',
    });
  }
});

app.post('/api/mercadopago/refund', async (req, res) => {
  const { paymentId, reservationId, amountARS, reason } = req.body || {};
  try {
    const result = await refundMercadoPagoPaymentOnServer({
      paymentId: String(paymentId || ''),
      reservationId: typeof reservationId === 'string' ? reservationId : undefined,
      amountARS: amountARS !== undefined ? Number(amountARS) : undefined,
      reason: typeof reason === 'string' ? reason : undefined,
    });
    return res.json(result);
  } catch (err: any) {
    const status =
      err instanceof MercadoPagoHttpError
        ? err.statusCode
        : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
    return res.status(status).json({
      ok: false,
      error: err?.message || 'No se pudo procesar el reembolso en Mercado Pago.',
    });
  }
});

// AI Studio / Dev-only GitHub Push endpoints (never exposed in static production builds)
app.get('/api/dev/github-push/status', (_req, res) => {
  const enabled = process.env.NODE_ENV !== 'production';
  res.json({
    enabled,
    repo: 'ariel25181/DeGira',
    repoUrl: DEFAULT_GITHUB_WEB_URL,
    branch: DEFAULT_GITHUB_BRANCH,
    hasEnvToken: Boolean(process.env.GITHUB_TOKEN || process.env.GH_TOKEN),
  });
});

app.post('/api/dev/github-push', async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({
      error: 'Esta utilidad solo está disponible en el entorno de desarrollo de AI Studio.',
    });
  }

  if (!isSameOriginDevRequest(req.headers)) {
    return res.status(403).json({
      error: 'Solicitud bloqueada por validación de origen.',
    });
  }

  const { token, commitMessage, skipChecks, deployPages } = req.body || {};

  try {
    const result = await runGitHubPushOnServer({
      token,
      commitMessage,
      skipChecks,
      deployPages,
    });
    res.json(result);
  } catch (err: any) {
    const status =
      err instanceof GitHubPushHttpError
        ? err.statusCode
        : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
    res.status(status).json({
      error: err?.message || 'No se pudo completar el push a GitHub.',
    });
  }
});

// Server-side Instagram integration (Make.com / Zapier webhook or Meta Graph API) for @degiraoficial
app.get('/api/instagram/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.json({
    ...getInstagramPublicStatus(),
    publicFlyerHostReady: Boolean(resolvePublicFlyerBaseUrl(req.headers)),
  });
});

app.post('/api/instagram/flyer', async (req, res) => {
  if (!isSameOriginInstagramRequest(req.headers)) {
    return res.status(403).json({
      ok: false,
      error: 'Solicitud bloqueada por validación de origen.',
    });
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const { eventId, dataUrl } = (req.body && typeof req.body === 'object' ? req.body : {}) as {
    eventId?: unknown;
    dataUrl?: unknown;
  };

  try {
    const result = await uploadFlyerOnServer({
      eventId,
      dataUrl,
      bearerToken,
      headers: req.headers,
    });
    return res.json(result);
  } catch (err: any) {
    const status =
      err instanceof InstagramHttpError
        ? err.statusCode
        : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
    return res.status(status).json({
      ok: false,
      error: err?.message || 'No se pudo hospedar el flyer.',
    });
  }
});

app.get('/api/instagram/flyer/:filename', (req, res) => {
  const file = readStoredFlyerFile(req.params.filename);
  if (!file) {
    console.warn(`[Instagram Flyer] 404 missing/expired: ${req.params.filename}`);
    return res.status(404).json({ error: 'Flyer no encontrado o expirado.' });
  }
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Length', String(file.buffer.length));
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  return res.status(200).send(file.buffer);
});

app.get('/api/instagram/reel/tracks', (_req, res) => {
  res.json({ tracks: REEL_TRACKS });
});

app.post('/api/instagram/reel/generate', async (req, res) => {
  if (!isSameOriginInstagramRequest(req.headers)) {
    return res.status(403).json({
      ok: false,
      error: 'Solicitud de Reel bloqueada por validación de origen.',
    });
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

  try {
    const result = await generateReelOnServer({
      eventId: body.eventId,
      flyerDataUrl: body.flyerDataUrl,
      flyerDataUrls: body.flyerDataUrls,
      script: body.script,
      trackId: body.trackId,
      includeVoiceover: body.includeVoiceover,
      customAudioDataUrl: body.customAudioDataUrl,
      customMusicDataUrl: body.customMusicDataUrl,
      transitionStyle: body.transitionStyle,
      pace: body.pace,
      bearerToken,
      headers: req.headers,
    });
    return res.json(result);
  } catch (err: any) {
    const status =
      err instanceof InstagramHttpError
        ? err.statusCode
        : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
    return res.status(status).json({
      ok: false,
      error: err?.message || 'No se pudo generar el Reel.',
    });
  }
});

app.get('/api/instagram/reel/:filename', (req, res) => {
  const file = readStoredReelFile(req.params.filename);
  if (!file) {
    return res.status(404).json({ error: 'Reel no encontrado o expirado.' });
  }
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Length', String(file.buffer.length));
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  return res.status(200).send(file.buffer);
});

function extractInstagramEventInput(body: Record<string, unknown>) {
  return {
    eventId: body.eventId,
    title: body.title,
    imageUrl: body.imageUrl,
    caption: body.caption,
    date: body.date,
    startTime: body.startTime,
    endTime: body.endTime,
    venueName: body.venueName,
    venueNeighborhood: body.venueNeighborhood,
    venueAddress: body.venueAddress,
    lineup: body.lineup,
    genres: body.genres,
    youtubeUrl: body.youtubeUrl,
    spotifyUrl: body.spotifyUrl,
    promoNote: body.promoNote,
    contributorName: body.contributorName,
    trigger: body.trigger,
    instagramPublishedAt: body.instagramPublishedAt,
    allowRepublish: body.allowRepublish,
    mediaType: body.mediaType,
    videoUrl: body.videoUrl,
    imageUrls: body.imageUrls,
  };
}

app.post('/api/instagram/publish', async (req, res) => {
  if (!isSameOriginInstagramRequest(req.headers)) {
    return res.status(403).json({
      ok: false,
      error: 'Solicitud de publicación bloqueada por validación de origen.',
    });
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const clientIp =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';

  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

  try {
    const result = await publishToInstagramOnServer({
      ...extractInstagramEventInput(body),
      bearerToken,
      clientIp,
    });
    res.json(result);
  } catch (err: any) {
    const status =
      err instanceof InstagramHttpError
        ? err.statusCode
        : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
    res.status(status).json({
      ok: false,
      error: err?.message || 'No se pudo publicar en Instagram.',
    });
  }
});

app.post('/api/instagram/auto-publish', async (req, res) => {
  if (!isSameOriginInstagramRequest(req.headers)) {
    return res.status(403).json({
      ok: false,
      error: 'Solicitud automática bloqueada por validación de origen.',
    });
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const clientIp =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';

  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

  try {
    const result = await autoPublishNewPromoToInstagramOnServer({
      ...extractInstagramEventInput(body),
      bearerToken,
      clientIp,
    });
    res.json(result);
  } catch (err: any) {
    const status =
      err instanceof InstagramHttpError
        ? err.statusCode
        : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;
    res.status(status).json({
      ok: false,
      error: err?.message || 'No se pudo enviar la publicación automática a Instagram.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const isHmrDisabled = process.env.DISABLE_HMR === 'true';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server: httpServer },
        ws: isHmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (isHmrDisabled) {
      // Prevent Vite 8 @vite/client from opening a failing HMR WebSocket when DISABLE_HMR=true
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) return next();
          const code = transformed.code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.status(200).send(code);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API endpoint not found' });
      }
      return res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`DeGira server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
