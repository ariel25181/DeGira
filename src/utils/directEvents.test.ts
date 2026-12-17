import test from 'node:test';
import assert from 'node:assert/strict';
import type { EventProposal, MusicianSlotBid } from '../types/index.ts';
import {
  buildDirectPaymentSummary,
  buildPrefilledOpportunityDraftFromDirectEvent,
  canConvertDirectEventToCall,
  countBusinessDaysBeforeEvent,
  getDirectEventCallDeadlineIso,
  isDirectEventCreator,
} from './directEvents.ts';
import {
  applyCancelEventTransition,
  canSubmitBidForSlot,
  getSlotDisplayState,
  hasOpenSlotsInProposal,
  isEventVisibleInConvocatorias,
} from './slotBidding.ts';

function makeDirectEvent(overrides: Partial<EventProposal> = {}): EventProposal {
  return {
    id: 'ev-direct-1',
    venueId: 'venue-ext-clapper',
    venueName: 'Salón Clapper',
    venueAddress: 'Niceto Vega 4500',
    venueNeighborhood: 'Palermo Soho',
    venuePhoto: 'https://example.com/photo.jpg',
    title: 'Fiesta Clapper',
    date: '2026-12-18', // Viernes
    startTime: '22:00',
    endTime: '02:00',
    totalCapacity: 150,
    remainingCapacity: 150,
    baseCachetARS: 0,
    cachetType: 'fijo',
    publicEntryMode: 'paga',
    ticketPriceARS: 10000,
    agreedEconomicTerms: {
      remunerationMode: 'porcentaje_entradas',
      percentageConfig: {
        percentage: 70,
        isPendingNegotiation: false,
        beneficiaryParty: 'musico',
        calculationBase: 'ingresos_brutos',
        includeServiceFees: false,
        promoTicketsPolicy: 'excluidas',
        refundsPolicy: 'descontar_devoluciones',
        settlementTiming: 'post_evento_24h',
        currency: 'ARS',
      },
      currency: 'ARS',
    },
    originType: 'musico',
    isDirectEvent: true,
    directCreatorRole: 'musico',
    directCreatorId: 'musician-1',
    directEventType: 'Fiesta en vivo',
    directLineupDescription: 'La Banda Clapper + DJ invitado',
    directPaymentSummary: '70% de entradas • Entrada $ 10.000',
    targetGenres: ['Rock', 'Indie'],
    slots: [
      {
        id: 'slot-direct-1',
        startTime: '22:00',
        endTime: '02:00',
        requiredMusicians: 4,
        assignedMusicianId: 'musician-1',
        assignedMusicianName: 'La Banda Clapper',
        status: 'confirmado',
      },
    ],
    rider: {
      stageSize: '6x4 m',
      soundSystem: 'PA completo',
      micCount: 4,
      backline: [],
      lighting: 'Escenario',
    },
    status: 'publicada',
    eventCode: 'DG-DIR-1001',
    cancelDaysBefore: 2,
    createdAt: '2026-12-01T12:00:00.000Z',
    ...overrides,
  };
}

test('getDirectEventCallDeadlineIso computes exact 5 Mon-Fri business days across weekdays and weekends', () => {
  // Viernes 18 Dic 2026 -> 5 días hábiles antes: Jue 17 (1), Mié 16 (2), Mar 15 (3), Lun 14 (4), Vie 11 (5)
  assert.equal(getDirectEventCallDeadlineIso('2026-12-18', 5), '2026-12-11');
  // Lunes 14 Dic 2026 -> 5 días hábiles antes: Vie 11 (1), Jue 10 (2), Mié 9 (3), Mar 8 (4), Lun 7 (5)
  assert.equal(getDirectEventCallDeadlineIso('2026-12-14', 5), '2026-12-07');
  // Sábado 19 Dic 2026 -> 5 días hábiles antes: Vie 18 (1), Jue 17 (2), Mié 16 (3), Mar 15 (4), Lun 14 (5)
  assert.equal(getDirectEventCallDeadlineIso('2026-12-19', 5), '2026-12-14');
});

test('canConvertDirectEventToCall enforces >= 5 business days before event date in BA time and zero active reservations', () => {
  const ev = makeDirectEvent({ date: '2026-12-18' }); // Deadline: 2026-12-11
  const onDeadlineMs = Date.parse('2026-12-11T18:00:00-03:00');
  const afterDeadlineMs = Date.parse('2026-12-12T10:00:00-03:00');

  assert.equal(countBusinessDaysBeforeEvent('2026-12-18', onDeadlineMs), 5);
  assert.equal(countBusinessDaysBeforeEvent('2026-12-18', afterDeadlineMs), 4);

  const okOnDeadline = canConvertDirectEventToCall({
    event: ev,
    activeReservationsCount: 0,
    actorRole: 'musico',
    actorMusicianId: 'musician-1',
    nowMs: onDeadlineMs,
  });
  assert.equal(okOnDeadline.allowed, true);
  assert.equal(okOnDeadline.deadlineIso, '2026-12-11');

  const blockedAfterDeadline = canConvertDirectEventToCall({
    event: ev,
    activeReservationsCount: 0,
    actorRole: 'musico',
    actorMusicianId: 'musician-1',
    nowMs: afterDeadlineMs,
  });
  assert.equal(blockedAfterDeadline.allowed, false);
  assert.match(blockedAfterDeadline.reason || '', /5 días hábiles/);

  const blockedByReservations = canConvertDirectEventToCall({
    event: ev,
    activeReservationsCount: 2,
    actorRole: 'musico',
    actorMusicianId: 'musician-1',
    nowMs: onDeadlineMs,
  });
  assert.equal(blockedByReservations.allowed, false);
  assert.match(blockedByReservations.reason || '', /reservas activas/);

  const blockedWrongActor = canConvertDirectEventToCall({
    event: ev,
    activeReservationsCount: 0,
    actorRole: 'bar',
    actorVenueId: 'venue-1',
    nowMs: onDeadlineMs,
  });
  assert.equal(blockedWrongActor.allowed, false);
});

test('direct events disable slot bidding and show No aplica to external calls', () => {
  const barDirect = makeDirectEvent({
    id: 'ev-bar-direct',
    venueId: 'venue-1',
    originType: 'bar',
    directCreatorRole: 'bar',
    directCreatorId: 'venue-1',
    slots: [
      {
        id: 'slot-1',
        startTime: '21:00',
        endTime: '23:30',
        requiredMusicians: 3,
        status: 'libre',
      },
    ],
  });

  assert.equal(hasOpenSlotsInProposal(barDirect, []), false);

  const slotState = getSlotDisplayState({
    proposal: barDirect,
    slot: barDirect.slots[0],
    slotBids: [] as MusicianSlotBid[],
    viewerRole: 'musico',
    viewerMusicianId: 'musician-2',
  });
  assert.equal(slotState.canBid, false);

  const bidCheck = canSubmitBidForSlot({
    proposal: barDirect,
    slot: barDirect.slots[0],
    slotBids: [],
    musicianId: 'musician-2',
  });
  assert.equal(bidCheck.allowed, false);
  assert.match(bidCheck.reason || '', /No aplica/);

  // Non-creator musician must NOT see a direct event in Convocatorias
  assert.equal(
    isEventVisibleInConvocatorias({
      proposal: barDirect,
      role: 'musico',
      musicianId: 'musician-2',
      nowMs: Date.parse('2026-12-08T12:00:00-03:00'),
    }),
    false
  );

  // Creator musician DOES see their own direct musician event
  const musicianDirect = makeDirectEvent();
  assert.equal(
    isEventVisibleInConvocatorias({
      proposal: musicianDirect,
      role: 'musico',
      musicianId: 'musician-1',
      nowMs: Date.parse('2026-12-08T12:00:00-03:00'),
    }),
    true
  );
  assert.equal(
    isDirectEventCreator({
      event: musicianDirect,
      role: 'musico',
      musicianId: 'musician-1',
    }),
    true
  );
});

test('musician direct event creator can cancel their own direct event via applyCancelEventTransition', () => {
  const musicianDirect = makeDirectEvent({ date: '2026-12-25' });
  const nowMs = Date.parse('2026-12-08T12:00:00-03:00');

  const wrongMusician = applyCancelEventTransition({
    eventProposals: [musicianDirect],
    slotBids: [],
    eventId: musicianDirect.id,
    actorMusicianId: 'musician-other',
    nowMs,
  });
  assert.equal(wrongMusician.ok, false);

  const okMusician = applyCancelEventTransition({
    eventProposals: [musicianDirect],
    slotBids: [],
    eventId: musicianDirect.id,
    actorMusicianId: 'musician-1',
    reason: 'Cambio de fecha',
    nowMs,
  });
  assert.equal(okMusician.ok, true);
  if (okMusician.ok) {
    assert.equal(okMusician.updatedEvent.status, 'cancelada');
  }
});

test('buildDirectPaymentSummary and buildPrefilledOpportunityDraftFromDirectEvent preserve inputs', () => {
  const summaryHat = buildDirectPaymentSummary({
    economicTerms: { remunerationMode: 'a_la_gorra', fixedCachetARS: 0, hatEnabled: true, currency: 'ARS' },
    publicEntryMode: 'a_la_gorra',
    ticketPriceARS: 0,
  });
  assert.match(summaryHat, /A la gorra/);
  assert.match(summaryHat, /\$ 0/);

  const summaryPctMus = buildDirectPaymentSummary({
    economicTerms: {
      remunerationMode: 'porcentaje_entradas',
      currency: 'ARS',
      percentageConfig: {
        percentage: 75,
        isPendingNegotiation: false,
        beneficiaryParty: 'musico',
        calculationBase: 'ingresos_brutos',
        includeServiceFees: false,
        promoTicketsPolicy: 'excluidas',
        refundsPolicy: 'descontar_devoluciones',
        settlementTiming: 'post_evento_24h',
        currency: 'ARS',
      },
    },
    publicEntryMode: 'paga',
    ticketPriceARS: 10000,
  });
  assert.match(summaryPctMus, /75% de entradas para el músico/);
  assert.doesNotMatch(summaryPctMus, /25%\s*bar/i);

  const summaryPctBar = buildDirectPaymentSummary({
    economicTerms: {
      remunerationMode: 'porcentaje_entradas',
      currency: 'ARS',
      percentageConfig: {
        percentage: 25,
        isPendingNegotiation: false,
        beneficiaryParty: 'bar',
        calculationBase: 'ingresos_brutos',
        includeServiceFees: false,
        promoTicketsPolicy: 'excluidas',
        refundsPolicy: 'descontar_devoluciones',
        settlementTiming: 'post_evento_24h',
        currency: 'ARS',
      },
    },
    publicEntryMode: 'paga',
    ticketPriceARS: 10000,
  });
  assert.match(summaryPctBar, /25% de entradas para el anfitrión/);
  assert.doesNotMatch(summaryPctBar, /75%\s*músico/i);

  const ev = makeDirectEvent();
  const draft = buildPrefilledOpportunityDraftFromDirectEvent(ev, {
    membersCount: 5,
    technicalRider: 'Consola propia 16ch',
    musicLinks: { spotifyUrl: 'https://open.spotify.com/artist/clapper' },
  });
  assert.equal(draft.title, 'Fiesta Clapper');
  assert.equal(draft.membersCount, 5);
  assert.equal(draft.proposedDates[0].date, '2026-12-18');
  assert.equal(draft.proposedDates[0].slots[0].startTime, '22:00');
  assert.equal(draft.expectedTicketPriceARS, 10000);
  assert.equal(draft.demoLinks[0], 'https://open.spotify.com/artist/clapper');
  assert.match(draft.technicalRequirements, /Fiesta en vivo/);
  assert.match(draft.technicalRequirements, /La Banda Clapper/);
});
