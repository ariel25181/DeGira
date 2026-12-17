/**
 * DeGira - Servicio de Envío y Simulación de Notificaciones por Email
 * Maneja el despacho de correos automáticos para:
 * 1. Envío de entrada con Pase QR al Espectador tras confirmación del bar.
 * 2. Aviso al Bar de nuevo comprobante de pago subido para revisar.
 * 3. Aviso a los Músicos acordados cuando la fecha pasa a estado 'publicada'.
 * 4. Invitación a calificar (Rating 360°) una vez finalizado el show.
 */

import type { UserRole } from '../types/index.ts';
import { ADMIN_SETTLEMENT_RECIPIENTS, PLATFORM_COMMISSION_PERCENT } from '../config/platformConfig.ts';

export type EmailDeliveryStatus =
  | 'pending'
  | 'sent'
  | 'local_only'
  | 'skipped_demo'
  | 'auth_required'
  | 'failed';

export interface SentEmailRecord {
  id: string;
  to: string;
  targetRole?: UserRole;
  targetEntityId?: string;
  senderRole?: UserRole;
  senderEntityId?: string;
  fromEmail?: string;
  subject: string;
  bodyText: string;
  qrCodeUrl?: string;
  type:
    | 'qr_ticket'
    | 'payment_alert_bar'
    | 'event_published_musician'
    | 'review_reminder'
    | 'proposal_to_bar'
    | 'negotiation_update_musician'
    | 'reservation_created'
    | 'reservation_expired'
    | 'event_cancelled_notice'
    | 'negotiation_annulled_publish'
    | 'admin_urgency'
    | 'post_show_confirmation';
  sentAt: string;
  deliveryStatus?: EmailDeliveryStatus;
  deliveryProvider?: 'smtp' | 'resend' | 'none';
  deliveryMessageId?: string;
  deliveryError?: string;
}

export const EMAILS_UPDATED_EVENT = 'degira:emails-updated';

const STORAGE_KEY = 'degira:sent_emails:v1';
let memoryEmails: SentEmailRecord[] = [];
let authTokenProvider: (() => Promise<string | null>) | null = null;

export function registerEmailAuthTokenProvider(
  provider: (() => Promise<string | null>) | null
): void {
  authTokenProvider = provider;
}

function persistEmails(updated: SentEmailRecord[]): void {
  memoryEmails = updated;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    }
  } catch {
    // Ignorar si storage está restringido
  }
  try {
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent(EMAILS_UPDATED_EVENT));
    }
  } catch {
    // Ignorar fuera del navegador
  }
}

function updateEmailDelivery(
  emailId: string,
  patch: Pick<
    SentEmailRecord,
    'deliveryStatus' | 'deliveryProvider' | 'deliveryMessageId' | 'deliveryError'
  >
): SentEmailRecord | null {
  const existing = getSentEmails();
  let updatedRecord: SentEmailRecord | null = null;
  const next = existing.map((item) => {
    if (item.id !== emailId) return item;
    updatedRecord = { ...item, ...patch };
    return updatedRecord;
  });
  if (updatedRecord) {
    persistEmails(next);
  }
  return updatedRecord;
}

function canAutoDispatchInBrowser(): boolean {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  const protocol = window.location?.protocol;
  if (protocol !== 'http:' && protocol !== 'https:') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) {
    return false;
  }
  return true;
}

export async function dispatchEmailToServer(
  record: SentEmailRecord
): Promise<SentEmailRecord | null> {
  if (!canAutoDispatchInBrowser()) {
    return null;
  }

  let token: string | null = null;
  if (authTokenProvider) {
    try {
      token = await authTokenProvider();
    } catch {
      token = null;
    }
  }

  try {
    const response = await fetch('/api/email/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'degira-email',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        to: record.to,
        subject: record.subject,
        bodyText: record.bodyText,
        type: record.type,
        replyTo: record.fromEmail,
        qrCodeUrl: record.qrCodeUrl,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      delivered?: boolean;
      skipped?: boolean;
      provider?: 'smtp' | 'resend' | 'none';
      mode?: 'live' | 'local_only';
      messageId?: string;
      reason?: string;
      error?: string;
    };

    if (response.status === 401) {
      return updateEmailDelivery(record.id, {
        deliveryStatus: 'auth_required',
        deliveryError:
          data.error || 'Conectá tu cuenta Google (Conectar Nube) para enviar correos reales.',
      });
    }

    if (!response.ok) {
      return updateEmailDelivery(record.id, {
        deliveryStatus: 'failed',
        deliveryProvider: data.provider,
        deliveryError: data.error || `Error del servidor (${response.status}).`,
      });
    }

    if (data.delivered) {
      return updateEmailDelivery(record.id, {
        deliveryStatus: 'sent',
        deliveryProvider: data.provider,
        deliveryMessageId: data.messageId,
        deliveryError: undefined,
      });
    }

    if (data.skipped) {
      return updateEmailDelivery(record.id, {
        deliveryStatus: 'skipped_demo',
        deliveryProvider: data.provider,
        deliveryError: data.reason,
      });
    }

    return updateEmailDelivery(record.id, {
      deliveryStatus: 'local_only',
      deliveryProvider: data.provider || 'none',
      deliveryError: data.reason,
    });
  } catch {
    return updateEmailDelivery(record.id, {
      deliveryStatus: 'local_only',
      deliveryProvider: 'none',
      deliveryError: 'Sin conexión con el servidor de correo (guardado solo localmente).',
    });
  }
}

export async function retrySendEmail(emailId: string): Promise<SentEmailRecord | null> {
  const target = getSentEmails().find((e) => e.id === emailId);
  if (!target) return null;
  updateEmailDelivery(emailId, { deliveryStatus: 'pending', deliveryError: undefined });
  return dispatchEmailToServer(target);
}

export function getSentEmails(): SentEmailRecord[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    }
    return memoryEmails;
  } catch {
    return memoryEmails;
  }
}

export function saveEmailRecord(record: Omit<SentEmailRecord, 'id' | 'sentAt'>): SentEmailRecord {
  const shouldDispatch = canAutoDispatchInBrowser();
  const newEmail: SentEmailRecord = {
    ...record,
    id: `email-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    sentAt: new Date().toISOString(),
    deliveryStatus: shouldDispatch ? 'pending' : 'local_only',
  };

  const existing = getSentEmails();
  const updated = [newEmail, ...existing].slice(0, 50);
  persistEmails(updated);

  if (shouldDispatch) {
    void dispatchEmailToServer(newEmail);
  }

  return newEmail;
}

/**
 * 1. Envía el email con el Pase QR al usuario público
 */
export function sendQrTicketEmail(params: {
  toEmail: string;
  userName: string;
  eventTitle: string;
  venueName: string;
  venueAddress: string;
  eventDate: string;
  eventTime: string;
  partySize: number;
  qrTicketCode: string;
  isFree?: boolean;
  targetEntityId?: string;
  senderEntityId?: string;
  fromEmail?: string;
}) {
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(
    params.qrTicketCode
  )}`;

  const confirmationLine = params.isFree
    ? `Tu entrada gratuita ($ 0) para ${params.eventTitle} fue confirmada al instante por ${params.venueName}.`
    : `Tu pago para ${params.eventTitle} fue confirmado por ${params.venueName}.`;

  return saveEmailRecord({
    to: params.toEmail,
    targetRole: 'espectador',
    targetEntityId: params.targetEntityId,
    senderRole: 'bar',
    senderEntityId: params.senderEntityId,
    fromEmail: params.fromEmail,
    subject: `🎟️ Tu entrada y Pase QR para ${params.eventTitle} en ${params.venueName}`,
    bodyText: `¡Hola ${params.userName}!

${confirmationLine}

Detalles de tu reserva:
- Fecha: ${params.eventDate} a las ${params.eventTime}
- Lugar: ${params.venueName} (${params.venueAddress})
- Personas: ${params.partySize}
- Código de Acceso: ${params.qrTicketCode}

Presentá el código QR adjunto en la puerta del espacio para ingresar.
¡Que disfrutes del show!

Equipo DeGira`,
    qrCodeUrl: qrImageUrl,
    type: 'qr_ticket',
  });
}

/**
 * 2. Avisa al bar que un espectador subió comprobante para su evento
 */
export function sendPaymentUploadedAlertToBar(params: {
  barEmail: string;
  venueName: string;
  eventTitle: string;
  eventCode: string;
  userName: string;
  amountARS: number;
  targetEntityId?: string;
  senderEntityId?: string;
  fromEmail?: string;
}) {
  return saveEmailRecord({
    to: params.barEmail,
    targetRole: 'bar',
    targetEntityId: params.targetEntityId,
    senderRole: 'espectador',
    senderEntityId: params.senderEntityId,
    fromEmail: params.fromEmail,
    subject: `🔔 Nuevo comprobante de pago recibido para ${params.eventTitle} (${params.eventCode})`,
    bodyText: `Hola ${params.venueName},

${params.userName} subió un comprobante de transferencia por $${params.amountARS.toLocaleString('es-AR')} con código de evento ${params.eventCode}.

Ingresá a DeGira en la sección "Reservas & Solicitudes" para verificar el comprobante y confirmar la reserva.

Equipo DeGira`,
    type: 'payment_alert_bar',
  });
}

/**
 * 3. Avisa a los músicos cuando el bar publica el evento
 */
export function sendEventPublishedToMusician(params: {
  musicianEmail: string;
  musicianName: string;
  eventTitle: string;
  venueName: string;
  eventDate: string;
  slotTime: string;
  agreedCachetARS: number;
  agreedCachetType?: 'fijo' | 'a_la_gorra';
  targetEntityId?: string;
  senderEntityId?: string;
  fromEmail?: string;
}) {
  const cachetLabel =
    params.agreedCachetType === 'a_la_gorra'
      ? 'A la gorra'
      : `$${params.agreedCachetARS.toLocaleString('es-AR')}`;

  return saveEmailRecord({
    to: params.musicianEmail,
    targetRole: 'musico',
    targetEntityId: params.targetEntityId,
    senderRole: 'bar',
    senderEntityId: params.senderEntityId,
    fromEmail: params.fromEmail,
    subject: `🎉 ¡Fecha publicada en Cartelera! ${params.eventTitle} en ${params.venueName}`,
    bodyText: `¡Hola ${params.musicianName}!

${params.venueName} acaba de publicar el evento en la cartelera de DeGira para el público general.

Detalles acordados:
- Fecha: ${params.eventDate}
- Tu horario: ${params.slotTime}
- Caché acordado: ${cachetLabel}

El público ya puede reservar sus entradas. ¡Muchos éxitos en la fecha!

Equipo DeGira`,
    type: 'event_published_musician',
  });
}

/**
 * 4. Envía invitación para calificar post-evento
 */
export function sendReviewReminderEmail(params: {
  toEmail: string;
  userName: string;
  eventTitle: string;
  role: 'espectador' | 'musico' | 'bar';
  targetEntityId?: string;
}) {
  const roleText =
    params.role === 'espectador'
      ? 'Contanos qué te pareció el recital, el anfitrión y los artistas.'
      : params.role === 'musico'
      ? 'Calificá la atención, sonido y coordinación técnica del anfitrión.'
      : 'Calificá el profesionalismo y puntualidad de los músicos.';

  return saveEmailRecord({
    to: params.toEmail,
    targetRole: params.role,
    targetEntityId: params.targetEntityId,
    subject: `⭐ ¿Cómo estuvo ${params.eventTitle}? Dejanos tu calificación`,
    bodyText: `¡Hola ${params.userName}!

El evento ${params.eventTitle} acaba de finalizar.
Tu opinión ayuda a construir una comunidad de música en vivo transparente y confiable.

${roleText}

Abrí DeGira para calificar con estrellas y etiquetas.

Equipo DeGira`,
    type: 'review_reminder',
  });
}

/**
 * 5. Notificación al Bar de nueva postulación / propuesta de músico
 */
export function sendProposalReceivedEmailToBar(params: {
  barEmail: string;
  venueName: string;
  musicianName: string;
  eventTitle: string;
  slotTime: string;
  cachetARS: number;
  cachetType?: 'fijo' | 'a_la_gorra';
  targetEntityId?: string;
  senderEntityId?: string;
  fromEmail?: string;
}) {
  const cachetLabel =
    params.cachetType === 'a_la_gorra'
      ? 'A la gorra'
      : `$${params.cachetARS.toLocaleString('es-AR')}`;

  return saveEmailRecord({
    to: params.barEmail,
    targetRole: 'bar',
    targetEntityId: params.targetEntityId,
    senderRole: 'musico',
    senderEntityId: params.senderEntityId,
    fromEmail: params.fromEmail,
    subject: `🎸 Nueva propuesta musical de ${params.musicianName} para ${params.eventTitle}`,
    bodyText: `Hola ${params.venueName},

${params.musicianName} se postuló para tocar en tu evento "${params.eventTitle}".

Detalles:
- Horario solicitado: ${params.slotTime}
- Caché propuesto: ${cachetLabel}

Entrá al Panel del Anfitrión en "Mis Eventos" para aceptar, enviar contraoferta o rechazar.

Equipo DeGira`,
    type: 'proposal_to_bar',
  });
}

/**
 * 6. Notificación sobre contraoferta o resolución entre Bar y Músico
 */
export function sendNegotiationUpdateEmailToMusician(params: {
  musicianEmail: string;
  musicianName: string;
  venueName: string;
  eventTitle: string;
  action: 'counter' | 'accept' | 'reject';
  newCachetARS?: number;
  cachetType?: 'fijo' | 'a_la_gorra';
  note?: string;
  toEmail?: string;
  targetRole?: UserRole;
  targetEntityId?: string;
  senderRole?: UserRole;
  senderEntityId?: string;
  fromEmail?: string;
}) {
  const effectiveTargetRole: UserRole = params.targetRole || 'musico';
  const effectiveSenderRole: UserRole = params.senderRole || (effectiveTargetRole === 'bar' ? 'musico' : 'bar');
  const actorLabel = effectiveSenderRole === 'bar' ? params.venueName : params.musicianName;
  const recipientName = effectiveTargetRole === 'bar' ? params.venueName : params.musicianName;

  const actionSubject =
    params.action === 'accept'
      ? `🎉 ¡Propuesta Aceptada por ${actorLabel}!`
      : params.action === 'counter'
      ? `💬 Contraoferta de Caché de ${actorLabel}`
      : `Actualización sobre la propuesta en ${params.venueName}`;

  const counterLabel =
    params.cachetType === 'a_la_gorra'
      ? 'A la gorra'
      : `$${params.newCachetARS?.toLocaleString('es-AR')}`;

  const actionText =
    params.action === 'accept'
      ? `¡Felicitaciones! ${actorLabel} aceptó la propuesta para "${params.eventTitle}". La fecha quedó acordada.`
      : params.action === 'counter'
      ? `${actorLabel} envió una contraoferta de caché (${counterLabel}). Nota: "${params.note || 'Sin nota'}".`
      : `${actorLabel} rechazó la propuesta para "${params.eventTitle}". El horario volvió a quedar libre.`;

  return saveEmailRecord({
    to: params.toEmail || params.musicianEmail,
    targetRole: effectiveTargetRole,
    targetEntityId: params.targetEntityId,
    senderRole: effectiveSenderRole,
    senderEntityId: params.senderEntityId,
    fromEmail: params.fromEmail,
    subject: actionSubject,
    bodyText: `Hola ${recipientName},

${actionText}

Revisá los detalles en DeGira.

Equipo DeGira`,
    type: 'negotiation_update_musician',
  });
}

/**
 * 7. Envío de confirmación de reserva pendiente (tolerancia de 8 min)
 */
export function sendReservationCreatedEmail(params: {
  userEmail: string;
  userName: string;
  eventTitle: string;
  venueName: string;
  partySize: number;
  totalARS: number;
  eventCode: string;
  targetEntityId?: string;
}) {
  return saveEmailRecord({
    to: params.userEmail,
    targetRole: 'espectador',
    targetEntityId: params.targetEntityId,
    subject: `⏱️ Reserva iniciada para ${params.eventTitle} (Código: ${params.eventCode})`,
    bodyText: `¡Hola ${params.userName}!

Iniciaste tu reserva para "${params.eventTitle}" en ${params.venueName}.
- Personas: ${params.partySize}
- Monto total: $${params.totalARS.toLocaleString('es-AR')}
- Código de transferencia / referencia: ${params.eventCode}

⚠️ Tenés 8 minutos para transferir y subir el comprobante en "Mi Perfil & Reservas". Si se agota el tiempo, los lugares vuelven a estar disponibles automáticamente.

Equipo DeGira`,
    type: 'reservation_created',
  });
}

/**
 * 8. Notificación de reserva caída por tiempo
 */
export function sendReservationExpiredEmail(params: {
  userEmail: string;
  userName: string;
  eventTitle: string;
  venueName: string;
  partySize: number;
  targetEntityId?: string;
}) {
  return saveEmailRecord({
    to: params.userEmail,
    targetRole: 'espectador',
    targetEntityId: params.targetEntityId,
    subject: `⌛ Reserva expirada para ${params.eventTitle}`,
    bodyText: `Hola ${params.userName},

Se agotó el tiempo de tolerancia de 8 minutos para abonar tu reserva de ${params.partySize} lugares en ${params.venueName}.

Los lugares han sido devueltos a la cartelera pública. Si todavía deseás asistir, podés volver a reservar desde la Cartelera.

Equipo DeGira`,
    type: 'reservation_expired',
  });
}

/**
 * 9. Aviso por cancelación de evento a músicos o espectadores con entrada
 */
export function sendEventCancelledEmail(params: {
  toEmail: string;
  recipientName: string;
  targetRole: 'musico' | 'espectador';
  eventTitle: string;
  venueName: string;
  eventDate: string;
  reason?: string;
  hadPaidTicket?: boolean;
  targetEntityId?: string;
  senderEntityId?: string;
  fromEmail?: string;
}) {
  const roleBody =
    params.targetRole === 'musico'
      ? `Tu horario y compromiso para "${params.eventTitle}" quedaron liberados automáticamente.`
      : params.hadPaidTicket
      ? `Tu reserva/entrada para "${params.eventTitle}" fue cancelada por el anfitrión. Contactate con el local o administración para gestionar la devolución.`
      : `Tu reserva gratuita para "${params.eventTitle}" fue cancelada por el anfitrión.`;

  return saveEmailRecord({
    to: params.toEmail,
    targetRole: params.targetRole,
    targetEntityId: params.targetEntityId,
    senderRole: 'bar',
    senderEntityId: params.senderEntityId,
    fromEmail: params.fromEmail,
    subject: `🚫 Evento cancelado: ${params.eventTitle} en ${params.venueName}`,
    bodyText: `Hola ${params.recipientName},

${params.venueName} canceló el evento "${params.eventTitle}" previsto para el ${params.eventDate}.${
      params.reason?.trim() ? `\nMotivo informado: ${params.reason.trim()}` : ''
    }

${roleBody}

Equipo DeGira`,
    type: 'event_cancelled_notice',
  });
}

/**
 * 10. Urgencia al administrador (ariel.najlis@gmail.com)
 */
export function sendAdminUrgencyEmail(params: {
  senderRole: 'bar' | 'musico';
  senderName: string;
  senderEmail?: string;
  senderEntityId?: string;
  eventTitle: string;
  venueName: string;
  eventDate: string;
  reason: string;
}) {
  return saveEmailRecord({
    to: 'ariel.najlis@gmail.com',
    senderRole: params.senderRole,
    senderEntityId: params.senderEntityId,
    fromEmail: params.senderEmail,
    subject: `🚨 Urgencia de ${params.senderRole === 'bar' ? 'Anfitrión' : 'Músico'} (${params.senderName}) — ${params.eventTitle}`,
    bodyText: `Solicitud urgente de cancelación / asistencia para el administrador de DeGira:

- Perfil solicitante: ${params.senderRole === 'bar' ? 'Anfitrión' : 'Músico'} — ${params.senderName}${
      params.senderEmail ? ` (${params.senderEmail})` : ''
    }
- Evento: ${params.eventTitle}
- Local: ${params.venueName}
- Fecha del evento: ${params.eventDate}
- Detalle de la urgencia: ${params.reason}

Enviado desde DeGira.`,
    type: 'admin_urgency',
  });
}

/**
 * 11. Avisa al músico que su negociación no acordada quedó anulada al publicarse el evento en cartelera
 */
export function sendNegotiationAnnulledOnPublishToMusician(params: {
  musicianEmail: string;
  musicianName: string;
  venueName: string;
  eventTitle: string;
  eventDate: string;
  slotTime: string;
  proposedCachetARS: number;
  cachetType?: 'fijo' | 'a_la_gorra';
  targetEntityId?: string;
  senderEntityId?: string;
  fromEmail?: string;
}) {
  const cachetLabel =
    params.cachetType === 'a_la_gorra'
      ? 'A la gorra'
      : `$${params.proposedCachetARS.toLocaleString('es-AR')}`;

  return saveEmailRecord({
    to: params.musicianEmail,
    targetRole: 'musico',
    targetEntityId: params.targetEntityId,
    senderRole: 'bar',
    senderEntityId: params.senderEntityId,
    fromEmail: params.fromEmail,
    subject: `🚫 Negociación anulada por publicación en Cartelera: ${params.eventTitle} (${params.venueName})`,
    bodyText: `Hola ${params.musicianName},

${params.venueName} publicó el evento "${params.eventTitle}" (${params.eventDate}) en la Cartelera de DeGira.

Como la negociación para el horario ${params.slotTime} (${cachetLabel}) todavía no había sido acordada, quedó anulada automáticamente y ese horario fue liberado del proceso de negociación.

Podés explorar otras convocatorias abiertas en DeGira.

Equipo DeGira`,
    type: 'negotiation_annulled_publish',
  });
}

/**
 * 12. Avisa al bar que las negociaciones no acordadas quedaron anuladas al publicarse el evento en cartelera
 */
export function sendNegotiationAnnulledOnPublishToBar(params: {
  barEmail: string;
  venueName: string;
  eventTitle: string;
  eventDate: string;
  annulledNegotiations: Array<{
    musicianName: string;
    slotTime: string;
    cachetLabel: string;
  }>;
  targetEntityId?: string;
}) {
  const summaryLines = params.annulledNegotiations
    .map((item) => `- ${item.musicianName} • Horario ${item.slotTime} (${item.cachetLabel})`)
    .join('\n');

  return saveEmailRecord({
    to: params.barEmail,
    targetRole: 'bar',
    targetEntityId: params.targetEntityId,
    senderRole: 'bar',
    senderEntityId: params.targetEntityId,
    subject: `📋 Negociaciones no acordadas anuladas al publicar "${params.eventTitle}"`,
    bodyText: `Hola ${params.venueName},

Tu evento "${params.eventTitle}" (${params.eventDate}) pasó a estado Publicado en Cartelera.

Las siguientes negociaciones con músicos que no habían llegado a un acuerdo quedaron anuladas automáticamente y ya notificamos por correo a cada músico involucrado:

${summaryLines}

Equipo DeGira`,
    type: 'negotiation_annulled_publish',
  });
}

/**
 * 13. Confirmación post-show del bar (+1 h): notifica por correo a músicos participantes y a Ariel + Matías
 */
export function sendPostShowConfirmationEmails(params: {
  eventTitle: string;
  eventDate: string;
  venueName: string;
  venueId: string;
  barCuit?: string;
  outcome: 'completed_ok' | 'had_issues';
  description: string;
  grossCollectedARS: number;
  refundsARS: number;
  commissionARS: number;
  musicianPayoutARS: number;
  barPayoutARS: number;
  musicians: Array<{ id: string; name: string; email: string }>;
}) {
  const outcomeLabel =
    params.outcome === 'completed_ok'
      ? 'Finalizó correctamente'
      : 'Finalizó con observaciones / incidencias';

  const grossCollectedARS = Number(params.grossCollectedARS || 0);
  const refundsARS = Number(params.refundsARS || 0);
  const commissionARS = Number(params.commissionARS || 0);
  const musicianPayoutARS = Number(params.musicianPayoutARS || 0);
  const barPayoutARS = Number(params.barPayoutARS || 0);

  const musicianRecords = params.musicians.map((m) =>
    saveEmailRecord({
      to: m.email,
      targetRole: 'musico',
      targetEntityId: m.id,
      senderRole: 'bar',
      senderEntityId: params.venueId,
      subject: `✅ Show confirmado por ${params.venueName}: "${params.eventTitle}" (Liquidación habilitada)`,
      bodyText: `Hola ${m.name},

${params.venueName} confirmó la realización de "${params.eventTitle}" (${params.eventDate}) una hora después de finalizado el show.

- Estado informado por el anfitrión: ${outcomeLabel}
- Descripción / detalle del anfitrión: "${params.description}"
- Monto estimado a liquidar al músico: $${musicianPayoutARS.toLocaleString('es-AR')}

La liquidación por cuenta y orden ya quedó habilitada para transferencia desde DeGira.

Equipo DeGira`,
      type: 'post_show_confirmation',
    })
  );

  const adminBody = `Confirmación post-show enviada por el anfitrión ${params.venueName}${
    params.barCuit ? ` (CUIT ${params.barCuit})` : ''
  }:

- Evento: ${params.eventTitle} (${params.eventDate})
- Resultado informado: ${outcomeLabel}
- Descripción obligatoria del anfitrión: "${params.description}"

Resumen de Custodia y Liquidación (Cuenta y Orden):
- Recaudación bruta MP en custodia: $${grossCollectedARS.toLocaleString('es-AR')}
- Devoluciones aplicadas: -$${refundsARS.toLocaleString('es-AR')}
- Comisión DeGira (${PLATFORM_COMMISSION_PERCENT}%): $${commissionARS.toLocaleString('es-AR')}
- A transferir a músico(s): $${musicianPayoutARS.toLocaleString('es-AR')}
- A transferir al anfitrión vendedor: $${barPayoutARS.toLocaleString('es-AR')}

Músicos participantes: ${params.musicians.map((m) => m.name).join(', ') || 'Sin banda asignada'}`;

  const adminEmails = [ADMIN_SETTLEMENT_RECIPIENTS.ariel, ADMIN_SETTLEMENT_RECIPIENTS.matias].filter(
    (email, idx, arr) => Boolean(email) && arr.indexOf(email) === idx
  );

  const adminRecords = adminEmails.map((adminEmail) =>
    saveEmailRecord({
      to: adminEmail,
      senderRole: 'bar',
      senderEntityId: params.venueId,
      subject: `💼 Liquidación habilitada: ${params.eventTitle} (${params.venueName})`,
      bodyText: adminBody,
      type: 'post_show_confirmation',
    })
  );

  return { musicianRecords, adminRecords };
}




