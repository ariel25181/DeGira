import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { mapMercadoPagoStatusToSpanish } from '../src/utils/mercadoPago.ts';

export class MercadoPagoHttpError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.name = 'MercadoPagoHttpError';
    this.statusCode = statusCode;
  }
}

export interface MercadoPagoServerConfig {
  enabled: boolean;
  hasAccessToken: boolean;
  hasWebhookSecret: boolean;
  publicKey: string | null;
}

export interface ProcessMercadoPagoPaymentInput {
  reservationId: string;
  eventId: string;
  eventTitle?: string;
  partySize: number;
  unitPriceARS?: number;
  payerEmail?: string;
  formData: {
    token?: string;
    issuer_id?: string | number;
    payment_method_id?: string;
    installments?: number;
    payer?: {
      email?: string;
      identification?: {
        type?: string;
        number?: string;
      };
    };
  };
  bearerToken?: string;
  appUrl?: string;
}

export interface VerifiedMercadoPagoPaymentRecord {
  paymentId: string;
  reservationId: string;
  eventId?: string;
  status: string;
  statusDetail: string;
  transactionAmount: number;
  paidAt?: string;
  verificationToken: string;
  updatedAt: string;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{2,128}$/;
const RUNTIME_PROOF_SECRET =
  process.env.MP_PROOF_SECRET ||
  process.env.MP_WEBHOOK_SECRET ||
  crypto.randomBytes(32).toString('hex');

const verifiedPaymentsByReservationId = new Map<string, VerifiedMercadoPagoPaymentRecord>();

function readFirebaseClientConfig(): { projectId: string; firestoreDatabaseId: string } | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (
      typeof raw?.projectId === 'string' &&
      raw.projectId &&
      raw.projectId !== 'remixed-project-id'
    ) {
      return {
        projectId: raw.projectId,
        firestoreDatabaseId:
          typeof raw.firestoreDatabaseId === 'string' && raw.firestoreDatabaseId
            ? raw.firestoreDatabaseId
            : '(default)',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function signVerificationToken(payload: {
  paymentId: string;
  reservationId: string;
  status: string;
  transactionAmount: number;
}): string {
  const raw = `${payload.paymentId}:${payload.reservationId}:${payload.status}:${payload.transactionAmount}`;
  return crypto.createHmac('sha256', RUNTIME_PROOF_SECRET).update(raw).digest('hex');
}

export function getMercadoPagoPublicConfig(): MercadoPagoServerConfig {
  const accessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
  const publicKey = (process.env.VITE_MP_PUBLIC_KEY || process.env.MP_PUBLIC_KEY || '').trim();
  const webhookSecret = (process.env.MP_WEBHOOK_SECRET || '').trim();

  return {
    enabled: Boolean(accessToken && publicKey),
    hasAccessToken: Boolean(accessToken),
    hasWebhookSecret: Boolean(webhookSecret),
    publicKey: publicKey || null,
  };
}

export function computeServerPaymentAmountARS(params: {
  ticketPriceARS: number;
  partySize: number;
}): number {
  const { ticketPriceARS, partySize } = params;
  if (!Number.isInteger(partySize) || partySize < 1 || partySize > 50) {
    throw new MercadoPagoHttpError('La cantidad de entradas debe ser un entero entre 1 y 50.', 400);
  }
  const unit = Number(ticketPriceARS);
  if (!Number.isFinite(unit) || unit <= 0 || unit > 10_000_000) {
    throw new MercadoPagoHttpError(
      'El precio de la entrada no es válido para cobro online con Mercado Pago.',
      400
    );
  }
  return Math.round(unit * partySize);
}

export function parseFirestoreNumberField(field: any): number | undefined {
  if (!field || typeof field !== 'object') return undefined;
  if (field.integerValue !== undefined) {
    const n = Number(field.integerValue);
    return Number.isFinite(n) ? n : undefined;
  }
  if (field.doubleValue !== undefined) {
    const n = Number(field.doubleValue);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

export async function fetchAuthoritativeEventFromFirestore(params: {
  eventId: string;
  bearerToken?: string;
  fetchImpl?: typeof fetch;
}): Promise<{
  ticketPriceARS?: number;
  remainingCapacity?: number;
  status?: string;
  title?: string;
} | null> {
  const { eventId, bearerToken, fetchImpl = fetch } = params;
  if (!bearerToken || !SAFE_ID_REGEX.test(eventId)) {
    return null;
  }

  const fbConfig = readFirebaseClientConfig();
  if (!fbConfig) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fbConfig.projectId
  )}/databases/${encodeURIComponent(
    fbConfig.firestoreDatabaseId
  )}/documents/eventProposals/${encodeURIComponent(eventId)}`;

  try {
    const resp = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
      },
    });
    if (!resp.ok) {
      return null;
    }
    const json: any = await resp.json();
    const fields = json?.fields;
    if (!fields || typeof fields !== 'object') return null;
    return {
      ticketPriceARS: parseFirestoreNumberField(fields.ticketPriceARS),
      remainingCapacity: parseFirestoreNumberField(fields.remainingCapacity),
      status: fields.status?.stringValue,
      title: fields.title?.stringValue,
    };
  } catch {
    return null;
  }
}

export function verifyMercadoPagoWebhookSignature(params: {
  xSignature?: string;
  xRequestId?: string;
  dataId?: string;
  secret: string;
}): boolean {
  const { xSignature, xRequestId, dataId, secret } = params;
  if (!xSignature || !secret) return false;

  const parts = xSignature.split(',');
  let ts = '';
  let v1 = '';
  for (const part of parts) {
    const [rawKey, rawVal] = part.split('=');
    const key = rawKey?.trim();
    const val = rawVal?.trim();
    if (key === 'ts' && val) ts = val;
    if (key === 'v1' && val) v1 = val;
  }

  if (!ts || !v1 || !/^[0-9a-fA-F]+$/.test(v1)) {
    return false;
  }

  let manifest = '';
  if (dataId) manifest += `id:${String(dataId).toLowerCase()};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;

  const expectedHex = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  const receivedBuf = Buffer.from(v1.toLowerCase(), 'utf8');
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');
  if (receivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(receivedBuf, expectedBuf);
}

function recordVerifiedPayment(record: VerifiedMercadoPagoPaymentRecord): void {
  verifiedPaymentsByReservationId.set(record.reservationId, record);
}

export function getCachedVerifiedPayment(
  reservationId: string
): VerifiedMercadoPagoPaymentRecord | undefined {
  return verifiedPaymentsByReservationId.get(reservationId);
}

export function clearVerifiedPaymentsCacheForTests(): void {
  verifiedPaymentsByReservationId.clear();
}

export async function processMercadoPagoPaymentOnServer(
  input: ProcessMercadoPagoPaymentInput,
  fetchImpl: typeof fetch = fetch
): Promise<{
  ok: boolean;
  paymentId: string;
  status: string;
  statusDetail: string;
  transactionAmount: number;
  paidAt?: string;
  reservationId: string;
  verificationToken?: string;
  message: string;
}> {
  const accessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
  if (!accessToken) {
    throw new MercadoPagoHttpError(
      'MP_ACCESS_TOKEN no está configurado en el servidor. Agregalo en Settings > Secrets para cobrar con Mercado Pago.',
      503
    );
  }

  const { reservationId, eventId, eventTitle, partySize, unitPriceARS, payerEmail, formData, bearerToken, appUrl } =
    input;

  if (!SAFE_ID_REGEX.test(reservationId)) {
    throw new MercadoPagoHttpError('Identificador de reserva inválido.', 400);
  }
  if (!SAFE_ID_REGEX.test(eventId)) {
    throw new MercadoPagoHttpError('Identificador de evento inválido.', 400);
  }

  const existingVerified = verifiedPaymentsByReservationId.get(reservationId);
  if (existingVerified && existingVerified.status === 'approved') {
    return {
      ok: true,
      paymentId: existingVerified.paymentId,
      status: existingVerified.status,
      statusDetail: existingVerified.statusDetail,
      transactionAmount: existingVerified.transactionAmount,
      paidAt: existingVerified.paidAt,
      reservationId,
      verificationToken: existingVerified.verificationToken,
      message: mapMercadoPagoStatusToSpanish('approved'),
    };
  }

  const paymentMethodId = (formData?.payment_method_id || '').trim();
  if (!paymentMethodId) {
    throw new MercadoPagoHttpError('Falta el medio de pago seleccionado en Mercado Pago.', 400);
  }

  // Block deferred offline cash methods that cannot clear within the 8-minute reservation hold
  if (['rapipago', 'pagofacil', 'bapropagos', 'cargavirtual', 'cobroexpress'].includes(paymentMethodId.toLowerCase())) {
    throw new MercadoPagoHttpError(
      'Las entradas requieren acreditación inmediata (tarjeta o dinero en cuenta de Mercado Pago).',
      400
    );
  }

  const authoritativeEvent = await fetchAuthoritativeEventFromFirestore({
    eventId,
    bearerToken,
    fetchImpl,
  });

  if (authoritativeEvent) {
    if (authoritativeEvent.status && !['publicada', 'agotada'].includes(authoritativeEvent.status)) {
      throw new MercadoPagoHttpError('El evento ya no se encuentra publicado para venta online.', 409);
    }
    if (
      typeof authoritativeEvent.remainingCapacity === 'number' &&
      authoritativeEvent.remainingCapacity < partySize
    ) {
      throw new MercadoPagoHttpError('No hay suficientes lugares disponibles para esta compra.', 409);
    }
  }

  const resolvedUnitPrice =
    authoritativeEvent?.ticketPriceARS !== undefined
      ? authoritativeEvent.ticketPriceARS
      : Number(unitPriceARS);

  const transactionAmount = computeServerPaymentAmountARS({
    ticketPriceARS: resolvedUnitPrice,
    partySize,
  });

  const resolvedEmail = (formData?.payer?.email || payerEmail || 'espectador@degira.com.ar').trim();
  const resolvedTitle = (authoritativeEvent?.title || eventTitle || 'Show en Vivo').slice(0, 120);

  const mpPayload: Record<string, any> = {
    transaction_amount: transactionAmount,
    description: `DeGira - ${resolvedTitle} (${partySize} ${partySize === 1 ? 'entrada' : 'entradas'})`,
    payment_method_id: paymentMethodId,
    installments: Math.max(1, Math.min(24, Math.floor(Number(formData?.installments) || 1))),
    external_reference: reservationId,
    binary_mode: true,
    payer: {
      email: resolvedEmail,
      ...(formData?.payer?.identification?.type && formData?.payer?.identification?.number
        ? {
            identification: {
              type: String(formData.payer.identification.type).slice(0, 20),
              number: String(formData.payer.identification.number).slice(0, 32),
            },
          }
        : {}),
    },
    metadata: {
      reservation_id: reservationId,
      event_id: eventId,
      party_size: partySize,
    },
  };

  if (formData?.token) {
    mpPayload.token = String(formData.token).trim();
  }
  if (formData?.issuer_id !== undefined && formData?.issuer_id !== '') {
    mpPayload.issuer_id = String(formData.issuer_id).trim();
  }

  if (appUrl && /^https:\/\/(?!localhost|127\.0\.0\.1)/i.test(appUrl)) {
    mpPayload.notification_url = `${appUrl.replace(/\/+$/, '')}/api/mercadopago/webhook`;
  }

  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`${reservationId}:${paymentMethodId}:${formData?.token || 'account'}:${transactionAmount}`)
    .digest('hex')
    .slice(0, 48);

  const mpResponse = await fetchImpl('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(mpPayload),
  });

  const mpData: any = await mpResponse.json().catch(() => ({}));
  if (!mpResponse.ok) {
    const mpMessage =
      mpData?.message ||
      mpData?.cause?.[0]?.description ||
      'Mercado Pago no pudo procesar el pago.';
    throw new MercadoPagoHttpError(mpMessage, mpResponse.status >= 400 && mpResponse.status < 500 ? mpResponse.status : 502);
  }

  const paymentId = String(mpData.id || '');
  const status = String(mpData.status || 'rejected');
  const statusDetail = String(mpData.status_detail || '');
  const paidAt = mpData.date_approved || new Date().toISOString();

  if (status === 'approved' && paymentId) {
    const verificationToken = signVerificationToken({
      paymentId,
      reservationId,
      status,
      transactionAmount,
    });
    recordVerifiedPayment({
      paymentId,
      reservationId,
      eventId,
      status,
      statusDetail,
      transactionAmount,
      paidAt,
      verificationToken,
      updatedAt: new Date().toISOString(),
    });

    return {
      ok: true,
      paymentId,
      status,
      statusDetail,
      transactionAmount,
      paidAt,
      reservationId,
      verificationToken,
      message: mapMercadoPagoStatusToSpanish(status, statusDetail),
    };
  }

  return {
    ok: false,
    paymentId,
    status,
    statusDetail,
    transactionAmount,
    reservationId,
    message: mapMercadoPagoStatusToSpanish(status, statusDetail),
  };
}

export async function handleMercadoPagoWebhookOnServer(
  params: {
    headers: Record<string, string | string[] | undefined>;
    query: Record<string, any>;
    body: Record<string, any>;
  },
  fetchImpl: typeof fetch = fetch
): Promise<{
  received: boolean;
  processed: boolean;
  paymentId?: string;
  reservationId?: string;
  status?: string;
}> {
  const { headers, query, body } = params;
  const dataIdRaw =
    query?.['data.id'] ??
    query?.id ??
    body?.data?.id ??
    (typeof body?.resource === 'string' ? body.resource.split('/').pop() : undefined);
  const dataId = dataIdRaw ? String(dataIdRaw).trim() : '';
  const eventType = String(body?.type || query?.topic || body?.topic || '').toLowerCase();

  const webhookSecret = (process.env.MP_WEBHOOK_SECRET || '').trim();
  if (webhookSecret) {
    const xSignature = String(headers['x-signature'] || '');
    const xRequestId = String(headers['x-request-id'] || '');
    const valid = verifyMercadoPagoWebhookSignature({
      xSignature,
      xRequestId,
      dataId,
      secret: webhookSecret,
    });
    if (!valid) {
      throw new MercadoPagoHttpError('Firma de webhook Mercado Pago inválida.', 401);
    }
  }

  if (!dataId || (eventType && eventType !== 'payment')) {
    return { received: true, processed: false };
  }

  const accessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
  if (!accessToken || !/^[0-9a-zA-Z_-]{1,64}$/.test(dataId)) {
    return { received: true, processed: false };
  }

  const resp = await fetchImpl(
    `https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!resp.ok) {
    return { received: true, processed: false, paymentId: dataId };
  }

  const payment: any = await resp.json().catch(() => null);
  const reservationId = payment?.external_reference ? String(payment.external_reference) : '';
  const status = payment?.status ? String(payment.status) : '';
  const statusDetail = payment?.status_detail ? String(payment.status_detail) : '';
  const transactionAmount = Number(payment?.transaction_amount) || 0;

  if (reservationId && SAFE_ID_REGEX.test(reservationId)) {
    const verificationToken = signVerificationToken({
      paymentId: String(payment.id || dataId),
      reservationId,
      status,
      transactionAmount,
    });
    recordVerifiedPayment({
      paymentId: String(payment.id || dataId),
      reservationId,
      eventId: payment?.metadata?.event_id ? String(payment.metadata.event_id) : undefined,
      status,
      statusDetail,
      transactionAmount,
      paidAt: payment?.date_approved || undefined,
      verificationToken,
      updatedAt: new Date().toISOString(),
    });
  }

  return {
    received: true,
    processed: Boolean(reservationId),
    paymentId: String(payment?.id || dataId),
    reservationId: reservationId || undefined,
    status: status || undefined,
  };
}
