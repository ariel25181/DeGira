import type {
  EconomicTerms,
  EventProposal,
  MusicianProfile,
  ProposedDateOption,
  PublicEntryMode,
  PublicEventReservation,
  UserRole,
} from '../types/index.ts';
import { formatEconomicTermsSummary } from './musicianOpportunities.ts';
import { isEventArchived } from './slotBidding.ts';

export const DIRECT_EVENT_CALL_MIN_BUSINESS_DAYS = 5;

const BUENOS_AIRES_OFFSET_MS = -3 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function getBuenosAiresTodayIso(nowMs: number = Date.now()): string {
  const shifted = new Date(nowMs + BUENOS_AIRES_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateToUtcMs(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcMs = Date.UTC(year, month - 1, day);
  const verify = new Date(utcMs);
  if (
    verify.getUTCFullYear() !== year ||
    verify.getUTCMonth() !== month - 1 ||
    verify.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

export function formatUtcMsToIso(utcMs: number): string {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isBusinessDayUtcMs(utcMs: number): boolean {
  const dayOfWeek = new Date(utcMs).getUTCDay();
  return dayOfWeek >= 1 && dayOfWeek <= 5;
}

/**
 * Calcula la fecha límite (inclusive, YYYY-MM-DD en horario de Buenos Aires)
 * que corresponde exactamente a N días hábiles (lun–vie) antes de `eventDate`.
 */
export function getDirectEventCallDeadlineIso(
  eventDate: string,
  businessDays: number = DIRECT_EVENT_CALL_MIN_BUSINESS_DAYS
): string | null {
  const eventUtcMs = parseIsoDateToUtcMs(eventDate);
  if (eventUtcMs === null) return null;
  let cursor = eventUtcMs;
  let remaining = Math.max(0, Math.floor(businessDays));
  while (remaining > 0) {
    cursor -= ONE_DAY_MS;
    if (isBusinessDayUtcMs(cursor)) {
      remaining -= 1;
    }
  }
  return formatUtcMsToIso(cursor);
}

/**
 * Cuenta cuántos días hábiles (lun–vie) hay desde `todayIso` (inclusive)
 * hasta el día anterior a `eventDate`.
 */
export function countBusinessDaysBeforeEvent(
  eventDate: string,
  nowMs: number = Date.now()
): number {
  const eventUtcMs = parseIsoDateToUtcMs(eventDate);
  const todayUtcMs = parseIsoDateToUtcMs(getBuenosAiresTodayIso(nowMs));
  if (eventUtcMs === null || todayUtcMs === null) return 0;
  if (todayUtcMs >= eventUtcMs) return 0;
  let count = 0;
  for (let cursor = todayUtcMs; cursor < eventUtcMs; cursor += ONE_DAY_MS) {
    if (isBusinessDayUtcMs(cursor)) {
      count += 1;
    }
  }
  return count;
}

export function isDirectEventCreator(params: {
  event: Pick<
    EventProposal,
    'isDirectEvent' | 'directCreatorRole' | 'directCreatorId' | 'venueId' | 'originType'
  >;
  role: UserRole;
  venueId?: string;
  musicianId?: string;
}): boolean {
  const { event, role, venueId, musicianId } = params;
  if (!event.isDirectEvent) return false;
  const creatorRole = event.directCreatorRole || (event.originType === 'musico' ? 'musico' : 'bar');
  if (role === 'bar' && creatorRole === 'bar') {
    const ownerVenueId = event.directCreatorId || event.venueId;
    return Boolean(venueId && ownerVenueId === venueId);
  }
  if (role === 'musico' && creatorRole === 'musico') {
    return Boolean(musicianId && event.directCreatorId === musicianId);
  }
  return false;
}

export function canActorManageDirectEvent(params: {
  event: Pick<
    EventProposal,
    'isDirectEvent' | 'directCreatorRole' | 'directCreatorId' | 'venueId' | 'originType'
  >;
  role: UserRole;
  venueId?: string;
  musicianId?: string;
}): boolean {
  return isDirectEventCreator(params);
}

export function countActiveReservationsForEvent(
  eventId: string,
  reservations: Array<Pick<PublicEventReservation, 'eventId' | 'status'>>
): number {
  return reservations.filter(
    (r) =>
      r.eventId === eventId &&
      r.status !== 'cancelada' &&
      r.status !== 'expirada'
  ).length;
}

export function canConvertDirectEventToCall(params: {
  event: EventProposal;
  activeReservationsCount: number;
  actorRole: UserRole;
  actorVenueId?: string;
  actorMusicianId?: string;
  nowMs?: number;
}): {
  allowed: boolean;
  reason?: string;
  deadlineIso: string | null;
  businessDaysRemaining: number;
} {
  const {
    event,
    activeReservationsCount,
    actorRole,
    actorVenueId,
    actorMusicianId,
    nowMs = Date.now(),
  } = params;

  const deadlineIso = getDirectEventCallDeadlineIso(
    event.date,
    DIRECT_EVENT_CALL_MIN_BUSINESS_DAYS
  );
  const businessDaysRemaining = countBusinessDaysBeforeEvent(event.date, nowMs);

  if (!event.isDirectEvent) {
    return {
      allowed: false,
      reason: 'Este evento ya funciona con modalidad de convocatoria y propuestas.',
      deadlineIso,
      businessDaysRemaining,
    };
  }

  if (
    !isDirectEventCreator({
      event,
      role: actorRole,
      venueId: actorVenueId,
      musicianId: actorMusicianId,
    })
  ) {
    return {
      allowed: false,
      reason: 'Solo el creador del evento puede abrir una convocatoria.',
      deadlineIso,
      businessDaysRemaining,
    };
  }

  if (isEventArchived(event, nowMs)) {
    return {
      allowed: false,
      reason: 'Este evento ya finalizó y se encuentra archivado.',
      deadlineIso,
      businessDaysRemaining,
    };
  }

  if (event.status === 'cancelada') {
    return {
      allowed: false,
      reason: 'Los eventos cancelados no pueden pasar a convocatoria.',
      deadlineIso,
      businessDaysRemaining,
    };
  }

  if (activeReservationsCount > 0) {
    return {
      allowed: false,
      reason:
        'Ya hay reservas activas de público en este evento; no podés cambiarlo a convocatoria abierta.',
      deadlineIso,
      businessDaysRemaining,
    };
  }

  const todayIso = getBuenosAiresTodayIso(nowMs);
  if (!deadlineIso || todayIso > deadlineIso || businessDaysRemaining < DIRECT_EVENT_CALL_MIN_BUSINESS_DAYS) {
    return {
      allowed: false,
      reason: `El plazo venció: podías abrir convocatoria hasta 5 días hábiles antes de la fecha del evento${
        deadlineIso ? ` (${deadlineIso})` : ''
      }.`,
      deadlineIso,
      businessDaysRemaining,
    };
  }

  return {
    allowed: true,
    deadlineIso,
    businessDaysRemaining,
  };
}

export function buildDirectPaymentSummary(params: {
  economicTerms: EconomicTerms;
  publicEntryMode: PublicEntryMode;
  ticketPriceARS: number;
}): string {
  const { economicTerms, publicEntryMode, ticketPriceARS } = params;
  const termsLabel = formatEconomicTermsSummary(economicTerms);
  if (economicTerms.remunerationMode === 'a_la_gorra' || publicEntryMode === 'a_la_gorra') {
    return 'A la gorra • Entrada gratuita ($ 0)';
  }
  if (publicEntryMode === 'gratuita' || ticketPriceARS <= 0) {
    return `${termsLabel} • Entrada gratuita ($ 0)`;
  }
  return `${termsLabel} • Entrada $ ${ticketPriceARS.toLocaleString('es-AR')}`;
}

export interface OpportunityPrefillDraft {
  sourceDirectEventId: string;
  title: string;
  membersCount: number;
  technicalRequirements: string;
  demoLinks: string[];
  proposedDates: ProposedDateOption[];
  publicEntryMode: PublicEntryMode;
  expectedTicketPriceARS: number;
  expectedEconomicTerms: EconomicTerms;
}

export function buildPrefilledOpportunityDraftFromDirectEvent(
  event: EventProposal,
  musician?: Pick<MusicianProfile, 'membersCount' | 'technicalRider' | 'musicLinks'> | null
): OpportunityPrefillDraft {
  const numericSeed = Date.now();
  const baseMode = event.agreedEconomicTerms?.remunerationMode || 'porcentaje_entradas';
  const expectedEconomicTerms: EconomicTerms = event.agreedEconomicTerms
    ? {
        ...event.agreedEconomicTerms,
        ...(event.agreedEconomicTerms.percentageConfig
          ? { percentageConfig: { ...event.agreedEconomicTerms.percentageConfig } }
          : {}),
      }
    : event.cachetType === 'a_la_gorra'
    ? { remunerationMode: 'a_la_gorra', fixedCachetARS: 0, hatEnabled: true, currency: 'ARS' }
    : baseMode === 'fijo'
    ? { remunerationMode: 'fijo', fixedCachetARS: event.baseCachetARS || 70000, currency: 'ARS' }
    : {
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
      };

  const publicEntryMode: PublicEntryMode =
    event.publicEntryMode ||
    (expectedEconomicTerms.remunerationMode === 'a_la_gorra'
      ? 'a_la_gorra'
      : (event.ticketPriceARS ?? 0) === 0
      ? 'gratuita'
      : 'paga');

  const descParts = [
    event.directEventType ? `Tipo de evento: ${event.directEventType}` : '',
    event.directLineupDescription ? `Bandas / músicos: ${event.directLineupDescription}` : '',
    musician?.technicalRider || event.rider?.soundSystem || '',
  ].filter(Boolean);

  const profileLinks = [
    musician?.musicLinks?.spotifyUrl,
    musician?.musicLinks?.youtubeUrl,
    musician?.musicLinks?.bandcampUrl,
  ].filter((x): x is string => Boolean(x && x.trim()));

  const eventDefinedLinks = Array.isArray(event.demoLinks)
    ? event.demoLinks.filter((x): x is string => Boolean(x && x.trim()))
    : null;
  const links =
    eventDefinedLinks !== null
      ? eventDefinedLinks
      : profileLinks;

  return {
    sourceDirectEventId: event.id,
    title: event.title,
    membersCount: musician?.membersCount || event.slots[0]?.requiredMusicians || 3,
    technicalRequirements:
      descParts.join(' · ') || 'Equipos propios, amplificador y micrófonos vocales',
    demoLinks: links.length > 0 ? links.slice(0, 3) : ['https://open.spotify.com/artist/demo'],
    proposedDates: [
      {
        id: `date-${numericSeed}-1`,
        date: event.date,
        slots: [
          {
            id: `slot-${numericSeed}-1`,
            startTime: event.startTime || '21:00',
            endTime: event.endTime || '23:00',
          },
        ],
      },
    ],
    publicEntryMode,
    expectedTicketPriceARS:
      publicEntryMode === 'paga' ? Math.max(1, event.ticketPriceARS || 8000) : 0,
    expectedEconomicTerms,
  };
}
