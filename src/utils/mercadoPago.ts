import type { PublicEventReservation } from '../types/index.ts';

export interface MercadoPagoConfigResponse {
  enabled: boolean;
  hasAccessToken: boolean;
  hasWebhookSecret: boolean;
  publicKey: string | null;
  isSandbox?: boolean;
}

export interface MercadoPagoPreferenceResult {
  ok: boolean;
  preferenceId: string;
  initPoint?: string;
  sandboxInitPoint?: string;
  transactionAmount: number;
  reservationId: string;
  isSandbox?: boolean;
}

export interface MercadoPagoReturnParams {
  mpReturn: 'success' | 'pending' | 'failure' | null;
  reservationId: string | null;
  paymentId: string | null;
  status: string | null;
  preferenceId: string | null;
}

export interface MercadoPagoProcessResult {
  ok: boolean;
  paymentId: string;
  status: string;
  statusDetail: string;
  transactionAmount: number;
  paidAt?: string;
  reservationId: string;
  verificationToken?: string;
  message: string;
}

export interface MercadoPagoBrickSubmission {
  paymentType?: string;
  selectedPaymentMethod?: string;
  formData?: {
    token?: string;
    issuer_id?: string;
    payment_method_id?: string;
    payment_type_id?: string;
    transaction_amount?: number;
    installments?: number;
    payer?: {
      email?: string;
      identification?: {
        type?: string;
        number?: string;
      };
    };
  };
}

const SAFE_MP_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function isSafeMercadoPagoCheckoutUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'mercadopago.com' ||
      host.endsWith('.mercadopago.com') ||
      host === 'mercadopago.com.ar' ||
      host.endsWith('.mercadopago.com.ar') ||
      host === 'mercadolibre.com' ||
      host.endsWith('.mercadolibre.com') ||
      host === 'mercadolibre.com.ar' ||
      host.endsWith('.mercadolibre.com.ar')
    );
  } catch {
    return false;
  }
}

export function selectMercadoPagoWalletUrl(params: {
  initPoint?: string | null;
  sandboxInitPoint?: string | null;
  publicKey?: string | null;
  isSandbox?: boolean;
}): string | null {
  const preferSandbox =
    Boolean(params.isSandbox) ||
    (typeof params.publicKey === 'string' && params.publicKey.trim().startsWith('TEST-'));
  const ordered = preferSandbox
    ? [params.sandboxInitPoint, params.initPoint]
    : [params.initPoint, params.sandboxInitPoint];
  for (const candidate of ordered) {
    if (isSafeMercadoPagoCheckoutUrl(candidate)) {
      return candidate!.trim();
    }
  }
  return null;
}

export function isWalletPaymentSubmission(submission?: MercadoPagoBrickSubmission | null): boolean {
  if (!submission) return false;
  const pt = (submission.paymentType || '').trim().toLowerCase();
  const sel = (submission.selectedPaymentMethod || '').trim().toLowerCase();
  const pmId = (submission.formData?.payment_method_id || '').trim().toLowerCase();
  const pmType = (submission.formData?.payment_type_id || '').trim().toLowerCase();

  return (
    pt === 'wallet_purchase' ||
    pt === 'onboarding_credits' ||
    sel === 'wallet_purchase' ||
    sel === 'onboarding_credits' ||
    sel === 'mercadopago' ||
    pmId === 'account_money' ||
    pmType === 'account_money'
  );
}

export function parseMercadoPagoReturnParams(search: string): MercadoPagoReturnParams {
  const empty: MercadoPagoReturnParams = {
    mpReturn: null,
    reservationId: null,
    paymentId: null,
    status: null,
    preferenceId: null,
  };
  if (!search || typeof search !== 'string') return empty;

  try {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const rawReturn = (params.get('mp_return') || '').trim().toLowerCase();
    const rawResId = (params.get('reservation_id') || params.get('external_reference') || '').trim();
    const rawPaymentId = (params.get('payment_id') || params.get('collection_id') || '').trim();
    const rawStatus = (params.get('collection_status') || params.get('status') || '').trim().toLowerCase();
    const rawPrefId = (params.get('preference_id') || '').trim();

    const mpReturn: MercadoPagoReturnParams['mpReturn'] =
      rawReturn === 'success' || rawReturn === 'pending' || rawReturn === 'failure'
        ? rawReturn
        : rawStatus === 'approved'
        ? 'success'
        : rawStatus === 'pending' || rawStatus === 'in_process'
        ? 'pending'
        : rawStatus === 'rejected' || rawStatus === 'failure' || rawStatus === 'cancelled'
        ? 'failure'
        : null;

    const reservationId = rawResId && SAFE_MP_ID_REGEX.test(rawResId) ? rawResId : null;
    const paymentId =
      rawPaymentId && rawPaymentId !== 'null' && SAFE_MP_ID_REGEX.test(rawPaymentId)
        ? rawPaymentId
        : null;
    const preferenceId =
      rawPrefId && rawPrefId !== 'null' && SAFE_MP_ID_REGEX.test(rawPrefId) ? rawPrefId : null;

    return {
      mpReturn,
      reservationId,
      paymentId,
      status: rawStatus && rawStatus !== 'null' ? rawStatus : null,
      preferenceId,
    };
  } catch {
    return empty;
  }
}

export function canPayReservationWithMercadoPago(
  reservation: Pick<PublicEventReservation, 'status' | 'totalARS' | 'expiresAt'>,
  nowMs: number = Date.now()
): boolean {
  return (
    reservation.status === 'pendiente_pago' &&
    Number(reservation.totalARS) > 0 &&
    Number(reservation.expiresAt) > nowMs
  );
}

export function mapMercadoPagoStatusToSpanish(
  status?: string,
  statusDetail?: string
): string {
  const normalizedStatus = (status || '').toLowerCase();
  const normalizedDetail = (statusDetail || '').toLowerCase();

  if (normalizedStatus === 'approved') {
    return '¡Pago aprobado con Mercado Pago! Emitimos tu Pase QR al instante.';
  }
  if (normalizedStatus === 'in_process' || normalizedStatus === 'pending') {
    return 'Tu pago está siendo procesado por Mercado Pago. Podés verificar el estado en Mis Reservas.';
  }

  switch (normalizedDetail) {
    case 'cc_rejected_insufficient_amount':
      return 'La tarjeta no tiene saldo o límite suficiente. Probá con otro medio de pago.';
    case 'cc_rejected_bad_filled_card_number':
      return 'Revisá el número de tarjeta ingresado.';
    case 'cc_rejected_bad_filled_security_code':
      return 'El código de seguridad (CVV) es incorrecto.';
    case 'cc_rejected_bad_filled_date':
      return 'La fecha de vencimiento de la tarjeta es incorrecta.';
    case 'cc_rejected_bad_filled_other':
      return 'Revisá los datos ingresados de tu tarjeta.';
    case 'cc_rejected_call_for_authorize':
      return 'Tu banco requiere que autorices el pago antes de reintentar.';
    case 'cc_rejected_card_disabled':
      return 'La tarjeta no está habilitada para pagos online. Contactá a tu banco.';
    case 'cc_rejected_high_risk':
      return 'El pago fue rechazado por seguridad de Mercado Pago. Probá con otra tarjeta o cuenta MP.';
    case 'cc_rejected_max_attempts':
      return 'Superaste el límite de intentos con esta tarjeta. Probá con otro medio de pago.';
    default:
      return 'Mercado Pago rechazó el pago. Verificá los datos o probá con otro medio.';
  }
}

let mpSdkLoaderPromise: Promise<any> | null = null;

export function loadMercadoPagoSdkScript(): Promise<any> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Mercado Pago SDK solo está disponible en el navegador.'));
  }

  const w = window as any;
  if (w.MercadoPago) {
    return Promise.resolve(w.MercadoPago);
  }

  if (mpSdkLoaderPromise) {
    return mpSdkLoaderPromise;
  }

  mpSdkLoaderPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-degira-mp-sdk="true"]'
    );
    if (existing) {
      existing.addEventListener('load', () => {
        if ((window as any).MercadoPago) resolve((window as any).MercadoPago);
        else reject(new Error('No se pudo inicializar MercadoPago SDK.'));
      });
      existing.addEventListener('error', () => {
        mpSdkLoaderPromise = null;
        reject(new Error('Error cargando el script de Mercado Pago.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://sdk.mercadopago.com/js/v2';
    script.async = true;
    script.setAttribute('data-degira-mp-sdk', 'true');
    script.onload = () => {
      if ((window as any).MercadoPago) {
        resolve((window as any).MercadoPago);
      } else {
        mpSdkLoaderPromise = null;
        reject(new Error('El SDK de Mercado Pago no expuso window.MercadoPago.'));
      }
    };
    script.onerror = () => {
      mpSdkLoaderPromise = null;
      reject(new Error('No se pudo cargar Mercado Pago JS SDK desde sdk.mercadopago.com.'));
    };
    document.head.appendChild(script);
  });

  return mpSdkLoaderPromise;
}

export interface MercadoPagoRefundResponse {
  ok: boolean;
  refundId?: string;
  paymentId?: string;
  amountARS?: number;
  status?: string;
  message?: string;
  error?: string;
}

export async function requestMercadoPagoRefund(params: {
  paymentId: string;
  reservationId: string;
  amountARS: number;
  reason?: string;
}): Promise<MercadoPagoRefundResponse> {
  try {
    const res = await fetch('/api/mercadopago/refund', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        paymentId: params.paymentId,
        reservationId: params.reservationId,
        amountARS: params.amountARS,
        reason: params.reason,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as MercadoPagoRefundResponse;
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || 'No se pudo procesar el reembolso online en Mercado Pago.',
      };
    }
    return data;
  } catch {
    return {
      ok: false,
      error: 'Error de red al solicitar reembolso en Mercado Pago.',
    };
  }
}

