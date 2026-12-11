import test from 'node:test';
import assert from 'node:assert/strict';
import type { EventProposal } from '../types/index.ts';
import {
  applyPaymentConfirmationToEvent,
  restoreCapacityOnReservationRelease,
  computeTransactionalCapacityPatch,
} from './capacityLogic.ts';

function makeEvent(overrides: Partial<EventProposal> = {}): EventProposal {
  return {
    id: 'ev-cap-1',
    venueId: 'venue-1',
    venueName: 'Bar Test 1',
    venueAddress: 'Honduras 4800',
    venueNeighborhood: 'Palermo Soho',
    venuePhoto: '',
    title: 'Show Test',
    date: '2026-11-28',
    startTime: '21:00',
    endTime: '23:30',
    totalCapacity: 80,
    remainingCapacity: 80,
    baseCachetARS: 70000,
    ticketPriceARS: 8000,
    targetGenres: ['Jazz'],
    slots: [],
    rider: {
      stageSize: '6x4m',
      soundSystem: 'PA',
      micCount: 4,
      backline: [],
      lighting: 'LED',
    },
    status: 'publicada',
    eventCode: 'DG-TEST-80',
    createdAt: '2026-11-01',
    ...overrides,
  };
}

test('applyPaymentConfirmationToEvent decrements remainingCapacity when confirming comprobante_subido', () => {
  const ev = makeEvent({ totalCapacity: 80, remainingCapacity: 80 });
  const updated = applyPaymentConfirmationToEvent(ev, 4, 'comprobante_subido');
  assert.equal(updated.remainingCapacity, 76);
  assert.equal(updated.status, 'publicada');
});

test('applyPaymentConfirmationToEvent accurately deducts 6 from 76 -> 70 and 6 from 78 -> 72', () => {
  const from76 = applyPaymentConfirmationToEvent(
    makeEvent({ totalCapacity: 80, remainingCapacity: 76 }),
    6,
    'pendiente_pago'
  );
  assert.equal(from76.remainingCapacity, 70);

  const step1 = applyPaymentConfirmationToEvent(
    makeEvent({ totalCapacity: 80, remainingCapacity: 80 }),
    2,
    'pendiente_pago'
  );
  assert.equal(step1.remainingCapacity, 78);
  const step2 = applyPaymentConfirmationToEvent(step1, 6, 'pendiente_pago');
  assert.equal(step2.remainingCapacity, 72);
});

test('applyPaymentConfirmationToEvent flips event status to agotada when remainingCapacity hits 0', () => {
  const ev = makeEvent({ totalCapacity: 80, remainingCapacity: 3 });
  const updated = applyPaymentConfirmationToEvent(ev, 5, 'comprobante_subido');
  assert.equal(updated.remainingCapacity, 0);
  assert.equal(updated.status, 'agotada');
});

test('applyPaymentConfirmationToEvent is idempotent if reservation is already confirmada', () => {
  const ev = makeEvent({ totalCapacity: 80, remainingCapacity: 76 });
  const updated = applyPaymentConfirmationToEvent(ev, 4, 'confirmada');
  assert.equal(updated.remainingCapacity, 76);
  assert.equal(updated.status, 'publicada');
});

test('restoreCapacityOnReservationRelease does NOT inflate capacity when unconfirmed reservation expires or is rejected', () => {
  const evAfterConfirmed = makeEvent({ totalCapacity: 80, remainingCapacity: 76 });
  const afterPendingExpired = restoreCapacityOnReservationRelease(evAfterConfirmed, 4, 'pendiente_pago');
  assert.equal(afterPendingExpired.remainingCapacity, 76);

  const afterReceiptRejected = restoreCapacityOnReservationRelease(evAfterConfirmed, 4, 'comprobante_subido');
  assert.equal(afterReceiptRejected.remainingCapacity, 76);
});

test('restoreCapacityOnReservationRelease restores seats and flips agotada back to publicada only when confirmed reservation releases', () => {
  const soldOut = makeEvent({ totalCapacity: 80, remainingCapacity: 0, status: 'agotada' });
  const restored = restoreCapacityOnReservationRelease(soldOut, 4, 'confirmada');
  assert.equal(restored.remainingCapacity, 4);
  assert.equal(restored.status, 'publicada');
});

test('computeTransactionalCapacityPatch applies seatDelta atomically against live cloudRemaining', () => {
  // Concurrent buyer already took 2 spots (76 -> 74); our -6 delta yields 68 rather than 70
  const concurrentBuy = computeTransactionalCapacityPatch({
    cloudRemaining: 74,
    localRemaining: 70,
    totalCapacity: 80,
    cloudStatus: 'publicada',
    localStatus: 'publicada',
    seatDelta: -6,
  });
  assert.equal(concurrentBuy.remainingCapacity, 68);
  assert.equal(concurrentBuy.status, 'publicada');

  // Another buyer cancelled +2 spots (74 -> 76) before our -6 purchase; yields 70 without clobbering release
  const concurrentRelease = computeTransactionalCapacityPatch({
    cloudRemaining: 76,
    localRemaining: 68,
    totalCapacity: 80,
    cloudStatus: 'publicada',
    localStatus: 'publicada',
    seatDelta: -6,
  });
  assert.equal(concurrentRelease.remainingCapacity, 70);

  // Waitlist-only update (no seatDelta) preserves live cloudRemaining
  const waitlistOnly = computeTransactionalCapacityPatch({
    cloudRemaining: 0,
    localRemaining: 2,
    totalCapacity: 80,
    cloudStatus: 'agotada',
    localStatus: 'publicada',
  });
  assert.equal(waitlistOnly.remainingCapacity, 0);
  assert.equal(waitlistOnly.status, 'agotada');
});
