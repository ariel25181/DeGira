import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { computeTransactionalCapacityPatch } from '../utils/capacityLogic.ts';
import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
} from '../lib/firebase.ts';
import { isAdminEmail } from '../config/platformConfig.ts';
import {
  VenueProfile,
  EventProposal,
  MusicianSlotBid,
  PublicEventReservation,
  EventReview360,
  EventSlot,
  EventRider,
  MusicianMusicLinks,
  MusicianInputChannel,
  MusicianOpportunity,
  BarOpportunityProposal,
  EconomicTerms,
  VenueFiscalProfile,
  MusicianTrustProfile,
  PostShowConfirmation,
  BarManualInvoice,
} from '../types/index.ts';
import { offsetIsoDate } from '../utils/bookingLogic.ts';
import {
  ACCOUNTS_BLANK_SLATE_CUTOFF_MS,
  BLANK_SLATE_CUTOFF_MS,
  VENUES_BLANK_SLATE_CUTOFF_MS,
  resolveTimestampMillis,
  isPreAccountBlankSlateDoc,
  isPreBlankSlateDoc,
  isPreVenueBlankSlateDoc,
} from '../utils/blankSlate.ts';
import { DEFAULT_MUSICIAN_PHOTO } from '../utils/eventPhoto.ts';
import { isTransientNetworkError } from '../utils/cloudSyncResilience.ts';

export {
  ACCOUNTS_BLANK_SLATE_CUTOFF_MS,
  BLANK_SLATE_CUTOFF_MS,
  VENUES_BLANK_SLATE_CUTOFF_MS,
  resolveTimestampMillis,
  isPreAccountBlankSlateDoc,
  isPreBlankSlateDoc,
  isPreVenueBlankSlateDoc,
};

function stripUndefined<T extends Record<string, any>>(obj: T): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const str = typeof val === 'string' ? val : fallback;
  return str.slice(0, maxLen);
}

function clampStringArray(arr: unknown, maxItems: number, maxLen = 200): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((s) => s.slice(0, maxLen));
}

function sanitizeEconomicTerms(terms?: EconomicTerms): Record<string, any> | undefined {
  if (!terms) return undefined;
  const pct = terms.percentageConfig;
  const cleanPct = pct
    ? stripUndefined({
        percentage: pct.percentage ?? null,
        isPendingNegotiation: Boolean(pct.isPendingNegotiation),
        beneficiaryParty: clampString(pct.beneficiaryParty || 'musico', 80, 'musico'),
        additionalShares: Array.isArray(pct.additionalShares)
          ? pct.additionalShares.slice(0, 10).map((s) =>
              stripUndefined({
                beneficiaryParty: clampString(s.beneficiaryParty, 80),
                beneficiaryLabel: s.beneficiaryLabel ? clampString(s.beneficiaryLabel, 100) : undefined,
                percentage: Number(s.percentage) || 0,
              })
            )
          : undefined,
        calculationBase: pct.calculationBase,
        customCalculationBaseNote: pct.customCalculationBaseNote
          ? clampString(pct.customCalculationBaseNote, 240)
          : undefined,
        includeServiceFees: Boolean(pct.includeServiceFees),
        promoTicketsPolicy: pct.promoTicketsPolicy || 'excluidas',
        refundsPolicy: pct.refundsPolicy || 'descontar_devoluciones',
        settlementTiming: pct.settlementTiming || 'post_evento_24h',
        currency: pct.currency === 'USD' ? 'USD' : 'ARS',
        minGuaranteedARS:
          pct.minGuaranteedARS !== undefined ? Math.max(0, Number(pct.minGuaranteedARS) || 0) : undefined,
        maxCapARS: pct.maxCapARS !== undefined ? Math.max(0, Number(pct.maxCapARS) || 0) : undefined,
        notes: pct.notes ? clampString(pct.notes, 400) : undefined,
      })
    : undefined;

  return stripUndefined({
    remunerationMode: terms.remunerationMode || 'fijo',
    fixedCachetARS:
      terms.fixedCachetARS !== undefined ? Math.max(0, Number(terms.fixedCachetARS) || 0) : undefined,
    hatEnabled: terms.hatEnabled !== undefined ? Boolean(terms.hatEnabled) : undefined,
    percentageConfig: cleanPct,
    currency: terms.currency === 'USD' ? 'USD' : 'ARS',
    notes: terms.notes ? clampString(terms.notes, 400) : undefined,
  });
}

function sanitizeSlots(slots: EventSlot[]): Record<string, any>[] {
  return slots.slice(0, 20).map((s) =>
    stripUndefined({
      id: clampString(s.id, 128, `slot-${Date.now()}`),
      startTime: clampString(s.startTime, 10, '21:00'),
      endTime: clampString(s.endTime, 10, '23:00'),
      requiredMusicians: Math.max(1, Math.min(30, Number(s.requiredMusicians) || 1)),
      genrePreference: s.genrePreference ? clampString(s.genrePreference, 80) : undefined,
      assignedMusicianId: s.assignedMusicianId ? clampString(s.assignedMusicianId, 128) : undefined,
      assignedMusicianName: s.assignedMusicianName ? clampString(s.assignedMusicianName, 140) : undefined,
      agreedCachetARS: s.agreedCachetARS !== undefined ? Math.max(0, Number(s.agreedCachetARS) || 0) : undefined,
      agreedCachetType:
        s.agreedCachetType === 'a_la_gorra' || s.agreedCachetType === 'fijo'
          ? s.agreedCachetType
          : undefined,
      agreedEconomicTerms: sanitizeEconomicTerms(s.agreedEconomicTerms),
      status: s.status || 'libre',
    })
  );
}

function sanitizeMusicLinks(links?: MusicianMusicLinks): Record<string, string> | undefined {
  if (!links) return undefined;
  const cleaned = stripUndefined({
    spotifyUrl: links.spotifyUrl ? clampString(links.spotifyUrl, 400) : undefined,
    youtubeUrl: links.youtubeUrl ? clampString(links.youtubeUrl, 400) : undefined,
    bandcampUrl: links.bandcampUrl ? clampString(links.bandcampUrl, 400) : undefined,
    soundcloudUrl: links.soundcloudUrl ? clampString(links.soundcloudUrl, 400) : undefined,
    appleMusicUrl: links.appleMusicUrl ? clampString(links.appleMusicUrl, 400) : undefined,
  }) as Record<string, string>;
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

function sanitizeInputList(inputList?: MusicianInputChannel[]): Record<string, any>[] | undefined {
  if (!Array.isArray(inputList) || inputList.length === 0) return undefined;
  return inputList.slice(0, 32).map((ch, idx) =>
    stripUndefined({
      channel: Number(ch.channel) || idx + 1,
      instrument: clampString(ch.instrument, 100, 'Instrumento'),
      micOrDI: ch.micOrDI || 'Micrófono',
      notes: ch.notes ? clampString(ch.notes, 200) : undefined,
    })
  );
}

function sanitizeVenuePayload(venue: VenueProfile, uid: string): Record<string, any> {
  return stripUndefined({
    id: clampString(venue.id, 128),
    name: clampString(venue.name, 140, 'Anfitrión DeGira'),
    type: clampString(venue.type, 80, 'Bar de Copas'),
    address: clampString(venue.address, 200, 'Buenos Aires'),
    neighborhood: clampString(venue.neighborhood, 80, 'Palermo Soho'),
    coverPhoto: venue.coverPhoto ? clampString(venue.coverPhoto, 180000) : undefined,
    photos: clampStringArray(venue.photos, 4, 180000),
    bio: venue.bio ? clampString(venue.bio, 1200) : undefined,
    capacity: Math.max(1, Math.min(10000, Number(venue.capacity) || 60)),
    backline: clampStringArray(venue.backline, 30, 140),
    acousticCharacteristics: venue.acousticCharacteristics
      ? clampString(venue.acousticCharacteristics, 500)
      : undefined,
    hospitality: venue.hospitality ? clampString(venue.hospitality, 500) : undefined,
    rating: (Number(venue.reviewCount) || 0) > 0 ? Number(venue.rating) || 0 : 0,
    reviewCount: Number(venue.reviewCount) || 0,
    ratingBreakdown:
      (Number(venue.reviewCount) || 0) > 0 && venue.ratingBreakdown
        ? venue.ratingBreakdown
        : {
            soundQuality: 0,
            paymentReliability: 0,
            hospitality: 0,
            respect: 0,
          },
    venueCbuAlias: venue.venueCbuAlias ? clampString(venue.venueCbuAlias, 120) : undefined,
    ownerBarId: venue.ownerBarId ? clampString(venue.ownerBarId, 128) : undefined,
    cancellationPolicy: venue.cancellationPolicy,
    cuentaYOrdenEnabled: venue.cuentaYOrdenEnabled,
    defaultRiderTemplate: venue.defaultRiderTemplate,
    visibility: 'public',
    ownerUid: uid,
    createdAtTimestamp: serverTimestamp(),
    updatedAtTimestamp: serverTimestamp(),
  });
}

function sanitizePostShowConfirmation(conf?: PostShowConfirmation): Record<string, any> | undefined {
  if (!conf) return undefined;
  return stripUndefined({
    confirmed: Boolean(conf.confirmed),
    outcome: conf.outcome === 'had_issues' ? 'had_issues' : 'completed_ok',
    description: clampString(conf.description, 1000),
    confirmedAt: clampString(conf.confirmedAt, 60),
    confirmedByUserId: clampString(conf.confirmedByUserId, 128),
    notifiedMusiciansAt: conf.notifiedMusiciansAt ? clampString(conf.notifiedMusiciansAt, 60) : undefined,
    notifiedAdminsAt: conf.notifiedAdminsAt ? clampString(conf.notifiedAdminsAt, 60) : undefined,
  });
}

function sanitizeBarInvoices(invoices?: BarManualInvoice[]): Record<string, any>[] | undefined {
  if (!Array.isArray(invoices)) return undefined;
  return invoices.slice(0, 50).map((inv) =>
    stripUndefined({
      id: clampString(inv.id, 128),
      invoiceType: inv.invoiceType === 'A' || inv.invoiceType === 'B' ? inv.invoiceType : 'C',
      puntoVenta: clampString(inv.puntoVenta, 10),
      invoiceNumber: clampString(inv.invoiceNumber, 20),
      issuedDate: clampString(inv.issuedDate, 20),
      amountARS: Math.max(0, Number(inv.amountARS) || 0),
      notes: inv.notes ? clampString(inv.notes, 400) : undefined,
      createdAt: clampString(inv.createdAt, 60),
      createdByUserId: clampString(inv.createdByUserId, 128),
    })
  );
}

function sanitizeEventProposalPayload(ev: EventProposal, uid: string): Record<string, any> {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(ev.date) ? ev.date : offsetIsoDate(0);
  return stripUndefined({
    id: clampString(ev.id, 128),
    venueId: clampString(ev.venueId, 128, 'venue-custom'),
    venueName: clampString(ev.venueName, 140, 'Local DeGira'),
    venueAddress: ev.venueAddress ? clampString(ev.venueAddress, 200) : undefined,
    venueNeighborhood: clampString(ev.venueNeighborhood, 80, 'Palermo Soho'),
    venuePhoto: ev.venuePhoto ? clampString(ev.venuePhoto, 180000) : undefined,
    title: clampString(ev.title, 160, 'Show en Vivo'),
    date: safeDate,
    startTime: clampString(ev.startTime, 10, '21:00'),
    endTime: clampString(ev.endTime, 10, '23:30'),
    totalCapacity: Math.max(1, Math.min(10000, Number(ev.totalCapacity) || 80)),
    remainingCapacity: Math.max(0, Math.min(Number(ev.totalCapacity) || 80, Number(ev.remainingCapacity) ?? Number(ev.totalCapacity) ?? 80)),
    baseCachetARS: ev.cachetType === 'a_la_gorra' ? 0 : Math.max(0, Number(ev.baseCachetARS) || 0),
    cachetType: ev.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo',
    publicEntryMode: ev.publicEntryMode,
    agreedEconomicTerms: sanitizeEconomicTerms(ev.agreedEconomicTerms),
    originType: ev.originType,
    originOpportunityId: ev.originOpportunityId ? clampString(ev.originOpportunityId, 128) : undefined,
    acceptedProposalId: ev.acceptedProposalId ? clampString(ev.acceptedProposalId, 128) : undefined,
    acceptedEconomicVersion:
      ev.acceptedEconomicVersion !== undefined ? Math.max(1, Number(ev.acceptedEconomicVersion) || 1) : undefined,
    isDirectEvent: ev.isDirectEvent !== undefined ? Boolean(ev.isDirectEvent) : undefined,
    isPromoOnly: ev.isPromoOnly !== undefined ? Boolean(ev.isPromoOnly) : undefined,
    directCreatorRole: ev.directCreatorRole,
    directCreatorId: ev.directCreatorId ? clampString(ev.directCreatorId, 128) : undefined,
    directEventType: ev.directEventType ? clampString(ev.directEventType, 140) : undefined,
    directLineupDescription: ev.directLineupDescription ? clampString(ev.directLineupDescription, 400) : undefined,
    directPaymentSummary: ev.directPaymentSummary ? clampString(ev.directPaymentSummary, 240) : undefined,
    youtubeUrl: ev.youtubeUrl ? clampString(ev.youtubeUrl, 400) : undefined,
    spotifyUrl: ev.spotifyUrl ? clampString(ev.spotifyUrl, 400) : undefined,
    promoNote: ev.promoNote ? clampString(ev.promoNote, 400) : undefined,
    promoContributorName: ev.promoContributorName ? clampString(ev.promoContributorName, 140) : undefined,
    promoContributedAt: ev.promoContributedAt ? clampString(ev.promoContributedAt, 60) : undefined,
    demoLinks: ev.demoLinks !== undefined ? clampStringArray(ev.demoLinks, 10, 400) : undefined,
    platformFeePercent:
      ev.platformFeePercent !== undefined ? Math.max(0, Math.min(100, Number(ev.platformFeePercent) || 0)) : undefined,
    discountsARS: ev.discountsARS !== undefined ? Math.max(0, Number(ev.discountsARS) || 0) : undefined,
    refundsARS: ev.refundsARS !== undefined ? Math.max(0, Number(ev.refundsARS) || 0) : undefined,
    ticketPriceARS: ev.ticketPriceARS !== undefined ? Math.max(0, Number(ev.ticketPriceARS) || 0) : undefined,
    cancelDaysBefore:
      ev.cancelDaysBefore !== undefined && Number.isFinite(Number(ev.cancelDaysBefore))
        ? Math.max(0, Math.min(365, Math.floor(Number(ev.cancelDaysBefore))))
        : undefined,
    targetGenres: clampStringArray(ev.targetGenres, 12, 60),
    slots: sanitizeSlots(ev.slots),
    rider: ev.rider || {
      stageSize: '5x4 metros',
      soundSystem: 'Consola digital',
      micCount: 4,
      backline: [],
      lighting: 'LED',
    },
    status: ev.status || 'propuesta',
    eventCode: clampString(ev.eventCode, 40, 'DG-BAR-1000'),
    // Solo IDs opacos en lista de espera (nunca emails PII en documento compartido)
    waitlist: clampStringArray(ev.waitlist, 100, 80).map((item) =>
      item.includes('@') ? `wl-${Math.abs(item.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7))}` : item
    ),
    cachetPaid: ev.cachetPaid,
    cachetPaidAt: ev.cachetPaidAt ? clampString(ev.cachetPaidAt, 60) : undefined,
    feedbackSentAt: ev.feedbackSentAt ? clampString(ev.feedbackSentAt, 60) : undefined,
    cancelledAt: ev.cancelledAt ? clampString(ev.cancelledAt, 60) : undefined,
    cancellationPolicy: ev.cancellationPolicy,
    mpEscrowCustody: ev.mpEscrowCustody,
    postShowConfirmation: sanitizePostShowConfirmation(ev.postShowConfirmation),
    barInvoices: sanitizeBarInvoices(ev.barInvoices),
    lastActionAt: ev.lastActionAt ? clampString(ev.lastActionAt, 60) : undefined,
    lastActionSummary: ev.lastActionSummary ? clampString(ev.lastActionSummary, 240) : undefined,
    lastActionActor: ev.lastActionActor ? clampString(ev.lastActionActor, 140) : undefined,
    visibility: 'public',
    ownerUid: uid,
    createdAt: clampString(ev.createdAt, 60, new Date().toISOString()),
    createdAtTimestamp: serverTimestamp(),
    updatedAtTimestamp: serverTimestamp(),
  });
}

function sanitizeAuditTrail(trail: MusicianOpportunity['auditTrail']): Record<string, any>[] {
  return (trail || []).slice(-100).map((entry) =>
    stripUndefined({
      id: clampString(entry.id, 128, `audit-${Date.now()}`),
      timestamp: clampString(entry.timestamp, 60, new Date().toISOString()),
      actorRole: entry.actorRole,
      actorId: clampString(entry.actorId, 128),
      actorName: clampString(entry.actorName, 140),
      action: clampString(entry.action, 240),
      previousStatus: entry.previousStatus,
      newStatus: entry.newStatus,
      previousCachetARS: entry.previousCachetARS,
      newCachetARS: entry.newCachetARS,
      previousPercentage: entry.previousPercentage,
      newPercentage: entry.newPercentage,
      previousCalculationBase: entry.previousCalculationBase,
      newCalculationBase: entry.newCalculationBase,
      proposalId: entry.proposalId ? clampString(entry.proposalId, 128) : undefined,
      proposalVersion: entry.proposalVersion,
      venueId: entry.venueId ? clampString(entry.venueId, 128) : undefined,
      reason: entry.reason ? clampString(entry.reason, 400) : undefined,
    })
  );
}

function sanitizeProposedDates(dates?: MusicianOpportunity['proposedDates']): Record<string, any>[] | undefined {
  if (!Array.isArray(dates) || dates.length === 0) return undefined;
  const cleaned = dates
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .slice(0, 3)
    .map((d, idx) =>
      stripUndefined({
        id: clampString(d.id, 64, `date-${idx + 1}`),
        date: d.date,
        slots: Array.isArray(d.slots)
          ? d.slots.slice(0, 3).map((s, sIdx) =>
              stripUndefined({
                id: clampString(s.id, 64, `slot-${idx + 1}-${sIdx + 1}`),
                startTime: clampString(s.startTime, 10, '21:00'),
                endTime: clampString(s.endTime, 10, '23:00'),
              })
            )
          : [],
      })
    );
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeMusicianOpportunityPayload(opp: MusicianOpportunity, uid: string): Record<string, any> {
  const safeEntryMode = opp.publicEntryMode || 'paga';
  const safeTicketPrice =
    safeEntryMode === 'a_la_gorra' || safeEntryMode === 'gratuita'
      ? 0
      : Math.max(0, Number(opp.expectedTicketPriceARS) || 0);
  const safeDemoLinks = clampStringArray(opp.demoLinks, 3, 400);
  return stripUndefined({
    id: clampString(opp.id, 128),
    musicianId: clampString(opp.musicianId, 128),
    musicianName: clampString(opp.musicianName, 140, 'Músico DeGira'),
    musicianAvatar: opp.musicianAvatar ? clampString(opp.musicianAvatar, 600) : undefined,
    musicianRatingSnapshot: opp.musicianRatingSnapshot
      ? {
          rating: Math.max(0, Math.min(5, Number(opp.musicianRatingSnapshot.rating) || 0)),
          reviewCount: Math.max(0, Math.floor(Number(opp.musicianRatingSnapshot.reviewCount) || 0)),
        }
      : undefined,
    title: clampString(opp.title, 160, 'Oportunidad de Show'),
    description: clampString(opp.description, 1500, 'Presentación en vivo'),
    genreOrType: clampString(opp.genreOrType, 100, 'Música en vivo'),
    desiredDate: /^\d{4}-\d{2}-\d{2}$/.test(opp.desiredDate) ? opp.desiredDate : offsetIsoDate(7),
    desiredEndDate:
      opp.desiredEndDate && /^\d{4}-\d{2}-\d{2}$/.test(opp.desiredEndDate)
        ? opp.desiredEndDate
        : undefined,
    desiredStartTime: clampString(opp.desiredStartTime, 10, '21:00'),
    desiredEndTime: clampString(opp.desiredEndTime, 10, '23:00'),
    proposedDates: sanitizeProposedDates(opp.proposedDates),
    demoLinks: safeDemoLinks.length > 0 ? safeDemoLinks : undefined,
    estimatedDurationMinutes: Math.max(15, Math.min(600, Number(opp.estimatedDurationMinutes) || 90)),
    membersCount: Math.max(1, Math.min(50, Number(opp.membersCount) || 1)),
    technicalRequirements: clampString(opp.technicalRequirements, 800, 'A coordinar con sala'),
    estimatedCapacity: Math.max(1, Math.min(10000, Number(opp.estimatedCapacity) || 60)),
    publicEntryMode: safeEntryMode,
    expectedTicketPriceARS: safeTicketPrice,
    expectedEconomicTerms: sanitizeEconomicTerms(opp.expectedEconomicTerms) || { remunerationMode: 'a_definir' },
    proposalsDeadlineAt: clampString(opp.proposalsDeadlineAt, 60),
    timezone: clampString(opp.timezone, 80, 'America/Argentina/Buenos_Aires'),
    visibility: opp.visibility === 'barrios_preferidos' ? 'barrios_preferidos' : 'todos_bares',
    preferredNeighborhoods: opp.preferredNeighborhoods ? clampStringArray(opp.preferredNeighborhoods, 20, 80) : undefined,
    status: opp.status || 'borrador',
    selectedProposalId: opp.selectedProposalId ? clampString(opp.selectedProposalId, 128) : undefined,
    confirmedEventId: opp.confirmedEventId ? clampString(opp.confirmedEventId, 128) : undefined,
    withdrawalReason: opp.withdrawalReason ? clampString(opp.withdrawalReason, 400) : undefined,
    cancellationReason: opp.cancellationReason ? clampString(opp.cancellationReason, 400) : undefined,
    publishedAt: opp.publishedAt ? clampString(opp.publishedAt, 60) : undefined,
    confirmedAt: opp.confirmedAt ? clampString(opp.confirmedAt, 60) : undefined,
    auditTrail: sanitizeAuditTrail(opp.auditTrail),
    cloudScope: opp.status === 'borrador' ? 'private' : 'public',
    ownerUid: uid,
    createdAt: clampString(opp.createdAt, 60, new Date().toISOString()),
    updatedAt: clampString(opp.updatedAt, 60, new Date().toISOString()),
    createdAtTimestamp: serverTimestamp(),
    updatedAtTimestamp: serverTimestamp(),
  });
}

function sanitizeBarProposalVersions(versions: BarOpportunityProposal['versions']): Record<string, any>[] {
  return (versions || []).slice(0, 50).map((v) =>
    stripUndefined({
      version: Math.max(1, Number(v.version) || 1),
      actor: v.actor,
      actorId: clampString(v.actorId, 128),
      actorName: clampString(v.actorName, 140),
      proposedDate: v.proposedDate,
      proposedStartTime: clampString(v.proposedStartTime, 10),
      proposedEndTime: clampString(v.proposedEndTime, 10),
      publicEntryMode: v.publicEntryMode,
      ticketPriceARS:
        v.publicEntryMode === 'a_la_gorra' || v.publicEntryMode === 'gratuita'
          ? 0
          : Math.max(0, Number(v.ticketPriceARS) || 0),
      economicTerms: sanitizeEconomicTerms(v.economicTerms) || { remunerationMode: 'fijo', fixedCachetARS: 0 },
      additionalConditions: clampString(v.additionalConditions, 800),
      expiresAt: clampString(v.expiresAt, 60),
      note: clampString(v.note, 400),
      barDecision: v.barDecision,
      createdAt: clampString(v.createdAt, 60),
    })
  );
}

function sanitizeBarOpportunityProposalPayload(prop: BarOpportunityProposal, uid: string): Record<string, any> {
  const safeEntryMode = prop.publicEntryMode || 'paga';
  const safeTicketPrice =
    safeEntryMode === 'a_la_gorra' || safeEntryMode === 'gratuita'
      ? 0
      : Math.max(0, Number(prop.ticketPriceARS) || 0);
  return stripUndefined({
    id: clampString(prop.id, 128),
    opportunityId: clampString(prop.opportunityId, 128),
    barOwnerId: clampString(prop.barOwnerId, 128),
    barOwnerName: prop.barOwnerName ? clampString(prop.barOwnerName, 140) : undefined,
    venueId: clampString(prop.venueId, 128),
    venueName: clampString(prop.venueName, 140),
    venueAddress: prop.venueAddress ? clampString(prop.venueAddress, 200) : undefined,
    venueNeighborhood: clampString(prop.venueNeighborhood, 80, 'Palermo Soho'),
    venueCapacity: Math.max(1, Math.min(10000, Number(prop.venueCapacity) || 60)),
    proposedDate: /^\d{4}-\d{2}-\d{2}$/.test(prop.proposedDate) ? prop.proposedDate : offsetIsoDate(7),
    proposedStartTime: clampString(prop.proposedStartTime, 10, '21:00'),
    proposedEndTime: clampString(prop.proposedEndTime, 10, '23:00'),
    publicEntryMode: safeEntryMode,
    ticketPriceARS: safeTicketPrice,
    economicTerms: sanitizeEconomicTerms(prop.economicTerms) || { remunerationMode: 'fijo', fixedCachetARS: 0 },
    additionalConditions: clampString(prop.additionalConditions, 800),
    expiresAt: clampString(prop.expiresAt, 60),
    timezone: clampString(prop.timezone, 80, 'America/Argentina/Buenos_Aires'),
    currentVersion: Math.max(1, Math.min(50, Number(prop.currentVersion) || 1)),
    status: prop.status || 'enviada',
    acceptedByMusicianVersion: prop.acceptedByMusicianVersion,
    acceptedByBarVersion: prop.acceptedByBarVersion,
    rejectedBy: prop.rejectedBy,
    rejectionReason: prop.rejectionReason ? clampString(prop.rejectionReason, 400) : undefined,
    withdrawalReason: prop.withdrawalReason ? clampString(prop.withdrawalReason, 400) : undefined,
    unavailableReason: prop.unavailableReason ? clampString(prop.unavailableReason, 400) : undefined,
    versions: sanitizeBarProposalVersions(prop.versions),
    cloudScope: 'public',
    ownerUid: uid,
    createdAt: clampString(prop.createdAt, 60, new Date().toISOString()),
    updatedAt: clampString(prop.updatedAt, 60, new Date().toISOString()),
    createdAtTimestamp: serverTimestamp(),
    updatedAtTimestamp: serverTimestamp(),
  });
}

function sanitizeBidHistory(history: MusicianSlotBid['history']): Record<string, any>[] {
  return (history || []).slice(0, 50).map((h) =>
    stripUndefined({
      id: clampString(h.id, 80, `h-${Date.now()}`),
      actor: h.actor,
      actorName: clampString(h.actorName, 140),
      cachetARS: Math.max(0, Number(h.cachetARS) || 0),
      cachetType:
        h.cachetType === 'a_la_gorra' || h.cachetType === 'fijo' ? h.cachetType : undefined,
      note: clampString(h.note, 400),
      createdAt: clampString(h.createdAt, 60),
    })
  );
}

function sanitizeSlotBidPayload(bid: MusicianSlotBid, uid: string): Record<string, any> {
  const safeCachetType = bid.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo';
  const validStatuses: MusicianSlotBid['status'][] = [
    'pendiente_bar',
    'contraoferta_bar',
    'contraoferta_musico',
    'aceptada',
    'rechazada',
  ];
  const safeStatus = validStatuses.includes(bid.status) ? bid.status : 'pendiente_bar';
  return stripUndefined({
    id: clampString(bid.id, 128),
    eventId: clampString(bid.eventId, 128),
    slotId: clampString(bid.slotId, 128),
    musicianId: clampString(bid.musicianId, 128),
    musicianName: clampString(bid.musicianName, 140, 'Músico DeGira'),
    musicianAvatar: bid.musicianAvatar
      ? bid.musicianAvatar.length <= 600
        ? bid.musicianAvatar
        : DEFAULT_MUSICIAN_PHOTO
      : undefined,
    proposedCachetARS:
      safeCachetType === 'a_la_gorra' ? 0 : Math.max(0, Number(bid.proposedCachetARS) || 0),
    cachetType: safeCachetType,
    musiciansCount: Math.max(1, Math.min(30, Number(bid.musiciansCount) || 1)),
    equipmentProvided: clampString(bid.equipmentProvided, 400, 'Instrumentos propios'),
    equipmentNeeded: clampString(bid.equipmentNeeded, 400, 'Sonido de sala'),
    musicLinks: sanitizeMusicLinks(bid.musicLinks),
    inputList: sanitizeInputList(bid.inputList),
    reminderSentAt: bid.reminderSentAt ? clampString(bid.reminderSentAt, 60) : undefined,
    reminderCount: bid.reminderCount !== undefined ? Math.max(0, Number(bid.reminderCount)) : undefined,
    retracted: bid.retracted,
    retractedAt: bid.retractedAt ? clampString(bid.retractedAt, 60) : undefined,
    cancelDaysBefore:
      bid.cancelDaysBefore !== undefined && Number.isFinite(Number(bid.cancelDaysBefore))
        ? Math.max(0, Math.min(365, Math.floor(Number(bid.cancelDaysBefore))))
        : undefined,
    status: safeStatus,
    history: sanitizeBidHistory(bid.history),
    visibility: 'public',
    ownerUid: uid,
    createdAt: clampString(bid.createdAt, 60, new Date().toISOString()),
    createdAtTimestamp: serverTimestamp(),
    updatedAtTimestamp: serverTimestamp(),
  });
}

export async function syncVenueCreate(venue: VenueProfile, uid: string): Promise<void> {
  const path = `venues/${venue.id}`;
  try {
    const ref = doc(db, 'venues', venue.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, sanitizeVenuePayload(venue, uid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncVenueRiderUpdate(venueId: string, template: EventRider): Promise<void> {
  const path = `venues/${venueId}`;
  try {
    const ref = doc(db, 'venues', venueId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        defaultRiderTemplate: template,
        updatedAtTimestamp: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncVenuePhotoUpdate(
  venueId: string,
  photoUrl: string,
  fallbackVenue?: VenueProfile,
  uid?: string
): Promise<void> {
  const path = `venues/${venueId}`;
  try {
    const ref = doc(db, 'venues', venueId);
    const snap = await getDoc(ref);
    const safePhoto = clampString(photoUrl, 180000);
    if (!snap.exists()) {
      if (fallbackVenue && uid) {
        await setDoc(
          ref,
          sanitizeVenuePayload(
            {
              ...fallbackVenue,
              coverPhoto: safePhoto,
              photos: [
                safePhoto,
                ...(fallbackVenue.photos || []).filter(
                  (p) => p && p !== safePhoto && p !== fallbackVenue.coverPhoto
                ),
              ],
            },
            uid
          )
        );
      }
      return;
    }
    const existingData = snap.data() as Record<string, any>;
    const existingPhotos = Array.isArray(existingData.photos) ? existingData.photos : [];
    const existingCover = typeof existingData.coverPhoto === 'string' ? existingData.coverPhoto : '';
    const nextPhotos = clampStringArray(
      [
        safePhoto,
        ...existingPhotos.filter(
          (p: unknown) => typeof p === 'string' && p && p !== safePhoto && p !== existingCover
        ),
      ],
      4,
      180000
    );
    await updateDoc(ref, {
      coverPhoto: safePhoto,
      photos: nextPhotos,
      updatedAtTimestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncVenueDetailsUpdate(
  venueId: string,
  updates: {
    backline?: string[];
    acousticCharacteristics?: string;
    hospitality?: string;
    venueCbuAlias?: string;
  },
  fallbackVenue?: VenueProfile,
  uid?: string
): Promise<void> {
  const path = `venues/${venueId}`;
  try {
    const ref = doc(db, 'venues', venueId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (fallbackVenue && uid) {
        await setDoc(
          ref,
          sanitizeVenuePayload(
            {
              ...fallbackVenue,
              ...(updates.backline !== undefined ? { backline: updates.backline } : {}),
              ...(updates.acousticCharacteristics !== undefined
                ? { acousticCharacteristics: updates.acousticCharacteristics }
                : {}),
              ...(updates.hospitality !== undefined ? { hospitality: updates.hospitality } : {}),
              ...(updates.venueCbuAlias !== undefined
                ? { venueCbuAlias: updates.venueCbuAlias }
                : {}),
            },
            uid
          )
        );
      }
      return;
    }
    const patch = stripUndefined({
      ...(updates.backline !== undefined ? { backline: clampStringArray(updates.backline, 30, 140) } : {}),
      ...(updates.acousticCharacteristics !== undefined
        ? { acousticCharacteristics: clampString(updates.acousticCharacteristics, 500) }
        : {}),
      ...(updates.hospitality !== undefined
        ? { hospitality: clampString(updates.hospitality, 500) }
        : {}),
      ...(updates.venueCbuAlias !== undefined
        ? { venueCbuAlias: clampString(updates.venueCbuAlias, 120) }
        : {}),
      updatedAtTimestamp: serverTimestamp(),
    });
    await updateDoc(ref, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ensureEventProposalInCloud(ev: EventProposal, uid: string): Promise<void> {
  const path = `eventProposals/${ev.id}`;
  try {
    const ref = doc(db, 'eventProposals', ev.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, sanitizeEventProposalPayload(ev, uid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncEventProposalCreate(ev: EventProposal, uid: string): Promise<void> {
  const path = `eventProposals/${ev.id}`;
  try {
    await setDoc(doc(db, 'eventProposals', ev.id), sanitizeEventProposalPayload(ev, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncEventProposalSlotsAndStatus(
  ev: EventProposal,
  uid: string
): Promise<void> {
  const path = `eventProposals/${ev.id}`;
  try {
    const ref = doc(db, 'eventProposals', ev.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, sanitizeEventProposalPayload(ev, uid));
      return;
    }
    await updateDoc(
      ref,
      stripUndefined({
        slots: sanitizeSlots(ev.slots),
        status: ev.status,
        lastActionAt: ev.lastActionAt ? clampString(ev.lastActionAt, 60) : undefined,
        lastActionSummary: ev.lastActionSummary ? clampString(ev.lastActionSummary, 240) : undefined,
        lastActionActor: ev.lastActionActor ? clampString(ev.lastActionActor, 140) : undefined,
        updatedAtTimestamp: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncEventProposalBarUpdate(
  eventId: string,
  updates: Partial<
    Pick<
      EventProposal,
      | 'title'
      | 'venueName'
      | 'venueAddress'
      | 'venueNeighborhood'
      | 'date'
      | 'startTime'
      | 'endTime'
      | 'totalCapacity'
      | 'baseCachetARS'
      | 'cachetType'
      | 'publicEntryMode'
      | 'agreedEconomicTerms'
      | 'directEventType'
      | 'directLineupDescription'
      | 'directPaymentSummary'
      | 'youtubeUrl'
      | 'spotifyUrl'
      | 'promoNote'
      | 'ticketPriceARS'
      | 'cancelDaysBefore'
      | 'targetGenres'
      | 'rider'
      | 'platformFeePercent'
      | 'mpEscrowCustody'
      | 'slots'
      | 'status'
      | 'isDirectEvent'
      | 'venuePhoto'
      | 'demoLinks'
      | 'remainingCapacity'
      | 'cachetPaid'
      | 'cachetPaidAt'
      | 'feedbackSentAt'
      | 'cancelledAt'
      | 'refundsARS'
      | 'cancellationPolicy'
      | 'postShowConfirmation'
      | 'barInvoices'
      | 'lastActionAt'
      | 'lastActionSummary'
      | 'lastActionActor'
    >
  > & {
    clearCancelledAt?: boolean;
    clearCancelDaysBefore?: boolean;
  },
  fallbackProposal?: EventProposal,
  uid?: string
): Promise<void> {
  const path = `eventProposals/${eventId}`;
  try {
    const ref = doc(db, 'eventProposals', eventId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (fallbackProposal && uid) {
        const merged: EventProposal = {
          ...fallbackProposal,
          ...updates,
          ...(updates.clearCancelledAt ? { cancelledAt: undefined } : {}),
          ...(updates.clearCancelDaysBefore ? { cancelDaysBefore: undefined } : {}),
        };
        await setDoc(ref, sanitizeEventProposalPayload(merged, uid));
      }
      return;
    }
    const { clearCancelledAt, clearCancelDaysBefore, ...fieldUpdates } = updates;
    const safeDate =
      fieldUpdates.date && /^\d{4}-\d{2}-\d{2}$/.test(fieldUpdates.date)
        ? fieldUpdates.date
        : undefined;
    const patch: Record<string, any> = stripUndefined({
      ...fieldUpdates,
      ...(fieldUpdates.title !== undefined ? { title: clampString(fieldUpdates.title, 160, 'Show en Vivo') } : {}),
      ...(fieldUpdates.venueName !== undefined ? { venueName: clampString(fieldUpdates.venueName, 140, 'Espacio') } : {}),
      ...(fieldUpdates.venueAddress !== undefined ? { venueAddress: clampString(fieldUpdates.venueAddress, 200, 'Buenos Aires') } : {}),
      ...(fieldUpdates.venueNeighborhood !== undefined ? { venueNeighborhood: clampString(fieldUpdates.venueNeighborhood, 80, 'Palermo Soho') } : {}),
      ...(fieldUpdates.date !== undefined ? { date: safeDate } : {}),
      ...(fieldUpdates.startTime !== undefined ? { startTime: clampString(fieldUpdates.startTime, 10, '21:00') } : {}),
      ...(fieldUpdates.endTime !== undefined ? { endTime: clampString(fieldUpdates.endTime, 10, '23:30') } : {}),
      ...(fieldUpdates.totalCapacity !== undefined
        ? { totalCapacity: Math.max(1, Math.min(10000, Number(fieldUpdates.totalCapacity) || 80)) }
        : {}),
      ...(fieldUpdates.baseCachetARS !== undefined
        ? {
            baseCachetARS:
              fieldUpdates.cachetType === 'a_la_gorra'
                ? 0
                : Math.max(0, Number(fieldUpdates.baseCachetARS) || 0),
          }
        : {}),
      ...(fieldUpdates.agreedEconomicTerms !== undefined
        ? { agreedEconomicTerms: sanitizeEconomicTerms(fieldUpdates.agreedEconomicTerms) }
        : {}),
      ...(fieldUpdates.directEventType !== undefined
        ? { directEventType: clampString(fieldUpdates.directEventType, 140) }
        : {}),
      ...(fieldUpdates.directLineupDescription !== undefined
        ? { directLineupDescription: clampString(fieldUpdates.directLineupDescription, 400) }
        : {}),
      ...(fieldUpdates.directPaymentSummary !== undefined
        ? { directPaymentSummary: clampString(fieldUpdates.directPaymentSummary, 240) }
        : {}),
      ...(fieldUpdates.youtubeUrl !== undefined
        ? { youtubeUrl: clampString(fieldUpdates.youtubeUrl, 400) }
        : {}),
      ...(fieldUpdates.spotifyUrl !== undefined
        ? { spotifyUrl: clampString(fieldUpdates.spotifyUrl, 400) }
        : {}),
      ...(fieldUpdates.promoNote !== undefined
        ? { promoNote: clampString(fieldUpdates.promoNote, 400) }
        : {}),
      ...(fieldUpdates.ticketPriceARS !== undefined
        ? { ticketPriceARS: Math.max(0, Number(fieldUpdates.ticketPriceARS) || 0) }
        : {}),
      ...(fieldUpdates.cancelDaysBefore !== undefined && Number.isFinite(Number(fieldUpdates.cancelDaysBefore))
        ? { cancelDaysBefore: Math.max(0, Math.min(365, Math.floor(Number(fieldUpdates.cancelDaysBefore)))) }
        : {}),
      ...(fieldUpdates.targetGenres !== undefined
        ? { targetGenres: clampStringArray(fieldUpdates.targetGenres, 12, 60) }
        : {}),
      ...(fieldUpdates.platformFeePercent !== undefined
        ? { platformFeePercent: Math.max(0, Math.min(100, Number(fieldUpdates.platformFeePercent) || 0)) }
        : {}),
      ...(fieldUpdates.slots ? { slots: sanitizeSlots(fieldUpdates.slots) } : {}),
      ...(fieldUpdates.venuePhoto !== undefined ? { venuePhoto: clampString(fieldUpdates.venuePhoto, 180000) } : {}),
      ...(fieldUpdates.demoLinks !== undefined ? { demoLinks: clampStringArray(fieldUpdates.demoLinks, 10, 400) } : {}),
      ...(fieldUpdates.cachetPaidAt !== undefined ? { cachetPaidAt: clampString(fieldUpdates.cachetPaidAt, 60) } : {}),
      ...(fieldUpdates.feedbackSentAt !== undefined ? { feedbackSentAt: clampString(fieldUpdates.feedbackSentAt, 60) } : {}),
      ...(clearCancelledAt
        ? { cancelledAt: deleteField() }
        : fieldUpdates.cancelledAt !== undefined
        ? { cancelledAt: clampString(fieldUpdates.cancelledAt, 60) }
        : {}),
      ...(clearCancelDaysBefore ? { cancelDaysBefore: deleteField() } : {}),
      ...(fieldUpdates.postShowConfirmation !== undefined
        ? { postShowConfirmation: sanitizePostShowConfirmation(fieldUpdates.postShowConfirmation) }
        : {}),
      ...(fieldUpdates.barInvoices !== undefined ? { barInvoices: sanitizeBarInvoices(fieldUpdates.barInvoices) } : {}),
      ...(fieldUpdates.lastActionAt !== undefined ? { lastActionAt: clampString(fieldUpdates.lastActionAt, 60) } : {}),
      ...(fieldUpdates.lastActionSummary !== undefined
        ? { lastActionSummary: clampString(fieldUpdates.lastActionSummary, 240) }
        : {}),
      ...(fieldUpdates.lastActionActor !== undefined
        ? { lastActionActor: clampString(fieldUpdates.lastActionActor, 140) }
        : {}),
      updatedAtTimestamp: serverTimestamp(),
    });
    await updateDoc(ref, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncAdminPromoEventUpdate(
  eventId: string,
  updates: Partial<
    Pick<
      EventProposal,
      | 'title'
      | 'venueName'
      | 'venueAddress'
      | 'venueNeighborhood'
      | 'venuePhoto'
      | 'date'
      | 'startTime'
      | 'endTime'
      | 'targetGenres'
      | 'directEventType'
      | 'directLineupDescription'
      | 'youtubeUrl'
      | 'spotifyUrl'
      | 'promoNote'
      | 'demoLinks'
      | 'slots'
      | 'status'
      | 'cancelledAt'
      | 'lastActionAt'
      | 'lastActionSummary'
      | 'lastActionActor'
    >
  > & { clearCancelledAt?: boolean },
  fallbackProposal?: EventProposal,
  uid?: string
): Promise<void> {
  const path = `eventProposals/${eventId}`;
  let currentOp: OperationType = OperationType.GET;
  let diag = '';
  try {
    const ref = doc(db, 'eventProposals', eventId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      currentOp = OperationType.CREATE;
      diag = `exists=false uid=${uid ? 'yes' : 'no'}`;
      if (fallbackProposal && uid) {
        const merged: EventProposal = {
          ...fallbackProposal,
          ...updates,
          isPromoOnly: true,
          isDirectEvent: true,
          directCreatorRole: 'admin',
          ...(updates.clearCancelledAt ? { cancelledAt: undefined } : {}),
        };
        const payload = sanitizeEventProposalPayload(merged, uid);
        const requiredKeys = [
          'id', 'venueId', 'venueName', 'venueNeighborhood', 'title', 'date',
          'startTime', 'endTime', 'totalCapacity', 'remainingCapacity',
          'baseCachetARS', 'slots', 'rider', 'status', 'eventCode',
          'visibility', 'ownerUid', 'createdAt', 'createdAtTimestamp', 'updatedAtTimestamp',
        ];
        const allowedKeys = new Set([
          'id', 'venueId', 'venueName', 'venueAddress', 'venueNeighborhood', 'venuePhoto',
          'title', 'date', 'startTime', 'endTime', 'totalCapacity', 'remainingCapacity',
          'baseCachetARS', 'cachetType', 'publicEntryMode', 'agreedEconomicTerms',
          'originType', 'originOpportunityId', 'acceptedProposalId', 'acceptedEconomicVersion',
          'isDirectEvent', 'isPromoOnly', 'directCreatorRole', 'directCreatorId', 'directEventType', 'directLineupDescription', 'directPaymentSummary',
          'youtubeUrl', 'spotifyUrl', 'promoNote', 'promoContributorName', 'promoContributedAt',
          'demoLinks', 'platformFeePercent', 'discountsARS', 'refundsARS',
          'ticketPriceARS', 'cancelDaysBefore', 'targetGenres', 'slots', 'rider', 'status',
          'eventCode', 'waitlist', 'cachetPaid', 'cachetPaidAt', 'feedbackSentAt',
          'cancelledAt', 'cancellationPolicy', 'mpEscrowCustody', 'postShowConfirmation', 'barInvoices',
          'lastActionAt', 'lastActionSummary', 'lastActionActor',
          'visibility', 'ownerUid', 'createdAt', 'createdAtTimestamp', 'updatedAtTimestamp',
        ]);
        const missing = requiredKeys.filter((k) => !(k in payload));
        const extra = Object.keys(payload).filter((k) => !allowedKeys.has(k));
        const badFields: string[] = [];
        if (!/^[a-zA-Z0-9_\-]{2,128}$/.test(String(payload.id || ''))) badFields.push('id');
        if (!/^[a-zA-Z0-9_\-]{2,128}$/.test(String(payload.venueId || ''))) badFields.push('venueId');
        if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(payload.date || ''))) badFields.push('date');
        if (typeof payload.venueName !== 'string' || payload.venueName.length < 1 || payload.venueName.length > 140) badFields.push('venueName');
        if (typeof payload.title !== 'string' || payload.title.length < 1 || payload.title.length > 160) badFields.push('title');
        if (typeof payload.startTime !== 'string' || payload.startTime.length < 4 || payload.startTime.length > 10) badFields.push('startTime');
        if (typeof payload.endTime !== 'string' || payload.endTime.length < 4 || payload.endTime.length > 10) badFields.push('endTime');
        if (typeof payload.eventCode !== 'string' || payload.eventCode.length < 3 || payload.eventCode.length > 40) badFields.push('eventCode');
        if (typeof payload.createdAt !== 'string' || payload.createdAt.length < 4 || payload.createdAt.length > 60) badFields.push('createdAt');
        if (!Array.isArray(payload.slots) || payload.slots.length < 1 || payload.slots.length > 20) badFields.push('slots');
        if (!payload.rider || typeof payload.rider !== 'object') badFields.push('rider');
        if (payload.publicEntryMode !== undefined && !['paga', 'gratuita', 'a_la_gorra'].includes(payload.publicEntryMode)) badFields.push('entryMode');
        if (payload.originType !== undefined && !['bar', 'musico'].includes(payload.originType)) badFields.push('originType');
        let tokInfo = 'tok=na';
        try {
          const tok = await auth.currentUser?.getIdTokenResult();
          const c = tok?.claims || {};
          tokInfo = `tokEmail=${typeof c.email === 'string'} tokAdmin=${isAdminEmail(typeof c.email === 'string' ? c.email : '')} tokVer=${c.email_verified === true}`;
        } catch {
          tokInfo = 'tok=err';
        }
        const uidMatch = payload.ownerUid === auth.currentUser?.uid;
        diag = `exists=false ${tokInfo} uidMatch=${uidMatch} miss=[${missing.join(',')}] ext=[${extra.join(',')}] bad=[${badFields.join(',')}]`;
        await setDoc(ref, payload);
      }
      return;
    }
    const existingData = snap.data() || {};
    currentOp = OperationType.UPDATE;
    const { clearCancelledAt, ...fields } = updates;
    const safeDate =
      fields.date && /^\d{4}-\d{2}-\d{2}$/.test(fields.date) ? fields.date : undefined;
    const patch: Record<string, any> = stripUndefined({
      ...(fields.title !== undefined ? { title: clampString(fields.title, 160, 'Show en Vivo') } : {}),
      ...(fields.venueName !== undefined ? { venueName: clampString(fields.venueName, 140, 'Espacio') } : {}),
      ...(fields.venueAddress !== undefined ? { venueAddress: clampString(fields.venueAddress, 200) } : {}),
      ...(fields.venueNeighborhood !== undefined ? { venueNeighborhood: clampString(fields.venueNeighborhood, 80, 'Palermo Soho') } : {}),
      ...(fields.venuePhoto !== undefined ? { venuePhoto: clampString(fields.venuePhoto, 180000) } : {}),
      ...(fields.date !== undefined ? { date: safeDate } : {}),
      ...(fields.startTime !== undefined ? { startTime: clampString(fields.startTime, 10, '21:00') } : {}),
      ...(fields.endTime !== undefined ? { endTime: clampString(fields.endTime, 10, '23:30') } : {}),
      ...(fields.targetGenres !== undefined ? { targetGenres: clampStringArray(fields.targetGenres, 12, 60) } : {}),
      ...(fields.directEventType !== undefined ? { directEventType: clampString(fields.directEventType, 140) } : {}),
      ...(fields.directLineupDescription !== undefined
        ? { directLineupDescription: clampString(fields.directLineupDescription, 400) }
        : {}),
      ...(fields.youtubeUrl !== undefined ? { youtubeUrl: clampString(fields.youtubeUrl, 400) } : {}),
      ...(fields.spotifyUrl !== undefined ? { spotifyUrl: clampString(fields.spotifyUrl, 400) } : {}),
      ...(fields.promoNote !== undefined ? { promoNote: clampString(fields.promoNote, 400) } : {}),
      ...(fields.demoLinks !== undefined ? { demoLinks: clampStringArray(fields.demoLinks, 10, 400) } : {}),
      ...(fields.slots !== undefined ? { slots: sanitizeSlots(fields.slots) } : {}),
      ...(fields.status !== undefined ? { status: fields.status } : {}),
      ...(clearCancelledAt
        ? { cancelledAt: deleteField() }
        : fields.cancelledAt !== undefined
        ? { cancelledAt: clampString(fields.cancelledAt, 60) }
        : {}),
      ...(fields.lastActionAt !== undefined ? { lastActionAt: clampString(fields.lastActionAt, 60) } : {}),
      ...(fields.lastActionSummary !== undefined
        ? { lastActionSummary: clampString(fields.lastActionSummary, 240) }
        : {}),
      ...(fields.lastActionActor !== undefined
        ? { lastActionActor: clampString(fields.lastActionActor, 140) }
        : {}),
      updatedAtTimestamp: serverTimestamp(),
    });
    const allowedExistingKeys = new Set([
      'id', 'venueId', 'venueName', 'venueAddress', 'venueNeighborhood', 'venuePhoto',
      'title', 'date', 'startTime', 'endTime', 'totalCapacity', 'remainingCapacity',
      'baseCachetARS', 'cachetType', 'publicEntryMode', 'agreedEconomicTerms',
      'originType', 'originOpportunityId', 'acceptedProposalId', 'acceptedEconomicVersion',
      'isDirectEvent', 'isPromoOnly', 'directCreatorRole', 'directCreatorId', 'directEventType', 'directLineupDescription', 'directPaymentSummary',
      'youtubeUrl', 'spotifyUrl', 'promoNote', 'promoContributorName', 'promoContributedAt',
      'demoLinks', 'platformFeePercent', 'discountsARS', 'refundsARS',
      'ticketPriceARS', 'cancelDaysBefore', 'targetGenres', 'slots', 'rider', 'status',
      'eventCode', 'waitlist', 'cachetPaid', 'cachetPaidAt', 'feedbackSentAt',
      'cancelledAt', 'cancellationPolicy', 'mpEscrowCustody', 'postShowConfirmation', 'barInvoices',
      'lastActionAt', 'lastActionSummary', 'lastActionActor',
      'visibility', 'ownerUid', 'createdAt', 'createdAtTimestamp', 'updatedAtTimestamp',
    ]);
    const extraKeys = Object.keys(existingData).filter((k) => !allowedExistingKeys.has(k));
    const sameOwner = uid ? existingData.ownerUid === uid : false;
    diag = `exists=true isPromo=${String(existingData.isPromoOnly)} sameOwner=${String(sameOwner)} role=${String(existingData.directCreatorRole)} status=${String(existingData.status)} vis=${String(existingData.visibility)} createdTs=${Boolean(existingData.createdAtTimestamp)} cachet=${String(existingData.cachetType)}:${String(existingData.baseCachetARS)} extra=[${extraKeys.join(',')}]`;
    await updateDoc(ref, patch);
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    const enrichedError = diag ? new Error(`${rawMsg} | ${diag}`) : error;
    handleFirestoreError(enrichedError, currentOp, path);
  }
}

export async function deleteAdminPromoEventFromCloud(eventId: string): Promise<void> {
  const path = `eventProposals/${eventId}`;
  try {
    await deleteDoc(doc(db, 'eventProposals', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncVenueFiscalProfile(profile: VenueFiscalProfile, uid: string): Promise<void> {
  const path = `venueFiscalProfiles/${profile.venueId}`;
  try {
    await setDoc(
      doc(db, 'venueFiscalProfiles', profile.venueId),
      stripUndefined({
        venueId: clampString(profile.venueId, 128),
        ownerUserId: clampString(profile.ownerUserId, 128),
        ownerFullName: clampString(profile.ownerFullName, 140),
        ownerDni: clampString(profile.ownerDni, 20),
        ownerPhone: clampString(profile.ownerPhone, 40),
        photoUrl: profile.photoUrl ? clampString(profile.photoUrl, 180000) : undefined,
        cuit: profile.cuit ? clampString(profile.cuit, 20) : undefined,
        razonSocial: profile.razonSocial ? clampString(profile.razonSocial, 160) : undefined,
        ivaCondition: profile.ivaCondition || undefined,
        puntoVenta: profile.puntoVenta ? clampString(profile.puntoVenta, 10) : undefined,
        payoutAccountType: profile.payoutAccountType === 'banco' ? 'banco' : 'mercadopago',
        payoutBankName:
          profile.payoutAccountType === 'banco' && profile.payoutBankName
            ? clampString(profile.payoutBankName, 100)
            : undefined,
        payoutBankAccountType:
          profile.payoutAccountType === 'banco' &&
          (profile.payoutBankAccountType === 'caja_ahorro' ||
            profile.payoutBankAccountType === 'cuenta_corriente')
            ? profile.payoutBankAccountType
            : undefined,
        payoutCbuOrAlias: clampString(profile.payoutCbuOrAlias, 80),
        payoutHolderName: clampString(profile.payoutHolderName, 140),
        defaultCancellationPolicy: profile.defaultCancellationPolicy,
        mandateAccepted: Boolean(profile.mandateAccepted),
        mandateAcceptedAt: profile.mandateAcceptedAt ? clampString(profile.mandateAcceptedAt, 60) : undefined,
        address: profile.address ? clampString(profile.address, 200) : undefined,
        neighborhood: profile.neighborhood ? clampString(profile.neighborhood, 80) : undefined,
        capacity: profile.capacity !== undefined ? Number(profile.capacity) : undefined,
        photoCount: profile.photoCount !== undefined ? Number(profile.photoCount) : undefined,
        houseRules: profile.houseRules ? clampString(profile.houseRules, 500) : undefined,
        backlineSummary: profile.backlineSummary ? clampString(profile.backlineSummary, 400) : undefined,
        jurisdiction:
          profile.jurisdiction === 'caba' || profile.jurisdiction === 'pba'
            ? profile.jurisdiction
            : undefined,
        municipality:
          profile.jurisdiction === 'pba' && profile.municipality
            ? clampString(profile.municipality, 80)
            : undefined,
        spaceType:
          profile.spaceType &&
          ['local_comercial', 'sala_cultural', 'edificio_consorcio', 'espacio_privado'].includes(
            profile.spaceType
          )
            ? profile.spaceType
            : undefined,
        tenureType:
          profile.tenureType &&
          ['titular', 'inquilino', 'representante'].includes(profile.tenureType)
            ? profile.tenureType
            : undefined,
        licenseNumber: profile.licenseNumber ? clampString(profile.licenseNumber, 80) : undefined,
        insuranceProvider: profile.insuranceProvider
          ? clampString(profile.insuranceProvider, 120)
          : undefined,
        insurancePolicyNumber: profile.insurancePolicyNumber
          ? clampString(profile.insurancePolicyNumber, 80)
          : undefined,
        insuranceExpiresAt:
          profile.insuranceExpiresAt && /^\d{4}-\d{2}-\d{2}$/.test(profile.insuranceExpiresAt.trim())
            ? profile.insuranceExpiresAt.trim()
            : undefined,
        consortiumApprovalDeclared:
          profile.spaceType === 'edificio_consorcio' &&
          profile.consortiumApprovalDeclared !== undefined
            ? Boolean(profile.consortiumApprovalDeclared)
            : undefined,
        ownerAuthorizationDeclared:
          profile.tenureType === 'inquilino' && profile.ownerAuthorizationDeclared !== undefined
            ? Boolean(profile.ownerAuthorizationDeclared)
            : undefined,
        complianceDeclarationAccepted:
          profile.complianceDeclarationAccepted !== undefined
            ? Boolean(profile.complianceDeclarationAccepted)
            : undefined,
        complianceDeclarationAcceptedAt:
          profile.complianceDeclarationAccepted && profile.complianceDeclarationAcceptedAt
            ? clampString(profile.complianceDeclarationAcceptedAt, 60)
            : undefined,
        complianceVerificationStatus:
          profile.complianceVerificationStatus === 'verificado' ? 'verificado' : 'pendiente',
        updatedAt: clampString(profile.updatedAt, 60, new Date().toISOString()),
        ownerUid: uid,
        updatedAtTimestamp: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncMusicianTrustProfile(profile: MusicianTrustProfile, uid: string): Promise<void> {
  const path = `musicianTrustProfiles/${profile.musicianId}`;
  try {
    await setDoc(
      doc(db, 'musicianTrustProfiles', profile.musicianId),
      stripUndefined({
        musicianId: clampString(profile.musicianId, 128),
        ownerUserId: clampString(profile.ownerUserId, 128),
        responsibleFullName: clampString(profile.responsibleFullName, 140),
        dni: clampString(profile.dni, 20),
        phone: clampString(profile.phone, 40),
        photoUrl: profile.photoUrl ? clampString(profile.photoUrl, 180000) : undefined,
        streamingOrSocialUrl: clampString(profile.streamingOrSocialUrl, 300),
        technicalRiderSummary: clampString(profile.technicalRiderSummary, 500),
        payoutAccountType: profile.payoutAccountType === 'banco' ? 'banco' : 'mercadopago',
        payoutBankName:
          profile.payoutAccountType === 'banco' && profile.payoutBankName
            ? clampString(profile.payoutBankName, 100)
            : undefined,
        payoutBankAccountType:
          profile.payoutAccountType === 'banco' &&
          (profile.payoutBankAccountType === 'caja_ahorro' ||
            profile.payoutBankAccountType === 'cuenta_corriente')
            ? profile.payoutBankAccountType
            : undefined,
        payoutCbuOrAlias: clampString(profile.payoutCbuOrAlias, 80),
        payoutHolderName: clampString(profile.payoutHolderName, 140),
        payoutCuil: profile.payoutCuil ? clampString(profile.payoutCuil, 20) : undefined,
        fiscalCondition:
          profile.fiscalCondition &&
          ['monotributo', 'responsable_inscripto', 'exento', 'particular'].includes(
            profile.fiscalCondition
          )
            ? profile.fiscalCondition
            : undefined,
        baseZone:
          profile.baseZone === 'caba' || profile.baseZone === 'pba' ? profile.baseZone : undefined,
        adultAndMediaConsentAccepted:
          profile.adultAndMediaConsentAccepted !== undefined
            ? Boolean(profile.adultAndMediaConsentAccepted)
            : undefined,
        trustAccepted: Boolean(profile.trustAccepted),
        updatedAt: clampString(profile.updatedAt, 60, new Date().toISOString()),
        ownerUid: uid,
        updatedAtTimestamp: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncEventCapacityOrWaitlist(
  ev: EventProposal,
  uid?: string,
  options?: { seatDelta?: number }
): Promise<{ remainingCapacity: number; status: EventProposal['status'] } | null> {
  const path = `eventProposals/${ev.id}`;
  try {
    const ref = doc(db, 'eventProposals', ev.id);
    const result = await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(ref);
      if (!snap.exists()) {
        if (uid) {
          transaction.set(ref, sanitizeEventProposalPayload(ev, uid));
          return {
            remainingCapacity: Math.max(0, Math.min(ev.totalCapacity || 80, ev.remainingCapacity ?? ev.totalCapacity ?? 80)),
            status: ev.status,
          };
        }
        return null;
      }

      const snapData = snap.data() as Partial<EventProposal>;
      const totalCap = Math.max(1, Number(snapData.totalCapacity) || Number(ev.totalCapacity) || 80);
      const cloudRemaining = Number(snapData.remainingCapacity ?? ev.remainingCapacity) || 0;
      const cloudStatus = (snapData.status || ev.status) as EventProposal['status'];

      const { remainingCapacity: nextRemaining, status: nextStatus } = computeTransactionalCapacityPatch({
        cloudRemaining,
        localRemaining: ev.remainingCapacity,
        totalCapacity: totalCap,
        cloudStatus,
        localStatus: ev.status,
        seatDelta: options?.seatDelta,
      });

      const patch: Record<string, any> = {
        remainingCapacity: nextRemaining,
        status: nextStatus,
        updatedAtTimestamp: serverTimestamp(),
      };
      if (Array.isArray(ev.waitlist) && (ev.waitlist.length > 0 || !Array.isArray(snapData.waitlist))) {
        patch.waitlist = clampStringArray(ev.waitlist, 100, 80).map((item) =>
          item.includes('@')
            ? `wl-${Math.abs(item.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7))}`
            : item
        );
      }
      transaction.update(ref, patch);
      return { remainingCapacity: nextRemaining, status: nextStatus };
    });
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    return null;
  }
}

export async function syncSlotBidCreate(
  bid: MusicianSlotBid,
  parentEvent: EventProposal | undefined,
  uid: string
): Promise<void> {
  const path = `slotBids/${bid.id}`;
  try {
    if (parentEvent) {
      await ensureEventProposalInCloud(parentEvent, uid);
    }
    const createStatus = bid.status === 'contraoferta_musico' ? 'contraoferta_musico' : 'pendiente_bar';
    await setDoc(doc(db, 'slotBids', bid.id), sanitizeSlotBidPayload({ ...bid, status: createStatus }, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncSlotBidMusicianUpdate(
  bid: MusicianSlotBid,
  parentEvent: EventProposal | undefined,
  uid: string
): Promise<void> {
  const path = `slotBids/${bid.id}`;
  try {
    const ref = doc(db, 'slotBids', bid.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (parentEvent) {
        await ensureEventProposalInCloud(parentEvent, uid);
      }
      await setDoc(
        ref,
        sanitizeSlotBidPayload(
          { ...bid, status: bid.status === 'contraoferta_musico' ? 'contraoferta_musico' : 'pendiente_bar' },
          uid
        )
      );
      return;
    }
    const safeCachetType = bid.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo';
    const patch = stripUndefined({
      status: bid.status,
      proposedCachetARS:
        safeCachetType === 'a_la_gorra' ? 0 : Math.max(0, Number(bid.proposedCachetARS) || 0),
      cachetType: safeCachetType,
      musiciansCount: Math.max(1, Math.min(30, Number(bid.musiciansCount) || 1)),
      history: sanitizeBidHistory(bid.history),
      reminderSentAt: bid.reminderSentAt,
      reminderCount: bid.reminderCount,
      retracted: bid.retracted,
      retractedAt: bid.retractedAt,
      updatedAtTimestamp: serverTimestamp(),
    });
    await updateDoc(ref, patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncSlotBidBarResponse(
  bid: MusicianSlotBid,
  parentEvent: EventProposal | undefined,
  uid: string
): Promise<void> {
  const path = `slotBids/${bid.id}`;
  try {
    const ref = doc(db, 'slotBids', bid.id);
    const snap = await getDoc(ref);
    const safeCachetType = bid.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo';
    const safeCachetARS =
      safeCachetType === 'a_la_gorra' ? 0 : Math.max(0, Number(bid.proposedCachetARS) || 0);
    const safeHistory = sanitizeBidHistory(bid.history);
    if (!snap.exists()) {
      if (parentEvent) {
        await ensureEventProposalInCloud(parentEvent, uid);
      }
      await setDoc(ref, sanitizeSlotBidPayload({ ...bid, status: 'pendiente_bar' }, uid));
      if (bid.status !== 'pendiente_bar') {
        await updateDoc(ref, {
          status: bid.status,
          proposedCachetARS: safeCachetARS,
          cachetType: safeCachetType,
          history: safeHistory,
          updatedAtTimestamp: serverTimestamp(),
        });
      }
      return;
    }
    await updateDoc(ref, {
      status: bid.status,
      proposedCachetARS: safeCachetARS,
      cachetType: safeCachetType,
      history: safeHistory,
      updatedAtTimestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const reservationCreatePromises = new Map<string, Promise<void>>();

export async function syncReservationCreate(
  res: PublicEventReservation,
  parentEvent: EventProposal | undefined,
  uid: string
): Promise<void> {
  const existingPromise = reservationCreatePromises.get(res.id);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async () => {
    const path = `publicEventReservations/${res.id}`;
    try {
      if (parentEvent) {
        await ensureEventProposalInCloud(parentEvent, uid);
      }
      const eventSnap = await getDoc(doc(db, 'eventProposals', res.eventId));
      const venueOwnerUid = eventSnap.exists() ? (eventSnap.data()?.ownerUid as string | undefined) : undefined;

      const safeTotal = Math.max(0, Number(res.totalARS) || 0);
      const isFreeConfirmed = safeTotal === 0 && res.status === 'confirmada';
      const safeVenueId = res.venueId || parentEvent?.venueId || 'venue-custom';

      await setDoc(
        doc(db, 'publicEventReservations', res.id),
        stripUndefined({
          id: clampString(res.id, 128),
          eventId: clampString(res.eventId, 128),
          eventTitle: clampString(res.eventTitle, 160, 'Show en Vivo'),
          eventCode: clampString(res.eventCode, 40, 'DG-BAR-0000'),
          venueId: clampString(safeVenueId, 128),
          venueOwnerUid: venueOwnerUid ? clampString(venueOwnerUid, 128) : undefined,
          venueName: clampString(res.venueName, 140),
          venueAddress: res.venueAddress ? clampString(res.venueAddress, 200) : undefined,
          venueNeighborhood: res.venueNeighborhood ? clampString(res.venueNeighborhood, 80) : undefined,
          eventDate: res.eventDate ? clampString(res.eventDate, 20) : undefined,
          eventStartTime: res.eventStartTime ? clampString(res.eventStartTime, 10) : undefined,
          eventEndTime: res.eventEndTime ? clampString(res.eventEndTime, 10) : undefined,
          userId: clampString(res.userId, 128, 'user-pub-1'),
          userName: clampString(res.userName, 120, 'Espectador'),
          // Sin userEmail en documento compartido (aislamiento PII)
          partySize: Math.max(1, Math.min(50, Number(res.partySize) || 1)),
          totalARS: safeTotal,
          expiresAt: Number(res.expiresAt) || Date.now() + 8 * 60 * 1000,
          status: isFreeConfirmed ? 'confirmada' : 'pendiente_pago',
          qrTicketCode:
            isFreeConfirmed && res.qrTicketCode ? clampString(res.qrTicketCode, 160) : undefined,
          qrEmailSent: isFreeConfirmed && res.qrEmailSent ? true : undefined,
          checkInStatus: isFreeConfirmed ? 'pending' : undefined,
          ownerUid: uid,
          createdAt: clampString(res.createdAt, 60, new Date().toISOString()),
          createdAtTimestamp: serverTimestamp(),
          updatedAtTimestamp: serverTimestamp(),
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  })();

  reservationCreatePromises.set(res.id, run);
  try {
    await run;
  } finally {
    if (reservationCreatePromises.get(res.id) === run) {
      reservationCreatePromises.delete(res.id);
    }
  }
}

async function ensureReservationDocExists(
  res: PublicEventReservation,
  parentEvent?: EventProposal,
  uid?: string
): Promise<boolean> {
  const pendingCreate = reservationCreatePromises.get(res.id);
  if (pendingCreate) {
    await pendingCreate.catch(() => {});
  }
  const ref = doc(db, 'publicEventReservations', res.id);
  const snap = await getDoc(ref);
  if (snap.exists()) return true;
  if (!uid) return false;

  await syncReservationCreate(
    {
      ...res,
      status: res.totalARS === 0 && res.status === 'confirmada' ? 'confirmada' : 'pendiente_pago',
    },
    parentEvent,
    uid
  );
  return true;
}

export async function syncReservationSpectatorUpdate(
  res: PublicEventReservation,
  parentEvent?: EventProposal,
  uid?: string
): Promise<void> {
  const path = `publicEventReservations/${res.id}`;
  try {
    const exists = await ensureReservationDocExists(res, parentEvent, uid);
    if (!exists) return;
    const ref = doc(db, 'publicEventReservations', res.id);
    await updateDoc(
      ref,
      stripUndefined({
        status: res.status,
        paymentMethod: res.paymentMethod,
        receiptImage: res.receiptImage ? clampString(res.receiptImage, 450000) : undefined,
        receiptUploadTime: res.receiptUploadTime ? clampString(res.receiptUploadTime, 60) : undefined,
        receiptOcrNotes: res.receiptOcrNotes ? clampString(res.receiptOcrNotes, 500) : undefined,
        refundStatus: res.refundStatus,
        refundAmountARS: res.refundAmountARS,
        refundId: res.refundId ? clampString(res.refundId, 128) : undefined,
        cancelledAt: res.cancelledAt ? clampString(res.cancelledAt, 60) : undefined,
        cancelledBy: res.cancelledBy,
        updatedAtTimestamp: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncReservationMercadoPagoConfirm(
  res: PublicEventReservation,
  parentEvent?: EventProposal,
  uid?: string
): Promise<void> {
  const path = `publicEventReservations/${res.id}`;
  try {
    const exists = await ensureReservationDocExists(res, parentEvent, uid);
    if (!exists) return;
    const ref = doc(db, 'publicEventReservations', res.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    if (snap.data()?.status === 'confirmada') {
      return;
    }
    await updateDoc(
      ref,
      stripUndefined({
        status: 'confirmada',
        paymentMethod: 'mercadopago',
        mpPaymentId: res.mpPaymentId ? clampString(res.mpPaymentId, 128) : undefined,
        mpStatus: res.mpStatus ? clampString(res.mpStatus, 60) : 'approved',
        mpStatusDetail: res.mpStatusDetail ? clampString(res.mpStatusDetail, 120) : undefined,
        mpPaidAt: res.mpPaidAt ? clampString(res.mpPaidAt, 60) : new Date().toISOString(),
        qrTicketCode: res.qrTicketCode ? clampString(res.qrTicketCode, 160) : undefined,
        qrEmailSent: res.qrEmailSent ?? true,
        checkInStatus: res.checkInStatus || 'pending',
        updatedAtTimestamp: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncReservationBarUpdate(
  res: PublicEventReservation,
  parentEvent?: EventProposal,
  uid?: string
): Promise<void> {
  const path = `publicEventReservations/${res.id}`;
  try {
    const exists = await ensureReservationDocExists(res, parentEvent, uid);
    if (!exists) return;
    const ref = doc(db, 'publicEventReservations', res.id);
    await updateDoc(
      ref,
      stripUndefined({
        status: res.status,
        qrTicketCode: res.qrTicketCode ? clampString(res.qrTicketCode, 160) : undefined,
        qrEmailSent: res.qrEmailSent,
        checkInStatus: res.checkInStatus,
        checkedInAt: res.checkedInAt ? clampString(res.checkedInAt, 60) : undefined,
        rejectionReason: res.rejectionReason ? clampString(res.rejectionReason, 300) : undefined,
        refundStatus: res.refundStatus,
        refundAmountARS: res.refundAmountARS,
        refundId: res.refundId ? clampString(res.refundId, 128) : undefined,
        cancelledAt: res.cancelledAt ? clampString(res.cancelledAt, 60) : undefined,
        cancelledBy: res.cancelledBy,
        updatedAtTimestamp: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncReview360Create(
  review: EventReview360,
  parentEvent: EventProposal | undefined,
  uid: string
): Promise<void> {
  const path = `reviews360/${review.id}`;
  try {
    if (parentEvent) {
      await ensureEventProposalInCloud(parentEvent, uid);
    }
    await setDoc(doc(db, 'reviews360', review.id), {
      id: clampString(review.id, 128),
      eventId: clampString(review.eventId, 128),
      eventTitle: clampString(review.eventTitle, 160),
      fromRole: review.fromRole,
      fromUserId: clampString(review.fromUserId, 128),
      fromUserName: clampString(review.fromUserName, 140),
      toType: review.toType,
      toId: clampString(review.toId, 128),
      toName: clampString(review.toName, 140),
      rating: Math.max(1, Math.min(5, Number(review.rating) || 5)),
      categoryRatings: review.categoryRatings || {},
      comment: clampString(review.comment, 1000),
      visibility: 'public',
      ownerUid: uid,
      createdAt: clampString(review.createdAt, 60, new Date().toISOString()),
      createdAtTimestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncMusicianOpportunityCreate(
  opp: MusicianOpportunity,
  uid: string
): Promise<void> {
  const path = `musicianOpportunities/${opp.id}`;
  try {
    await setDoc(doc(db, 'musicianOpportunities', opp.id), sanitizeMusicianOpportunityPayload(opp, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncMusicianOpportunityUpdate(
  opp: MusicianOpportunity,
  uid: string,
  isActorBar = false
): Promise<void> {
  const path = `musicianOpportunities/${opp.id}`;
  try {
    const ref = doc(db, 'musicianOpportunities', opp.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, sanitizeMusicianOpportunityPayload(opp, uid));
      return;
    }
    if (isActorBar) {
      await updateDoc(
        ref,
        stripUndefined({
          status: opp.status,
          selectedProposalId: opp.selectedProposalId ? clampString(opp.selectedProposalId, 128) : undefined,
          confirmedEventId: opp.confirmedEventId ? clampString(opp.confirmedEventId, 128) : undefined,
          confirmedAt: opp.confirmedAt ? clampString(opp.confirmedAt, 60) : undefined,
          auditTrail: sanitizeAuditTrail(opp.auditTrail),
          updatedAt: clampString(opp.updatedAt, 60, new Date().toISOString()),
          updatedAtTimestamp: serverTimestamp(),
        })
      );
      return;
    }

    const fullPayload = sanitizeMusicianOpportunityPayload(opp, uid);
    delete fullPayload.id;
    delete fullPayload.musicianId;
    delete fullPayload.ownerUid;
    delete fullPayload.createdAt;
    delete fullPayload.createdAtTimestamp;
    delete fullPayload.musicianAvatar;
    delete fullPayload.musicianName;
    delete fullPayload.timezone;
    await updateDoc(ref, fullPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncBarOpportunityProposalCreate(
  prop: BarOpportunityProposal,
  uid: string
): Promise<void> {
  const path = `barOpportunityProposals/${prop.id}`;
  try {
    await setDoc(doc(db, 'barOpportunityProposals', prop.id), sanitizeBarOpportunityProposalPayload(prop, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncBarOpportunityProposalUpdate(
  prop: BarOpportunityProposal,
  uid: string
): Promise<void> {
  const path = `barOpportunityProposals/${prop.id}`;
  try {
    const ref = doc(db, 'barOpportunityProposals', prop.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, sanitizeBarOpportunityProposalPayload(prop, uid));
      return;
    }
    const safeTicketPrice =
      prop.publicEntryMode === 'a_la_gorra' || prop.publicEntryMode === 'gratuita'
        ? 0
        : Math.max(0, Number(prop.ticketPriceARS) || 0);
    await updateDoc(
      ref,
      stripUndefined({
        proposedDate: prop.proposedDate,
        proposedStartTime: clampString(prop.proposedStartTime, 10),
        proposedEndTime: clampString(prop.proposedEndTime, 10),
        publicEntryMode: prop.publicEntryMode,
        ticketPriceARS: safeTicketPrice,
        economicTerms: sanitizeEconomicTerms(prop.economicTerms),
        additionalConditions: clampString(prop.additionalConditions, 800),
        expiresAt: clampString(prop.expiresAt, 60),
        currentVersion: prop.currentVersion,
        status: prop.status,
        acceptedByMusicianVersion:
          prop.acceptedByMusicianVersion !== undefined ? prop.acceptedByMusicianVersion : deleteField(),
        acceptedByBarVersion:
          prop.acceptedByBarVersion !== undefined ? prop.acceptedByBarVersion : deleteField(),
        rejectedBy: prop.rejectedBy,
        rejectionReason: prop.rejectionReason ? clampString(prop.rejectionReason, 400) : undefined,
        withdrawalReason: prop.withdrawalReason ? clampString(prop.withdrawalReason, 400) : undefined,
        unavailableReason: prop.unavailableReason ? clampString(prop.unavailableReason, 400) : undefined,
        versions: sanitizeBarProposalVersions(prop.versions),
        updatedAt: clampString(prop.updatedAt, 60, new Date().toISOString()),
        updatedAtTimestamp: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface CloudSubscriptionsCallbacks {
  uid: string;
  onVenues: (venues: VenueProfile[]) => void;
  onEventProposals: (events: EventProposal[]) => void;
  onSlotBids: (bids: MusicianSlotBid[]) => void;
  onReservations: (reservations: PublicEventReservation[]) => void;
  onReviews360: (reviews: EventReview360[]) => void;
  onMusicianOpportunities?: (opportunities: MusicianOpportunity[]) => void;
  onBarOpportunityProposals?: (proposals: BarOpportunityProposal[]) => void;
  onVenueFiscalProfiles?: (profiles: VenueFiscalProfile[]) => void;
  onMusicianTrustProfiles?: (profiles: MusicianTrustProfile[]) => void;
  onError?: (error: unknown, path: string) => void;
}

export function subscribeToCloudState(callbacks: CloudSubscriptionsCallbacks): () => void {
  const unsubs: Unsubscribe[] = [];
  const handleSnapshotError = (error: unknown, path: string) => {
    if (isTransientNetworkError(error)) {
      callbacks.onError?.(error, path);
      return;
    }
    handleFirestoreError(error, OperationType.LIST, path);
  };

  // 1. Venues (visibility == 'public' — preserve registered bars/venues)
  unsubs.push(
    onSnapshot(
      query(collection(db, 'venues'), where('visibility', '==', 'public')),
      (snap) => {
        const items = snap.docs
          .filter((d) => !isPreVenueBlankSlateDoc(d.data()))
          .map((d) => {
            const data = d.data() as any;
            return {
              ...data,
              reviews: Array.isArray(data.reviews) ? data.reviews : [],
            } as VenueProfile;
          });
        callbacks.onVenues(items);
      },
      (error) => handleSnapshotError(error, 'venues')
    )
  );

  // 2. Event Proposals (visibility == 'public')
  unsubs.push(
    onSnapshot(
      query(collection(db, 'eventProposals'), where('visibility', '==', 'public')),
      (snap) => {
        const items = snap.docs
          .filter((d) => !isPreBlankSlateDoc(d.data()))
          .map((d) => d.data() as EventProposal);
        callbacks.onEventProposals(items);
      },
      (error) => handleSnapshotError(error, 'eventProposals')
    )
  );

  // 3. Slot Bids (visibility == 'public')
  unsubs.push(
    onSnapshot(
      query(collection(db, 'slotBids'), where('visibility', '==', 'public')),
      (snap) => {
        const items = snap.docs
          .filter((d) => !isPreBlankSlateDoc(d.data()))
          .map((d) => d.data() as MusicianSlotBid);
        callbacks.onSlotBids(items);
      },
      (error) => handleSnapshotError(error, 'slotBids')
    )
  );

  // 4. Reservations (scoped to user/venue slices allowed by Query Enforcer)
  const reservationMap = new Map<string, PublicEventReservation>();
  const emitReservations = () => {
    callbacks.onReservations(Array.from(reservationMap.values()));
  };
  const reservationQueries = [
    query(collection(db, 'publicEventReservations'), where('ownerUid', '==', callbacks.uid)),
    query(collection(db, 'publicEventReservations'), where('venueOwnerUid', '==', callbacks.uid)),
    query(collection(db, 'publicEventReservations'), where('venueId', 'in', ['venue-1', 'venue-2'])),
    query(collection(db, 'publicEventReservations'), where('userId', 'in', ['user-pub-1', 'user-pub-2'])),
  ];
  reservationQueries.forEach((q) => {
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          snap.docChanges().forEach((change) => {
            if (change.type === 'removed' || isPreBlankSlateDoc(change.doc.data())) {
              reservationMap.delete(change.doc.id);
            } else {
              reservationMap.set(change.doc.id, change.doc.data() as PublicEventReservation);
            }
          });
          emitReservations();
        },
        (error) => handleSnapshotError(error, 'publicEventReservations')
      )
    );
  });

  // 5. Reviews 360 (visibility == 'public')
  unsubs.push(
    onSnapshot(
      query(collection(db, 'reviews360'), where('visibility', '==', 'public')),
      (snap) => {
        const items = snap.docs
          .filter((d) => !isPreBlankSlateDoc(d.data()))
          .map((d) => d.data() as EventReview360);
        callbacks.onReviews360(items);
      },
      (error) => handleSnapshotError(error, 'reviews360')
    )
  );

  // 6. Musician Opportunities (public + user/demo private drafts)
  if (callbacks.onMusicianOpportunities) {
    const oppMap = new Map<string, MusicianOpportunity>();
    const emitOpps = () => {
      callbacks.onMusicianOpportunities?.(Array.from(oppMap.values()));
    };
    const oppQueries = [
      query(collection(db, 'musicianOpportunities'), where('cloudScope', '==', 'public')),
      query(collection(db, 'musicianOpportunities'), where('ownerUid', '==', callbacks.uid)),
      query(collection(db, 'musicianOpportunities'), where('musicianId', 'in', ['mus-1', 'mus-2'])),
    ];
    oppQueries.forEach((q) => {
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            snap.docChanges().forEach((change) => {
              if (change.type === 'removed' || isPreBlankSlateDoc(change.doc.data())) {
                oppMap.delete(change.doc.id);
              } else {
                oppMap.set(change.doc.id, change.doc.data() as MusicianOpportunity);
              }
            });
            emitOpps();
          },
          (error) => handleSnapshotError(error, 'musicianOpportunities')
        )
      );
    });
  }

  // 7. Bar Opportunity Proposals (cloudScope == 'public')
  if (callbacks.onBarOpportunityProposals) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'barOpportunityProposals'), where('cloudScope', '==', 'public')),
        (snap) => {
          const items = snap.docs
            .filter((d) => !isPreBlankSlateDoc(d.data()))
            .map((d) => d.data() as BarOpportunityProposal);
          callbacks.onBarOpportunityProposals?.(items);
        },
        (error) => handleSnapshotError(error, 'barOpportunityProposals')
      )
    );
  }

  // 8. Private Owner-Scoped Venue Fiscal Profiles & Musician Trust Profiles
  if (callbacks.onVenueFiscalProfiles) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'venueFiscalProfiles'), where('ownerUid', '==', callbacks.uid)),
        (snap) => {
          const items = snap.docs
            .filter((d) => !isPreAccountBlankSlateDoc(d.data()))
            .map((d) => d.data() as VenueFiscalProfile);
          callbacks.onVenueFiscalProfiles?.(items);
        },
        (error) => handleSnapshotError(error, 'venueFiscalProfiles')
      )
    );
  }

  if (callbacks.onMusicianTrustProfiles) {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'musicianTrustProfiles'), where('ownerUid', '==', callbacks.uid)),
        (snap) => {
          const items = snap.docs
            .filter((d) => !isPreAccountBlankSlateDoc(d.data()))
            .map((d) => d.data() as MusicianTrustProfile);
          callbacks.onMusicianTrustProfiles?.(items);
        },
        (error) => handleSnapshotError(error, 'musicianTrustProfiles')
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

async function deleteMatchingDocsFromQuery(
  q: ReturnType<typeof query>,
  shouldDelete: (data: Record<string, any>) => boolean
): Promise<boolean> {
  try {
    const snap = await getDocs(q);
    let ok = true;
    await Promise.all(
      snap.docs
        .filter((d) => shouldDelete(d.data() as Record<string, any>))
        .map((d) =>
          deleteDoc(d.ref).catch((err) => {
            if (isTransientNetworkError(err)) ok = false;
          })
        )
    );
    return ok;
  } catch (err) {
    return !isTransientNetworkError(err);
  }
}

export async function purgeLegacyCloudDocs(uid: string): Promise<boolean> {
  const results = await Promise.all([
    deleteMatchingDocsFromQuery(
      query(collection(db, 'venues'), where('visibility', '==', 'public')),
      isPreVenueBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'venueFiscalProfiles'), where('ownerUid', '==', uid)),
      isPreAccountBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'musicianTrustProfiles'), where('ownerUid', '==', uid)),
      isPreAccountBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'eventProposals'), where('visibility', '==', 'public')),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'slotBids'), where('visibility', '==', 'public')),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'reviews360'), where('visibility', '==', 'public')),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'musicianOpportunities'), where('cloudScope', '==', 'public')),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'musicianOpportunities'), where('ownerUid', '==', uid)),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'musicianOpportunities'), where('musicianId', 'in', ['mus-1', 'mus-2'])),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'barOpportunityProposals'), where('cloudScope', '==', 'public')),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'publicEventReservations'), where('ownerUid', '==', uid)),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'publicEventReservations'), where('venueOwnerUid', '==', uid)),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'publicEventReservations'), where('venueId', 'in', ['venue-1', 'venue-2'])),
      isPreBlankSlateDoc
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'publicEventReservations'), where('userId', 'in', ['user-pub-1', 'user-pub-2'])),
      isPreBlankSlateDoc
    ),
  ]);
  return results.every(Boolean);
}

export async function clearCloudWorkspace(uid: string): Promise<void> {
  const isOwnerOrLegacy = (data: Record<string, any>) =>
    data.ownerUid === uid || isPreBlankSlateDoc(data);
  await Promise.all([
    deleteMatchingDocsFromQuery(
      query(collection(db, 'venues'), where('visibility', '==', 'public')),
      isOwnerOrLegacy
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'eventProposals'), where('visibility', '==', 'public')),
      isOwnerOrLegacy
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'slotBids'), where('visibility', '==', 'public')),
      isOwnerOrLegacy
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'reviews360'), where('visibility', '==', 'public')),
      isOwnerOrLegacy
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'musicianOpportunities'), where('ownerUid', '==', uid)),
      () => true
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'barOpportunityProposals'), where('ownerUid', '==', uid)),
      () => true
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'publicEventReservations'), where('ownerUid', '==', uid)),
      () => true
    ),
    deleteMatchingDocsFromQuery(
      query(collection(db, 'publicEventReservations'), where('venueOwnerUid', '==', uid)),
      () => true
    ),
  ]);
}

export async function clearHostEventsFromCloud(uid: string): Promise<{
  deletedEvents: number;
  deletedBids: number;
  deletedReservations: number;
}> {
  const isDeletableEvent = (data: Record<string, any>) =>
    data.ownerUid === uid || isPreBlankSlateDoc(data) || data.visibility === 'public';

  const countAndDelete = async (
    q: ReturnType<typeof query>,
    predicate: (data: Record<string, any>) => boolean
  ): Promise<number> => {
    let deleted = 0;
    try {
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        const data = d.data() as Record<string, any>;
        if (!predicate(data)) continue;
        try {
          await deleteDoc(d.ref);
          deleted += 1;
        } catch {
          // ignore permission-denied docs owned by someone else
        }
      }
    } catch {
      // ignore query errors
    }
    return deleted;
  };

  const [deletedEvents, deletedBids, resByOwner, resByVenueOwner] = await Promise.all([
    countAndDelete(
      query(collection(db, 'eventProposals'), where('visibility', '==', 'public')),
      isDeletableEvent
    ),
    countAndDelete(
      query(collection(db, 'slotBids'), where('visibility', '==', 'public')),
      isDeletableEvent
    ),
    countAndDelete(
      query(collection(db, 'publicEventReservations'), where('ownerUid', '==', uid)),
      () => true
    ),
    countAndDelete(
      query(collection(db, 'publicEventReservations'), where('venueOwnerUid', '==', uid)),
      () => true
    ),
  ]);

  return {
    deletedEvents,
    deletedBids,
    deletedReservations: resByOwner + resByVenueOwner,
  };
}

export function mergeByIdWithCloudPriority<T extends { id: string; createdAt?: string }>(
  localItems: T[],
  cloudItems: T[]
): T[] {
  if (cloudItems.length === 0) return localItems;
  const byId = new Map<string, T>();
  localItems.forEach((item) => byId.set(item.id, item));
  cloudItems.forEach((item) => {
    const existing = byId.get(item.id);
    if (existing) {
      byId.set(item.id, { ...existing, ...item });
    } else {
      byId.set(item.id, item);
    }
  });
  return Array.from(byId.values()).sort((a, b) => {
    const da = a.createdAt || '';
    const dbStr = b.createdAt || '';
    if (da && dbStr && da !== dbStr) {
      return dbStr.localeCompare(da);
    }
    return b.id.localeCompare(a.id);
  });
}

export async function pushLocalCustomItemsToCloud(params: {
  uid: string;
  venues: VenueProfile[];
  eventProposals: EventProposal[];
  slotBids: MusicianSlotBid[];
  reviews360: EventReview360[];
  publicEventReservations?: PublicEventReservation[];
  musicianOpportunities?: MusicianOpportunity[];
  barOpportunityProposals?: BarOpportunityProposal[];
}): Promise<void> {
  const {
    uid,
    venues,
    eventProposals,
    slotBids,
    reviews360,
    publicEventReservations = [],
    musicianOpportunities = [],
    barOpportunityProposals = [],
  } = params;

  for (const venue of venues) {
    await syncVenueCreate(venue, uid);
  }

  for (const ev of eventProposals) {
    await ensureEventProposalInCloud(ev, uid);
  }

  for (const res of publicEventReservations) {
    const ref = doc(db, 'publicEventReservations', res.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const parentEvent = eventProposals.find((e) => e.id === res.eventId);
      await syncReservationCreate(res, parentEvent, uid);
      if (res.status === 'confirmada' && res.paymentMethod === 'mercadopago' && res.mpPaymentId) {
        await syncReservationMercadoPagoConfirm(res, parentEvent, uid);
      } else if (res.status === 'comprobante_subido') {
        await syncReservationSpectatorUpdate(res, parentEvent, uid);
      } else if (res.status === 'confirmada' && res.totalARS > 0) {
        await syncReservationBarUpdate(res, parentEvent, uid);
      }
    }
  }

  for (const bid of slotBids) {
    const ref = doc(db, 'slotBids', bid.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const parentEvent = eventProposals.find((e) => e.id === bid.eventId);
      await syncSlotBidCreate(bid, parentEvent, uid);
    }
  }

  for (const rev of reviews360) {
    const ref = doc(db, 'reviews360', rev.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const parentEvent = eventProposals.find((e) => e.id === rev.eventId);
      await syncReview360Create(rev, parentEvent, uid);
    }
  }

  for (const opp of musicianOpportunities) {
    const ref = doc(db, 'musicianOpportunities', opp.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await syncMusicianOpportunityCreate(opp, uid);
    }
  }

  for (const prop of barOpportunityProposals) {
    const ref = doc(db, 'barOpportunityProposals', prop.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await syncBarOpportunityProposalCreate(prop, uid);
    }
  }
}
