import type { EventProposal, PublicEventReservation } from '../types/index.ts';

/**
 * Pure capacity & status transition when a Bar confirms payment for a reservation.
 * Guarded for idempotency: if reservation is already 'confirmada', returns event unchanged.
 */
export function applyPaymentConfirmationToEvent(
  event: EventProposal,
  partySize: number,
  previousStatus: PublicEventReservation['status']
): EventProposal {
  if (previousStatus === 'confirmada' || partySize <= 0) {
    return event;
  }

  const newRemaining = Math.max(0, event.remainingCapacity - partySize);
  const nextStatus =
    newRemaining === 0 && event.status !== 'cancelada'
      ? ('agotada' as const)
      : event.status;

  return {
    ...event,
    remainingCapacity: newRemaining,
    status: nextStatus,
  };
}

/**
 * Pure capacity & status transition when a reservation is cancelled, rejected, or expires.
 * Only restores seats if they had actually been deducted previously (i.e. previousStatus === 'confirmada'),
 * preventing unconfirmed reservations from inflating remainingCapacity above actual free seats.
 */
export function restoreCapacityOnReservationRelease(
  event: EventProposal,
  partySize: number,
  previousStatus: PublicEventReservation['status']
): EventProposal {
  if (previousStatus !== 'confirmada' || partySize <= 0) {
    return event;
  }

  const restored = Math.min(event.totalCapacity, event.remainingCapacity + partySize);
  const nextStatus =
    event.status === 'agotada' && restored > 0
      ? ('publicada' as const)
      : event.status;

  return {
    ...event,
    remainingCapacity: restored,
    status: nextStatus,
  };
}

export interface TransactionalCapacityInput {
  cloudRemaining: number;
  localRemaining: number;
  totalCapacity: number;
  cloudStatus: EventProposal['status'];
  localStatus: EventProposal['status'];
  seatDelta?: number;
}

/**
 * Computes authoritative remainingCapacity and status inside a Firestore transaction.
 * When seatDelta is provided, applies it atomically to Firestore's live cloudRemaining so
 * concurrent ticket purchases and cancellations never overwrite each other.
 * When seatDelta is omitted/zero (e.g. waitlist-only updates), preserves cloudRemaining.
 */
export function computeTransactionalCapacityPatch(input: TransactionalCapacityInput): {
  remainingCapacity: number;
  status: EventProposal['status'];
} {
  const totalCap = Math.max(1, Number(input.totalCapacity) || 80);
  const cloudCurrent = Math.max(0, Math.min(totalCap, Number(input.cloudRemaining) || 0));

  const nextRemaining =
    typeof input.seatDelta === 'number' && input.seatDelta !== 0
      ? Math.max(0, Math.min(totalCap, cloudCurrent + input.seatDelta))
      : cloudCurrent;

  let nextStatus: EventProposal['status'] =
    input.cloudStatus === 'publicada' || input.cloudStatus === 'agotada'
      ? input.cloudStatus
      : input.localStatus;

  if (input.cloudStatus !== 'cancelada' && input.cloudStatus !== 'archivado') {
    if (nextRemaining === 0 && (nextStatus === 'publicada' || nextStatus === 'agotada')) {
      nextStatus = 'agotada';
    } else if (nextRemaining > 0 && nextStatus === 'agotada') {
      nextStatus = 'publicada';
    }
  }

  return {
    remainingCapacity: nextRemaining,
    status: nextStatus,
  };
}
