import type { PublicEventReservation } from '../types/index.ts';

export interface MercadoPagoConfigResponse {
  enabled: boolean;
  hasAccessToken: boolean;
  hasWebhookSecret: boolean;
  publicKey: string | null;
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
