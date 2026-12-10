import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  EventProposal,
  EventReview360,
  MusicianSlotBid,
  PublicEventReservation,
  SpectatorReservation,
  VenueProfile,
} from '../types/index.ts';
import {
  buildBarBidsCascade,
  buildBarProfileEventsCascade,
  buildCatalogCascadingFilters,
  buildMusicianInteractionsCascade,
  buildOpenCallsBarCascade,
  buildOpenCallsMusicianCascade,
  buildSpectatorReservationsCascade,
  classifyLegacyApplicationBucket,
  computeEventBorderaux,
  getEventAgreedCachetTotal,
  getPendingReviewMapForActor,
  getSpectatorCarteleraEvents,
  getSpectatorVenueHistoryEvents,
  groupBarBidsByEventAndStatus,
  groupEventsByDisplayState,
  groupMusicianInteractionsByVenueEventAndStatus,
  groupSpectatorReservationsByEventAndStatus,
  isLegacyCallArchived,
} from './eventHierarchy.ts';

function makeEvent(overrides: Partial<EventProposal> = {}): EventProposal {
  return {
    id: overrides.id || 'ev-1',
    venueId: overrides.venueId || 'venue-1',
    venueName: overrides.venueName || 'Bar Test 1',
    venueAddress: overrides.venueAddress || 'Honduras 4800',
    venueNeighborhood: overrides.venueNeighborhood || 'Palermo Soho',
    venuePhoto: '',
    title: overrides.title || 'Ciclo Jazz',
    date: overrides.date || '2028-11-20',
    startTime: overrides.startTime || '20:30',
    endTime: overrides.endTime || '23:30',
    totalCapacity: overrides.totalCapacity ?? 80,
    remainingCapacity: overrides.remainingCapacity ?? 80,
    baseCachetARS: overrides.baseCachetARS ?? 70000,
    cachetType: overrides.cachetType,
    ticketPriceARS: overrides.ticketPriceARS ?? 8000,
    targetGenres: ['Jazz'],
    slots: overrides.slots || [
      { id: 'slot-1', startTime: '21:00', endTime: '22:15', requiredMusicians: 2, status: 'libre' },
    ],
    rider: {
      stageSize: '5x4m',
      soundSystem: 'Consola 16ch',
      micCount: 4,
      backline: [],
      lighting: 'LED',
    },
    status: overrides.status || 'propuesta',
    eventCode: overrides.eventCode || 'DG-BAR1-001',
    createdAt: '2026-11-01T10:00:00Z',
    ...overrides,
  };
}

function makeBid(overrides: Partial<MusicianSlotBid> = {}): MusicianSlotBid {
  return {
    id: overrides.id || 'bid-1',
    eventId: overrides.eventId || 'ev-1',
    slotId: overrides.slotId || 'slot-1',
    musicianId: overrides.musicianId || 'mus-1',
    musicianName: overrides.musicianName || 'Músico Test 1',
    musicianAvatar: '',
    proposedCachetARS: overrides.proposedCachetARS ?? 70000,
    cachetType: overrides.cachetType,
    musiciansCount: overrides.musiciansCount ?? 2,
    equipmentProvided: 'Guitarras',
    equipmentNeeded: 'Micrófonos',
    status: overrides.status || 'pendiente_bar',
    history: [],
    createdAt: '2026-11-01T12:00:00Z',
    ...overrides,
  };
}

const sampleVenues: VenueProfile[] = [
  {
    id: 'venue-1',
    name: 'Bar Test 1',
    type: 'Club de Jazz',
    address: 'Honduras 4800',
    neighborhood: 'Palermo Soho',
    coverPhoto: '',
    photos: [],
    bio: '',
    capacity: 80,
    backline: [],
    acousticCharacteristics: '',
    hospitality: '',
    rating: 4.8,
    reviewCount: 5,
    ratingBreakdown: { soundQuality: 5, paymentReliability: 5, hospitality: 5, respect: 5 },
    reviews: [],
  },
  {
    id: 'venue-2',
    name: 'Bar Test 2',
    type: 'Cervecería',
    address: 'Defensa 850',
    neighborhood: 'San Telmo',
    coverPhoto: '',
    photos: [],
    bio: '',
    capacity: 100,
    backline: [],
    acousticCharacteristics: '',
    hospitality: '',
    rating: 4.9,
    reviewCount: 4,
    ratingBreakdown: { soundQuality: 5, paymentReliability: 5, hospitality: 5, respect: 5 },
    reviews: [],
  },
];

test('Free event ($0) supports both paid fixed musician cachet and a_la_gorra with exact Borderaux math', () => {
  const freeWithFixedCachet = makeEvent({
    id: 'ev-free-fixed',
    ticketPriceARS: 0,
    baseCachetARS: 60000,
    cachetType: 'fijo',
    status: 'publicada',
    slots: [
      {
        id: 's1',
        startTime: '21:00',
        endTime: '22:00',
        requiredMusicians: 2,
        status: 'confirmado',
        assignedMusicianId: 'mus-1',
        assignedMusicianName: 'Músico Test 1',
        agreedCachetARS: 65000,
        agreedCachetType: 'fijo',
      },
    ],
  });

  const freeWithGorra = makeEvent({
    id: 'ev-free-gorra',
    ticketPriceARS: 0,
    baseCachetARS: 0,
    cachetType: 'a_la_gorra',
    status: 'publicada',
    slots: [
      {
        id: 's2',
        startTime: '21:00',
        endTime: '22:00',
        requiredMusicians: 2,
        status: 'confirmado',
        assignedMusicianId: 'mus-2',
        assignedMusicianName: 'Músico Test 2',
        agreedCachetARS: 0,
        agreedCachetType: 'a_la_gorra',
      },
    ],
  });

  const reservations: PublicEventReservation[] = [
    {
      id: 'res-free-1',
      eventId: 'ev-free-fixed',
      eventTitle: freeWithFixedCachet.title,
      eventCode: freeWithFixedCachet.eventCode,
      venueId: 'venue-1',
      venueName: 'Bar Test 1',
      venueAddress: 'Honduras 4800',
      venueNeighborhood: 'Palermo Soho',
      eventDate: freeWithFixedCachet.date,
      eventStartTime: '20:30',
      eventEndTime: '23:30',
      userId: 'pub-1',
      userName: 'Fan',
      userEmail: 'fan@degira.com',
      partySize: 4,
      totalARS: 0,
      expiresAt: Date.now() + 60000,
      status: 'confirmada',
      createdAt: '2026-11-01T10:00:00Z',
    },
  ];

  const bxFixed = computeEventBorderaux(freeWithFixedCachet, reservations);
  assert.equal(bxFixed.attendees, 4);
  assert.equal(bxFixed.ticketPriceARS, 0);
  assert.equal(bxFixed.grossRevenueARS, 0);
  assert.equal(bxFixed.agreedCachetARS, 65000);
  assert.equal(bxFixed.cachetMode, 'fijo');
  assert.equal(bxFixed.netMarginARS, -65000);

  const bxGorra = computeEventBorderaux(freeWithGorra, []);
  assert.equal(bxGorra.grossRevenueARS, 0);
  assert.equal(bxGorra.agreedCachetARS, 0);
  assert.equal(bxGorra.cachetMode, 'a_la_gorra');
  assert.equal(bxGorra.netMarginARS, 0);
  assert.equal(getEventAgreedCachetTotal(freeWithGorra).hasGorra, true);
});

test('Bar sees events grouped by status including A calificar, and bids grouped by status under each Event', () => {
  const nowMs = new Date('2026-11-30T12:00:00').getTime();
  const evPendingReview = makeEvent({
    id: 'ev-past-rate',
    title: 'Show Finalizado Sin Calificar',
    date: '2026-11-28',
    startTime: '20:00',
    endTime: '23:00',
    status: 'publicada',
    slots: [
      {
        id: 's-pr',
        startTime: '21:00',
        endTime: '22:00',
        requiredMusicians: 2,
        status: 'confirmado',
        assignedMusicianId: 'mus-1',
        assignedMusicianName: 'Músico Test 1',
      },
    ],
  });
  const evProp = makeEvent({ id: 'ev-prop', title: 'Ciclo Propuesta', status: 'propuesta' });
  const evParaPub = makeEvent({ id: 'ev-pp', title: 'Ciclo Listo', status: 'para_publicar' });

  const { byEventId } = getPendingReviewMapForActor({
    role: 'bar',
    activeVenueId: 'venue-1',
    eventProposals: [evPendingReview, evProp, evParaPub],
    liveShows: [],
    publicEventReservations: [],
    reviews360: [],
    nowMs,
  });

  const groupedEvents = groupEventsByDisplayState({
    events: [evPendingReview, evProp, evParaPub],
    pendingReviewByEventId: byEventId,
    nowMs,
  });

  assert.deepEqual(
    groupedEvents.map((g) => g.state),
    ['a_calificar', 'propuesta', 'para_publicar']
  );
  assert.equal(groupedEvents[0].events[0].id, 'ev-past-rate');

  const bids: MusicianSlotBid[] = [
    makeBid({ id: 'b1', eventId: 'ev-prop', slotId: 'slot-1', status: 'pendiente_bar' }),
    makeBid({ id: 'b2', eventId: 'ev-prop', slotId: 'slot-2', status: 'contraoferta_bar' }),
    makeBid({ id: 'b3', eventId: 'ev-pp', slotId: 'slot-1', status: 'aceptada' }),
  ];

  const barHierarchy = groupBarBidsByEventAndStatus({
    bids,
    allBarBids: bids,
    eventProposals: [evPendingReview, evProp, evParaPub],
    pendingReviewByEventId: byEventId,
    nowMs,
  });

  assert.equal(barHierarchy.length, 2);
  const propHierarchy = barHierarchy.find((h) => h.eventId === 'ev-prop')!;
  assert.deepEqual(
    propHierarchy.statusGroups.map((sg) => sg.bucket),
    ['pendientes', 'esperando_musico']
  );
  const ppHierarchy = barHierarchy.find((h) => h.eventId === 'ev-pp')!;
  assert.deepEqual(
    ppHierarchy.statusGroups.map((sg) => sg.bucket),
    ['acordadas']
  );
});

test('Musician sees bar interactions grouped strictly by Local -> Event status (incl A calificar) -> Event -> Status', () => {
  const nowMs = new Date('2026-11-30T12:00:00').getTime();
  const evBar1Open = makeEvent({
    id: 'ev-b1-open',
    venueId: 'venue-1',
    venueName: 'Bar Test 1',
    title: 'Noche Jazz B1',
    date: '2028-11-20',
    status: 'propuesta',
  });
  const evBar1Ended = makeEvent({
    id: 'ev-b1-rate',
    venueId: 'venue-1',
    venueName: 'Bar Test 1',
    title: 'Show Pasado B1',
    date: '2026-11-28',
    startTime: '20:00',
    endTime: '23:00',
    status: 'publicada',
    slots: [
      {
        id: 's-ended',
        startTime: '21:00',
        endTime: '22:00',
        requiredMusicians: 2,
        status: 'confirmado',
        assignedMusicianId: 'mus-1',
        assignedMusicianName: 'Músico Test 1',
      },
    ],
  });
  const evCustomBar = makeEvent({
    id: 'ev-subasta',
    venueId: 'venue-la-subasta',
    venueName: 'La Subasta',
    venueNeighborhood: 'Belgrano',
    title: 'Ciclo Belgrano',
    date: '2028-11-25',
    status: 'propuesta',
  });

  const { byEventId } = getPendingReviewMapForActor({
    role: 'musico',
    activeMusicianId: 'mus-1',
    eventProposals: [evBar1Open, evBar1Ended, evCustomBar],
    liveShows: [],
    publicEventReservations: [],
    reviews360: [],
    nowMs,
  });

  const bids: MusicianSlotBid[] = [
    makeBid({ id: 'mb-1', eventId: 'ev-b1-open', musicianId: 'mus-1', status: 'contraoferta_bar' }),
    makeBid({ id: 'mb-2', eventId: 'ev-b1-open', musicianId: 'mus-1', status: 'pendiente_bar' }),
    makeBid({ id: 'mb-3', eventId: 'ev-b1-rate', musicianId: 'mus-1', status: 'aceptada' }),
    makeBid({ id: 'mb-4', eventId: 'ev-subasta', musicianId: 'mus-1', status: 'pendiente_bar' }),
  ];

  const byLocal = groupMusicianInteractionsByVenueEventAndStatus({
    musicianId: 'mus-1',
    slotBids: bids,
    legacyApplications: [
      {
        id: 'leg-1',
        callId: 'call-b2',
        callVenueId: 'venue-2',
        callVenue: 'Bar Test 2',
        callDate: '2028-12-01',
        callNeighborhood: 'San Telmo',
        musicianId: 'mus-1',
        musicianName: 'Músico Test 1',
        musicianAvatar: '',
        genres: ['Jazz'],
        format: 'Trío',
        proposedCachetARS: 60000,
        note: 'Propuesta legacy',
        demoTrackTitle: 'Demo',
        status: 'pendiente',
        createdAt: '2026-11-01',
      },
    ],
    eventProposals: [evBar1Open, evBar1Ended, evCustomBar],
    venues: sampleVenues,
    pendingReviewByEventId: byEventId,
    nowMs,
  });

  assert.equal(byLocal.length, 3);
  const bar1Group = byLocal.find((g) => g.venueId === 'venue-1')!;
  assert.equal(bar1Group.pendingReviewCount, 1);
  assert.deepEqual(
    bar1Group.eventsByState.map((s) => s.state),
    ['a_calificar', 'propuesta']
  );

  const openEv = bar1Group.eventsByState[1].events[0];
  assert.deepEqual(
    openEv.statusGroups.map((sg) => sg.bucket),
    ['contraoferta', 'pendientes']
  );

  const subastaGroup = byLocal.find((g) => g.venueId === 'venue-la-subasta')!;
  assert.equal(subastaGroup.venueName, 'La Subasta');
  assert.equal(subastaGroup.eventsCount, 1);
});

test('Spectator ONLY sees Bar-published events in Cartelera & history, and reservations grouped by Event & status incl A calificar', () => {
  const nowMs = new Date('2026-11-30T12:00:00').getTime();
  const evUnpublished = makeEvent({ id: 'ev-draft', title: 'Borrador Interno', status: 'propuesta' });
  const evReady = makeEvent({ id: 'ev-ready', title: 'Sin Publicar Todavia', status: 'para_publicar' });
  const evCancelled = makeEvent({ id: 'ev-canc', title: 'Cancelado', status: 'cancelada' });
  const evPublished = makeEvent({ id: 'ev-pub', title: 'Show Cartelera', date: '2028-12-10', status: 'publicada' });
  const evEndedPaid = makeEvent({
    id: 'ev-ended',
    title: 'Show Ya Visto',
    date: '2026-11-28',
    startTime: '20:00',
    endTime: '23:00',
    status: 'publicada',
  });

  const cartelera = getSpectatorCarteleraEvents(
    [evUnpublished, evReady, evCancelled, evPublished, evEndedPaid],
    nowMs
  );
  assert.deepEqual(cartelera.map((e) => e.id), ['ev-pub']);

  const history = getSpectatorVenueHistoryEvents(
    [evUnpublished, evReady, evCancelled, evPublished, evEndedPaid],
    'venue-1'
  );
  assert.deepEqual(history.map((e) => e.id), ['ev-pub', 'ev-ended']);

  const publicRes: PublicEventReservation[] = [
    {
      id: 'pr-1',
      eventId: 'ev-ended',
      eventTitle: evEndedPaid.title,
      eventCode: evEndedPaid.eventCode,
      venueId: 'venue-1',
      venueName: 'Bar Test 1',
      venueAddress: 'Honduras 4800',
      venueNeighborhood: 'Palermo Soho',
      eventDate: evEndedPaid.date,
      eventStartTime: '20:00',
      eventEndTime: '23:00',
      userId: 'pub-1',
      userName: 'Espectador',
      userEmail: 'pub@degira.com',
      partySize: 2,
      totalARS: 16000,
      expiresAt: nowMs - 10000,
      status: 'confirmada',
      createdAt: '2026-11-20T10:00:00Z',
    },
    {
      id: 'pr-2',
      eventId: 'ev-ended',
      eventTitle: evEndedPaid.title,
      eventCode: evEndedPaid.eventCode,
      venueId: 'venue-1',
      venueName: 'Bar Test 1',
      venueAddress: 'Honduras 4800',
      venueNeighborhood: 'Palermo Soho',
      eventDate: evEndedPaid.date,
      eventStartTime: '20:00',
      eventEndTime: '23:00',
      userId: 'pub-1',
      userName: 'Espectador',
      userEmail: 'pub@degira.com',
      partySize: 1,
      totalARS: 8000,
      expiresAt: nowMs - 10000,
      status: 'cancelada',
      rejectionReason: 'Comprobante ilegible',
      createdAt: '2026-11-20T10:05:00Z',
    },
  ];
  const legacyRes: SpectatorReservation[] = [];
  const reviews360: EventReview360[] = [];

  const { byEventId } = getPendingReviewMapForActor({
    role: 'espectador',
    activePublicUserId: 'pub-1',
    eventProposals: [evEndedPaid, evPublished],
    liveShows: [],
    publicEventReservations: publicRes,
    reviews360,
    nowMs,
  });

  const grouped = groupSpectatorReservationsByEventAndStatus({
    publicEventReservations: publicRes,
    legacyReservations: legacyRes,
    eventProposals: [evEndedPaid, evPublished],
    pendingReviewByEventId: byEventId,
    nowMs,
  });

  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].eventDisplayState, 'a_calificar');
  assert.deepEqual(
    grouped[0].statusGroups.map((s) => s.bucket),
    ['confirmada', 'rechazada']
  );
});

test('Cascading filter builders dynamically scope counts, child dropdown options, and auto-switch empty status', () => {
  const nowMs = new Date('2026-11-30T12:00:00').getTime();
  const evOpenB1 = makeEvent({
    id: 'ev-b1-open',
    venueId: 'venue-1',
    venueName: 'Bar Test 1',
    venueNeighborhood: 'Palermo Soho',
    title: 'Jazz Abierto',
    date: '2028-11-20',
    status: 'propuesta',
    targetGenres: ['Jazz'],
  });
  const evClosedSubasta = makeEvent({
    id: 'ev-sub-closed',
    venueId: 'venue-subasta',
    venueName: 'La Subasta',
    venueNeighborhood: 'San Telmo',
    title: 'Cantante Una',
    date: '2028-11-25',
    status: 'publicada',
    targetGenres: ['Rock'],
    slots: [
      {
        id: 'sc',
        startTime: '21:00',
        endTime: '22:00',
        requiredMusicians: 2,
        status: 'confirmado',
        assignedMusicianId: 'mus-1',
        assignedMusicianName: 'Músico Test 1',
      },
    ],
  });
  const evPastRateB1 = makeEvent({
    id: 'ev-b1-past',
    venueId: 'venue-1',
    venueName: 'Bar Test 1',
    venueNeighborhood: 'Palermo Soho',
    title: 'Show Pasado',
    date: '2026-11-28',
    startTime: '20:00',
    endTime: '22:00',
    status: 'publicada',
    slots: [
      {
        id: 'sp',
        startTime: '20:30',
        endTime: '21:30',
        requiredMusicians: 2,
        status: 'confirmado',
        assignedMusicianId: 'mus-1',
        assignedMusicianName: 'Músico Test 1',
      },
    ],
  });

  const { byEventId } = getPendingReviewMapForActor({
    role: 'musico',
    activeMusicianId: 'mus-1',
    eventProposals: [evOpenB1, evClosedSubasta, evPastRateB1],
    liveShows: [],
    publicEventReservations: [],
    reviews360: [],
    nowMs,
  });

  const evUnagreedSubasta = makeEvent({
    id: 'ev-sub-other',
    venueId: 'venue-other',
    venueName: 'Otro Bar',
    date: '2028-11-28',
    status: 'publicada',
    slots: [
      {
        id: 'so',
        startTime: '20:30',
        endTime: '21:30',
        requiredMusicians: 2,
        status: 'confirmado',
        assignedMusicianId: 'mus-2',
        assignedMusicianName: 'Músico Test 2',
      },
    ],
  });

  // 1. OpenCalls Musician cascade: 3 statuses only (abiertas, cerradas agreed, a_calificar agreed);
  // unagreed published/archived events are excluded from both status counts and venueOptions!
  const classify = (p: EventProposal): 'abiertas' | 'cerradas' | null => {
    if (p.date === '2026-11-28') return null; // archived past event -> only in a_calificar if agreed
    if (p.status === 'propuesta') return 'abiertas';
    if (p.status === 'publicada' && p.slots.some((s) => s.assignedMusicianId === 'mus-1')) {
      return 'cerradas';
    }
    return null;
  };
  const subastaCascade = buildOpenCallsMusicianCascade({
    eventProposals: [evOpenB1, evClosedSubasta, evPastRateB1, evUnagreedSubasta],
    venues: sampleVenues,
    pendingReviewByEventId: byEventId,
    classifyProposal: classify,
    selectedVenueId: 'venue-subasta',
    selectedStatus: 'abiertas',
    selectedEventId: 'ev-b1-open',
  });
  assert.deepEqual(
    subastaCascade.statusOptions.map((o) => o.value),
    ['abiertas', 'cerradas', 'a_calificar']
  );
  assert.equal(subastaCascade.venueOptions.find((o) => o.value === 'todos')?.count, 3);
  assert.equal(subastaCascade.venueOptions.some((o) => o.value === 'venue-other'), false);
  assert.equal(subastaCascade.effectiveStatus, 'cerradas');
  assert.equal(subastaCascade.effectiveEventId, 'todos');
  assert.equal(subastaCascade.statusOptions.find((o) => o.value === 'abiertas')?.count, 0);
  assert.equal(subastaCascade.statusOptions.find((o) => o.value === 'cerradas')?.count, 1);
  assert.deepEqual(
    subastaCascade.eventOptions.map((o) => o.value),
    ['todos', 'ev-sub-closed']
  );

  // 1b. When Todos los locales is selected and abiertas is 0, auto-switch to first non-empty state (cerradas)
  const todosOnlyClosedCascade = buildOpenCallsMusicianCascade({
    eventProposals: [evClosedSubasta],
    venues: sampleVenues,
    pendingReviewByEventId: new Map(),
    classifyProposal: classify,
    selectedVenueId: 'todos',
    selectedStatus: 'abiertas',
    selectedEventId: 'todos',
  });
  assert.equal(todosOnlyClosedCascade.effectiveStatus, 'cerradas');
  assert.equal(todosOnlyClosedCascade.filteredProposals.length, 1);
  assert.equal(todosOnlyClosedCascade.filteredProposals[0]?.id, 'ev-sub-closed');

  // 2. OpenCalls Bar cascade: selecting 'propuesta' filters eventOptions and resets stale eventId
  const barOcCascade = buildOpenCallsBarCascade({
    barScopedEvents: [evOpenB1, evPastRateB1],
    pendingReviewByEventId: byEventId,
    selectedStatus: 'propuesta',
    selectedEventId: 'ev-b1-past',
    nowMs,
  });
  assert.equal(barOcCascade.effectiveEventId, 'todos');
  assert.deepEqual(
    barOcCascade.eventOptions.map((o) => o.value),
    ['todos', 'ev-b1-open']
  );

  // 3. Bar Bids & Bar Profile cascades
  const barBids: MusicianSlotBid[] = [
    makeBid({ id: 'b-open', eventId: 'ev-b1-open', status: 'pendiente_bar' }),
    makeBid({ id: 'b-past', eventId: 'ev-b1-past', status: 'aceptada' }),
  ];
  const barHierarchies = groupBarBidsByEventAndStatus({
    bids: barBids,
    allBarBids: barBids,
    eventProposals: [evOpenB1, evPastRateB1],
    pendingReviewByEventId: byEventId,
    nowMs,
  });
  const barBidsCascade = buildBarBidsCascade({
    allEventHierarchies: barHierarchies,
    selectedEventState: 'propuesta',
    selectedEventId: 'ev-b1-past',
    selectedBidStatus: 'todas',
  });
  assert.equal(barBidsCascade.effectiveEventId, 'todos');
  assert.equal(barBidsCascade.bidStatusOptions.find((o) => o.value === 'pendientes')?.count, 1);
  assert.equal(barBidsCascade.bidStatusOptions.find((o) => o.value === 'acordadas')?.count, 0);

  const barStateGroups = groupEventsByDisplayState({
    events: [evOpenB1, evPastRateB1],
    pendingReviewByEventId: byEventId,
    nowMs,
  });
  const barProfileCascade = buildBarProfileEventsCascade({
    allStateGroups: barStateGroups,
    slotBids: barBids,
    eventProposals: [evOpenB1, evPastRateB1],
    pendingReviewByEventId: byEventId,
    selectedEventState: 'a_calificar',
    selectedEventId: 'todos',
    selectedBidStatus: 'todas',
    nowMs,
  });
  assert.deepEqual(
    barProfileCascade.eventOptions.map((o) => o.value),
    ['todos', 'ev-b1-past']
  );

  // 4. Musician Interactions cascade
  const venueGroups = groupMusicianInteractionsByVenueEventAndStatus({
    musicianId: 'mus-1',
    slotBids: barBids,
    legacyApplications: [],
    eventProposals: [evOpenB1, evPastRateB1],
    venues: sampleVenues,
    pendingReviewByEventId: byEventId,
    nowMs,
  });
  const musCascade = buildMusicianInteractionsCascade({
    allVenueGroups: venueGroups,
    selectedVenueId: 'venue-1',
    selectedEventState: 'a_calificar',
    selectedEventId: 'todos',
    selectedBidStatus: 'todas',
  });
  assert.equal(musCascade.eventOptions.length, 2);
  assert.equal(musCascade.bidStatusOptions.find((o) => o.value === 'acordadas')?.count, 1);
  assert.equal(musCascade.bidStatusOptions.find((o) => o.value === 'pendientes')?.count, 0);

  // 5. Spectator Reservations cascade
  const specGroups = groupSpectatorReservationsByEventAndStatus({
    publicEventReservations: [
      {
        id: 'sr-1',
        eventId: 'ev-b1-past',
        eventTitle: evPastRateB1.title,
        eventCode: evPastRateB1.eventCode,
        venueId: 'venue-1',
        venueName: 'Bar Test 1',
        venueAddress: 'Honduras 4800',
        venueNeighborhood: 'Palermo Soho',
        eventDate: evPastRateB1.date,
        eventStartTime: '20:00',
        eventEndTime: '22:00',
        userId: 'pub-1',
        userName: 'Espectador',
        userEmail: 'pub@degira.com',
        partySize: 2,
        totalARS: 10000,
        expiresAt: nowMs - 5000,
        status: 'confirmada',
        createdAt: '2026-11-01T10:00:00Z',
      },
    ],
    legacyReservations: [],
    eventProposals: [evPastRateB1],
    pendingReviewByEventId: byEventId,
    nowMs,
  });
  const specCascade = buildSpectatorReservationsCascade({
    allEventGroups: specGroups,
    selectedEventState: 'publicada',
    selectedEventKey: 'todos',
    selectedResStatus: 'todas',
  });
  assert.equal(specCascade.effectiveEventState, 'todos');
  assert.equal(specCascade.filteredEventGroups.length, 1);

  // 6. Catalog Barrio -> Local -> Género cascade
  const catCascade = buildCatalogCascadingFilters({
    publishedEvents: [evOpenB1, evClosedSubasta],
    neighborhoods: ['Todos', 'Palermo Soho', 'San Telmo'],
    genres: ['Todos', 'Jazz', 'Rock'],
    selectedNeighborhood: 'San Telmo',
    selectedVenueId: 'venue-1',
    selectedGenre: 'Jazz',
  });
  assert.equal(catCascade.effectiveVenueId, 'todos');
  assert.equal(catCascade.effectiveGenre, 'Todos');
  assert.deepEqual(
    catCascade.venueOptions.map((v) => v.value),
    ['todos', 'venue-subasta']
  );
  assert.equal(catCascade.genreOptions.find((g) => g.value === 'Rock')?.count, 1);
  assert.equal(catCascade.genreOptions.find((g) => g.value === 'Jazz')?.count, 0);
});

test('Past-date legacy VenueOpenCall application moves out of Pendientes into Archivados & Cerradas / Archivadas', () => {
  const nowMs = new Date('2026-12-01T10:00:00').getTime();
  const pastApp = {
    id: 'app-nov20',
    callId: 'call-nov20',
    callVenueId: 'venue-1',
    callVenue: 'Bar Test 1',
    callDate: '2026-11-20',
    callNeighborhood: 'Palermo Soho',
    callShowTime: '21:30',
    callStatus: 'abierta' as const,
    musicianId: 'mus-1',
    musicianName: 'Músico Test 1',
    musicianAvatar: '',
    genres: ['Jazz' as const],
    format: 'Trío',
    proposedCachetARS: 120000,
    note: 'Estamos con el trío listos para tocar el viernes 20.',
    demoTrackTitle: 'Midnight Sessions (Live Demo)',
    status: 'pendiente' as const,
    createdAt: '2026-11-15',
  };

  assert.equal(isLegacyCallArchived(pastApp, nowMs), true);
  assert.equal(classifyLegacyApplicationBucket(pastApp, nowMs), 'cerradas_archivadas');

  const allGroups = groupMusicianInteractionsByVenueEventAndStatus({
    musicianId: 'mus-1',
    slotBids: [],
    legacyApplications: [pastApp],
    eventProposals: [],
    venues: sampleVenues,
    pendingReviewByEventId: new Map(),
    nowMs,
  });

  assert.equal(allGroups.length, 1);
  assert.deepEqual(
    allGroups[0].eventsByState.map((s) => s.state),
    ['archivado']
  );

  const pendCascade = buildMusicianInteractionsCascade({
    allVenueGroups: allGroups,
    selectedVenueId: 'todos',
    selectedEventState: 'todos',
    selectedEventId: 'todos',
    selectedBidStatus: 'pendientes',
    nowMs,
  });
  assert.equal(pendCascade.bidStatusOptions.find((o) => o.value === 'pendientes')?.count, 0);
  assert.equal(pendCascade.bidStatusOptions.find((o) => o.value === 'cerradas_archivadas')?.count, 1);
  assert.equal(pendCascade.filteredVenueGroups.length, 0);

  const archCascade = buildMusicianInteractionsCascade({
    allVenueGroups: allGroups,
    selectedVenueId: 'todos',
    selectedEventState: 'todos',
    selectedEventId: 'todos',
    selectedBidStatus: 'cerradas_archivadas',
    nowMs,
  });
  assert.equal(archCascade.filteredVenueGroups.length, 1);
});
