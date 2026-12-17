import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLATFORM_COMMISSION_PERCENT,
  POST_SHOW_CONFIRMATION_DELAY_MS,
  DEFAULT_CANCELLATION_POLICY,
} from '../config/platformConfig';
import {
  applyMusicianProfileImmutableLocks,
  applyVenueProfileImmutableLocks,
  calculateAirbnbTicketRefund,
  canBarPublishEventToCartelera,
  canMusicianUseEntryMode,
  computeCuentaYOrdenSettlement,
  createLightweightMusicianRegistration,
  createLightweightVenueRegistration,
  getMusicianProfileLockState,
  getVenueComplianceSummary,
  getVenueProfileLockState,
  isEventEligibleForPostShowConfirmation,
  pickMusicianOptionalFields,
  pickVenueComplianceAndPayoutFields,
  validateBarManualInvoice,
  validateMusicianTrustProfile,
  validateVenueAirbnbOnboarding,
  type MusicianTrustProfile,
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

test('getVenueComplianceSummary tracks space data fields (CABA 3, PBA 4) and verification state', () => {
  const empty = getVenueComplianceSummary({});
  assert.equal(empty.status, 'pendiente');
  assert.equal(empty.completedCount, 0);
  assert.equal(empty.totalCount, 3);

  const pbaBase: Partial<VenueFiscalProfile> = {
    jurisdiction: 'pba',
    spaceType: 'edificio_consorcio',
    tenureType: 'inquilino',
  };
  const missingConditional = getVenueComplianceSummary(pbaBase);
  assert.equal(missingConditional.status, 'pendiente');
  assert.equal(missingConditional.totalCount, 4);
  assert.deepEqual(missingConditional.missing, ['municipio de PBA']);

  const completePba: Partial<VenueFiscalProfile> = {
    ...pbaBase,
    municipality: 'San Isidro',
  };
  const inReview = getVenueComplianceSummary(completePba);
  assert.equal(inReview.status, 'en_revision');
  assert.equal(inReview.missing.length, 0);
  assert.equal(inReview.completedCount, inReview.totalCount);

  const verified = getVenueComplianceSummary({
    ...completePba,
    complianceVerificationStatus: 'verificado',
  });
  assert.equal(verified.status, 'verificado');
});

test('pickVenueComplianceAndPayoutFields prevents self-verification, clears CABA municipality, and preserves verified status', () => {
  const cabaAttempt = pickVenueComplianceAndPayoutFields({
    payoutAccountType: 'banco',
    jurisdiction: 'caba',
    municipality: 'Tigre',
    spaceType: 'local_comercial',
    tenureType: 'titular',
    consortiumApprovalDeclared: true,
    ownerAuthorizationDeclared: true,
    complianceVerificationStatus: 'verificado',
    insuranceExpiresAt: 'not-a-date',
  });
  assert.equal(cabaAttempt.payoutAccountType, 'banco');
  assert.equal(cabaAttempt.jurisdiction, 'caba');
  assert.equal(cabaAttempt.municipality, undefined);
  assert.equal(cabaAttempt.consortiumApprovalDeclared, undefined);
  assert.equal(cabaAttempt.ownerAuthorizationDeclared, undefined);
  assert.equal(cabaAttempt.insuranceExpiresAt, undefined);
  assert.equal(cabaAttempt.complianceVerificationStatus, 'pendiente');

  const preserved = pickVenueComplianceAndPayoutFields(
    { jurisdiction: 'pba', municipality: '  Vicente López  ' },
    { complianceVerificationStatus: 'verificado' }
  );
  assert.equal(preserved.payoutAccountType, 'mercadopago');
  assert.equal(preserved.municipality, 'Vicente López');
  assert.equal(preserved.complianceVerificationStatus, 'verificado');
});

test('pickMusicianOptionalFields sanitizes fiscalCondition, baseZone, and adult/media consent', () => {
  const valid = pickMusicianOptionalFields({
    fiscalCondition: 'monotributo',
    baseZone: 'pba',
    adultAndMediaConsentAccepted: true,
    trustAccepted: true,
  });
  assert.deepEqual(valid, {
    fiscalCondition: 'monotributo',
    baseZone: 'pba',
    adultAndMediaConsentAccepted: true,
  });

  const fallback = pickMusicianOptionalFields({
    fiscalCondition: 'invalid' as any,
    baseZone: 'cordoba' as any,
    trustAccepted: true,
  });
  assert.deepEqual(fallback, {
    fiscalCondition: undefined,
    baseZone: undefined,
    adultAndMediaConsentAccepted: true,
  });
});

test('validateVenueAirbnbOnboarding checks optional compliance expiry, PBA declaration municipality, and requireCompliance flag', () => {
  const badDate = validateVenueAirbnbOnboarding({
    ...validVenueProfile,
    insuranceExpiresAt: '30/06/2027',
  });
  assert.equal(badDate.ok, false);
  assert.match(badDate.errors[0], /AAAA-MM-DD/);

  const pbaNoMunicipality = validateVenueAirbnbOnboarding({
    ...validVenueProfile,
    jurisdiction: 'pba',
    complianceDeclarationAccepted: true,
  });
  assert.equal(pbaNoMunicipality.ok, false);
  assert.match(pbaNoMunicipality.errors[0], /municipio/i);

  const requireMissing = validateVenueAirbnbOnboarding(validVenueProfile, {
    requireCompliance: true,
  });
  assert.equal(requireMissing.ok, false);
  assert.match(requireMissing.errors[0], /normativa y seguridad/i);

  const requireComplete = validateVenueAirbnbOnboarding(
    {
      ...validVenueProfile,
      jurisdiction: 'caba',
      spaceType: 'local_comercial',
      tenureType: 'titular',
      licenseNumber: 'HAB-001',
      insuranceProvider: 'Sancor',
      insurancePolicyNumber: 'P-42',
      insuranceExpiresAt: '2027-12-31',
      complianceDeclarationAccepted: true,
    },
    { requireCompliance: true }
  );
  assert.equal(requireComplete.ok, true);
});

test('bank payout requires payoutBankName and switching to mercadopago clears bank fields', () => {
  const venueBankMissing = validateVenueAirbnbOnboarding({
    ...validVenueProfile,
    payoutAccountType: 'banco',
    payoutBankName: '',
  });
  assert.equal(venueBankMissing.ok, false);
  assert.ok(venueBankMissing.errors.some((e) => /banco/i.test(e)));

  const venueBankOk = validateVenueAirbnbOnboarding({
    ...validVenueProfile,
    payoutAccountType: 'banco',
    payoutBankName: 'Banco Galicia',
    payoutBankAccountType: 'caja_ahorro',
  });
  assert.equal(venueBankOk.ok, true);

  const venueCleared = pickVenueComplianceAndPayoutFields({
    payoutAccountType: 'mercadopago',
    payoutBankName: 'Banco Galicia',
    payoutBankAccountType: 'caja_ahorro',
  });
  assert.equal(venueCleared.payoutBankName, undefined);
  assert.equal(venueCleared.payoutBankAccountType, undefined);

  const baseMusician: Partial<MusicianTrustProfile> = {
    responsibleFullName: 'Ana López',
    dni: '35111222',
    phone: '1144445555',
    streamingOrSocialUrl: 'https://instagram.com/analopezmusic',
    technicalRiderSummary: 'Solista voz y guitarra electroacústica',
    payoutAccountType: 'banco',
    payoutCbuOrAlias: 'ana.banco.ok',
    payoutHolderName: 'Ana López',
    trustAccepted: true,
  };
  const musBankMissing = validateMusicianTrustProfile(baseMusician);
  assert.equal(musBankMissing.ok, false);
  assert.ok(musBankMissing.errors.some((e) => /banco/i.test(e)));

  const musBankOk = validateMusicianTrustProfile({
    ...baseMusician,
    payoutBankName: 'Banco Santander',
    payoutBankAccountType: 'cuenta_corriente',
  });
  assert.equal(musBankOk.ok, true);

  const musCleared = createLightweightMusicianRegistration({
    musicianId: 'mus-x',
    ownerUserId: 'mus-x',
    responsibleFullName: 'Ana López',
    dni: '35111222',
    phone: '1144445555',
    payoutAccountType: 'mercadopago',
    payoutBankName: 'Banco Santander',
    payoutBankAccountType: 'caja_ahorro',
    payoutCbuOrAlias: 'ana.lopez.mp',
    payoutHolderName: 'Ana López',
    trustAccepted: true,
  });
  assert.equal(musCleared.payoutBankName, undefined);
  assert.equal(musCleared.payoutBankAccountType, undefined);
});

test('getVenueProfileLockState and getMusicianProfileLockState reflect persisted acceptance flags only', () => {
  assert.deepEqual(getVenueProfileLockState(undefined), {
    mandateLocked: false,
    complianceLocked: false,
  });
  assert.deepEqual(getVenueProfileLockState({ mandateAccepted: true }), {
    mandateLocked: true,
    complianceLocked: false,
  });
  assert.deepEqual(
    getVenueProfileLockState({ mandateAccepted: true, complianceDeclarationAccepted: true }),
    { mandateLocked: true, complianceLocked: true }
  );

  assert.deepEqual(getMusicianProfileLockState(null), { trustLocked: false });
  assert.deepEqual(getMusicianProfileLockState({ trustAccepted: false }), { trustLocked: false });
  assert.deepEqual(getMusicianProfileLockState({ trustAccepted: true }), { trustLocked: true });
});

test('applyVenueProfileImmutableLocks preserves signed mandate/compliance fields while allowing editable updates', () => {
  const unsignedExisting: VenueFiscalProfile = {
    ...validVenueProfile,
    mandateAccepted: false,
    mandateAcceptedAt: undefined,
  };
  const unsignedUpdated = applyVenueProfileImmutableLocks(
    {
      ...unsignedExisting,
      ownerFullName: 'Ana Nuevo',
      cuit: '30-79999999-1',
      ownerPhone: '1199990000',
    },
    unsignedExisting
  );
  assert.equal(unsignedUpdated.ownerFullName, 'Ana Nuevo');
  assert.equal(unsignedUpdated.cuit, '30-79999999-1');

  // Mandate locked, compliance NOT yet signed: legal holder stays locked, operational + compliance can be edited
  const mandateOnlyExisting: VenueFiscalProfile = {
    ...validVenueProfile,
    mandateAccepted: true,
    mandateAcceptedAt: '2026-01-01T00:00:00.000Z',
  };
  const mandateTamper = applyVenueProfileImmutableLocks(
    {
      ...mandateOnlyExisting,
      ownerFullName: 'Impostor',
      ownerDni: '99999999',
      cuit: '30-00000000-0',
      razonSocial: 'Otra SA',
      mandateAccepted: false,
      mandateAcceptedAt: '2026-12-01T00:00:00.000Z',
      ownerPhone: '1144448888',
      ivaCondition: 'monotributo',
      puntoVenta: '0005',
      payoutAccountType: 'banco',
      payoutCbuOrAlias: 'nuevo.alias.banco',
      houseRules: 'Prueba de sonido a las 19 h',
      jurisdiction: 'caba',
      spaceType: 'local_comercial',
      tenureType: 'titular',
      licenseNumber: 'HAB-777',
      insuranceProvider: 'La Caja',
      insurancePolicyNumber: 'POL-55',
      insuranceExpiresAt: '2027-08-01',
      complianceDeclarationAccepted: true,
      complianceDeclarationAcceptedAt: '2026-12-16T10:00:00.000Z',
    },
    mandateOnlyExisting
  );
  assert.equal(mandateTamper.ownerFullName, mandateOnlyExisting.ownerFullName);
  assert.equal(mandateTamper.ownerDni, mandateOnlyExisting.ownerDni);
  assert.equal(mandateTamper.cuit, mandateOnlyExisting.cuit);
  assert.equal(mandateTamper.razonSocial, mandateOnlyExisting.razonSocial);
  assert.equal(mandateTamper.mandateAccepted, true);
  assert.equal(mandateTamper.mandateAcceptedAt, '2026-01-01T00:00:00.000Z');
  assert.equal(mandateTamper.ownerPhone, '1144448888');
  assert.equal(mandateTamper.ivaCondition, 'monotributo');
  assert.equal(mandateTamper.puntoVenta, '0005');
  assert.equal(mandateTamper.payoutAccountType, 'banco');
  assert.equal(mandateTamper.payoutCbuOrAlias, 'nuevo.alias.banco');
  assert.equal(mandateTamper.houseRules, 'Prueba de sonido a las 19 h');
  assert.equal(mandateTamper.jurisdiction, 'caba');
  assert.equal(mandateTamper.complianceDeclarationAccepted, true);

  // Compliance now locked: all compliance fields stay locked & status cannot self-upgrade
  const complianceExisting: VenueFiscalProfile = {
    ...mandateTamper,
    jurisdiction: 'pba',
    municipality: 'San Isidro',
    spaceType: 'edificio_consorcio',
    tenureType: 'inquilino',
    consortiumApprovalDeclared: true,
    ownerAuthorizationDeclared: true,
    complianceVerificationStatus: 'pendiente',
  };
  const complianceTamper = applyVenueProfileImmutableLocks(
    {
      ...complianceExisting,
      jurisdiction: 'caba',
      municipality: 'Tigre',
      spaceType: 'local_comercial',
      tenureType: 'titular',
      licenseNumber: 'FAKE-000',
      insuranceProvider: 'Otra',
      insurancePolicyNumber: 'FAKE-POL',
      insuranceExpiresAt: '2030-01-01',
      consortiumApprovalDeclared: false,
      ownerAuthorizationDeclared: false,
      complianceDeclarationAccepted: false,
      complianceDeclarationAcceptedAt: '2026-12-20T00:00:00.000Z',
      complianceVerificationStatus: 'verificado',
      ownerPhone: '1122223333',
      payoutCbuOrAlias: 'actualizado.mp',
    },
    complianceExisting
  );
  assert.equal(complianceTamper.jurisdiction, 'pba');
  assert.equal(complianceTamper.municipality, 'San Isidro');
  assert.equal(complianceTamper.spaceType, 'edificio_consorcio');
  assert.equal(complianceTamper.tenureType, 'inquilino');
  assert.equal(complianceTamper.licenseNumber, 'HAB-777');
  assert.equal(complianceTamper.insuranceProvider, 'La Caja');
  assert.equal(complianceTamper.insurancePolicyNumber, 'POL-55');
  assert.equal(complianceTamper.insuranceExpiresAt, '2027-08-01');
  assert.equal(complianceTamper.consortiumApprovalDeclared, true);
  assert.equal(complianceTamper.ownerAuthorizationDeclared, true);
  assert.equal(complianceTamper.complianceDeclarationAccepted, true);
  assert.equal(complianceTamper.complianceDeclarationAcceptedAt, '2026-12-16T10:00:00.000Z');
  assert.equal(complianceTamper.complianceVerificationStatus, 'pendiente');
  assert.equal(complianceTamper.ownerPhone, '1122223333');
  assert.equal(complianceTamper.payoutCbuOrAlias, 'actualizado.mp');
});

test('applyMusicianProfileImmutableLocks locks identity and declaration while allowing editable fields and legacy consent upgrade', () => {
  const legacyExisting: MusicianTrustProfile = {
    musicianId: 'mus-1',
    ownerUserId: 'mus-1',
    responsibleFullName: 'Martín Silva',
    dni: '33444555',
    phone: '1133334444',
    streamingOrSocialUrl: 'https://open.spotify.com/artist/martin',
    technicalRiderSummary: 'Dúo acústico',
    payoutAccountType: 'mercadopago',
    payoutCbuOrAlias: 'martin.mp',
    payoutHolderName: 'Martín Silva',
    payoutCuil: '20-33444555-3',
    trustAccepted: true,
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  // Legacy undefined adultAndMediaConsentAccepted can transition to true on save
  const updated = applyMusicianProfileImmutableLocks(
    {
      ...legacyExisting,
      responsibleFullName: 'Otro Nombre',
      dni: '99888777',
      payoutCuil: '20-99888777-0',
      trustAccepted: false,
      adultAndMediaConsentAccepted: true,
      phone: '1177778888',
      streamingOrSocialUrl: 'https://instagram.com/martin',
      technicalRiderSummary: 'Trío eléctrico, 3 mics',
      payoutAccountType: 'banco',
      payoutCbuOrAlias: 'martin.banco',
      payoutHolderName: 'Martín E. Silva',
      fiscalCondition: 'monotributo',
      baseZone: 'caba',
    },
    legacyExisting
  );

  assert.equal(updated.responsibleFullName, 'Martín Silva');
  assert.equal(updated.dni, '33444555');
  assert.equal(updated.payoutCuil, '20-33444555-3');
  assert.equal(updated.trustAccepted, true);
  assert.equal(updated.adultAndMediaConsentAccepted, true);
  assert.equal(updated.phone, '1177778888');
  assert.equal(updated.streamingOrSocialUrl, 'https://instagram.com/martin');
  assert.equal(updated.technicalRiderSummary, 'Trío eléctrico, 3 mics');
  assert.equal(updated.payoutAccountType, 'banco');
  assert.equal(updated.payoutCbuOrAlias, 'martin.banco');
  assert.equal(updated.payoutHolderName, 'Martín E. Silva');
  assert.equal(updated.fiscalCondition, 'monotributo');
  assert.equal(updated.baseZone, 'caba');

  // Once adultAndMediaConsentAccepted is true, it cannot revert to false
  const revertAttempt = applyMusicianProfileImmutableLocks(
    {
      ...updated,
      adultAndMediaConsentAccepted: false,
      trustAccepted: false,
    },
    updated
  );
  assert.equal(revertAttempt.trustAccepted, true);
  assert.equal(revertAttempt.adultAndMediaConsentAccepted, true);
});

test('lightweight registrations omit fiscal fields, default photos, validate malformed optional tax IDs, and keep photoUrl editable', () => {
  const lightVenue = createLightweightVenueRegistration({
    venueId: 'venue-light-1',
    ownerUserId: 'user-light-1',
    ownerFullName: 'Ana López',
    ownerDni: '31222333',
    ownerPhone: '1155551111',
    payoutCbuOrAlias: 'ana.bar.mp',
    payoutHolderName: 'Ana López',
    mandateAccepted: true,
    address: 'Av. Santa Fe 2100',
    neighborhood: 'Recoleta',
    capacity: 60,
    houseRules: 'Carga por entrada lateral hasta las 19 h.',
    nowIso: '2026-12-16T20:42:00.000Z',
  });

  assert.equal(lightVenue.photoUrl, '/images/default-bar.jpg');
  assert.equal('cuit' in lightVenue, false);
  assert.equal('razonSocial' in lightVenue, false);
  assert.equal('ivaCondition' in lightVenue, false);
  assert.equal('puntoVenta' in lightVenue, false);
  assert.equal(validateVenueAirbnbOnboarding(lightVenue, { requireVenueDetails: true }).ok, true);
  assert.equal(validateVenueAirbnbOnboarding({ ...lightVenue, cuit: '123' }).ok, false);
  assert.equal(validateVenueAirbnbOnboarding({ ...lightVenue, puntoVenta: 'abc' }).ok, false);

  const lockedVenue: VenueFiscalProfile = {
    ...lightVenue,
    mandateAccepted: true,
    complianceDeclarationAccepted: true,
    complianceDeclarationAcceptedAt: '2026-12-16T20:42:00.000Z',
  };
  const venuePhotoUpdated = applyVenueProfileImmutableLocks(
    {
      ...lockedVenue,
      ownerFullName: 'Intento Cambio',
      photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    },
    lockedVenue
  );
  assert.equal(venuePhotoUpdated.ownerFullName, 'Ana López');
  assert.equal(venuePhotoUpdated.photoUrl, 'data:image/jpeg;base64,/9j/4AAQSkZJRg==');

  const lightMusician = createLightweightMusicianRegistration({
    musicianId: 'mus-light-1',
    ownerUserId: 'user-mus-light-1',
    responsibleFullName: 'Carlos Paz',
    dni: '34555666',
    phone: '1166662222',
    streamingOrSocialUrl: '@carlospazmusica',
    technicalRiderSummary: 'Trío acústico, 2 mics y 1 caja directa',
    payoutAccountType: 'mercadopago',
    payoutCbuOrAlias: 'carlos.paz.mp',
    payoutHolderName: 'Carlos Paz',
    trustAccepted: true,
    nowIso: '2026-12-16T20:42:00.000Z',
  });

  assert.equal(lightMusician.photoUrl, '/images/default-musician.jpg');
  assert.equal('payoutCuil' in lightMusician, false);
  assert.equal(validateMusicianTrustProfile(lightMusician).ok, true);
  assert.equal(validateMusicianTrustProfile({ ...lightMusician, payoutCuil: '123' }).ok, false);

  const musicianPhotoUpdated = applyMusicianProfileImmutableLocks(
    {
      ...lightMusician,
      responsibleFullName: 'Otro Titular',
      photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    },
    lightMusician
  );
  assert.equal(musicianPhotoUpdated.responsibleFullName, 'Carlos Paz');
  assert.equal(musicianPhotoUpdated.photoUrl, 'data:image/jpeg;base64,/9j/4AAQSkZJRg==');
});

