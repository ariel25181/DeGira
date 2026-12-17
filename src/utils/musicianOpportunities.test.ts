import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptProposalVersionTransition,
  closeOpportunityWithoutAgreementTransition,
  computeExtendedBorderaux,
  counterBarProposalTransition,
  createMusicianOpportunityState,
  expireStaleOpportunitiesAndProposals,
  formatEconomicTermsSummary,
  formatEventOrBidRemuneration,
  publishMusicianOpportunityTransition,
  rejectBarProposalTransition,
  sanitizeEconomicTermsForMode,
  submitBarProposalTransition,
  validateEconomicTerms,
  withdrawBarProposalTransition,
  withdrawMusicianOpportunityTransition,
} from './musicianOpportunities.ts';
import type {
  EconomicTerms,
  EventProposal,
  PublicEventReservation,
  VenueProfile,
} from '../types/index.ts';
import { offsetIsoDate } from './bookingLogic.ts';

function makeVenue(id: string, ownerBarId: string, name: string): VenueProfile {
  return {
    id,
    ownerBarId,
    name,
    type: 'Club de Jazz',
    address: 'Honduras 4800',
    neighborhood: 'Palermo Soho',
    coverPhoto: 'https://example.com/v.jpg',
    photos: ['https://example.com/v.jpg'],
    bio: 'Sala de prueba',
    capacity: 120,
    backline: ['Batería', 'Consola 16ch'],
    acousticCharacteristics: 'Acústica tratada',
    hospitality: 'Camarín y cena',
    rating: 4.8,
    reviewCount: 5,
    ratingBreakdown: { soundQuality: 5, paymentReliability: 5, hospitality: 5, respect: 5 },
    reviews: [],
  };
}

describe('Musician Opportunities, Percentage Remuneration & Bilateral Confirmation', () => {
  const futureDate = offsetIsoDate(15);
  const futureDeadline = `${offsetIsoDate(10)}T23:59:00-03:00`;
  const proposalExpiry = `${offsetIsoDate(12)}T23:59:00-03:00`;
  const nowMs = Date.now();

  it('rejects opportunity creation on behalf of another musician and enforces draft -> publish flow', () => {
    const unauthorized = createMusicianOpportunityState({
      actorMusicianId: 'mus-2',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Cuarteto Uno',
        title: 'Noche de Jazz Modal',
        description: 'Presentación de disco',
        genreOrType: 'Jazz',
        desiredDate: futureDate,
        desiredStartTime: '21:00',
        desiredEndTime: '23:00',
        estimatedDurationMinutes: 90,
        membersCount: 4,
        technicalRequirements: '4 micrófonos, piano',
        estimatedCapacity: 80,
        publicEntryMode: 'paga',
        expectedTicketPriceARS: 9000,
        expectedEconomicTerms: {
          remunerationMode: 'porcentaje_entradas',
          percentageConfig: {
            percentage: null,
            isPendingNegotiation: true,
            beneficiaryParty: 'musico',
            calculationBase: 'ingresos_netos_cargos',
            includeServiceFees: false,
            promoTicketsPolicy: 'excluidas',
            refundsPolicy: 'descontar_devoluciones',
            settlementTiming: 'post_evento_24h',
            currency: 'ARS',
          },
          currency: 'ARS',
        },
        proposalsDeadlineAt: futureDeadline,
        publishImmediately: false,
      },
    });
    assert.equal(unauthorized.ok, false);

    // Musicians cannot create paid opportunities under Cuenta y Orden
    const paidRejected = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Cuarteto Uno',
        title: 'Noche de Jazz Modal',
        description: 'Presentación de disco',
        genreOrType: 'Jazz',
        desiredDate: futureDate,
        desiredStartTime: '21:00',
        desiredEndTime: '23:00',
        estimatedDurationMinutes: 90,
        membersCount: 4,
        technicalRequirements: '4 micrófonos, piano',
        estimatedCapacity: 80,
        publicEntryMode: 'paga',
        expectedTicketPriceARS: 9000,
        expectedEconomicTerms: { remunerationMode: 'a_definir', currency: 'ARS' },
        proposalsDeadlineAt: futureDeadline,
        publishImmediately: false,
      },
    });
    assert.equal(paidRejected.ok, false);

    const draftRes = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Cuarteto Uno',
        title: 'Noche de Jazz Modal',
        description: 'Presentación de disco',
        genreOrType: 'Jazz',
        desiredDate: futureDate,
        desiredStartTime: '21:00',
        desiredEndTime: '23:00',
        estimatedDurationMinutes: 90,
        membersCount: 4,
        technicalRequirements: '4 micrófonos, piano',
        estimatedCapacity: 80,
        publicEntryMode: 'gratuita',
        expectedTicketPriceARS: 0,
        expectedEconomicTerms: {
          remunerationMode: 'fijo',
          fixedCachetARS: 60000,
          currency: 'ARS',
        },
        proposalsDeadlineAt: futureDeadline,
        publishImmediately: false,
      },
    });

    assert.equal(draftRes.ok, true);
    assert.equal(draftRes.opportunity?.status, 'borrador');

    // Bars cannot submit proposals on a draft opportunity
    const venue1 = makeVenue('venue-1', 'bar-1', 'Thelonious Test');
    const blockedOnDraft = submitBarProposalTransition({
      opportunity: draftRes.opportunity!,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'paga',
      ticketPriceARS: 9000,
      economicTerms: {
        remunerationMode: 'porcentaje_entradas',
        percentageConfig: {
          percentage: 70,
          isPendingNegotiation: false,
          beneficiaryParty: 'musico',
          calculationBase: 'ingresos_netos_cargos',
          includeServiceFees: false,
          promoTicketsPolicy: 'excluidas',
          refundsPolicy: 'descontar_devoluciones',
          settlementTiming: 'post_evento_24h',
          currency: 'ARS',
        },
        currency: 'ARS',
      },
      additionalConditions: 'Sonido incluido',
      expiresAt: proposalExpiry,
      eventProposals: [],
      nowMs,
    });
    assert.equal(blockedOnDraft.ok, false);

    // Publish transition
    const pubRes = publishMusicianOpportunityTransition({
      opportunity: draftRes.opportunity!,
      actorMusicianId: 'mus-1',
      actorName: 'Cuarteto Uno',
      nowMs,
    });
    assert.equal(pubRes.ok, true);
    assert.equal(pubRes.updatedOpportunity?.status, 'publicada');
  });

  it('validates economic rules: $0 gorra lock, percentage bounds, multi-beneficiary <=100%, mixto >=2 components, and mode switch cleanup', () => {
    // 1. A la gorra rejects non-zero ticket and sanitizes stale fields
    const gorraInvalid = validateEconomicTerms({
      terms: { remunerationMode: 'a_la_gorra', hatEnabled: true, currency: 'ARS' },
      publicEntryMode: 'a_la_gorra',
      ticketPriceARS: 5000,
      phase: 'opportunity_publish',
    });
    assert.equal(gorraInvalid.valid, false);

    const sanitizedToFijo = sanitizeEconomicTermsForMode(
      {
        remunerationMode: 'fijo',
        fixedCachetARS: 60000,
        hatEnabled: true,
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
      'paga'
    );
    assert.equal(sanitizedToFijo.percentageConfig, undefined);
    assert.equal(sanitizedToFijo.hatEnabled, false);
    assert.equal(sanitizedToFijo.fixedCachetARS, 60000);

    // 2. Rejects > 100% or < 0%
    const over100 = validateEconomicTerms({
      terms: {
        remunerationMode: 'porcentaje_entradas',
        percentageConfig: {
          percentage: 105,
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
      publicEntryMode: 'paga',
      ticketPriceARS: 5000,
      phase: 'proposal_submit',
    });
    assert.equal(over100.valid, false);

    // 3. Rejects multi-beneficiary sum > 100% and duplicate beneficiary
    const multiOver100 = validateEconomicTerms({
      terms: {
        remunerationMode: 'porcentaje_entradas',
        percentageConfig: {
          percentage: 70,
          isPendingNegotiation: false,
          beneficiaryParty: 'musico',
          additionalShares: [{ beneficiaryParty: 'productor', percentage: 35 }],
          calculationBase: 'ingresos_netos_cargos',
          includeServiceFees: false,
          promoTicketsPolicy: 'excluidas',
          refundsPolicy: 'descontar_devoluciones',
          settlementTiming: 'post_evento_24h',
          currency: 'ARS',
        },
        currency: 'ARS',
      },
      publicEntryMode: 'paga',
      ticketPriceARS: 5000,
      phase: 'confirm_agreement',
    });
    assert.equal(multiOver100.valid, false);

    const dupBeneficiary = validateEconomicTerms({
      terms: {
        remunerationMode: 'porcentaje_entradas',
        percentageConfig: {
          percentage: 60,
          isPendingNegotiation: false,
          beneficiaryParty: 'musico',
          additionalShares: [{ beneficiaryParty: 'Musico', percentage: 20 }],
          calculationBase: 'ingresos_netos_cargos',
          includeServiceFees: false,
          promoTicketsPolicy: 'excluidas',
          refundsPolicy: 'descontar_devoluciones',
          settlementTiming: 'post_evento_24h',
          currency: 'ARS',
        },
        currency: 'ARS',
      },
      publicEntryMode: 'paga',
      ticketPriceARS: 5000,
      phase: 'confirm_agreement',
    });
    assert.equal(dupBeneficiary.valid, false);

    // 4. Mixto with < 2 active components fails
    const invalidMixto = validateEconomicTerms({
      terms: {
        remunerationMode: 'mixto',
        fixedCachetARS: 40000,
        hatEnabled: false,
        currency: 'ARS',
      },
      publicEntryMode: 'paga',
      ticketPriceARS: 5000,
      phase: 'proposal_submit',
    });
    assert.equal(invalidMixto.valid, false);

    // 5. Free public entry with fixed cachet is valid
    const freePlusFixed = validateEconomicTerms({
      terms: { remunerationMode: 'fijo', fixedCachetARS: 85000, currency: 'ARS' },
      publicEntryMode: 'gratuita',
      ticketPriceARS: 0,
      phase: 'confirm_agreement',
    });
    assert.equal(freePlusFixed.valid, true);
  });

  it('enforces owned venue, schedule conflicts, versioned negotiation, bilateral acceptance, competing inactivation, and para_publicar materialization', () => {
    const venue1 = makeVenue('venue-1', 'bar-1', 'Thelonious Test');
    const venue2 = makeVenue('venue-2', 'bar-2', 'Café Vinilo Test');

    const oppRes = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Cuarteto Uno',
        title: 'Show Especial Invierno',
        description: 'Repertorio original',
        genreOrType: 'Jazz',
        desiredDate: futureDate,
        desiredStartTime: '21:00',
        desiredEndTime: '23:00',
        estimatedDurationMinutes: 90,
        membersCount: 4,
        technicalRequirements: 'Sonido completo',
        estimatedCapacity: 100,
        publicEntryMode: 'gratuita',
        expectedTicketPriceARS: 0,
        expectedEconomicTerms: {
          remunerationMode: 'a_definir',
          currency: 'ARS',
        },
        proposalsDeadlineAt: futureDeadline,
        publishImmediately: true,
      },
    });
    assert.equal(oppRes.ok, true);
    let opp = oppRes.opportunity!;

    // Reject bar proposal without owning the venue
    const unownedVenueProp = submitBarProposalTransition({
      opportunity: opp,
      venue: venue2,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'paga',
      ticketPriceARS: 10000,
      economicTerms: {
        remunerationMode: 'porcentaje_entradas',
        percentageConfig: {
          percentage: 70,
          isPendingNegotiation: false,
          beneficiaryParty: 'musico',
          calculationBase: 'ingresos_netos_cargos',
          includeServiceFees: false,
          promoTicketsPolicy: 'excluidas',
          refundsPolicy: 'descontar_devoluciones',
          settlementTiming: 'post_evento_24h',
          currency: 'ARS',
        },
        currency: 'ARS',
      },
      additionalConditions: '',
      expiresAt: proposalExpiry,
      eventProposals: [],
      nowMs,
    });
    assert.equal(unownedVenueProp.ok, false);

    // Detect venue schedule conflict
    const conflictingEvent: EventProposal = {
      id: 'ev-conflict',
      venueId: 'venue-1',
      venueName: 'Thelonious Test',
      venueAddress: 'Honduras 4800',
      venueNeighborhood: 'Palermo Soho',
      venuePhoto: '',
      title: 'Otro Show en Misma Hora',
      date: futureDate,
      startTime: '21:30',
      endTime: '23:30',
      totalCapacity: 100,
      remainingCapacity: 100,
      baseCachetARS: 50000,
      targetGenres: ['Jazz'],
      slots: [],
      rider: { stageSize: '5x4', soundSystem: 'PA', micCount: 4, backline: [], lighting: 'LED' },
      status: 'publicada',
      eventCode: 'DG-CONF-1111',
      createdAt: new Date(nowMs).toISOString(),
    };
    const conflictProp = submitBarProposalTransition({
      opportunity: opp,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'paga',
      ticketPriceARS: 10000,
      economicTerms: {
        remunerationMode: 'fijo',
        fixedCachetARS: 80000,
        currency: 'ARS',
      },
      additionalConditions: '',
      expiresAt: proposalExpiry,
      eventProposals: [conflictingEvent],
      nowMs,
    });
    assert.equal(conflictProp.ok, false);

    // Submit valid Bar 1 proposal (v1) and competing Bar 2 proposal (v1)
    const prop1Res = submitBarProposalTransition({
      opportunity: opp,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'paga',
      ticketPriceARS: 10000,
      economicTerms: {
        remunerationMode: 'porcentaje_entradas',
        percentageConfig: {
          percentage: 70,
          isPendingNegotiation: false,
          beneficiaryParty: 'musico',
          calculationBase: 'ingresos_netos_cargos',
          includeServiceFees: false,
          promoTicketsPolicy: 'excluidas',
          refundsPolicy: 'descontar_devoluciones',
          settlementTiming: 'post_evento_24h',
          currency: 'ARS',
        },
        currency: 'ARS',
      },
      additionalConditions: 'Incluye prueba 19hs',
      expiresAt: proposalExpiry,
      eventProposals: [],
      nowMs: nowMs + 1000,
    });
    assert.equal(prop1Res.ok, true);
    opp = prop1Res.updatedOpportunity!;
    let prop1 = prop1Res.proposal!;
    assert.equal(opp.status, 'con_propuestas');
    assert.equal(prop1.currentVersion, 1);

    const prop2Res = submitBarProposalTransition({
      opportunity: opp,
      venue: venue2,
      barOwnerId: 'bar-2',
      barOwnerName: 'Bar Dos',
      ownedVenueIds: new Set(['venue-2']),
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'paga',
      ticketPriceARS: 8000,
      economicTerms: {
        remunerationMode: 'fijo',
        fixedCachetARS: 75000,
        currency: 'ARS',
      },
      additionalConditions: 'Cena incluida',
      expiresAt: proposalExpiry,
      eventProposals: [],
      nowMs: nowMs + 2000,
    });
    assert.equal(prop2Res.ok, true);
    opp = prop2Res.updatedOpportunity!;
    const prop2 = prop2Res.proposal!;

    // Musician counter-offers Bar 1 proposal -> v2 (Mixto: $30,000 + 40%)
    const counterRes = counterBarProposalTransition({
      opportunity: opp,
      proposal: prop1,
      actor: 'musico',
      actorId: 'mus-1',
      actorName: 'Cuarteto Uno',
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'paga',
      ticketPriceARS: 10000,
      economicTerms: {
        remunerationMode: 'mixto',
        fixedCachetARS: 30000,
        percentageConfig: {
          percentage: 40,
          isPendingNegotiation: false,
          beneficiaryParty: 'musico',
          calculationBase: 'ingresos_netos_cargos',
          includeServiceFees: false,
          promoTicketsPolicy: 'excluidas',
          refundsPolicy: 'descontar_devoluciones',
          settlementTiming: 'post_evento_24h',
          currency: 'ARS',
        },
        currency: 'ARS',
      },
      additionalConditions: 'Incluye prueba 19hs + estacionamiento',
      note: 'Preferimos mixto con piso fijo',
      eventProposals: [],
      nowMs: nowMs + 3000,
    });
    assert.equal(counterRes.ok, true);
    opp = counterRes.updatedOpportunity!;
    prop1 = counterRes.updatedProposal!;
    assert.equal(opp.status, 'en_negociacion');
    assert.equal(prop1.currentVersion, 2);
    assert.equal(prop1.versions.length, 2);

    // Stale version acceptance rejected
    const staleAccept = acceptProposalVersionTransition({
      opportunity: opp,
      proposal: prop1,
      allProposalsForOpportunity: [prop1, prop2],
      actor: 'bar',
      actorId: 'bar-1',
      actorName: 'Bar Uno',
      targetVersion: 1,
      venue: venue1,
      eventProposals: [],
      nowMs: nowMs + 4000,
    });
    assert.equal(staleAccept.ok, false);

    // Step 1 of bilateral confirmation: Bar accepts v2 -> aceptada_parcial / propuesta_seleccionada (no event yet)
    const barAccept = acceptProposalVersionTransition({
      opportunity: opp,
      proposal: prop1,
      allProposalsForOpportunity: [prop1, prop2],
      actor: 'bar',
      actorId: 'bar-1',
      actorName: 'Bar Uno',
      targetVersion: 2,
      venue: venue1,
      eventProposals: [],
      nowMs: nowMs + 5000,
    });
    assert.equal(barAccept.ok, true);
    assert.equal(barAccept.bilaterallyConfirmed, false);
    assert.equal(barAccept.createdEvent, undefined);
    opp = barAccept.updatedOpportunity!;
    prop1 = barAccept.updatedProposal!;
    assert.equal(opp.status, 'propuesta_seleccionada');
    assert.equal(prop1.status, 'aceptada_parcial');

    // Step 2 of bilateral confirmation: Musician confirms v2 -> confirmada + EventProposal in para_publicar
    const musConfirm = acceptProposalVersionTransition({
      opportunity: opp,
      proposal: prop1,
      allProposalsForOpportunity: [prop1, prop2],
      actor: 'musico',
      actorId: 'mus-1',
      actorName: 'Cuarteto Uno',
      targetVersion: 2,
      venue: venue1,
      eventProposals: [],
      nowMs: nowMs + 6000,
    });
    assert.equal(musConfirm.ok, true);
    assert.equal(musConfirm.bilaterallyConfirmed, true);
    assert.equal(musConfirm.updatedOpportunity?.status, 'confirmada');
    assert.equal(musConfirm.updatedProposal?.status, 'confirmada');
    assert.equal(
      musConfirm.updatedCompetingProposals?.find((p) => p.id === prop2.id)?.status,
      'no_disponible'
    );

    const createdEv = musConfirm.createdEvent!;
    assert.equal(createdEv.status, 'para_publicar');
    assert.equal(createdEv.originType, 'musico');
    assert.equal(createdEv.originOpportunityId, opp.id);
    assert.equal(createdEv.acceptedProposalId, prop1.id);
    assert.equal(createdEv.acceptedEconomicVersion, 2);
    assert.equal(createdEv.agreedEconomicTerms?.fixedCachetARS, 30000);
    assert.equal(createdEv.agreedEconomicTerms?.percentageConfig?.percentage, 40);
  });

  it('enforces 1-3 demo links, 1-3 dates x 1-3 slots, Bar slot matching, and Creator Final Approval rule', () => {
    const venue1 = makeVenue('venue-1', 'bar-1', 'Thelonious Test');
    const dateA = offsetIsoDate(15);
    const dateB = offsetIsoDate(18);

    // Rejects >3 demo links or invalid URL
    const badDemos = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Cuarteto Uno',
        title: 'Show Con Demos',
        membersCount: 3,
        technicalRequirements: 'Equipos propios',
        demoLinks: ['not-a-url'],
        proposedDates: [
          { id: 'd1', date: dateA, slots: [{ id: 's1', startTime: '21:00', endTime: '23:00' }] },
        ],
        publicEntryMode: 'gratuita',
        expectedTicketPriceARS: 0,
        expectedEconomicTerms: { remunerationMode: 'fijo', fixedCachetARS: 60000, currency: 'ARS' },
        publishImmediately: true,
      },
    });
    assert.equal(badDemos.ok, false);

    // Rejects >3 dates
    const tooManyDates = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Cuarteto Uno',
        title: 'Show 4 Fechas',
        membersCount: 3,
        technicalRequirements: 'Equipos propios',
        demoLinks: ['https://open.spotify.com/track/abc'],
        proposedDates: [
          { id: 'd1', date: offsetIsoDate(11), slots: [{ id: 's1', startTime: '21:00', endTime: '23:00' }] },
          { id: 'd2', date: offsetIsoDate(12), slots: [{ id: 's2', startTime: '21:00', endTime: '23:00' }] },
          { id: 'd3', date: offsetIsoDate(13), slots: [{ id: 's3', startTime: '21:00', endTime: '23:00' }] },
          { id: 'd4', date: offsetIsoDate(14), slots: [{ id: 's4', startTime: '21:00', endTime: '23:00' }] },
        ],
        publicEntryMode: 'gratuita',
        expectedTicketPriceARS: 0,
        expectedEconomicTerms: { remunerationMode: 'fijo', fixedCachetARS: 60000, currency: 'ARS' },
        publishImmediately: true,
      },
    });
    assert.equal(tooManyDates.ok, false);

    // Valid simplified creation with 2 demos, 2 dates x 2 slots
    const created = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Cuarteto Uno',
        musicianRatingSnapshot: { rating: 4.9, reviewCount: 12 },
        title: 'Gira Acústica',
        membersCount: 3,
        technicalRequirements: '2 guitarras, cajón peruano',
        demoLinks: ['https://open.spotify.com/track/1', 'https://youtube.com/watch?v=123'],
        proposedDates: [
          {
            id: 'd1',
            date: dateA,
            slots: [
              { id: 's1', startTime: '20:00', endTime: '22:00' },
              { id: 's2', startTime: '22:30', endTime: '00:30' },
            ],
          },
          {
            id: 'd2',
            date: dateB,
            slots: [{ id: 's3', startTime: '21:00', endTime: '23:00' }],
          },
        ],
        publicEntryMode: 'gratuita',
        expectedTicketPriceARS: 0,
        expectedEconomicTerms: { remunerationMode: 'fijo', fixedCachetARS: 60000, currency: 'ARS' },
        publishImmediately: true,
      },
    });
    assert.equal(created.ok, true);
    let opp = created.opportunity!;
    assert.equal(opp.demoLinks?.length, 2);
    assert.equal(opp.proposedDates?.length, 2);
    assert.equal(opp.musicianRatingSnapshot?.rating, 4.9);

    // Bar cannot submit a date outside musician's proposedDates
    const wrongDate = submitBarProposalTransition({
      opportunity: opp,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: offsetIsoDate(25),
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'paga',
      ticketPriceARS: 8000,
      economicTerms: { remunerationMode: 'fijo', fixedCachetARS: 60000, currency: 'ARS' },
      additionalConditions: '',
      expiresAt: proposalExpiry,
      eventProposals: [],
      nowMs: nowMs + 1000,
    });
    assert.equal(wrongDate.ok, false);

    // Bar picks dateB 21:00-23:00 and accepts payment ('aceptar_todo') -> must STILL go to Musician!
    const validPropRes = submitBarProposalTransition({
      opportunity: opp,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: dateB,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'paga',
      ticketPriceARS: 8000,
      economicTerms: { remunerationMode: 'fijo', fixedCachetARS: 60000, currency: 'ARS' },
      additionalConditions: '',
      expiresAt: proposalExpiry,
      barDecision: 'aceptar_todo',
      eventProposals: [],
      nowMs: nowMs + 2000,
    });
    assert.equal(validPropRes.ok, true);
    opp = validPropRes.updatedOpportunity!;
    const prop = validPropRes.proposal!;
    assert.equal(prop.status, 'enviada');
    assert.equal(prop.acceptedByBarVersion, 1);

    // Bar CANNOT self-accept v1
    const barSelfAccept = acceptProposalVersionTransition({
      opportunity: opp,
      proposal: prop,
      allProposalsForOpportunity: [prop],
      actor: 'bar',
      actorId: 'bar-1',
      actorName: 'Bar Uno',
      targetVersion: 1,
      venue: venue1,
      eventProposals: [],
      nowMs: nowMs + 2500,
    });
    assert.equal(barSelfAccept.ok, false);

    // Musician gives creator final approval on v1 -> confirmed + para_publicar
    const musFinalApprove = acceptProposalVersionTransition({
      opportunity: opp,
      proposal: prop,
      allProposalsForOpportunity: [prop],
      actor: 'musico',
      actorId: 'mus-1',
      actorName: 'Cuarteto Uno',
      targetVersion: 1,
      venue: venue1,
      eventProposals: [],
      nowMs: nowMs + 3000,
    });
    assert.equal(musFinalApprove.ok, true);
    assert.equal(musFinalApprove.bilaterallyConfirmed, true);
    assert.equal(musFinalApprove.createdEvent?.date, dateB);
    assert.equal(musFinalApprove.createdEvent?.status, 'para_publicar');
  });

  it('handles withdrawal, closing without agreement, rejection, and automatic timezone expiration', () => {
    const venue1 = makeVenue('venue-1', 'bar-1', 'Bar Uno');
    const oppRes = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Solista Folk',
        title: 'Acústico Folk',
        description: 'Set íntimo',
        genreOrType: 'Folklore',
        desiredDate: futureDate,
        desiredStartTime: '20:00',
        desiredEndTime: '22:00',
        estimatedDurationMinutes: 80,
        membersCount: 1,
        technicalRequirements: '2 mics',
        estimatedCapacity: 50,
        publicEntryMode: 'gratuita',
        expectedTicketPriceARS: 0,
        expectedEconomicTerms: { remunerationMode: 'fijo', fixedCachetARS: 45000, currency: 'ARS' },
        proposalsDeadlineAt: futureDeadline,
        publishImmediately: true,
      },
    });
    let opp = oppRes.opportunity!;

    const propRes = submitBarProposalTransition({
      opportunity: opp,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: futureDate,
      proposedStartTime: '20:00',
      proposedEndTime: '22:00',
      publicEntryMode: 'gratuita',
      ticketPriceARS: 0,
      economicTerms: { remunerationMode: 'fijo', fixedCachetARS: 45000, currency: 'ARS' },
      additionalConditions: '',
      expiresAt: proposalExpiry,
      eventProposals: [],
      nowMs: nowMs + 1000,
    });
    opp = propRes.updatedOpportunity!;
    let prop = propRes.proposal!;

    // Withdraw proposal
    const wProp = withdrawBarProposalTransition({
      opportunity: opp,
      proposal: prop,
      barOwnerId: 'bar-1',
      actorName: 'Bar Uno',
      nowMs: nowMs + 2000,
    });
    assert.equal(wProp.ok, true);
    assert.equal(wProp.updatedProposal?.status, 'retirada');

    // Close opportunity without agreement preserves audit history
    const closed = closeOpportunityWithoutAgreementTransition({
      opportunity: wProp.updatedOpportunity!,
      proposals: [wProp.updatedProposal!],
      actorMusicianId: 'mus-1',
      actorName: 'Solista Folk',
      reason: 'Cambio de gira',
      nowMs: nowMs + 3000,
    });
    assert.equal(closed.ok, true);
    assert.equal(closed.updatedOpportunity?.status, 'cerrada_sin_acuerdo');
    assert.ok(closed.updatedOpportunity!.auditTrail.length >= 4);

    // Withdraw opportunity locks further actions
    const opp2 = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Solista Folk',
        title: 'Fecha Alternativa',
        description: 'Acústico',
        genreOrType: 'Acústico',
        desiredDate: futureDate,
        desiredStartTime: '20:00',
        desiredEndTime: '22:00',
        estimatedDurationMinutes: 60,
        membersCount: 1,
        technicalRequirements: '1 mic',
        estimatedCapacity: 40,
        publicEntryMode: 'a_la_gorra',
        expectedTicketPriceARS: 0,
        expectedEconomicTerms: { remunerationMode: 'a_la_gorra', hatEnabled: true, currency: 'ARS' },
        proposalsDeadlineAt: futureDeadline,
        publishImmediately: true,
      },
    }).opportunity!;

    const withdrawn = withdrawMusicianOpportunityTransition({
      opportunity: opp2,
      proposals: [
        {
          id: 'bprop-active',
          opportunityId: opp2.id,
          barOwnerId: 'bar-1',
          barOwnerName: 'Bar Uno',
          venueId: 'venue-1',
          venueName: 'Bar Uno',
          venueAddress: 'Honduras 4800',
          venueNeighborhood: 'Palermo Soho',
          venueCapacity: 100,
          proposedDate: futureDate,
          proposedStartTime: '20:00',
          proposedEndTime: '22:00',
          publicEntryMode: 'a_la_gorra',
          ticketPriceARS: 0,
          economicTerms: { remunerationMode: 'a_la_gorra', hatEnabled: true, currency: 'ARS' },
          additionalConditions: '',
          expiresAt: proposalExpiry,
          timezone: 'America/Argentina/Buenos_Aires',
          currentVersion: 1,
          status: 'enviada',
          versions: [],
          createdAt: new Date(nowMs).toISOString(),
          updatedAt: new Date(nowMs).toISOString(),
        },
      ],
      actorMusicianId: 'mus-1',
      actorName: 'Solista Folk',
      nowMs: nowMs + 4000,
    });
    assert.equal(withdrawn.ok, true);
    assert.equal(withdrawn.updatedOpportunity?.status, 'archivada');
    assert.equal(withdrawn.updatedProposals?.[0].status, 'no_disponible');

    // Timezone expiration transition
    const staleCheck = expireStaleOpportunitiesAndProposals({
      opportunities: [opp2],
      proposals: [],
      nowMs: Date.parse(futureDeadline) + 60_000,
    });
    assert.equal(staleCheck.changed, true);
    assert.equal(staleCheck.opportunities[0].status, 'vencida');
  });

  it('computes extended Borderaux for percentage & mixed models and blocks liquidation when economic terms are pending or cancelled', () => {
    const terms: EconomicTerms = {
      remunerationMode: 'mixto',
      fixedCachetARS: 30000,
      percentageConfig: {
        percentage: 50,
        isPendingNegotiation: false,
        beneficiaryParty: 'musico',
        calculationBase: 'ingresos_netos_cargos',
        includeServiceFees: false,
        promoTicketsPolicy: 'excluidas',
        refundsPolicy: 'descontar_devoluciones',
        settlementTiming: 'post_evento_24h',
        currency: 'ARS',
      },
      currency: 'ARS',
    };
    const ev: EventProposal = {
      id: 'ev-b1',
      venueId: 'venue-1',
      venueName: 'Thelonious',
      venueAddress: 'Honduras 4800',
      venueNeighborhood: 'Palermo Soho',
      venuePhoto: '',
      title: 'Show Porcentual Mixto',
      date: futureDate,
      startTime: '21:00',
      endTime: '23:00',
      totalCapacity: 100,
      remainingCapacity: 80,
      baseCachetARS: 30000,
      cachetType: 'fijo',
      publicEntryMode: 'paga',
      agreedEconomicTerms: terms,
      originType: 'musico',
      originOpportunityId: 'opp-1',
      acceptedProposalId: 'prop-1',
      acceptedEconomicVersion: 2,
      ticketPriceARS: 10000,
      discountsARS: 10000,
      platformFeePercent: 5,
      targetGenres: ['Jazz'],
      slots: [],
      rider: { stageSize: '5x4', soundSystem: 'PA', micCount: 4, backline: [], lighting: 'LED' },
      status: 'publicada',
      eventCode: 'DG-MIX-1000',
      createdAt: new Date(nowMs).toISOString(),
    };
    const reservations: PublicEventReservation[] = [
      {
        id: 'r1',
        eventId: 'ev-b1',
        eventTitle: ev.title,
        eventCode: ev.eventCode,
        venueId: 'venue-1',
        venueName: ev.venueName,
        venueAddress: ev.venueAddress,
        venueNeighborhood: ev.venueNeighborhood,
        eventDate: ev.date,
        eventStartTime: '21:00',
        eventEndTime: '23:00',
        userId: 'u1',
        userName: 'Fan 1',
        userEmail: 'fan@degira.com',
        partySize: 20,
        totalARS: 200000,
        expiresAt: nowMs + 100000,
        status: 'confirmada',
        createdAt: 'hoy',
      },
    ];

    const res = computeExtendedBorderaux(ev, reservations);
    // Gross: 20 * 10000 = 200000; discounts: 10000; platform fee 5%: 10000 => net = 180000
    assert.equal(res.originType, 'musico');
    assert.equal(res.acceptedEconomicVersion, 2);
    assert.equal(res.grossRevenueARS, 200000);
    assert.equal(res.netRevenueARS, 180000);
    assert.equal(res.fixedCachetARS, 30000);
    // 50% of 180000 = 90000
    assert.equal(res.percentageAmountARS, 90000);
    assert.equal(res.totalMusicianRemunerationARS, 120000);
    assert.equal(res.barNetMarginARS, 60000);
    assert.equal(res.canLiquidate, true);

    // Blocked when a_definir or pending negotiation
    const pendingEv: EventProposal = {
      ...ev,
      agreedEconomicTerms: { remunerationMode: 'a_definir', currency: 'ARS' },
    };
    const blockedRes = computeExtendedBorderaux(pendingEv, reservations);
    assert.equal(blockedRes.canLiquidate, false);
    assert.ok(blockedRes.liquidationBlockReason);
  });

  it('blocks duplicate active bar proposal from the same venue while pending review, and allows again only after retirada', () => {
    const venue1 = makeVenue('venue-1', 'bar-1', 'Bar Uno');
    const opp = createMusicianOpportunityState({
      actorMusicianId: 'mus-1',
      nowMs,
      input: {
        musicianId: 'mus-1',
        musicianName: 'Dúo Sur',
        title: 'Noche Acústica',
        membersCount: 2,
        technicalRequirements: '2 mics',
        demoLinks: ['https://open.spotify.com/track/demo-dup'],
        proposedDates: [
          {
            id: 'd1',
            date: futureDate,
            slots: [{ id: 's1', startTime: '21:00', endTime: '23:00' }],
          },
        ],
        publicEntryMode: 'gratuita',
        expectedTicketPriceARS: 0,
        expectedEconomicTerms: { remunerationMode: 'a_la_gorra', hatEnabled: true, currency: 'ARS' },
        publishImmediately: true,
      },
    }).opportunity!;

    const first = submitBarProposalTransition({
      opportunity: opp,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'gratuita',
      ticketPriceARS: 0,
      economicTerms: { remunerationMode: 'a_la_gorra', hatEnabled: true, currency: 'ARS' },
      additionalConditions: '',
      expiresAt: proposalExpiry,
      eventProposals: [],
      existingProposals: [],
      nowMs: nowMs + 1000,
    });
    assert.equal(first.ok, true);

    // Same venue cannot submit another proposal while v1 is pending review ('enviada')
    const dup = submitBarProposalTransition({
      opportunity: first.updatedOpportunity!,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'gratuita',
      ticketPriceARS: 0,
      economicTerms: { remunerationMode: 'a_la_gorra', hatEnabled: true, currency: 'ARS' },
      additionalConditions: '',
      expiresAt: proposalExpiry,
      eventProposals: [],
      existingProposals: [first.proposal!],
      nowMs: nowMs + 2000,
    });
    assert.equal(dup.ok, false);
    assert.match(dup.reason || '', /propuesta pendiente|en curso/i);

    // Once withdrawn, venue1 can submit again
    const withdrawn = withdrawBarProposalTransition({
      opportunity: first.updatedOpportunity!,
      proposal: first.proposal!,
      barOwnerId: 'bar-1',
      actorName: 'Bar Uno',
      nowMs: nowMs + 3000,
    });
    assert.equal(withdrawn.ok, true);

    const retry = submitBarProposalTransition({
      opportunity: withdrawn.updatedOpportunity!,
      venue: venue1,
      barOwnerId: 'bar-1',
      barOwnerName: 'Bar Uno',
      ownedVenueIds: new Set(['venue-1']),
      proposedDate: futureDate,
      proposedStartTime: '21:00',
      proposedEndTime: '23:00',
      publicEntryMode: 'gratuita',
      ticketPriceARS: 0,
      economicTerms: { remunerationMode: 'a_la_gorra', hatEnabled: true, currency: 'ARS' },
      additionalConditions: '',
      expiresAt: proposalExpiry,
      eventProposals: [],
      existingProposals: [withdrawn.updatedProposal!],
      nowMs: nowMs + 4000,
    });
    assert.equal(retry.ok, true);
  });

  it('clarifies whether ticket percentage goes to the musician or the bar in summaries and Borderaux math', () => {
    const musSummary = formatEconomicTermsSummary({
      remunerationMode: 'porcentaje_entradas',
      currency: 'ARS',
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
    });
    assert.equal(musSummary, '70% de entradas para el músico');

    const barSummary = formatEconomicTermsSummary({
      remunerationMode: 'porcentaje_entradas',
      currency: 'ARS',
      percentageConfig: {
        percentage: 30,
        isPendingNegotiation: false,
        beneficiaryParty: 'bar',
        calculationBase: 'ingresos_brutos',
        includeServiceFees: false,
        promoTicketsPolicy: 'excluidas',
        refundsPolicy: 'descontar_devoluciones',
        settlementTiming: 'post_evento_24h',
        currency: 'ARS',
      },
    });
    assert.equal(barSummary, '30% de entradas para el anfitrión');

    const pendingBarSummary = formatEconomicTermsSummary({
      remunerationMode: 'porcentaje_entradas',
      currency: 'ARS',
      percentageConfig: {
        percentage: null,
        isPendingNegotiation: true,
        beneficiaryParty: 'bar',
        calculationBase: 'ingresos_brutos',
        includeServiceFees: false,
        promoTicketsPolicy: 'excluidas',
        refundsPolicy: 'descontar_devoluciones',
        settlementTiming: 'post_evento_24h',
        currency: 'ARS',
      },
    });
    assert.match(pendingBarSummary, /para el anfitrión/i);
    assert.match(pendingBarSummary, /negociar/i);

    const evBarPct: EventProposal = {
      id: 'ev-bar-pct',
      venueId: 'venue-1',
      venueName: 'Club Jazz',
      venueAddress: 'Honduras 4800',
      venueNeighborhood: 'Palermo Soho',
      venuePhoto: '',
      title: 'Noche 30% Bar',
      date: futureDate,
      startTime: '21:00',
      endTime: '23:00',
      totalCapacity: 100,
      remainingCapacity: 90,
      baseCachetARS: 0,
      cachetType: 'fijo',
      publicEntryMode: 'paga',
      ticketPriceARS: 10000,
      agreedEconomicTerms: {
        remunerationMode: 'porcentaje_entradas',
        currency: 'ARS',
        percentageConfig: {
          percentage: 30,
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
      targetGenres: ['Jazz'],
      slots: [],
      rider: { stageSize: '5x4', soundSystem: 'PA', micCount: 4, backline: [], lighting: 'LED' },
      status: 'publicada',
      eventCode: 'DG-BAR-3070',
      createdAt: new Date(nowMs).toISOString(),
    };
    const res = computeExtendedBorderaux(evBarPct, [
      {
        id: 'r-bar-1',
        eventId: 'ev-bar-pct',
        eventTitle: evBarPct.title,
        eventCode: evBarPct.eventCode,
        venueId: 'venue-1',
        venueName: evBarPct.venueName,
        venueAddress: 'Honduras 4800',
        venueNeighborhood: evBarPct.venueNeighborhood,
        eventDate: evBarPct.date,
        eventStartTime: '21:00',
        eventEndTime: '23:00',
        userId: 'u1',
        userName: 'Fan',
        userEmail: 'fan@degira.com',
        partySize: 10,
        totalARS: 100000,
        expiresAt: nowMs + 100000,
        status: 'confirmada',
        createdAt: 'hoy',
      },
    ]);
    // 30% for Bar => 70% for Musician of 100000 = 70000 musician, 30000 bar
    assert.equal(res.percentageRate, 70);
    assert.equal(res.totalMusicianRemunerationARS, 70000);
    assert.equal(res.barNetMarginARS, 30000);
  });

  it('formatEventOrBidRemuneration shows beneficiary percentage summary instead of $ 0 for percentage events unless countered', () => {
    const barPctTerms = {
      remunerationMode: 'porcentaje_entradas' as const,
      currency: 'ARS' as const,
      percentageConfig: {
        percentage: 70,
        isPendingNegotiation: false,
        beneficiaryParty: 'bar',
        calculationBase: 'ingresos_brutos' as const,
        includeServiceFees: false,
        promoTicketsPolicy: 'excluidas' as const,
        refundsPolicy: 'descontar_devoluciones' as const,
        settlementTiming: 'post_evento_24h' as const,
        currency: 'ARS' as const,
      },
    };
    assert.equal(
      formatEventOrBidRemuneration({ economicTerms: barPctTerms, amountARS: 0, cachetType: 'fijo' }),
      '70% de entradas para el anfitrión'
    );
    assert.equal(
      formatEventOrBidRemuneration({ economicTerms: barPctTerms, amountARS: 55000, cachetType: 'fijo' }),
      '$ 55.000'
    );
    assert.equal(
      formatEventOrBidRemuneration({ economicTerms: barPctTerms, amountARS: 0, cachetType: 'a_la_gorra' }),
      'A la gorra'
    );
  });
});
