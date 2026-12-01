import type {
  CachetMode,
  EventProposal,
  EventReview360,
  LiveShowConfirmed,
  MusicianSlotBid,
  PublicEventReservation,
  SpectatorReservation,
  UserRole,
  VenueOpenCall,
  VenueProfile,
} from '../types/index.ts';
import {
  getEventEndTimestampMs,
  getPendingReviewsForRole,
  type PendingReviewItem,
} from './reviewEligibility.ts';
import { getEffectiveEventStatus, isEventArchived } from './slotBidding.ts';

export type EventDisplayState =
  | 'a_calificar'
  | 'propuesta'
  | 'para_publicar'
  | 'publicada'
  | 'agotada'
  | 'cancelada'
  | 'archivado';

export const EVENT_DISPLAY_STATE_ORDER: EventDisplayState[] = [
  'a_calificar',
  'propuesta',
  'para_publicar',
  'publicada',
  'agotada',
  'cancelada',
  'archivado',
];

export const EVENT_DISPLAY_STATE_LABELS: Record<EventDisplayState, string> = {
  a_calificar: 'A calificar',
  propuesta: 'Propuestas',
  para_publicar: 'Para Publicar',
  publicada: 'Publicadas en Cartelera',
  agotada: 'Agotadas',
  cancelada: 'Canceladas',
  archivado: 'Archivados',
};

export type BarBidHierarchyBucket =
  | 'pendientes'
  | 'esperando_musico'
  | 'acordadas'
  | 'rechazadas'
  | 'archivadas';

export const BAR_BID_BUCKET_ORDER: BarBidHierarchyBucket[] = [
  'pendientes',
  'esperando_musico',
  'acordadas',
  'rechazadas',
  'archivadas',
];

export const BAR_BID_BUCKET_LABELS: Record<BarBidHierarchyBucket, string> = {
  pendientes: 'Pendientes de tu revisión',
  esperando_musico: 'Contraoferta enviada (Esperando al músico)',
  acordadas: 'Acordadas / Confirmadas',
  rechazadas: 'Cerradas / Rechazadas',
  archivadas: 'Archivadas / Evento cancelado',
};

export type MusicianBidHierarchyBucket =
  | 'contraoferta'
  | 'pendientes'
  | 'acordadas'
  | 'cerradas_archivadas';

export const MUSICIAN_BID_BUCKET_ORDER: MusicianBidHierarchyBucket[] = [
  'contraoferta',
  'pendientes',
  'acordadas',
  'cerradas_archivadas',
];

export const MUSICIAN_BID_BUCKET_LABELS: Record<MusicianBidHierarchyBucket, string> = {
  contraoferta: 'Contraoferta del Bar (Tu turno)',
  pendientes: 'Pendientes de respuesta del Bar',
  acordadas: 'Acordadas / Horario Confirmado',
  cerradas_archivadas: 'Cerradas / Retractadas / Archivadas',
};

export type LegacyAppWithCallMeta = VenueOpenCall['applications'][number] & {
  callId?: string;
  callVenueId?: string;
  callVenue: string;
  callDate: string;
  callNeighborhood: string;
  callShowTime?: string;
  callStatus?: VenueOpenCall['status'];
};

export function isLegacyCallArchived(
  app: Pick<LegacyAppWithCallMeta, 'callDate' | 'callShowTime' | 'callStatus'>,
  nowMs: number = Date.now()
): boolean {
  if (!app.callDate) return false;
  const endMs = getEventEndTimestampMs(
    app.callDate,
    app.callShowTime || '21:30',
    undefined
  );
  return Number.isFinite(endMs) && nowMs >= endMs;
}

export function classifyLegacyApplicationBucket(
  app: Pick<LegacyAppWithCallMeta, 'status' | 'callDate' | 'callShowTime' | 'callStatus'>,
  nowMs: number = Date.now()
): MusicianBidHierarchyBucket {
  if (isLegacyCallArchived(app, nowMs)) {
    return 'cerradas_archivadas';
  }
  if (app.status === 'aceptada') {
    return 'acordadas';
  }
  if (app.status === 'rechazada' || app.callStatus === 'cerrada_confirmada') {
    return 'cerradas_archivadas';
  }
  return 'pendientes';
}

export type ReservationStatusBucket =
  | 'confirmada'
  | 'comprobante_subido'
  | 'pendiente_pago'
  | 'rechazada'
  | 'expirada'
  | 'cancelada';

export const RESERVATION_BUCKET_ORDER: ReservationStatusBucket[] = [
  'confirmada',
  'comprobante_subido',
  'pendiente_pago',
  'rechazada',
  'expirada',
  'cancelada',
];

export const RESERVATION_BUCKET_LABELS: Record<ReservationStatusBucket, string> = {
  confirmada: 'Confirmadas (Pase QR listo)',
  comprobante_subido: 'Comprobante en Revisión',
  pendiente_pago: 'Pendientes de Pago (8 min)',
  rechazada: 'Comprobante Rechazado',
  expirada: 'Vencidas / Cupo Liberado',
  cancelada: 'Canceladas',
};

/**
 * Calcula el cachet efectivo total pactado del evento considerando slots confirmados
 * (incluyendo eventos con entrada gratis $ 0 y caché fijo o "a la gorra").
 */
export function getEventAgreedCachetTotal(event: EventProposal): {
  totalFixedARS: number;
  hasFixed: boolean;
  hasGorra: boolean;
  modeLabel: 'fijo' | 'a_la_gorra' | 'mixto';
} {
  const confirmedSlots = event.slots.filter(
    (s) => s.status === 'confirmado' || Boolean(s.assignedMusicianId)
  );
  if (confirmedSlots.length === 0) {
    const isGorra = event.cachetType === 'a_la_gorra';
    return {
      totalFixedARS: isGorra ? 0 : Math.max(0, event.baseCachetARS || 0),
      hasFixed: !isGorra && (event.baseCachetARS || 0) > 0,
      hasGorra: isGorra,
      modeLabel: isGorra ? 'a_la_gorra' : 'fijo',
    };
  }

  let totalFixedARS = 0;
  let hasFixed = false;
  let hasGorra = false;
  for (const s of confirmedSlots) {
    const slotMode: CachetMode =
      s.agreedCachetType === 'a_la_gorra'
        ? 'a_la_gorra'
        : s.agreedCachetType === 'fijo'
        ? 'fijo'
        : event.cachetType === 'a_la_gorra' && s.agreedCachetARS === undefined
        ? 'a_la_gorra'
        : 'fijo';
    if (slotMode === 'a_la_gorra') {
      hasGorra = true;
    } else {
      hasFixed = true;
      totalFixedARS += Math.max(0, s.agreedCachetARS ?? event.baseCachetARS ?? 0);
    }
  }

  const modeLabel =
    hasFixed && hasGorra ? 'mixto' : hasGorra ? 'a_la_gorra' : 'fijo';

  return {
    totalFixedARS,
    hasFixed,
    hasGorra,
    modeLabel,
  };
}

export function computeEventBorderaux(
  event: EventProposal,
  publicEventReservations: PublicEventReservation[]
): {
  attendees: number;
  ticketPriceARS: number;
  grossRevenueARS: number;
  agreedCachetARS: number;
  cachetMode: 'fijo' | 'a_la_gorra' | 'mixto';
  netMarginARS: number;
} {
  const confirmed = publicEventReservations.filter(
    (r) => r.eventId === event.id && r.status === 'confirmada'
  );
  const attendees = confirmed.reduce((sum, r) => sum + r.partySize, 0);
  const ticketPriceARS = event.ticketPriceARS ?? 8000;
  const grossRevenueARS = attendees * ticketPriceARS;
  const cachetInfo = getEventAgreedCachetTotal(event);
  return {
    attendees,
    ticketPriceARS,
    grossRevenueARS,
    agreedCachetARS: cachetInfo.totalFixedARS,
    cachetMode: cachetInfo.modeLabel,
    netMarginARS: grossRevenueARS - cachetInfo.totalFixedARS,
  };
}

export function getPendingReviewMapForActor(params: {
  role: UserRole;
  activeVenueId?: string;
  activeMusicianId?: string;
  activePublicUserId?: string;
  eventProposals: EventProposal[];
  liveShows: LiveShowConfirmed[];
  publicEventReservations: PublicEventReservation[];
  reviews360: EventReview360[];
  spectatorReservations?: SpectatorReservation[];
  nowMs?: number;
}): {
  byEventId: Map<string, PendingReviewItem>;
  items: PendingReviewItem[];
} {
  const summary = getPendingReviewsForRole(params);
  const byEventId = new Map<string, PendingReviewItem>();
  for (const item of summary.allEndedPending) {
    if (!byEventId.has(item.eventId)) {
      byEventId.set(item.eventId, item);
    }
  }
  return { byEventId, items: summary.allEndedPending };
}

export function getEventDisplayStateForActor(
  event: EventProposal,
  pendingReviewByEventId: Map<string, PendingReviewItem>,
  nowMs: number = Date.now()
): EventDisplayState {
  if (pendingReviewByEventId.has(event.id)) {
    return 'a_calificar';
  }
  return getEffectiveEventStatus(event, nowMs);
}

export interface GroupedEventsByState {
  state: EventDisplayState;
  label: string;
  events: EventProposal[];
}

export function groupEventsByDisplayState(params: {
  events: EventProposal[];
  pendingReviewByEventId: Map<string, PendingReviewItem>;
  nowMs?: number;
}): GroupedEventsByState[] {
  const { events, pendingReviewByEventId, nowMs = Date.now() } = params;
  const buckets = new Map<EventDisplayState, EventProposal[]>();
  for (const st of EVENT_DISPLAY_STATE_ORDER) {
    buckets.set(st, []);
  }
  for (const ev of events) {
    const state = getEventDisplayStateForActor(ev, pendingReviewByEventId, nowMs);
    buckets.get(state)!.push(ev);
  }
  return EVENT_DISPLAY_STATE_ORDER
    .map((state) => ({
      state,
      label: EVENT_DISPLAY_STATE_LABELS[state],
      events: buckets.get(state) || [],
    }))
    .filter((g) => g.events.length > 0);
}

export function classifyBarBidHierarchyBucket(params: {
  bid: MusicianSlotBid;
  event?: EventProposal;
  allEventBids: MusicianSlotBid[];
  nowMs?: number;
}): BarBidHierarchyBucket {
  const { bid, event, allEventBids, nowMs = Date.now() } = params;
  if (event && (isEventArchived(event, nowMs) || event.status === 'cancelada')) {
    return 'archivadas';
  }
  if (!bid.retracted && bid.status === 'aceptada') {
    return 'acordadas';
  }
  const hasAcceptedOther = allEventBids.some(
    (other) =>
      other.id !== bid.id &&
      other.eventId === bid.eventId &&
      other.slotId === bid.slotId &&
      !other.retracted &&
      other.status === 'aceptada'
  );
  const slot = event?.slots.find((s) => s.id === bid.slotId);
  const isEvPublished = event?.status === 'publicada' || event?.status === 'agotada';
  if (
    bid.retracted ||
    bid.status === 'rechazada' ||
    hasAcceptedOther ||
    slot?.status === 'confirmado' ||
    isEvPublished
  ) {
    return 'rechazadas';
  }
  if (bid.status === 'contraoferta_bar') {
    return 'esperando_musico';
  }
  return 'pendientes';
}

export interface BarEventBidStatusGroup {
  bucket: BarBidHierarchyBucket;
  label: string;
  bids: MusicianSlotBid[];
}

export interface BarEventInteractionHierarchy {
  eventId: string;
  event?: EventProposal;
  eventDisplayState: EventDisplayState;
  pendingReviewItem?: PendingReviewItem;
  totalBids: number;
  statusGroups: BarEventBidStatusGroup[];
}

export function groupBarBidsByEventAndStatus(params: {
  bids: MusicianSlotBid[];
  allBarBids: MusicianSlotBid[];
  eventProposals: EventProposal[];
  pendingReviewByEventId: Map<string, PendingReviewItem>;
  nowMs?: number;
}): BarEventInteractionHierarchy[] {
  const {
    bids,
    allBarBids,
    eventProposals,
    pendingReviewByEventId,
    nowMs = Date.now(),
  } = params;

  const byEvent = new Map<string, MusicianSlotBid[]>();
  for (const bid of bids) {
    const arr = byEvent.get(bid.eventId) || [];
    arr.push(bid);
    byEvent.set(bid.eventId, arr);
  }

  const result: BarEventInteractionHierarchy[] = [];
  for (const [eventId, evBids] of byEvent.entries()) {
    const event = eventProposals.find((e) => e.id === eventId);
    const allEvBids = allBarBids.filter((b) => b.eventId === eventId);
    const bucketMap = new Map<BarBidHierarchyBucket, MusicianSlotBid[]>();
    for (const b of BAR_BID_BUCKET_ORDER) bucketMap.set(b, []);

    for (const bid of evBids) {
      const bucket = classifyBarBidHierarchyBucket({
        bid,
        event,
        allEventBids: allEvBids,
        nowMs,
      });
      bucketMap.get(bucket)!.push(bid);
    }

    const statusGroups = BAR_BID_BUCKET_ORDER
      .map((bucket) => ({
        bucket,
        label: BAR_BID_BUCKET_LABELS[bucket],
        bids: bucketMap.get(bucket) || [],
      }))
      .filter((g) => g.bids.length > 0);

    const pendingReviewItem = pendingReviewByEventId.get(eventId);
    const eventDisplayState: EventDisplayState = pendingReviewItem
      ? 'a_calificar'
      : event
      ? getEffectiveEventStatus(event, nowMs)
      : 'propuesta';

    result.push({
      eventId,
      event,
      eventDisplayState,
      pendingReviewItem,
      totalBids: evBids.length,
      statusGroups,
    });
  }

  result.sort((a, b) => {
    const orderA = EVENT_DISPLAY_STATE_ORDER.indexOf(a.eventDisplayState);
    const orderB = EVENT_DISPLAY_STATE_ORDER.indexOf(b.eventDisplayState);
    if (orderA !== orderB) return orderA - orderB;
    return (b.event?.date || '').localeCompare(a.event?.date || '');
  });

  return result;
}

export function classifyMusicianBidHierarchyBucket(params: {
  bid: MusicianSlotBid;
  event?: EventProposal;
  nowMs?: number;
}): MusicianBidHierarchyBucket {
  const { bid, event, nowMs = Date.now() } = params;
  const isArchOrCancelled = Boolean(
    event && (isEventArchived(event, nowMs) || event.status === 'cancelada')
  );
  if (isArchOrCancelled) return 'cerradas_archivadas';
  if (!bid.retracted && bid.status === 'aceptada') return 'acordadas';
  const isEvPublished = event?.status === 'publicada' || event?.status === 'agotada';
  if (bid.retracted || bid.status === 'rechazada' || isEvPublished) {
    return 'cerradas_archivadas';
  }
  if (bid.status === 'contraoferta_bar') return 'contraoferta';
  return 'pendientes';
}

export interface MusicianBidStatusGroup {
  bucket: MusicianBidHierarchyBucket;
  label: string;
  bids: MusicianSlotBid[];
}

export interface MusicianEventHierarchyItem {
  eventId: string;
  event?: EventProposal;
  venueId: string;
  venueName: string;
  venueNeighborhood: string;
  eventDisplayState: EventDisplayState;
  pendingReviewItem?: PendingReviewItem;
  statusGroups: MusicianBidStatusGroup[];
  legacyApplications: LegacyAppWithCallMeta[];
  totalInteractions: number;
  confirmedSlotsCountForMusician: number;
}

export interface MusicianVenueInteractionGroup {
  venueId: string;
  venueName: string;
  venueNeighborhood: string;
  totalInteractions: number;
  eventsCount: number;
  pendingReviewCount: number;
  eventsByState: Array<{
    state: EventDisplayState;
    label: string;
    events: MusicianEventHierarchyItem[];
  }>;
}

function resolveVenueMetadata(params: {
  venueId?: string;
  fallbackName?: string;
  fallbackNeighborhood?: string;
  venues: VenueProfile[];
}): { venueId: string; venueName: string; venueNeighborhood: string } {
  const { venueId, fallbackName, fallbackNeighborhood, venues } = params;
  const matched =
    (venueId ? venues.find((v) => v.id === venueId) : undefined) ||
    (fallbackName
      ? venues.find((v) => v.name.toLowerCase() === fallbackName.toLowerCase())
      : undefined);

  const resolvedId = matched?.id || venueId || `venue-${(fallbackName || 'local').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return {
    venueId: resolvedId,
    venueName: matched?.name || fallbackName || 'Local / Bar',
    venueNeighborhood: matched?.neighborhood || fallbackNeighborhood || 'Buenos Aires',
  };
}

/**
 * Agrupa TODAS las interacciones del músico con los bares:
 * Local (Bar) -> Estado del Evento (incl. A calificar) -> Evento -> Interacciones por estado.
 * Incluye: postulaciones (`slotBids`), eventos con horario asignado directo, y convocatorias heredadas (`openCalls`).
 */
export function groupMusicianInteractionsByVenueEventAndStatus(params: {
  musicianId?: string;
  slotBids: MusicianSlotBid[];
  legacyApplications: LegacyAppWithCallMeta[];
  eventProposals: EventProposal[];
  venues: VenueProfile[];
  pendingReviewByEventId: Map<string, PendingReviewItem>;
  statusFilter?:
    | 'todas'
    | 'pendientes'
    | 'contraoferta'
    | 'acordadas'
    | 'cerradas_archivadas'
    | 'a_calificar';
  venueFilter?: string;
  nowMs?: number;
}): MusicianVenueInteractionGroup[] {
  const {
    musicianId,
    slotBids,
    legacyApplications,
    eventProposals,
    venues,
    pendingReviewByEventId,
    statusFilter = 'todas',
    venueFilter = 'todos',
    nowMs = Date.now(),
  } = params;

  type MutableEventEntry = {
    eventId: string;
    event?: EventProposal;
    venueId: string;
    venueName: string;
    venueNeighborhood: string;
    bids: MusicianSlotBid[];
    legacyApps: LegacyAppWithCallMeta[];
    confirmedSlotsCountForMusician: number;
  };

  const eventMap = new Map<string, MutableEventEntry>();

  const ensureEventEntry = (
    eventId: string,
    event: EventProposal | undefined,
    fallbackVenueId?: string,
    fallbackVenueName?: string,
    fallbackNeighborhood?: string
  ): MutableEventEntry => {
    const existing = eventMap.get(eventId);
    if (existing) return existing;
    const meta = resolveVenueMetadata({
      venueId: event?.venueId || fallbackVenueId,
      fallbackName: event?.venueName || fallbackVenueName,
      fallbackNeighborhood: event?.venueNeighborhood || fallbackNeighborhood,
      venues,
    });
    const confirmedSlotsCountForMusician = event && musicianId
      ? event.slots.filter((s) => s.assignedMusicianId === musicianId).length
      : 0;
    const created: MutableEventEntry = {
      eventId,
      event,
      venueId: meta.venueId,
      venueName: meta.venueName,
      venueNeighborhood: meta.venueNeighborhood,
      bids: [],
      legacyApps: [],
      confirmedSlotsCountForMusician,
    };
    eventMap.set(eventId, created);
    return created;
  };

  for (const bid of slotBids) {
    const ev = eventProposals.find((e) => e.id === bid.eventId);
    const entry = ensureEventEntry(bid.eventId, ev);
    entry.bids.push(bid);
  }

  // Also include events where this musician is assigned to a slot or has a pending review,
  // even if no MusicianSlotBid object was present (e.g., seeded/legacy confirmed shows).
  if (musicianId) {
    for (const ev of eventProposals) {
      const assignedToMe = ev.slots.some((s) => s.assignedMusicianId === musicianId);
      const pendingForMe = pendingReviewByEventId.has(ev.id);
      if (assignedToMe || pendingForMe) {
        ensureEventEntry(ev.id, ev);
      }
    }
  }

  for (const app of legacyApplications) {
    const syntheticId = app.callId || `legacy-call-${app.id}`;
    const entry = ensureEventEntry(
      syntheticId,
      undefined,
      app.callVenueId,
      app.callVenue,
      app.callNeighborhood
    );
    entry.legacyApps.push(app);
  }

  const venueMap = new Map<string, {
    venueId: string;
    venueName: string;
    venueNeighborhood: string;
    events: MusicianEventHierarchyItem[];
  }>();

  for (const entry of eventMap.values()) {
    if (venueFilter !== 'todos' && entry.venueId !== venueFilter) {
      continue;
    }

    const pendingReviewItem = pendingReviewByEventId.get(entry.eventId);
    const hasActiveLegacy = entry.legacyApps.some((a) => !isLegacyCallArchived(a, nowMs));
    const hasAcceptedActiveLegacy = entry.legacyApps.some(
      (a) => a.status === 'aceptada' && !isLegacyCallArchived(a, nowMs)
    );
    const eventDisplayState: EventDisplayState = pendingReviewItem
      ? 'a_calificar'
      : entry.event
      ? getEffectiveEventStatus(entry.event, nowMs)
      : entry.legacyApps.length > 0 && !hasActiveLegacy
      ? 'archivado'
      : hasAcceptedActiveLegacy
      ? 'publicada'
      : 'propuesta';

    if (statusFilter === 'a_calificar' && !pendingReviewItem) {
      continue;
    }

    const filteredBids =
      statusFilter === 'todas' || statusFilter === 'a_calificar'
        ? entry.bids
        : entry.bids.filter(
            (b) =>
              classifyMusicianBidHierarchyBucket({
                bid: b,
                event: entry.event,
                nowMs,
              }) === statusFilter
          );

    const filteredLegacy =
      statusFilter === 'todas'
        ? entry.legacyApps
        : statusFilter === 'a_calificar'
        ? []
        : entry.legacyApps.filter(
            (a) => classifyLegacyApplicationBucket(a, nowMs) === statusFilter
          );

    const includeBecauseAssignedOrReview =
      (statusFilter === 'a_calificar' && Boolean(pendingReviewItem)) ||
      (statusFilter === 'acordadas' &&
        entry.confirmedSlotsCountForMusician > 0 &&
        entry.event !== undefined &&
        !isEventArchived(entry.event, nowMs) &&
        entry.event.status !== 'cancelada') ||
      (statusFilter === 'todas' &&
        (entry.confirmedSlotsCountForMusician > 0 || Boolean(pendingReviewItem)));

    if (
      filteredBids.length === 0 &&
      filteredLegacy.length === 0 &&
      !includeBecauseAssignedOrReview
    ) {
      continue;
    }

    const bucketMap = new Map<MusicianBidHierarchyBucket, MusicianSlotBid[]>();
    for (const b of MUSICIAN_BID_BUCKET_ORDER) bucketMap.set(b, []);
    for (const bid of filteredBids) {
      const b = classifyMusicianBidHierarchyBucket({
        bid,
        event: entry.event,
        nowMs,
      });
      bucketMap.get(b)!.push(bid);
    }

    const statusGroups = MUSICIAN_BID_BUCKET_ORDER
      .map((bucket) => ({
        bucket,
        label: MUSICIAN_BID_BUCKET_LABELS[bucket],
        bids: bucketMap.get(bucket) || [],
      }))
      .filter((g) => g.bids.length > 0);

    const totalInteractions =
      filteredBids.length +
      filteredLegacy.length +
      (filteredBids.length === 0 && entry.confirmedSlotsCountForMusician > 0
        ? entry.confirmedSlotsCountForMusician
        : 0);

    const item: MusicianEventHierarchyItem = {
      eventId: entry.eventId,
      event: entry.event,
      venueId: entry.venueId,
      venueName: entry.venueName,
      venueNeighborhood: entry.venueNeighborhood,
      eventDisplayState,
      pendingReviewItem,
      statusGroups,
      legacyApplications: filteredLegacy,
      totalInteractions,
      confirmedSlotsCountForMusician: entry.confirmedSlotsCountForMusician,
    };

    const existingVenue = venueMap.get(entry.venueId) || {
      venueId: entry.venueId,
      venueName: entry.venueName,
      venueNeighborhood: entry.venueNeighborhood,
      events: [],
    };
    existingVenue.events.push(item);
    venueMap.set(entry.venueId, existingVenue);
  }

  const groups: MusicianVenueInteractionGroup[] = [];
  for (const v of venueMap.values()) {
    const stateBuckets = new Map<EventDisplayState, MusicianEventHierarchyItem[]>();
    for (const st of EVENT_DISPLAY_STATE_ORDER) stateBuckets.set(st, []);
    for (const evItem of v.events) {
      stateBuckets.get(evItem.eventDisplayState)!.push(evItem);
    }
    const eventsByState = EVENT_DISPLAY_STATE_ORDER
      .map((state) => ({
        state,
        label: EVENT_DISPLAY_STATE_LABELS[state],
        events: (stateBuckets.get(state) || []).sort((a, b) =>
          (b.event?.date || '').localeCompare(a.event?.date || '')
        ),
      }))
      .filter((g) => g.events.length > 0);

    groups.push({
      venueId: v.venueId,
      venueName: v.venueName,
      venueNeighborhood: v.venueNeighborhood,
      totalInteractions: v.events.reduce((s, e) => s + e.totalInteractions, 0),
      eventsCount: v.events.length,
      pendingReviewCount: v.events.filter((e) => Boolean(e.pendingReviewItem)).length,
      eventsByState,
    });
  }

  groups.sort((a, b) => a.venueName.localeCompare(b.venueName));
  return groups;
}

/**
 * Cartelera estricta para Público General:
 * ÚNICAMENTE eventos publicados en cartelera por el bar ('publicada' o 'agotada') que no hayan finalizado ni estén cancelados.
 */
export function getSpectatorCarteleraEvents(
  eventProposals: EventProposal[],
  nowMs: number = Date.now()
): EventProposal[] {
  return eventProposals.filter(
    (ev) =>
      (ev.status === 'publicada' || ev.status === 'agotada') &&
      !isEventArchived(ev, nowMs)
  );
}

/**
 * Historial de eventos visibles para el Público al inspeccionar un bar:
 * Nunca filtra eventos internos ('propuesta' o 'para_publicar') que el bar aún no publicó en cartelera.
 */
export function getSpectatorVenueHistoryEvents(
  eventProposals: EventProposal[],
  venueId: string
): EventProposal[] {
  return eventProposals
    .filter(
      (e) =>
        e.venueId === venueId &&
        (e.status === 'publicada' ||
          e.status === 'agotada' ||
          e.status === 'archivado')
    )
    .slice(0, 10);
}

export function classifyPublicReservationBucket(
  res: PublicEventReservation,
  nowMs: number = Date.now()
): ReservationStatusBucket {
  if (res.status === 'confirmada') return 'confirmada';
  if (res.status === 'comprobante_subido') return 'comprobante_subido';
  if (res.status === 'pendiente_pago') {
    return nowMs >= res.expiresAt ? 'expirada' : 'pendiente_pago';
  }
  if (res.status === 'expirada') return 'expirada';
  if (
    res.status === 'cancelada' &&
    res.rejectionReason &&
    !res.rejectionReason.toLowerCase().includes('evento cancelado')
  ) {
    return 'rechazada';
  }
  return 'cancelada';
}

export interface SpectatorEventReservationGroup {
  eventKey: string;
  eventId?: string;
  event?: EventProposal;
  eventTitle: string;
  venueId?: string;
  venueName: string;
  venueAddress: string;
  venueNeighborhood: string;
  eventDate: string;
  eventStartTime: string;
  eventEndTime: string;
  eventDisplayState: EventDisplayState;
  pendingReviewItem?: PendingReviewItem;
  totalReservations: number;
  statusGroups: Array<{
    bucket: ReservationStatusBucket;
    label: string;
    publicReservations: PublicEventReservation[];
    legacyReservations: SpectatorReservation[];
  }>;
}

export function groupSpectatorReservationsByEventAndStatus(params: {
  publicEventReservations: PublicEventReservation[];
  legacyReservations: SpectatorReservation[];
  eventProposals: EventProposal[];
  pendingReviewByEventId: Map<string, PendingReviewItem>;
  nowMs?: number;
}): SpectatorEventReservationGroup[] {
  const {
    publicEventReservations,
    legacyReservations,
    eventProposals,
    pendingReviewByEventId,
    nowMs = Date.now(),
  } = params;

  type MutableResEvent = {
    eventKey: string;
    eventId?: string;
    event?: EventProposal;
    eventTitle: string;
    venueId?: string;
    venueName: string;
    venueAddress: string;
    venueNeighborhood: string;
    eventDate: string;
    eventStartTime: string;
    eventEndTime: string;
    publicReservations: PublicEventReservation[];
    legacyReservations: SpectatorReservation[];
  };

  const map = new Map<string, MutableResEvent>();

  for (const res of publicEventReservations) {
    const key = `ev:${res.eventId}`;
    const existing = map.get(key);
    if (existing) {
      existing.publicReservations.push(res);
    } else {
      const ev = eventProposals.find((e) => e.id === res.eventId);
      map.set(key, {
        eventKey: key,
        eventId: res.eventId,
        event: ev,
        eventTitle: ev?.title || res.eventTitle,
        venueId: ev?.venueId || res.venueId,
        venueName: ev?.venueName || res.venueName,
        venueAddress: ev?.venueAddress || res.venueAddress,
        venueNeighborhood: ev?.venueNeighborhood || res.venueNeighborhood,
        eventDate: ev?.date || res.eventDate,
        eventStartTime: ev?.startTime || res.eventStartTime,
        eventEndTime: ev?.endTime || res.eventEndTime,
        publicReservations: [res],
        legacyReservations: [],
      });
    }
  }

  for (const leg of legacyReservations) {
    const key = `show:${leg.showId}`;
    const existing = map.get(key);
    if (existing) {
      existing.legacyReservations.push(leg);
    } else {
      map.set(key, {
        eventKey: key,
        eventId: leg.showId,
        eventTitle: leg.showTitle || leg.musicianName,
        venueName: leg.venueName,
        venueAddress: leg.venueAddress,
        venueNeighborhood: leg.venueNeighborhood,
        eventDate: leg.showDate,
        eventStartTime: leg.showTime,
        eventEndTime: '',
        publicReservations: [],
        legacyReservations: [leg],
      });
    }
  }

  const groups: SpectatorEventReservationGroup[] = [];
  for (const entry of map.values()) {
    const bucketPublic = new Map<ReservationStatusBucket, PublicEventReservation[]>();
    const bucketLegacy = new Map<ReservationStatusBucket, SpectatorReservation[]>();
    for (const b of RESERVATION_BUCKET_ORDER) {
      bucketPublic.set(b, []);
      bucketLegacy.set(b, []);
    }

    for (const r of entry.publicReservations) {
      const b = classifyPublicReservationBucket(r, nowMs);
      bucketPublic.get(b)!.push(r);
    }
    for (const l of entry.legacyReservations) {
      const b: ReservationStatusBucket =
        l.paymentStatus === 'pagado_mp' ? 'confirmada' : 'pendiente_pago';
      bucketLegacy.get(b)!.push(l);
    }

    const statusGroups = RESERVATION_BUCKET_ORDER
      .map((bucket) => ({
        bucket,
        label: RESERVATION_BUCKET_LABELS[bucket],
        publicReservations: bucketPublic.get(bucket) || [],
        legacyReservations: bucketLegacy.get(bucket) || [],
      }))
      .filter(
        (g) => g.publicReservations.length > 0 || g.legacyReservations.length > 0
      );

    const pendingReviewItem = entry.eventId
      ? pendingReviewByEventId.get(entry.eventId)
      : undefined;

    const eventDisplayState: EventDisplayState = pendingReviewItem
      ? 'a_calificar'
      : entry.event
      ? getEffectiveEventStatus(entry.event, nowMs)
      : 'publicada';

    groups.push({
      eventKey: entry.eventKey,
      eventId: entry.eventId,
      event: entry.event,
      eventTitle: entry.eventTitle,
      venueId: entry.venueId,
      venueName: entry.venueName,
      venueAddress: entry.venueAddress,
      venueNeighborhood: entry.venueNeighborhood,
      eventDate: entry.eventDate,
      eventStartTime: entry.eventStartTime,
      eventEndTime: entry.eventEndTime,
      eventDisplayState,
      pendingReviewItem,
      totalReservations:
        entry.publicReservations.length + entry.legacyReservations.length,
      statusGroups,
    });
  }

  groups.sort((a, b) => {
    const aNeedsReview = a.eventDisplayState === 'a_calificar' ? 0 : 1;
    const bNeedsReview = b.eventDisplayState === 'a_calificar' ? 0 : 1;
    if (aNeedsReview !== bNeedsReview) return aNeedsReview - bNeedsReview;
    return b.eventDate.localeCompare(a.eventDate);
  });

  return groups;
}

export interface DropdownOption {
  value: string;
  label: string;
  count: number;
  testId?: string;
}

export type MusicianOpenCallStatusFilter =
  | 'abiertas'
  | 'cerradas'
  | 'a_calificar';

export function buildOpenCallsMusicianCascade(params: {
  eventProposals: EventProposal[];
  venues: VenueProfile[];
  pendingReviewByEventId: Map<string, PendingReviewItem>;
  classifyProposal: (p: EventProposal) => 'abiertas' | 'cerradas' | null;
  selectedVenueId: string;
  selectedStatus: MusicianOpenCallStatusFilter;
  selectedEventId: string;
}): {
  venueOptions: DropdownOption[];
  statusOptions: DropdownOption[];
  eventOptions: DropdownOption[];
  effectiveStatus: MusicianOpenCallStatusFilter;
  effectiveEventId: string;
  filteredProposals: EventProposal[];
} {
  const {
    eventProposals,
    venues,
    pendingReviewByEventId,
    classifyProposal,
    selectedVenueId,
    selectedStatus,
    selectedEventId,
  } = params;

  const scopedProposals = eventProposals.filter((p) => {
    const cls = classifyProposal(p);
    return cls === 'abiertas' || cls === 'cerradas' || pendingReviewByEventId.has(p.id);
  });

  const venueMap = new Map<string, { id: string; name: string; count: number }>();
  for (const ev of scopedProposals) {
    const matched = venues.find((v) => v.id === ev.venueId);
    const cur = venueMap.get(ev.venueId);
    if (cur) {
      cur.count += 1;
    } else {
      venueMap.set(ev.venueId, {
        id: ev.venueId,
        name: matched?.name || ev.venueName,
        count: 1,
      });
    }
  }
  const venueList = Array.from(venueMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const venueOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los locales (${scopedProposals.length})`,
      count: scopedProposals.length,
      testId: 'musician-calls-venue-filter-todos',
    },
    ...venueList.map((v) => ({
      value: v.id,
      label: `${v.name} (${v.count})`,
      count: v.count,
      testId: `musician-calls-venue-filter-${v.id}`,
    })),
  ];

  const venueScoped =
    selectedVenueId === 'todos'
      ? scopedProposals
      : scopedProposals.filter((p) => p.venueId === selectedVenueId);

  const openList = venueScoped.filter((p) => classifyProposal(p) === 'abiertas');
  const closedList = venueScoped.filter((p) => classifyProposal(p) === 'cerradas');
  const rateList = venueScoped.filter((p) => pendingReviewByEventId.has(p.id));

  const statusOptions: DropdownOption[] = [
    {
      value: 'abiertas',
      label: `Abiertas (${openList.length})`,
      count: openList.length,
      testId: 'musician-calls-open-tab',
    },
    {
      value: 'cerradas',
      label: `Publicadas / Completas (${closedList.length})`,
      count: closedList.length,
      testId: 'musician-calls-closed-tab',
    },
    {
      value: 'a_calificar',
      label: `A calificar (${rateList.length})`,
      count: rateList.length,
      testId: 'musician-calls-rate-tab',
    },
  ];

  const countFor = (st: MusicianOpenCallStatusFilter) => {
    if (st === 'abiertas') return openList.length;
    if (st === 'cerradas') return closedList.length;
    return rateList.length;
  };

  let effectiveStatus: MusicianOpenCallStatusFilter =
    selectedStatus === 'abiertas' || selectedStatus === 'cerradas' || selectedStatus === 'a_calificar'
      ? selectedStatus
      : 'abiertas';

  if (selectedVenueId !== 'todos' && countFor(effectiveStatus) === 0 && venueScoped.length > 0) {
    const firstNonEmpty = (['abiertas', 'cerradas', 'a_calificar'] as const).find(
      (st) => countFor(st) > 0
    );
    effectiveStatus = firstNonEmpty || 'abiertas';
  }

  const stateScoped =
    effectiveStatus === 'abiertas'
      ? openList
      : effectiveStatus === 'cerradas'
      ? closedList
      : rateList;

  const eventOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los eventos (${stateScoped.length})`,
      count: stateScoped.length,
    },
    ...stateScoped.map((ev) => ({
      value: ev.id,
      label: `${ev.title} (${ev.date})`,
      count: 1,
    })),
  ];

  const effectiveEventId =
    selectedEventId === 'todos' || stateScoped.some((e) => e.id === selectedEventId)
      ? selectedEventId
      : 'todos';

  const filteredProposals =
    effectiveEventId === 'todos'
      ? stateScoped
      : stateScoped.filter((e) => e.id === effectiveEventId);

  return {
    venueOptions,
    statusOptions,
    eventOptions,
    effectiveStatus,
    effectiveEventId,
    filteredProposals,
  };
}

export function buildOpenCallsBarCascade(params: {
  barScopedEvents: EventProposal[];
  pendingReviewByEventId: Map<string, PendingReviewItem>;
  selectedStatus: 'todos' | EventDisplayState;
  selectedEventId: string;
  nowMs?: number;
}): {
  statusOptions: DropdownOption[];
  eventOptions: DropdownOption[];
  effectiveEventId: string;
  filteredProposals: EventProposal[];
} {
  const {
    barScopedEvents,
    pendingReviewByEventId,
    selectedStatus,
    selectedEventId,
    nowMs = Date.now(),
  } = params;

  const getCount = (st: EventDisplayState) => {
    if (st === 'a_calificar') {
      return barScopedEvents.filter((p) => pendingReviewByEventId.has(p.id)).length;
    }
    return barScopedEvents.filter((p) => getEffectiveEventStatus(p, nowMs) === st).length;
  };

  const statusOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los estados (${barScopedEvents.length})`,
      count: barScopedEvents.length,
      testId: 'bar-events-tab-todos',
    },
    ...EVENT_DISPLAY_STATE_ORDER.map((st) => {
      const c = getCount(st);
      return {
        value: st,
        label: `${EVENT_DISPLAY_STATE_LABELS[st]} (${c})`,
        count: c,
        testId: `bar-events-tab-${st}`,
      };
    }),
  ];

  const stateScoped =
    selectedStatus === 'todos'
      ? barScopedEvents
      : selectedStatus === 'a_calificar'
      ? barScopedEvents.filter((p) => pendingReviewByEventId.has(p.id))
      : barScopedEvents.filter((p) => getEffectiveEventStatus(p, nowMs) === selectedStatus);

  const eventOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los eventos (${stateScoped.length})`,
      count: stateScoped.length,
    },
    ...stateScoped.map((ev) => ({
      value: ev.id,
      label: `${ev.title} (${ev.date})`,
      count: 1,
    })),
  ];

  const effectiveEventId =
    selectedEventId === 'todos' || stateScoped.some((e) => e.id === selectedEventId)
      ? selectedEventId
      : 'todos';

  const filteredProposals =
    effectiveEventId === 'todos'
      ? stateScoped
      : stateScoped.filter((e) => e.id === effectiveEventId);

  return {
    statusOptions,
    eventOptions,
    effectiveEventId,
    filteredProposals,
  };
}

export type BarBidsFilterState =
  | 'todas'
  | 'pendientes'
  | 'acordadas'
  | 'a_calificar'
  | 'rechazadas'
  | 'archivadas';

export function buildBarBidsCascade(params: {
  allEventHierarchies: BarEventInteractionHierarchy[];
  selectedEventState: 'todos' | EventDisplayState;
  selectedEventId: string;
  selectedBidStatus: BarBidsFilterState;
}): {
  eventStateOptions: DropdownOption[];
  eventOptions: DropdownOption[];
  bidStatusOptions: DropdownOption[];
  effectiveEventId: string;
  effectiveBidStatus: BarBidsFilterState;
  filteredHierarchies: BarEventInteractionHierarchy[];
} {
  const {
    allEventHierarchies,
    selectedEventState,
    selectedEventId,
    selectedBidStatus,
  } = params;

  const eventStateOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los estados (${allEventHierarchies.length})`,
      count: allEventHierarchies.length,
    },
    ...EVENT_DISPLAY_STATE_ORDER.map((st) => {
      const c = allEventHierarchies.filter((h) => h.eventDisplayState === st).length;
      return {
        value: st,
        label: `${EVENT_DISPLAY_STATE_LABELS[st]} (${c})`,
        count: c,
      };
    }),
  ];

  const stateScoped =
    selectedEventState === 'todos'
      ? allEventHierarchies
      : allEventHierarchies.filter((h) => h.eventDisplayState === selectedEventState);

  const eventOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los eventos (${stateScoped.length})`,
      count: stateScoped.length,
    },
    ...stateScoped.map((h) => ({
      value: h.eventId,
      label: `${h.event?.title || 'Evento'} (${h.totalBids})`,
      count: h.totalBids,
    })),
  ];

  const effectiveEventId =
    selectedEventId === 'todos' || stateScoped.some((h) => h.eventId === selectedEventId)
      ? selectedEventId
      : 'todos';

  const eventScoped =
    effectiveEventId === 'todos'
      ? stateScoped
      : stateScoped.filter((h) => h.eventId === effectiveEventId);

  const countBidStatus = (st: BarBidsFilterState): number => {
    let total = 0;
    for (const h of eventScoped) {
      if (st === 'todas') {
        total += h.totalBids;
      } else if (st === 'a_calificar') {
        if (h.pendingReviewItem) total += h.totalBids;
      } else if (st === 'pendientes') {
        total += h.statusGroups
          .filter((sg) => sg.bucket === 'pendientes' || sg.bucket === 'esperando_musico')
          .reduce((s, sg) => s + sg.bids.length, 0);
      } else {
        total += h.statusGroups
          .filter((sg) => sg.bucket === st)
          .reduce((s, sg) => s + sg.bids.length, 0);
      }
    }
    return total;
  };

  const bidStatusOptions: DropdownOption[] = [
    { value: 'todas', label: `Todas (${countBidStatus('todas')})`, count: countBidStatus('todas'), testId: 'bar-bids-filter-todas' },
    { value: 'pendientes', label: `Pendientes (${countBidStatus('pendientes')})`, count: countBidStatus('pendientes'), testId: 'bar-bids-filter-pendientes' },
    { value: 'acordadas', label: `Acordadas (${countBidStatus('acordadas')})`, count: countBidStatus('acordadas'), testId: 'bar-bids-filter-acordadas' },
    { value: 'a_calificar', label: `A calificar (${countBidStatus('a_calificar')})`, count: countBidStatus('a_calificar'), testId: 'bar-bids-filter-a_calificar' },
    { value: 'rechazadas', label: `Cerradas / Rechazadas (${countBidStatus('rechazadas')})`, count: countBidStatus('rechazadas'), testId: 'bar-bids-filter-rechazadas' },
    { value: 'archivadas', label: `Archivadas (${countBidStatus('archivadas')})`, count: countBidStatus('archivadas'), testId: 'bar-bids-filter-archivadas' },
  ];

  const effectiveBidStatus = selectedBidStatus;

  const filteredHierarchies = eventScoped
    .map((h) => {
      if (effectiveBidStatus === 'todas') return h;
      if (effectiveBidStatus === 'a_calificar') {
        return h.pendingReviewItem ? h : null;
      }
      const nextStatusGroups = h.statusGroups.filter((sg) =>
        effectiveBidStatus === 'pendientes'
          ? sg.bucket === 'pendientes' || sg.bucket === 'esperando_musico'
          : sg.bucket === effectiveBidStatus
      );
      if (nextStatusGroups.length === 0) return null;
      return {
        ...h,
        statusGroups: nextStatusGroups,
        totalBids: nextStatusGroups.reduce((s, g) => s + g.bids.length, 0),
      };
    })
    .filter((x): x is BarEventInteractionHierarchy => x !== null);

  return {
    eventStateOptions,
    eventOptions,
    bidStatusOptions,
    effectiveEventId,
    effectiveBidStatus,
    filteredHierarchies,
  };
}

export type MusicianBidFilterState =
  | 'todas'
  | 'pendientes'
  | 'contraoferta'
  | 'acordadas'
  | 'a_calificar'
  | 'cerradas_archivadas';

export function buildMusicianInteractionsCascade(params: {
  allVenueGroups: MusicianVenueInteractionGroup[];
  selectedVenueId: string;
  selectedEventState: 'todos' | EventDisplayState;
  selectedEventId: string;
  selectedBidStatus: MusicianBidFilterState;
  testIdPrefix?: string;
  nowMs?: number;
}): {
  venueOptions: DropdownOption[];
  eventStateOptions: DropdownOption[];
  eventOptions: DropdownOption[];
  bidStatusOptions: DropdownOption[];
  effectiveEventState: 'todos' | EventDisplayState;
  effectiveEventId: string;
  filteredVenueGroups: MusicianVenueInteractionGroup[];
} {
  const {
    allVenueGroups,
    selectedVenueId,
    selectedEventState,
    selectedEventId,
    selectedBidStatus,
    testIdPrefix = 'musician',
    nowMs = Date.now(),
  } = params;

  const totalAllInteractions = allVenueGroups.reduce((s, v) => s + v.totalInteractions, 0);
  const venueOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los locales (${totalAllInteractions})`,
      count: totalAllInteractions,
      testId: `${testIdPrefix}-venue-filter-todos`,
    },
    ...allVenueGroups.map((vg) => ({
      value: vg.venueId,
      label: `${vg.venueName} (${vg.totalInteractions})`,
      count: vg.totalInteractions,
      testId: `${testIdPrefix}-venue-filter-${vg.venueId}`,
    })),
  ];

  const venueScoped =
    selectedVenueId === 'todos'
      ? allVenueGroups
      : allVenueGroups.filter((vg) => vg.venueId === selectedVenueId);

  const countEventsInState = (st: 'todos' | EventDisplayState) =>
    venueScoped.reduce(
      (s, vg) =>
        s +
        (st === 'todos'
          ? vg.eventsCount
          : vg.eventsByState
              .filter((es) => es.state === st)
              .reduce((acc, es) => acc + es.events.length, 0)),
      0
    );

  const eventStateOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los estados (${countEventsInState('todos')})`,
      count: countEventsInState('todos'),
    },
    ...EVENT_DISPLAY_STATE_ORDER.map((st) => {
      const c = countEventsInState(st);
      return {
        value: st,
        label: `${EVENT_DISPLAY_STATE_LABELS[st]} (${c})`,
        count: c,
      };
    }),
  ];

  const effectiveEventState: 'todos' | EventDisplayState =
    selectedEventState === 'todos' || countEventsInState(selectedEventState) > 0
      ? selectedEventState
      : 'todos';

  const eventsInVenueAndState: MusicianEventHierarchyItem[] = [];
  for (const vg of venueScoped) {
    for (const es of vg.eventsByState) {
      if (effectiveEventState === 'todos' || es.state === effectiveEventState) {
        eventsInVenueAndState.push(...es.events);
      }
    }
  }

  const eventOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los eventos (${eventsInVenueAndState.length})`,
      count: eventsInVenueAndState.length,
    },
    ...eventsInVenueAndState.map((ev) => ({
      value: ev.eventId,
      label: `${ev.event?.title || (ev.legacyApplications[0]?.callDate ? `Convocatoria ${ev.legacyApplications[0].callDate}` : 'Convocatoria del Bar')} (${ev.totalInteractions})`,
      count: ev.totalInteractions,
    })),
  ];

  const effectiveEventId =
    selectedEventId === 'todos' ||
    eventsInVenueAndState.some((ev) => ev.eventId === selectedEventId)
      ? selectedEventId
      : 'todos';

  const eventsScoped =
    effectiveEventId === 'todos'
      ? eventsInVenueAndState
      : eventsInVenueAndState.filter((ev) => ev.eventId === effectiveEventId);

  const countInBidStatus = (st: MusicianBidFilterState) => {
    let total = 0;
    for (const ev of eventsScoped) {
      if (st === 'todas') {
        total += ev.totalInteractions;
      } else if (st === 'a_calificar') {
        if (ev.pendingReviewItem) total += 1;
      } else {
        const bidsSum = ev.statusGroups
          .filter((sg) => sg.bucket === st)
          .reduce((s, sg) => s + sg.bids.length, 0);
        const legSum = ev.legacyApplications.filter(
          (a) => classifyLegacyApplicationBucket(a, nowMs) === st
        ).length;
        const assignedFallback =
          st === 'acordadas' &&
          bidsSum === 0 &&
          ev.confirmedSlotsCountForMusician > 0 &&
          ev.eventDisplayState !== 'archivado' &&
          ev.eventDisplayState !== 'cancelada'
            ? ev.confirmedSlotsCountForMusician
            : 0;
        total += bidsSum + legSum + assignedFallback;
      }
    }
    return total;
  };

  const bidStatusOptions: DropdownOption[] = [
    { value: 'todas', label: `Todas (${countInBidStatus('todas')})`, count: countInBidStatus('todas'), testId: `${testIdPrefix}-status-filter-todas` },
    { value: 'pendientes', label: `Pendientes (${countInBidStatus('pendientes')})`, count: countInBidStatus('pendientes'), testId: `${testIdPrefix}-status-filter-pendientes` },
    { value: 'contraoferta', label: `Contraoferta Bar (${countInBidStatus('contraoferta')})`, count: countInBidStatus('contraoferta'), testId: `${testIdPrefix}-status-filter-contraoferta` },
    { value: 'acordadas', label: `Acordadas (${countInBidStatus('acordadas')})`, count: countInBidStatus('acordadas'), testId: `${testIdPrefix}-status-filter-acordadas` },
    { value: 'a_calificar', label: `A calificar (${countInBidStatus('a_calificar')})`, count: countInBidStatus('a_calificar'), testId: `${testIdPrefix}-status-filter-a_calificar` },
    { value: 'cerradas_archivadas', label: `Cerradas / Archivadas (${countInBidStatus('cerradas_archivadas')})`, count: countInBidStatus('cerradas_archivadas'), testId: `${testIdPrefix}-status-filter-cerradas_archivadas` },
  ];

  const filterEventItem = (ev: MusicianEventHierarchyItem): MusicianEventHierarchyItem | null => {
    if (effectiveEventId !== 'todos' && ev.eventId !== effectiveEventId) return null;
    if (selectedBidStatus === 'todas') return ev;
    if (selectedBidStatus === 'a_calificar') {
      return ev.pendingReviewItem ? ev : null;
    }
    const nextStatusGroups = ev.statusGroups.filter((sg) => sg.bucket === selectedBidStatus);
    const nextLegacy = ev.legacyApplications.filter(
      (a) => classifyLegacyApplicationBucket(a, nowMs) === selectedBidStatus
    );
    const includeAssigned =
      selectedBidStatus === 'acordadas' &&
      nextStatusGroups.length === 0 &&
      ev.confirmedSlotsCountForMusician > 0 &&
      ev.eventDisplayState !== 'archivado' &&
      ev.eventDisplayState !== 'cancelada';
    if (nextStatusGroups.length === 0 && nextLegacy.length === 0 && !includeAssigned) {
      return null;
    }
    const nextTotal =
      nextStatusGroups.reduce((s, g) => s + g.bids.length, 0) +
      nextLegacy.length +
      (includeAssigned ? ev.confirmedSlotsCountForMusician : 0);
    return {
      ...ev,
      statusGroups: nextStatusGroups,
      legacyApplications: nextLegacy,
      totalInteractions: nextTotal,
    };
  };

  const filteredVenueGroups: MusicianVenueInteractionGroup[] = [];
  for (const vg of venueScoped) {
    const nextEventsByState = vg.eventsByState
      .filter((es) => effectiveEventState === 'todos' || es.state === effectiveEventState)
      .map((es) => ({
        ...es,
        events: es.events
          .map(filterEventItem)
          .filter((x): x is MusicianEventHierarchyItem => x !== null),
      }))
      .filter((es) => es.events.length > 0);

    if (nextEventsByState.length === 0) continue;

    const allEvs = nextEventsByState.flatMap((es) => es.events);
    filteredVenueGroups.push({
      ...vg,
      eventsByState: nextEventsByState,
      eventsCount: allEvs.length,
      totalInteractions: allEvs.reduce((s, e) => s + e.totalInteractions, 0),
      pendingReviewCount: allEvs.filter((e) => Boolean(e.pendingReviewItem)).length,
    });
  }

  return {
    venueOptions,
    eventStateOptions,
    eventOptions,
    bidStatusOptions,
    effectiveEventState,
    effectiveEventId,
    filteredVenueGroups,
  };
}

export type SpectatorResFilterState =
  | 'todas'
  | 'confirmada'
  | 'pendientes'
  | 'a_calificar'
  | 'cerradas';

export function buildSpectatorReservationsCascade(params: {
  allEventGroups: SpectatorEventReservationGroup[];
  selectedEventState: 'todos' | EventDisplayState;
  selectedEventKey: string;
  selectedResStatus: SpectatorResFilterState;
}): {
  eventStateOptions: DropdownOption[];
  eventOptions: DropdownOption[];
  resStatusOptions: DropdownOption[];
  effectiveEventState: 'todos' | EventDisplayState;
  effectiveEventKey: string;
  filteredEventGroups: SpectatorEventReservationGroup[];
} {
  const {
    allEventGroups,
    selectedEventState,
    selectedEventKey,
    selectedResStatus,
  } = params;

  const eventStateOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los estados (${allEventGroups.length})`,
      count: allEventGroups.length,
    },
    ...EVENT_DISPLAY_STATE_ORDER.map((st) => {
      const c = allEventGroups.filter((g) => g.eventDisplayState === st).length;
      return {
        value: st,
        label: `${EVENT_DISPLAY_STATE_LABELS[st]} (${c})`,
        count: c,
      };
    }),
  ];

  const effectiveEventState: 'todos' | EventDisplayState =
    selectedEventState === 'todos' ||
    allEventGroups.some((g) => g.eventDisplayState === selectedEventState)
      ? selectedEventState
      : 'todos';

  const stateScoped =
    effectiveEventState === 'todos'
      ? allEventGroups
      : allEventGroups.filter((g) => g.eventDisplayState === effectiveEventState);

  const eventOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los eventos (${stateScoped.length})`,
      count: stateScoped.length,
    },
    ...stateScoped.map((g) => ({
      value: g.eventKey,
      label: `${g.eventTitle} (${g.totalReservations})`,
      count: g.totalReservations,
    })),
  ];

  const effectiveEventKey =
    selectedEventKey === 'todos' || stateScoped.some((g) => g.eventKey === selectedEventKey)
      ? selectedEventKey
      : 'todos';

  const eventScoped =
    effectiveEventKey === 'todos'
      ? stateScoped
      : stateScoped.filter((g) => g.eventKey === effectiveEventKey);

  const countBucket = (st: SpectatorResFilterState) => {
    if (st === 'a_calificar') {
      return eventScoped.filter((g) => Boolean(g.pendingReviewItem)).length;
    }
    let total = 0;
    for (const g of eventScoped) {
      if (st === 'todas') {
        total += g.totalReservations;
      } else {
        for (const sg of g.statusGroups) {
          const match =
            (st === 'confirmada' && sg.bucket === 'confirmada') ||
            (st === 'pendientes' &&
              (sg.bucket === 'pendiente_pago' || sg.bucket === 'comprobante_subido')) ||
            (st === 'cerradas' &&
              (sg.bucket === 'expirada' ||
                sg.bucket === 'rechazada' ||
                sg.bucket === 'cancelada'));
          if (match) {
            total += sg.publicReservations.length + sg.legacyReservations.length;
          }
        }
      }
    }
    return total;
  };

  const resStatusOptions: DropdownOption[] = [
    { value: 'todas', label: `Todas (${countBucket('todas')})`, count: countBucket('todas'), testId: 'spectator-res-filter-todas' },
    { value: 'confirmada', label: `Confirmadas (${countBucket('confirmada')})`, count: countBucket('confirmada'), testId: 'spectator-res-filter-confirmada' },
    { value: 'pendientes', label: `Pendientes / En Revisión (${countBucket('pendientes')})`, count: countBucket('pendientes'), testId: 'spectator-res-filter-pendientes' },
    { value: 'a_calificar', label: `A calificar (${countBucket('a_calificar')})`, count: countBucket('a_calificar'), testId: 'spectator-res-filter-a_calificar' },
    { value: 'cerradas', label: `Vencidas / Canceladas (${countBucket('cerradas')})`, count: countBucket('cerradas'), testId: 'spectator-res-filter-cerradas' },
  ];

  const filteredEventGroups = eventScoped
    .map((evGroup) => {
      if (selectedResStatus === 'todas') return evGroup;
      if (selectedResStatus === 'a_calificar') {
        return evGroup.pendingReviewItem ? evGroup : null;
      }
      const nextStatusGroups = evGroup.statusGroups.filter((sg) => {
        if (selectedResStatus === 'confirmada') return sg.bucket === 'confirmada';
        if (selectedResStatus === 'pendientes') {
          return sg.bucket === 'pendiente_pago' || sg.bucket === 'comprobante_subido';
        }
        return (
          sg.bucket === 'expirada' ||
          sg.bucket === 'rechazada' ||
          sg.bucket === 'cancelada'
        );
      });
      if (nextStatusGroups.length === 0) return null;
      return {
        ...evGroup,
        statusGroups: nextStatusGroups,
      };
    })
    .filter((x): x is SpectatorEventReservationGroup => x !== null);

  return {
    eventStateOptions,
    eventOptions,
    resStatusOptions,
    effectiveEventState,
    effectiveEventKey,
    filteredEventGroups,
  };
}

export function buildCatalogCascadingFilters(params: {
  publishedEvents: EventProposal[];
  neighborhoods: string[];
  genres: string[];
  selectedNeighborhood: string;
  selectedVenueId: string;
  selectedGenre: string;
}): {
  neighborhoodOptions: DropdownOption[];
  venueOptions: DropdownOption[];
  genreOptions: DropdownOption[];
  effectiveVenueId: string;
  effectiveGenre: string;
  filteredEvents: EventProposal[];
} {
  const {
    publishedEvents,
    neighborhoods,
    genres,
    selectedNeighborhood,
    selectedVenueId,
    selectedGenre,
  } = params;

  const neighborhoodOptions: DropdownOption[] = neighborhoods.map((hood) => {
    const c =
      hood === 'Todos'
        ? publishedEvents.length
        : publishedEvents.filter((e) => e.venueNeighborhood === hood).length;
    return {
      value: hood,
      label: `${hood} (${c})`,
      count: c,
    };
  });

  const hoodScoped =
    selectedNeighborhood === 'Todos'
      ? publishedEvents
      : publishedEvents.filter((e) => e.venueNeighborhood === selectedNeighborhood);

  const venueMap = new Map<string, { id: string; name: string; count: number }>();
  for (const ev of hoodScoped) {
    const cur = venueMap.get(ev.venueId);
    if (cur) cur.count += 1;
    else venueMap.set(ev.venueId, { id: ev.venueId, name: ev.venueName, count: 1 });
  }
  const venueList = Array.from(venueMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const venueOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los locales (${hoodScoped.length})`,
      count: hoodScoped.length,
    },
    ...venueList.map((v) => ({
      value: v.id,
      label: `${v.name} (${v.count})`,
      count: v.count,
    })),
  ];

  const effectiveVenueId =
    selectedVenueId === 'todos' || venueList.some((v) => v.id === selectedVenueId)
      ? selectedVenueId
      : 'todos';

  const venueScoped =
    effectiveVenueId === 'todos'
      ? hoodScoped
      : hoodScoped.filter((e) => e.venueId === effectiveVenueId);

  const genreOptions: DropdownOption[] = genres.map((g) => {
    const c =
      g === 'Todos'
        ? venueScoped.length
        : venueScoped.filter((e) => e.targetGenres.includes(g as any)).length;
    return {
      value: g,
      label: `${g} (${c})`,
      count: c,
    };
  });

  const effectiveGenre =
    selectedGenre === 'Todos' ||
    venueScoped.some((e) => e.targetGenres.includes(selectedGenre as any))
      ? selectedGenre
      : 'Todos';

  const filteredEvents =
    effectiveGenre === 'Todos'
      ? venueScoped
      : venueScoped.filter((e) => e.targetGenres.includes(effectiveGenre as any));

  return {
    neighborhoodOptions,
    venueOptions,
    genreOptions,
    effectiveVenueId,
    effectiveGenre,
    filteredEvents,
  };
}

export function buildBarProfileEventsCascade(params: {
  allStateGroups: GroupedEventsByState[];
  slotBids: MusicianSlotBid[];
  eventProposals: EventProposal[];
  pendingReviewByEventId: Map<string, PendingReviewItem>;
  selectedEventState: 'todos' | EventDisplayState;
  selectedEventId: string;
  selectedBidStatus: BarBidsFilterState;
  nowMs?: number;
}): {
  eventStateOptions: DropdownOption[];
  eventOptions: DropdownOption[];
  bidStatusOptions: DropdownOption[];
  effectiveEventId: string;
  filteredStateGroups: Array<{
    state: EventDisplayState;
    label: string;
    events: Array<{
      event: EventProposal;
      hierarchy?: BarEventInteractionHierarchy;
      pendingItem?: PendingReviewItem;
    }>;
  }>;
} {
  const {
    allStateGroups,
    slotBids,
    eventProposals,
    pendingReviewByEventId,
    selectedEventState,
    selectedEventId,
    selectedBidStatus,
    nowMs = Date.now(),
  } = params;

  const totalEvents = allStateGroups.reduce((s, g) => s + g.events.length, 0);
  const stateCounts = new Map<EventDisplayState, number>(
    allStateGroups.map((g) => [g.state, g.events.length])
  );

  const eventStateOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los estados (${totalEvents})`,
      count: totalEvents,
      testId: 'profile-bar-state-filter-todos',
    },
    ...EVENT_DISPLAY_STATE_ORDER.map((st) => {
      const c = stateCounts.get(st) || 0;
      return {
        value: st,
        label: `${EVENT_DISPLAY_STATE_LABELS[st]} (${c})`,
        count: c,
        testId: `profile-bar-state-filter-${st}`,
      };
    }),
  ];

  const stateScopedGroups =
    selectedEventState === 'todos'
      ? allStateGroups
      : allStateGroups.filter((g) => g.state === selectedEventState);

  const stateScopedEvents = stateScopedGroups.flatMap((g) => g.events);

  const eventOptions: DropdownOption[] = [
    {
      value: 'todos',
      label: `Todos los eventos (${stateScopedEvents.length})`,
      count: stateScopedEvents.length,
    },
    ...stateScopedEvents.map((ev) => {
      const bidsCount = slotBids.filter((b) => b.eventId === ev.id && !b.retracted).length;
      return {
        value: ev.id,
        label: `${ev.title} (${bidsCount} ${bidsCount === 1 ? 'postulación' : 'postulaciones'})`,
        count: bidsCount,
      };
    }),
  ];

  const effectiveEventId =
    selectedEventId === 'todos' || stateScopedEvents.some((ev) => ev.id === selectedEventId)
      ? selectedEventId
      : 'todos';

  const eventScopedGroups = stateScopedGroups
    .map((g) => ({
      ...g,
      events:
        effectiveEventId === 'todos'
          ? g.events
          : g.events.filter((ev) => ev.id === effectiveEventId),
    }))
    .filter((g) => g.events.length > 0);

  const eventHierarchies = new Map<string, BarEventInteractionHierarchy>();
  for (const g of eventScopedGroups) {
    for (const ev of g.events) {
      const evBids = slotBids.filter((b) => b.eventId === ev.id);
      const h = groupBarBidsByEventAndStatus({
        bids: evBids,
        allBarBids: slotBids,
        eventProposals,
        pendingReviewByEventId,
        nowMs,
      })[0];
      if (h) eventHierarchies.set(ev.id, h);
    }
  }

  const countBidBucket = (st: BarBidsFilterState): number => {
    let total = 0;
    for (const g of eventScopedGroups) {
      for (const ev of g.events) {
        const h = eventHierarchies.get(ev.id);
        if (st === 'a_calificar') {
          if (pendingReviewByEventId.has(ev.id)) total += 1;
        } else if (st === 'todas') {
          total += h ? h.totalBids : 0;
        } else if (h) {
          if (st === 'pendientes') {
            total += h.statusGroups
              .filter((sg) => sg.bucket === 'pendientes' || sg.bucket === 'esperando_musico')
              .reduce((s, sg) => s + sg.bids.length, 0);
          } else {
            total += h.statusGroups
              .filter((sg) => sg.bucket === st)
              .reduce((s, sg) => s + sg.bids.length, 0);
          }
        }
      }
    }
    return total;
  };

  const bidStatusOptions: DropdownOption[] = [
    { value: 'todas', label: `Todas (${countBidBucket('todas')})`, count: countBidBucket('todas') },
    { value: 'pendientes', label: `Pendientes (${countBidBucket('pendientes')})`, count: countBidBucket('pendientes') },
    { value: 'acordadas', label: `Acordadas (${countBidBucket('acordadas')})`, count: countBidBucket('acordadas') },
    { value: 'a_calificar', label: `A calificar (${countBidBucket('a_calificar')})`, count: countBidBucket('a_calificar') },
    { value: 'rechazadas', label: `Cerradas / Rechazadas (${countBidBucket('rechazadas')})`, count: countBidBucket('rechazadas') },
    { value: 'archivadas', label: `Archivadas (${countBidBucket('archivadas')})`, count: countBidBucket('archivadas') },
  ];

  const filteredStateGroups = eventScopedGroups
    .map((g) => {
      const items = g.events
        .map((ev) => {
          const pendingItem = pendingReviewByEventId.get(ev.id);
          const rawH = eventHierarchies.get(ev.id);
          if (selectedBidStatus === 'todas') {
            return { event: ev, hierarchy: rawH, pendingItem };
          }
          if (selectedBidStatus === 'a_calificar') {
            return pendingItem ? { event: ev, hierarchy: rawH, pendingItem } : null;
          }
          if (!rawH) return null;
          const nextGroups = rawH.statusGroups.filter((sg) =>
            selectedBidStatus === 'pendientes'
              ? sg.bucket === 'pendientes' || sg.bucket === 'esperando_musico'
              : sg.bucket === selectedBidStatus
          );
          if (nextGroups.length === 0) return null;
          return {
            event: ev,
            pendingItem,
            hierarchy: {
              ...rawH,
              statusGroups: nextGroups,
              totalBids: nextGroups.reduce((s, sg) => s + sg.bids.length, 0),
            },
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
      return {
        state: g.state,
        label: g.label,
        events: items,
      };
    })
    .filter((g) => g.events.length > 0);

  return {
    eventStateOptions,
    eventOptions,
    bidStatusOptions,
    effectiveEventId,
    filteredStateGroups,
  };
}
