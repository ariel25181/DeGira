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
};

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
    const eventDisplayState: EventDisplayState = pendingReviewItem
      ? 'a_calificar'
      : entry.event
      ? getEffectiveEventStatus(entry.event, nowMs)
      : entry.legacyApps.some((a) => a.status === 'aceptada')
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
        : entry.legacyApps.filter((a) => {
            if (statusFilter === 'pendientes') return a.status === 'pendiente';
            if (statusFilter === 'acordadas') return a.status === 'aceptada';
            if (statusFilter === 'cerradas_archivadas') return a.status === 'rechazada';
            return false;
          });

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
