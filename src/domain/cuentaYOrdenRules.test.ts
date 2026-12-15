import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLATFORM_COMMISSION_PERCENT,
  POST_SHOW_CONFIRMATION_DELAY_MS,
  DEFAULT_CANCELLATION_POLICY,
} from '../config/platformConfig';
import {
  calculateAirbnbTicketRefund,
  canBarPublishEventToCartelera,
  canMusicianUseEntryMode,
  computeCuentaYOrdenSettlement,
  isEventEligibleForPostShowConfirmation,
  validateBarManualInvoice,
  validateMusicianTrustProfile,
  validateVenueAirbnbOnboarding,
  type VenueFiscalProfile,
} from './cuentaYOrdenRules';

const validVenueProfile: VenueFiscalProfile = {
  venueId: 'venue-1',
  ownerUserId: 'user-bar-1',
  ownerFullName: 'Carlos Gómez',
  ownerDni: '30111222',
  ownerPhone: '1155551111',
  cuit: '30-71234567-9',
  razonSocial: 'Bar El Galpón SRL',
  ivaCondition: 'responsable_inscripto',
  puntoVenta: '0002',
  payoutCbuOrAlias: 'bar.galpon.mp',
  payoutHolderName: 'Bar El Galpón SRL',
  defaultCancellationPolicy: 'moderada',
  mandateAccepted: true,
  address: 'Av. Corrientes 4321',
  neighborhood: 'Almagro',
  capacity: 120,
  photoCount: 3,
  houseRules: 'Carga por puerta trasera hasta las 19 h.',
  updatedAt: '2026-12-01T12:00:00Z',
};

test('platformConfig exposes 10% fee, 1h delay and moderada default', () => {
  assert.equal(PLATFORM_COMMISSION_PERCENT, 10);
  assert.equal(POST_SHOW_CONFIRMATION_DELAY_MS, 60 * 60 * 1000);
  assert.equal(DEFAULT_CANCELLATION_POLICY, 'moderada');
});

test('musicians are restricted to a_la_gorra or gratuita at $0', () => {
  assert.equal(canMusicianUseEntryMode('a_la_gorra', 0).ok, true);
  assert.equal(canMusicianUseEntryMode('gratuita', 0).ok, true);
  assert.equal(canMusicianUseEntryMode('paga', 5000).ok, false);
  assert.equal(canMusicianUseEntryMode('a_la_gorra', 2000).ok, false);
});

test('bars can only publish to Cartelera when entry is paid > 0, MP online is enabled, and Airbnb onboarding + mandate complete', () => {
  const okRes = canBarPublishEventToCartelera({
    creatorRole: 'bar',
    publicEntryMode: 'paga',
    ticketPriceARS: 8000,
    onlinePaymentEnabled: true,
    venueFiscalProfile: validVenueProfile,
    requireVenueDetails: true,
  });
  assert.equal(okRes.ok, true);

  const freeRes = canBarPublishEventToCartelera({
    creatorRole: 'bar',
    publicEntryMode: 'gratuita',
    ticketPriceARS: 0,
    onlinePaymentEnabled: true,
    venueFiscalProfile: validVenueProfile,
  });
  assert.equal(freeRes.ok, false);

  const noMpRes = canBarPublishEventToCartelera({
    creatorRole: 'bar',
    publicEntryMode: 'paga',
    ticketPriceARS: 8000,
    onlinePaymentEnabled: false,
    venueFiscalProfile: validVenueProfile,
  });
  assert.equal(noMpRes.ok, false);

  const noMandateRes = canBarPublishEventToCartelera({
    creatorRole: 'bar',
    publicEntryMode: 'paga',
    ticketPriceARS: 8000,
    onlinePaymentEnabled: true,
    venueFiscalProfile: { ...validVenueProfile, mandateAccepted: false },
  });
  assert.equal(noMandateRes.ok, false);
});

test('Airbnb cancellation refund tiers (flexible, moderada, estricta, 24h grace, host cancel)', () => {
  const eventStart = '2026-12-20T21:00:00Z';

  // Moderada: >=5d => 100%, 3d => 50%, 12h => 0%
  assert.equal(
    calculateAirbnbTicketRefund({
      policy: 'moderada',
      ticketTotalARS: 10000,
      eventStartIso: eventStart,
      cancelledAtIso: '2026-12-14T20:00:00Z',
      cancelledBy: 'buyer',
    }).refundAmountARS,
    10000
  );
  assert.equal(
    calculateAirbnbTicketRefund({
      policy: 'moderada',
      ticketTotalARS: 10000,
      eventStartIso: eventStart,
      cancelledAtIso: '2026-12-17T21:00:00Z',
      cancelledBy: 'buyer',
    }).refundAmountARS,
    5000
  );
  assert.equal(
    calculateAirbnbTicketRefund({
      policy: 'moderada',
      ticketTotalARS: 10000,
      eventStartIso: eventStart,
      cancelledAtIso: '2026-12-20T12:00:00Z',
      cancelledBy: 'buyer',
    }).refundAmountARS,
    0
  );

  // Flexible: >=24h => 100%
  assert.equal(
    calculateAirbnbTicketRefund({
      policy: 'flexible',
      ticketTotalARS: 10000,
      eventStartIso: eventStart,
      cancelledAtIso: '2026-12-19T18:00:00Z',
      cancelledBy: 'buyer',
    }).refundAmountARS,
    10000
  );

  // Estricta: 3d => 50%, 36h => 0%, unless within 24h of purchase and >=72h before event => 100%
  assert.equal(
    calculateAirbnbTicketRefund({
      policy: 'estricta',
      ticketTotalARS: 10000,
      eventStartIso: eventStart,
      cancelledAtIso: '2026-12-17T21:00:00Z',
      cancelledBy: 'buyer',
    }).refundAmountARS,
    5000
  );
  assert.equal(
    calculateAirbnbTicketRefund({
      policy: 'estricta',
      ticketTotalARS: 10000,
      eventStartIso: eventStart,
      purchasedAtIso: '2026-12-17T10:00:00Z',
      cancelledAtIso: '2026-12-17T18:00:00Z',
      cancelledBy: 'buyer',
    }).refundAmountARS,
    10000
  );

  // Bar cancels => always 100%
  assert.equal(
    calculateAirbnbTicketRefund({
      policy: 'estricta',
      ticketTotalARS: 10000,
      eventStartIso: eventStart,
      cancelledAtIso: '2026-12-20T20:00:00Z',
      cancelledBy: 'bar',
    }).refundAmountARS,
    10000
  );
});

test('1-hour post-show trigger respects overnight shows and already-confirmed state', () => {
  const showDate = '2026-12-12';
  // 23:00 -> 02:00 next day
  const beforeOneHourMs = new Date(2026, 11, 13, 2, 45, 0).getTime();
  const afterOneHourMs = new Date(2026, 11, 13, 3, 5, 0).getTime();

  assert.equal(
    isEventEligibleForPostShowConfirmation({
      date: showDate,
      startTime: '23:00',
      endTime: '02:00',
      status: 'publicada',
      publicEntryMode: 'paga',
      ticketPriceARS: 5000,
      nowMs: beforeOneHourMs,
    }),
    false
  );

  assert.equal(
    isEventEligibleForPostShowConfirmation({
      date: showDate,
      startTime: '23:00',
      endTime: '02:00',
      status: 'publicada',
      publicEntryMode: 'paga',
      ticketPriceARS: 5000,
      nowMs: afterOneHourMs,
    }),
    true
  );

  assert.equal(
    isEventEligibleForPostShowConfirmation({
      date: showDate,
      startTime: '23:00',
      endTime: '02:00',
      status: 'archivado',
      publicEntryMode: 'paga',
      ticketPriceARS: 5000,
      nowMs: afterOneHourMs,
    }),
    true
  );

  assert.equal(
    isEventEligibleForPostShowConfirmation({
      date: showDate,
      startTime: '23:00',
      endTime: '02:00',
      status: 'publicada',
      publicEntryMode: 'paga',
      ticketPriceARS: 5000,
      postShowConfirmation: {
        confirmed: true,
        outcome: 'completed_ok',
        description: 'Todo excelente a sala llena',
        confirmedAt: '2026-12-13T03:05:00Z',
        confirmedByUserId: 'user-bar-1',
      },
      nowMs: afterOneHourMs,
    }),
    false
  );
});

test('settlement is locked without post-show confirmation+description, then computes 10% commission and payouts', () => {
  const locked = computeCuentaYOrdenSettlement({
    grossCollectedARS: 100000,
    refundsARS: 10000,
    musicianSharePercent: 70,
  });
  assert.equal(locked.canSettle, false);
  assert.equal(locked.commissionARS, 0);
  assert.equal(locked.musicianPayoutARS, 0);
  assert.equal(locked.barPayoutARS, 0);

  const emptyDescLocked = computeCuentaYOrdenSettlement({
    grossCollectedARS: 100000,
    refundsARS: 10000,
    musicianSharePercent: 70,
    postShowConfirmation: {
      confirmed: true,
      outcome: 'completed_ok',
      description: '   ',
      confirmedAt: '2026-12-13T03:10:00Z',
      confirmedByUserId: 'user-bar-1',
    },
  });
  assert.equal(emptyDescLocked.canSettle, false);

  const unlocked = computeCuentaYOrdenSettlement({
    grossCollectedARS: 100000,
    refundsARS: 10000,
    musicianSharePercent: 70,
    postShowConfirmation: {
      confirmed: true,
      outcome: 'completed_ok',
      description: 'Show finalizado sin incidentes, sonido perfecto.',
      confirmedAt: '2026-12-13T03:10:00Z',
      confirmedByUserId: 'user-bar-1',
    },
    musicianName: 'Los Reyes del Jazz',
    musicianPayout: { cbuOrAlias: 'reyes.jazz.mp', holderName: 'Juan Pérez', cuil: '20-34567890-1' },
    barName: 'Bar El Galpón',
    barPayout: { cbuOrAlias: 'bar.galpon.mp', holderName: 'Bar El Galpón SRL', cuit: '30-71234567-9' },
  });

  // Net custody: 90,000; 10% commission: 9,000; remaining: 81,000; 70% musician = 56,700; 30% bar = 24,300
  assert.equal(unlocked.canSettle, true);
  assert.equal(unlocked.netCustodyARS, 90000);
  assert.equal(unlocked.commissionARS, 9000);
  assert.equal(unlocked.musicianPayoutARS, 56700);
  assert.equal(unlocked.barPayoutARS, 24300);
  assert.equal(unlocked.transferInstructions.length, 2);
});

test('onboarding, trust, and manual invoice validators enforce required fields', () => {
  assert.equal(validateVenueAirbnbOnboarding(validVenueProfile, { requireVenueDetails: true }).ok, true);
  assert.equal(validateVenueAirbnbOnboarding({ ...validVenueProfile, cuit: '123' }).ok, false);

  assert.equal(
    validateMusicianTrustProfile({
      responsibleFullName: 'Lucía Fernández',
      dni: '35123456',
      phone: '1166667777',
      streamingOrSocialUrl: 'https://open.spotify.com/artist/lucia',
      technicalRiderSummary: 'Cuarteto acústico, 4 voces y piano',
      payoutAccountType: 'mercadopago',
      payoutCbuOrAlias: 'lucia.musica.mp',
      payoutHolderName: 'Lucía Fernández',
      payoutCuil: '27-35123456-4',
      trustAccepted: true,
    }).ok,
    true
  );

  assert.equal(
    validateBarManualInvoice({
      invoiceType: 'B',
      puntoVenta: '0002',
      invoiceNumber: '00001420',
      issuedDate: '2026-12-13',
      amountARS: 90000,
    }).ok,
    true
  );
  assert.equal(
    validateBarManualInvoice({ invoiceType: 'B', puntoVenta: 'abc', invoiceNumber: '', amountARS: 0 }).ok,
    false
  );
});
