import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  isSafeMercadoPagoCheckoutUrl,
  mapMercadoPagoStatusToSpanish,
} from '../src/utils/mercadoPago.ts';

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
  isSandbox: boolean;
}

export interface CreateMercadoPagoPreferenceInput {
  reservationId: string;
  eventId: string;
  eventTitle?: string;
  partySize: number;
  unitPriceARS?: number;
  payerEmail?: string;
  bearerToken?: string;
  appUrl?: string;
}

export interface CreateMercadoPagoPreferenceResult {
  ok: boolean;
  preferenceId: string;
  initPoint?: string;
  sandboxInitPoint?: string;
  transactionAmount: number;
  reservationId: string;
  isSandbox: boolean;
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
    payment_type_id?: string;
    installments?: number;
    payer?: {
      email?: string;
      identification?: {
        type?: string;
        number?: string;
      };
    };
  };
  paymentType?: string;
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
const preferencesByCacheKey = new Map<string, CreateMercadoPagoPreferenceResult>();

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

function assertConsistentMercadoPagoCredentials(accessToken: string, publicKey: string): void {
  const tokenIsTest = accessToken.startsWith('TEST-');
  const tokenIsLive = accessToken.startsWith('APP_USR-');
  const pubIsTest = publicKey.startsWith('TEST-');
  const pubIsLive = publicKey.startsWith('APP_USR-');
  if ((tokenIsTest && pubIsLive) || (tokenIsLive && pubIsTest)) {
    throw new MercadoPagoHttpError(
      'Las credenciales de Mercado Pago están mezcladas (una es TEST- de prueba y la otra APP_USR- de producción). Usá ambas TEST- para pruebas o ambas APP_USR- activadas para producción.',
      400
    );
  }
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
    isSandbox: accessToken.startsWith('TEST-'),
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
  preferencesByCacheKey.clear();
}

export function resolveOrdersPaymentMethodType(
  paymentMethodId: string,
  rawType?: string
): 'credit_card' | 'debit_card' | 'prepaid_card' {
  const normalizedRaw = (rawType || '').trim().toLowerCase();
  if (
    normalizedRaw === 'debit_card' ||
    normalizedRaw === 'credit_card' ||
    normalizedRaw === 'prepaid_card'
  ) {
    return normalizedRaw;
  }
  const pm = paymentMethodId.trim().toLowerCase();
  if (pm.startsWith('deb') || pm === 'maestro') {
    return 'debit_card';
  }
  return 'credit_card';
}

export function normalizeOrderStatusToPaymentStatus(
  orderStatus?: string,
  orderStatusDetail?: string
): 'approved' | 'in_process' | 'rejected' {
  const s = (orderStatus || '').trim().toLowerCase();
  const d = (orderStatusDetail || '').trim().toLowerCase();
  if (s === 'processed' || s === 'paid' || s === 'accredited' || d === 'accredited') {
    return 'approved';
  }
  if (s === 'action_required' || s === 'in_process' || s === 'pending') {
    return 'in_process';
  }
  return 'rejected';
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
      'Las entradas requieren acreditación inmediata con tarjeta de crédito o débito en Mercado Pago.',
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

  const publicKey = (process.env.VITE_MP_PUBLIC_KEY || process.env.MP_PUBLIC_KEY || '').trim();
  assertConsistentMercadoPagoCredentials(accessToken, publicKey);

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

  let paymentId = '';
  let status = 'rejected';
  let statusDetail = '';
  let paidAt = new Date().toISOString();

  if (mpResponse.ok) {
    paymentId = String(mpData.id || '');
    status = String(mpData.status || 'rejected');
    statusDetail = String(mpData.status_detail || '');
    paidAt = mpData.date_approved || paidAt;
  } else {
    const rawMpMessage =
      mpData?.message ||
      mpData?.cause?.[0]?.description ||
      'Mercado Pago no pudo procesar el pago.';
    const isUnauthorizedLiveErr =
      mpResponse.status === 401 ||
      /unauthorized use of live credentials/i.test(String(rawMpMessage));

    if (isUnauthorizedLiveErr && formData?.token) {
      const orderPaymentType = resolveOrdersPaymentMethodType(
        paymentMethodId,
        formData?.payment_type_id || input.paymentType
      );
      const orderPayload: Record<string, any> = {
        type: 'online',
        external_reference: reservationId,
        description: `DeGira - ${resolvedTitle} (${partySize} ${partySize === 1 ? 'entrada' : 'entradas'})`,
        total_amount: transactionAmount.toFixed(2),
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
        transactions: {
          payments: [
            {
              amount: transactionAmount.toFixed(2),
              payment_method: {
                id: paymentMethodId,
                type: orderPaymentType,
                token: String(formData.token).trim(),
                installments:
                  orderPaymentType === 'debit_card'
                    ? 1
                    : Math.max(1, Math.min(24, Math.floor(Number(formData?.installments) || 1))),
              },
            },
          ],
        },
      };

      const orderResp = await fetchImpl('https://api.mercadopago.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': `${idempotencyKey}-ord`,
        },
        body: JSON.stringify(orderPayload),
      });

      const orderJson: any = await orderResp.json().catch(() => ({}));
      const orderObj = orderJson?.id ? orderJson : orderJson?.data;

      if (orderObj && (orderResp.ok || orderResp.status === 402)) {
        const orderPayment = Array.isArray(orderObj.transactions?.payments)
          ? orderObj.transactions.payments[0]
          : undefined;
        paymentId = String(orderPayment?.id || orderObj.id || '');
        statusDetail = String(orderPayment?.status_detail || orderObj.status_detail || '');
        status = normalizeOrderStatusToPaymentStatus(
          orderPayment?.status || orderObj.status,
          statusDetail
        );
        paidAt = orderObj.last_updated_date || orderObj.created_date || paidAt;
      } else {
        const orderErrMsg =
          orderJson?.errors?.[0]?.details?.[0] ||
          orderJson?.errors?.[0]?.message ||
          orderJson?.message ||
          'Mercado Pago rechazó las credenciales ("Unauthorized use of live credentials"). Verificá que MP_ACCESS_TOKEN y VITE_MP_PUBLIC_KEY pertenezcan a la misma aplicación en Mercado Pago Developers.';
        throw new MercadoPagoHttpError(
          orderErrMsg,
          orderResp.status >= 400 && orderResp.status < 500 ? orderResp.status : 502
        );
      }
    } else {
      const friendlyMpMessage = /unauthorized use of live credentials/i.test(String(rawMpMessage))
        ? 'Mercado Pago rechazó las credenciales ("Unauthorized use of live credentials"): verificá que MP_ACCESS_TOKEN y VITE_MP_PUBLIC_KEY pertenezcan a la misma aplicación y modo (Prueba o Producción) en Mercado Pago Developers.'
        : rawMpMessage;
      throw new MercadoPagoHttpError(
        friendlyMpMessage,
        mpResponse.status >= 400 && mpResponse.status < 500 ? mpResponse.status : 502
      );
    }
  }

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

  const isOrderEvent = dataId.startsWith('ORD') || eventType.includes('order');
  if (!dataId || (eventType && eventType !== 'payment' && !isOrderEvent)) {
    return { received: true, processed: false };
  }

  const accessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
  if (!accessToken || !/^[0-9a-zA-Z_-]{1,64}$/.test(dataId)) {
    return { received: true, processed: false };
  }

  const lookupUrl = isOrderEvent
    ? `https://api.mercadopago.com/v1/orders/${encodeURIComponent(dataId)}`
    : `https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`;

  const resp = await fetchImpl(lookupUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!resp.ok) {
    return { received: true, processed: false, paymentId: dataId };
  }

  const rawBody: any = await resp.json().catch(() => null);
  const orderPayment = isOrderEvent && Array.isArray(rawBody?.transactions?.payments)
    ? rawBody.transactions.payments[0]
    : null;

  const reservationId = rawBody?.external_reference ? String(rawBody.external_reference) : '';
  const statusDetail = isOrderEvent
    ? String(orderPayment?.status_detail || rawBody?.status_detail || '')
    : String(rawBody?.status_detail || '');
  const status = isOrderEvent
    ? normalizeOrderStatusToPaymentStatus(orderPayment?.status || rawBody?.status, statusDetail)
    : rawBody?.status
    ? String(rawBody.status)
    : '';
  const transactionAmount = isOrderEvent
    ? Number(rawBody?.total_paid_amount || rawBody?.total_amount || orderPayment?.amount) || 0
    : Number(rawBody?.transaction_amount) || 0;
  const resolvedPaymentId = isOrderEvent
    ? String(orderPayment?.id || rawBody?.id || dataId)
    : String(rawBody?.id || dataId);
  const resolvedPaidAt = isOrderEvent
    ? rawBody?.last_updated_date || rawBody?.created_date || undefined
    : rawBody?.date_approved || undefined;

  if (reservationId && SAFE_ID_REGEX.test(reservationId)) {
    const verificationToken = signVerificationToken({
      paymentId: resolvedPaymentId,
      reservationId,
      status,
      transactionAmount,
    });
    recordVerifiedPayment({
      paymentId: resolvedPaymentId,
      reservationId,
      eventId: rawBody?.metadata?.event_id ? String(rawBody.metadata.event_id) : undefined,
      status,
      statusDetail,
      transactionAmount,
      paidAt: resolvedPaidAt,
      verificationToken,
      updatedAt: new Date().toISOString(),
    });
  }

  return {
    received: true,
    processed: Boolean(reservationId),
    paymentId: resolvedPaymentId,
    reservationId: reservationId || undefined,
    status: status || undefined,
  };
}

export async function createMercadoPagoPreferenceOnServer(
  input: CreateMercadoPagoPreferenceInput,
  fetchImpl: typeof fetch = fetch
): Promise<CreateMercadoPagoPreferenceResult> {
  const accessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
  if (!accessToken) {
    throw new MercadoPagoHttpError(
      'MP_ACCESS_TOKEN no está configurado en el servidor. Agregalo en Settings > Secrets para cobrar con Mercado Pago.',
      503
    );
  }

  const publicKey = (process.env.VITE_MP_PUBLIC_KEY || process.env.MP_PUBLIC_KEY || '').trim();
  assertConsistentMercadoPagoCredentials(accessToken, publicKey);

  const { reservationId, eventId, eventTitle, partySize, unitPriceARS, payerEmail, bearerToken, appUrl } =
    input;

  if (!SAFE_ID_REGEX.test(reservationId)) {
    throw new MercadoPagoHttpError('Identificador de reserva inválido.', 400);
  }
  if (!SAFE_ID_REGEX.test(eventId)) {
    throw new MercadoPagoHttpError('Identificador de evento inválido.', 400);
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

  const normalizedAppUrl =
    appUrl && /^https:\/\/(?!localhost|127\.0\.0\.1)/i.test(appUrl)
      ? appUrl.replace(/\/+$/, '')
      : '';
  const cacheKey = `${reservationId}:${transactionAmount}:${normalizedAppUrl}`;
  const cached = preferencesByCacheKey.get(cacheKey);
  if (cached) {
    return cached;
  }

  const resolvedEmail = (payerEmail || '').trim();
  const isPlaceholderDemoEmail = !resolvedEmail || resolvedEmail.toLowerCase().endsWith('@degira.com.ar');
  const resolvedTitle = (authoritativeEvent?.title || eventTitle || 'Show en Vivo').slice(0, 120);

  const prefPayload: Record<string, any> = {
    items: [
      {
        id: eventId,
        title: `DeGira - ${resolvedTitle} (${partySize} ${partySize === 1 ? 'entrada' : 'entradas'})`,
        quantity: 1,
        currency_id: 'ARS',
        unit_price: transactionAmount,
      },
    ],
    ...(!isPlaceholderDemoEmail
      ? {
          payer: {
            email: resolvedEmail,
          },
        }
      : {}),
    external_reference: reservationId,
    metadata: {
      reservation_id: reservationId,
      event_id: eventId,
      party_size: partySize,
    },
    payment_methods: {
      excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }],
      installments: 6,
    },
  };

  if (normalizedAppUrl) {
    const encodedRes = encodeURIComponent(reservationId);
    prefPayload.back_urls = {
      success: `${normalizedAppUrl}/?mp_return=success&reservation_id=${encodedRes}`,
      pending: `${normalizedAppUrl}/?mp_return=pending&reservation_id=${encodedRes}`,
      failure: `${normalizedAppUrl}/?mp_return=failure&reservation_id=${encodedRes}`,
    };
    prefPayload.auto_return = 'approved';
    prefPayload.notification_url = `${normalizedAppUrl}/api/mercadopago/webhook`;
  }

  const prefResp = await fetchImpl('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(prefPayload),
  });

  const prefData: any = await prefResp.json().catch(() => ({}));
  if (!prefResp.ok || !prefData?.id) {
    const rawMsg =
      prefData?.message ||
      prefData?.cause?.[0]?.description ||
      'No se pudo generar la preferencia de pago en Mercado Pago.';
    throw new MercadoPagoHttpError(
      rawMsg,
      prefResp.status >= 400 && prefResp.status < 500 ? prefResp.status : 502
    );
  }

  const result: CreateMercadoPagoPreferenceResult = {
    ok: true,
    preferenceId: String(prefData.id),
    ...(isSafeMercadoPagoCheckoutUrl(prefData.init_point)
      ? { initPoint: String(prefData.init_point).trim() }
      : {}),
    ...(isSafeMercadoPagoCheckoutUrl(prefData.sandbox_init_point)
      ? { sandboxInitPoint: String(prefData.sandbox_init_point).trim() }
      : {}),
    transactionAmount,
    reservationId,
    isSandbox: accessToken.startsWith('TEST-'),
  };

  preferencesByCacheKey.set(cacheKey, result);
  return result;
}

export async function verifyMercadoPagoPaymentForReservationOnServer(
  params: {
    reservationId: string;
    paymentId?: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<
  | { found: false; reservationId: string }
  | {
      found: true;
      paymentId: string;
      reservationId: string;
      eventId?: string;
      status: string;
      statusDetail: string;
      transactionAmount: number;
      paidAt?: string;
      verificationToken?: string;
      updatedAt?: string;
      message: string;
    }
> {
  const reservationId = String(params.reservationId || '').trim();
  if (!SAFE_ID_REGEX.test(reservationId)) {
    throw new MercadoPagoHttpError('Identificador de reserva inválido.', 400);
  }

  const cached = verifiedPaymentsByReservationId.get(reservationId);
  if (cached && cached.status === 'approved') {
    return {
      found: true,
      ...cached,
      message: mapMercadoPagoStatusToSpanish(cached.status, cached.statusDetail),
    };
  }

  const accessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
  if (!accessToken) {
    return { found: false, reservationId };
  }

  const rawPaymentId = params.paymentId ? String(params.paymentId).trim() : '';
  let candidatePayment: any = null;

  if (rawPaymentId && /^[0-9a-zA-Z_-]{1,64}$/.test(rawPaymentId)) {
    const resp = await fetchImpl(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(rawPaymentId)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    if (resp.ok) {
      const p: any = await resp.json().catch(() => null);
      if (p && String(p.external_reference || '').trim() === reservationId) {
        candidatePayment = p;
      }
    }
  }

  if (!candidatePayment) {
    const searchUrl = `https://api.mercadopago.com/v1/payments/search?external_reference=${encodeURIComponent(
      reservationId
    )}&sort=date_created&criteria=desc&limit=5`;
    const searchResp = await fetchImpl(searchUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (searchResp.ok) {
      const searchJson: any = await searchResp.json().catch(() => null);
      const results = Array.isArray(searchJson?.results) ? searchJson.results : [];
      const matching = results.filter(
        (p: any) => String(p?.external_reference || '').trim() === reservationId
      );
      candidatePayment =
        matching.find((p: any) => String(p?.status || '').toLowerCase() === 'approved') ||
        matching[0] ||
        null;
    }
  }

  if (!candidatePayment || !candidatePayment.id) {
    if (cached) {
      return {
        found: true,
        ...cached,
        message: mapMercadoPagoStatusToSpanish(cached.status, cached.statusDetail),
      };
    }
    return { found: false, reservationId };
  }

  const resolvedPaymentId = String(candidatePayment.id);
  const status = String(candidatePayment.status || '').toLowerCase();
  const statusDetail = String(candidatePayment.status_detail || '');
  const transactionAmount = Number(candidatePayment.transaction_amount) || 0;
  const paidAt = candidatePayment.date_approved || undefined;
  const eventId = candidatePayment.metadata?.event_id
    ? String(candidatePayment.metadata.event_id)
    : undefined;

  if (status === 'approved') {
    const verificationToken = signVerificationToken({
      paymentId: resolvedPaymentId,
      reservationId,
      status,
      transactionAmount,
    });
    const record: VerifiedMercadoPagoPaymentRecord = {
      paymentId: resolvedPaymentId,
      reservationId,
      eventId,
      status,
      statusDetail,
      transactionAmount,
      paidAt,
      verificationToken,
      updatedAt: new Date().toISOString(),
    };
    recordVerifiedPayment(record);
    return {
      found: true,
      ...record,
      message: mapMercadoPagoStatusToSpanish(status, statusDetail),
    };
  }

  return {
    found: true,
    paymentId: resolvedPaymentId,
    reservationId,
    eventId,
    status,
    statusDetail,
    transactionAmount,
    paidAt,
    message: mapMercadoPagoStatusToSpanish(status, statusDetail),
  };
}

export interface RefundMercadoPagoPaymentInput {
  paymentId: string;
  reservationId?: string;
  amountARS?: number;
  reason?: string;
}

export interface RefundMercadoPagoPaymentResult {
  ok: boolean;
  refundId?: string;
  paymentId: string;
  amountARS?: number;
  status: string;
  message: string;
}

export async function refundMercadoPagoPaymentOnServer(
  input: RefundMercadoPagoPaymentInput,
  fetchImpl: typeof fetch = fetch
): Promise<RefundMercadoPagoPaymentResult> {
  const paymentId = String(input.paymentId || '').trim();
  if (!/^[0-9a-zA-Z_-]{1,64}$/.test(paymentId)) {
    throw new MercadoPagoHttpError('Identificador de pago Mercado Pago inválido.', 400);
  }

  const accessToken = (process.env.MP_ACCESS_TOKEN || '').trim();
  if (!accessToken) {
    throw new MercadoPagoHttpError(
      'MP_ACCESS_TOKEN no está configurado en el servidor para ejecutar devoluciones online.',
      503
    );
  }

  const amount =
    input.amountARS !== undefined && Number.isFinite(Number(input.amountARS)) && Number(input.amountARS) > 0
      ? Math.round(Number(input.amountARS))
      : undefined;

  const idempotencyKey = crypto
    .createHash('sha256')
    .update(`refund:${paymentId}:${input.reservationId || ''}:${amount ?? 'full'}`)
    .digest('hex')
    .slice(0, 48);

  const refundResp = await fetchImpl(
    `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}/refunds`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(amount ? { amount } : {}),
    }
  );

  const refundData: any = await refundResp.json().catch(() => ({}));
  if (!refundResp.ok) {
    const errMsg =
      refundData?.message ||
      refundData?.cause?.[0]?.description ||
      'No se pudo procesar el reembolso en Mercado Pago.';
    throw new MercadoPagoHttpError(
      errMsg,
      refundResp.status >= 400 && refundResp.status < 500 ? refundResp.status : 502
    );
  }

  return {
    ok: true,
    refundId: refundData?.id ? String(refundData.id) : undefined,
    paymentId,
    amountARS: Number(refundData?.amount) || amount,
    status: String(refundData?.status || 'approved'),
    message: amount
      ? `Reembolso de $${amount.toLocaleString('es-AR')} procesado en Mercado Pago.`
      : 'Reembolso total procesado en Mercado Pago.',
  };
}

