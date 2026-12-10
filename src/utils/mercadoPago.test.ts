import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canPayReservationWithMercadoPago,
  mapMercadoPagoStatusToSpanish,
} from './mercadoPago.ts';

test('canPayReservationWithMercadoPago allows only active pending paid reservations', () => {
  const now = 1_700_000_000_000;
  assert.equal(
    canPayReservationWithMercadoPago(
      { status: 'pendiente_pago', totalARS: 16000, expiresAt: now + 60_000 },
      now
    ),
    true
  );
  assert.equal(
    canPayReservationWithMercadoPago(
      { status: 'pendiente_pago', totalARS: 0, expiresAt: now + 60_000 },
      now
    ),
    false
  );
  assert.equal(
    canPayReservationWithMercadoPago(
      { status: 'confirmada', totalARS: 16000, expiresAt: now + 60_000 },
      now
    ),
    false
  );
  assert.equal(
    canPayReservationWithMercadoPago(
      { status: 'pendiente_pago', totalARS: 16000, expiresAt: now - 1 },
      now
    ),
    false
  );
});

test('mapMercadoPagoStatusToSpanish returns clear Spanish feedback for approved, pending, and rejections', () => {
  assert.match(mapMercadoPagoStatusToSpanish('approved'), /Pago aprobado con Mercado Pago/i);
  assert.match(mapMercadoPagoStatusToSpanish('in_process'), /siendo procesado/i);
  assert.match(
    mapMercadoPagoStatusToSpanish('rejected', 'cc_rejected_insufficient_amount'),
    /saldo o límite suficiente/i
  );
  assert.match(
    mapMercadoPagoStatusToSpanish('rejected', 'cc_rejected_bad_filled_security_code'),
    /código de seguridad/i
  );
  assert.match(mapMercadoPagoStatusToSpanish('rejected', 'unknown_detail'), /rechazó el pago/i);
});
