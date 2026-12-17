import type {
  BarOpportunityProposal,
  BarProposalStatus,
  BarProposalVersion,
  CachetMode,
  EconomicTerms,
  EventProposal,
  MusicianOpportunity,
  MusicianOpportunityStatus,
  MusicianRatingSnapshot,
  NeighborhoodBA,
  OpportunityAuditEntry,
  OpportunityVisibility,
  PercentageCalculationBase,
  ProposedDateOption,
  PublicEntryMode,
  PublicEventReservation,
  RemunerationMode,
  TicketPercentageConfig,
  UserRole,
  VenueProfile,
} from '../types/index.ts';
import { formatARS, formatCachet } from './bookingLogic.ts';
import { makeUniqueId } from './slotBidding.ts';
import { canMusicianUseEntryMode } from '../domain/cuentaYOrdenRules.ts';
import { DEFAULT_CANCELLATION_POLICY, PLATFORM_COMMISSION_PERCENT } from '../config/platformConfig.ts';

export const DEFAULT_OPPORTUNITY_TIMEZONE = 'America/Argentina/Buenos_Aires';

export const OPPORTUNITY_STATUS_LABELS: Record<MusicianOpportunityStatus, string> = {
  borrador: 'Borrador',
  publicada: 'Publicada para anfitriones',
  con_propuestas: 'Con propuestas',
  en_negociacion: 'En negociación',
  propuesta_seleccionada: 'Propuesta seleccionada',
  confirmada: 'Confirmada',
  retirada: 'Retirada por el músico',
  cerrada_sin_acuerdo: 'Cerrada sin acuerdo',
  vencida: 'Vencida',
  cancelada: 'Cancelada',
  archivada: 'Archivada',
};

export const BAR_PROPOSAL_STATUS_LABELS: Record<BarProposalStatus, string> = {
  enviada: 'Propuesta enviada',
  contraoferta_musico: 'Contraoferta del músico',
  contraoferta_bar: 'Contraoferta del anfitrión',
  aceptada_parcial: 'Aceptación pendiente de contraparte',
  confirmada: 'Confirmada bilateralmente',
  rechazada: 'Rechazada',
  retirada: 'Retirada por el anfitrión',
  no_disponible: 'No disponible (slot ocupado)',
  vencida: 'Vencida',
};

export const REMUNERATION_MODE_LABELS: Record<RemunerationMode, string> = {
  fijo: 'Caché fijo',
  a_la_gorra: 'A la gorra',
  porcentaje_entradas: 'Porcentaje de entradas',
  mixto: 'Modelo mixto',
  a_definir: 'A definir con el anfitrión',
};

export const CALCULATION_BASE_LABELS: Record<PercentageCalculationBase, string> = {
  ingresos_brutos: 'Ingresos brutos por entradas vendidas',
  ingresos_netos_descuentos: 'Ingresos netos después de descuentos',
  ingresos_netos_cargos: 'Ingresos netos después de cargos de plataforma',
  ingresos_cobrados: 'Ingresos efectivamente cobrados',
  otra_base_acordada: 'Otra base acordada entre las partes',
};

export const PUBLIC_ENTRY_MODE_LABELS: Record<PublicEntryMode, string> = {
  paga: 'Entrada paga',
  gratuita: 'Entrada gratuita ($ 0)',
  a_la_gorra: 'A la gorra ($ 0)',
};

const TERMINAL_OPPORTUNITY_STATUSES = new Set<MusicianOpportunityStatus>([
  'confirmada',
  'retirada',
  'cerrada_sin_acuerdo',
  'vencida',
  'cancelada',
  'archivada',
]);

const ACTIVE_OPPORTUNITY_STATUSES = new Set<MusicianOpportunityStatus>([
  'publicada',
  'con_propuestas',
  'en_negociacion',
]);

export const ACTIVE_BAR_PROPOSAL_STATUSES = new Set<BarProposalStatus>([
  'enviada',
  'contraoferta_musico',
  'contraoferta_bar',
  'aceptada_parcial',
  'confirmada',
]);

export function isTerminalOpportunityStatus(status: MusicianOpportunityStatus): boolean {
  return TERMINAL_OPPORTUNITY_STATUSES.has(status);
}

/**
 * Parses YYYY-MM-DD and HH:mm in Argentina timezone (-03:00 by default) into UTC epoch ms.
 */
export function parseZonedDateTimeMs(
  dateStr: string,
  timeStr: string = '21:00',
  _timezone: string = DEFAULT_OPPORTUNITY_TIMEZONE
): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test((dateStr || '').trim())) return NaN;
  const cleanTime = /^\d{2}:\d{2}$/.test((timeStr || '').trim()) ? timeStr.trim() : '21:00';
  // Argentina does not observe DST (-03:00 year-round).
  return Date.parse(`${dateStr.trim()}T${cleanTime}:00-03:00`);
}

export function parseIsoWithDefaultOffsetMs(isoOrLocalDateTime: string): number {
  const raw = (isoOrLocalDateTime || '').trim();
  if (!raw) return NaN;
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(raw)) {
    return Date.parse(raw);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) {
    return Date.parse(`${raw}:00-03:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return Date.parse(`${raw}T23:59:00-03:00`);
  }
  return Date.parse(raw);
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function getIntervalUtcBounds(
  dateStr: string,
  startTime: string,
  endTime: string,
  timezone: string = DEFAULT_OPPORTUNITY_TIMEZONE
): { startMs: number; endMs: number } | null {
  const startMs = parseZonedDateTimeMs(dateStr, startTime, timezone);
  if (!Number.isFinite(startMs)) return null;
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  const durationMin = endMin > startMin ? endMin - startMin : 24 * 60 - startMin + endMin;
  return {
    startMs,
    endMs: startMs + Math.max(15, durationMin) * 60 * 1000,
  };
}

export function hasScheduleOverlap(
  a: { date: string; startTime: string; endTime: string },
  b: { date: string; startTime: string; endTime: string }
): boolean {
  const boundsA = getIntervalUtcBounds(a.date, a.startTime, a.endTime);
  const boundsB = getIntervalUtcBounds(b.date, b.startTime, b.endTime);
  if (!boundsA || !boundsB) return false;
  return boundsA.startMs < boundsB.endMs && boundsB.startMs < boundsA.endMs;
}

export function sanitizePercentageConfig(
  raw?: Partial<TicketPercentageConfig>
): TicketPercentageConfig | undefined {
  if (!raw) return undefined;
  const isPending = Boolean(raw.isPendingNegotiation);
  const parsedPct =
    isPending || raw.percentage === null || raw.percentage === undefined
      ? null
      : Number(raw.percentage);

  const additionalShares = Array.isArray(raw.additionalShares)
    ? raw.additionalShares
        .filter((s) => s && typeof s.beneficiaryParty === 'string' && s.beneficiaryParty.trim().length > 0)
        .map((s) => ({
          beneficiaryParty: s.beneficiaryParty.trim(),
          ...(s.beneficiaryLabel?.trim() ? { beneficiaryLabel: s.beneficiaryLabel.trim() } : {}),
          percentage: Number(s.percentage),
        }))
    : undefined;

  return {
    percentage: parsedPct,
    isPendingNegotiation: isPending,
    beneficiaryParty: (raw.beneficiaryParty || 'musico').trim() || 'musico',
    ...(additionalShares && additionalShares.length > 0 ? { additionalShares } : {}),
    ...(raw.calculationBase
      ? { calculationBase: raw.calculationBase }
      : { calculationBase: 'ingresos_brutos' as const }),
    ...(raw.customCalculationBaseNote?.trim()
      ? { customCalculationBaseNote: raw.customCalculationBaseNote.trim() }
      : {}),
    includeServiceFees: Boolean(raw.includeServiceFees),
    promoTicketsPolicy: raw.promoTicketsPolicy || 'excluidas',
    refundsPolicy: raw.refundsPolicy || 'descontar_devoluciones',
    settlementTiming: raw.settlementTiming || 'post_evento_24h',
    currency: raw.currency === 'USD' ? 'USD' : 'ARS',
    ...(raw.minGuaranteedARS !== undefined && Number.isFinite(Number(raw.minGuaranteedARS))
      ? { minGuaranteedARS: Math.max(0, Number(raw.minGuaranteedARS)) }
      : {}),
    ...(raw.maxCapARS !== undefined && Number.isFinite(Number(raw.maxCapARS))
      ? { maxCapARS: Math.max(0, Number(raw.maxCapARS)) }
      : {}),
    ...(raw.notes?.trim() ? { notes: raw.notes.trim() } : {}),
  };
}

/**
 * Ensures economic fields never carry stale leftover values when switching modes.
 */
export function sanitizeEconomicTermsForMode(
  rawTerms: EconomicTerms,
  publicEntryMode: PublicEntryMode
): EconomicTerms {
  const mode: RemunerationMode = rawTerms.remunerationMode || 'fijo';
  const currency = rawTerms.currency === 'USD' ? 'USD' : 'ARS';
  const notes = rawTerms.notes?.trim() ? rawTerms.notes.trim() : undefined;

  if (mode === 'a_la_gorra') {
    return {
      remunerationMode: 'a_la_gorra',
      fixedCachetARS: 0,
      hatEnabled: true,
      currency,
      ...(notes ? { notes } : {}),
    };
  }

  if (mode === 'fijo') {
    return {
      remunerationMode: 'fijo',
      fixedCachetARS:
        rawTerms.fixedCachetARS !== undefined && Number.isFinite(Number(rawTerms.fixedCachetARS))
          ? Math.max(0, Number(rawTerms.fixedCachetARS))
          : 0,
      hatEnabled: false,
      currency,
      ...(notes ? { notes } : {}),
    };
  }

  if (mode === 'porcentaje_entradas') {
    return {
      remunerationMode: 'porcentaje_entradas',
      hatEnabled: false,
      percentageConfig: sanitizePercentageConfig(rawTerms.percentageConfig) || {
        percentage: null,
        isPendingNegotiation: true,
        beneficiaryParty: 'musico',
        calculationBase: 'ingresos_brutos',
        includeServiceFees: false,
        promoTicketsPolicy: 'excluidas',
        refundsPolicy: 'descontar_devoluciones',
        settlementTiming: 'post_evento_24h',
        currency,
      },
      currency,
      ...(notes ? { notes } : {}),
    };
  }

  if (mode === 'mixto') {
    const fixed =
      rawTerms.fixedCachetARS !== undefined &&
      rawTerms.fixedCachetARS !== null &&
      Number.isFinite(Number(rawTerms.fixedCachetARS)) &&
      Number(rawTerms.fixedCachetARS) > 0
        ? Number(rawTerms.fixedCachetARS)
        : undefined;
    const hatEnabled = Boolean(rawTerms.hatEnabled);
    const percentageConfig = rawTerms.percentageConfig
      ? sanitizePercentageConfig(rawTerms.percentageConfig)
      : undefined;

    return {
      remunerationMode: 'mixto',
      ...(fixed !== undefined ? { fixedCachetARS: fixed } : {}),
      hatEnabled,
      ...(percentageConfig ? { percentageConfig } : {}),
      currency,
      ...(notes ? { notes } : {}),
    };
  }

  // 'a_definir'
  return {
    remunerationMode: 'a_definir',
    hatEnabled: publicEntryMode === 'a_la_gorra',
    currency,
    ...(notes ? { notes } : {}),
  };
}

export function validateEconomicTerms(params: {
  terms: EconomicTerms;
  publicEntryMode: PublicEntryMode;
  ticketPriceARS: number;
  phase: 'opportunity_draft' | 'opportunity_publish' | 'proposal_submit' | 'confirm_agreement';
}): { valid: boolean; reason?: string } {
  const { terms, publicEntryMode, ticketPriceARS, phase } = params;

  if (!Number.isFinite(ticketPriceARS) || ticketPriceARS < 0) {
    return { valid: false, reason: 'El precio de entrada debe ser 0 o mayor.' };
  }

  if (publicEntryMode === 'a_la_gorra' && ticketPriceARS !== 0) {
    return {
      valid: false,
      reason: 'En modalidad "A la gorra", el precio de entrada debe quedar bloqueado en $ 0.',
    };
  }

  if (publicEntryMode === 'gratuita' && ticketPriceARS !== 0) {
    return {
      valid: false,
      reason: 'En entrada gratuita, el precio de entrada debe ser $ 0.',
    };
  }

  if (
    publicEntryMode === 'paga' &&
    ticketPriceARS <= 0 &&
    (phase === 'proposal_submit' || phase === 'confirm_agreement')
  ) {
    return {
      valid: false,
      reason: 'Si la entrada es paga, ingresá un precio mayor a $ 0 o elegí Entrada gratuita / A la gorra.',
    };
  }

  const mode = terms.remunerationMode;

  if (mode === 'a_definir') {
    if (phase === 'confirm_agreement') {
      return {
        valid: false,
        reason: 'No se puede confirmar un acuerdo sin definir la modalidad económica final.',
      };
    }
    return { valid: true };
  }

  if (mode === 'fijo') {
    if (phase !== 'opportunity_draft' && (!terms.fixedCachetARS || terms.fixedCachetARS <= 0)) {
      return { valid: false, reason: 'El caché fijo debe ser mayor a $ 0.' };
    }
    return { valid: true };
  }

  if (mode === 'a_la_gorra') {
    if (publicEntryMode === 'paga') {
      return {
        valid: false,
        reason: 'La remuneración exclusiva "A la gorra" requiere entrada a la gorra o gratuita ($ 0).',
      };
    }
    return { valid: true };
  }

  if (mode === 'porcentaje_entradas' || mode === 'mixto') {
    if (mode === 'mixto') {
      const hasFixed = Boolean(terms.fixedCachetARS && terms.fixedCachetARS > 0);
      const hasPct = Boolean(terms.percentageConfig);
      const hasHat = Boolean(terms.hatEnabled);
      const activeCount = Number(hasFixed) + Number(hasPct) + Number(hasHat);
      if (activeCount < 2) {
        return {
          valid: false,
          reason:
            'El modelo mixto requiere combinar al menos dos componentes (caché fijo, porcentaje de entradas o gorra).',
        };
      }
      if (hasHat && publicEntryMode === 'paga' && !hasFixed && !hasPct) {
        return {
          valid: false,
          reason: 'Combinación inválida para entrada paga.',
        };
      }
    }

    if (terms.percentageConfig) {
      const pct = terms.percentageConfig;
      if (pct.isPendingNegotiation) {
        if (phase === 'confirm_agreement' || phase === 'proposal_submit') {
          return {
            valid: false,
            reason:
              phase === 'proposal_submit'
                ? 'La propuesta del anfitrión debe indicar un porcentaje concreto de entradas.'
                : 'No se puede confirmar el acuerdo mientras el porcentaje siga pendiente de negociación.',
          };
        }
        return { valid: true };
      }

      if (
        pct.percentage === null ||
        pct.percentage === undefined ||
        typeof pct.percentage !== 'number' ||
        !Number.isFinite(pct.percentage) ||
        pct.percentage < 0 ||
        pct.percentage > 100
      ) {
        return {
          valid: false,
          reason: 'El porcentaje de entradas debe ser numérico entre 0% y 100%.',
        };
      }

      if (pct.calculationBase === 'otra_base_acordada' && !pct.customCalculationBaseNote?.trim()) {
        return {
          valid: false,
          reason: 'Especificá la base de cálculo acordada entre las partes.',
        };
      }

      const seenBeneficiaries = new Set<string>();
      const primaryKey = (pct.beneficiaryParty || 'musico').trim().toLowerCase();
      if (!primaryKey) {
        return { valid: false, reason: 'Indicá la parte beneficiaria del porcentaje.' };
      }
      seenBeneficiaries.add(primaryKey);

      let totalPercentage = pct.percentage;
      for (const share of pct.additionalShares || []) {
        const key = share.beneficiaryParty.trim().toLowerCase();
        if (seenBeneficiaries.has(key)) {
          return {
            valid: false,
            reason: `Beneficiario duplicado en distribución porcentual: ${share.beneficiaryParty}.`,
          };
        }
        seenBeneficiaries.add(key);
        if (!Number.isFinite(share.percentage) || share.percentage < 0 || share.percentage > 100) {
          return {
            valid: false,
            reason: 'Cada porcentaje asignado debe estar entre 0% y 100%.',
          };
        }
        totalPercentage += share.percentage;
      }

      if (totalPercentage > 100) {
        return {
          valid: false,
          reason: `La suma de porcentajes asignados (${totalPercentage}%) no puede superar el 100%.`,
        };
      }
    } else if (mode === 'porcentaje_entradas') {
      return {
        valid: false,
        reason: 'Configurá el porcentaje de entradas o marcá "Porcentaje a negociar entre músico y anfitrión".',
      };
    }
  }

  return { valid: true };
}

function formatBeneficiaryDisplayName(party?: string, label?: string): string {
  const custom = label?.trim();
  if (custom) return custom;
  const normalized = (party || 'musico').trim().toLowerCase();
  if (normalized === 'bar' || normalized === 'anfitrion' || normalized === 'anfitrión') {
    return 'el anfitrión';
  }
  if (normalized === 'musico' || normalized === 'músico') {
    return 'el músico';
  }
  return party?.trim() || 'el músico';
}

export function formatEconomicTermsSummary(terms?: EconomicTerms): string {
  if (!terms) return 'A definir';
  const parts: string[] = [];

  if (terms.remunerationMode === 'a_definir') {
    return 'A definir con el anfitrión';
  }
  if (terms.remunerationMode === 'a_la_gorra') {
    return 'A la gorra';
  }
  if (terms.fixedCachetARS && terms.fixedCachetARS > 0) {
    parts.push(`Caché fijo ${formatARS(terms.fixedCachetARS)}`);
  }
  if (terms.percentageConfig) {
    const pct = terms.percentageConfig;
    const primaryParty = (pct.beneficiaryParty || 'musico').trim().toLowerCase();
    const primaryName = formatBeneficiaryDisplayName(pct.beneficiaryParty);
    if (pct.isPendingNegotiation || pct.percentage === null || pct.percentage === undefined) {
      parts.push(`% de entradas para ${primaryName} (a negociar)`);
    } else if (!pct.additionalShares || pct.additionalShares.length === 0) {
      if (primaryParty === 'bar' || primaryParty === 'anfitrion' || primaryParty === 'anfitrión') {
        parts.push(`${pct.percentage}% de entradas para el anfitrión`);
      } else if (primaryParty === 'musico' || primaryParty === 'músico') {
        parts.push(`${pct.percentage}% de entradas para el músico`);
      } else {
        parts.push(`${pct.percentage}% de entradas para ${primaryName}`);
      }
    } else {
      const extraParts = pct.additionalShares.map(
        (s) => `${s.percentage}% ${formatBeneficiaryDisplayName(s.beneficiaryParty, s.beneficiaryLabel)}`
      );
      parts.push(`${pct.percentage}% de entradas para ${primaryName} (${extraParts.join(', ')})`);
    }
  }
  if (terms.hatEnabled && terms.remunerationMode === 'mixto') {
    parts.push('Gorra');
  }

  return parts.length > 0 ? parts.join(' + ') : REMUNERATION_MODE_LABELS[terms.remunerationMode];
}

export function formatEventOrBidRemuneration(params: {
  economicTerms?: EconomicTerms;
  amountARS?: number;
  cachetType?: CachetMode;
}): string {
  const { economicTerms, amountARS = 0, cachetType } = params;
  if (
    economicTerms?.remunerationMode === 'porcentaje_entradas' &&
    cachetType !== 'a_la_gorra' &&
    amountARS === 0
  ) {
    return formatEconomicTermsSummary(economicTerms);
  }
  return formatCachet(amountARS, cachetType);
}

export function isOpportunityExpired(
  opp: Pick<MusicianOpportunity, 'proposalsDeadlineAt' | 'desiredDate' | 'desiredEndDate' | 'desiredEndTime' | 'timezone' | 'status'>,
  nowMs: number = Date.now()
): boolean {
  if (opp.status === 'vencida') return true;
  if (isTerminalOpportunityStatus(opp.status)) return false;
  const deadlineMs = parseIsoWithDefaultOffsetMs(opp.proposalsDeadlineAt);
  if (Number.isFinite(deadlineMs) && nowMs > deadlineMs) {
    return true;
  }
  const effectiveEndDate = opp.desiredEndDate || opp.desiredDate;
  const endBounds = getIntervalUtcBounds(effectiveEndDate, opp.desiredEndTime || '23:59', opp.desiredEndTime || '23:59', opp.timezone);
  if (endBounds && nowMs >= endBounds.startMs) {
    return true;
  }
  return false;
}

export function isProposalExpired(
  prop: Pick<BarOpportunityProposal, 'expiresAt' | 'proposedDate' | 'proposedStartTime' | 'timezone' | 'status'>,
  nowMs: number = Date.now()
): boolean {
  if (prop.status === 'vencida') return true;
  if (
    prop.status === 'confirmada' ||
    prop.status === 'rechazada' ||
    prop.status === 'retirada' ||
    prop.status === 'no_disponible'
  ) {
    return false;
  }
  const expMs = parseIsoWithDefaultOffsetMs(prop.expiresAt);
  if (Number.isFinite(expMs) && nowMs > expMs) {
    return true;
  }
  const startMs = parseZonedDateTimeMs(prop.proposedDate, prop.proposedStartTime, prop.timezone);
  if (Number.isFinite(startMs) && nowMs >= startMs) {
    return true;
  }
  return false;
}

export function detectVenueScheduleConflict(params: {
  venueId: string;
  date: string;
  startTime: string;
  endTime: string;
  eventProposals: EventProposal[];
  excludeEventId?: string;
}): EventProposal | null {
  const { venueId, date, startTime, endTime, eventProposals, excludeEventId } = params;
  for (const ev of eventProposals) {
    if (excludeEventId && ev.id === excludeEventId) continue;
    if (ev.venueId !== venueId) continue;
    if (ev.status === 'cancelada' || ev.status === 'archivado') continue;
    if (hasScheduleOverlap({ date, startTime, endTime }, ev)) {
      return ev;
    }
  }
  return null;
}

export function detectMusicianScheduleConflict(params: {
  musicianId: string;
  date: string;
  startTime: string;
  endTime: string;
  eventProposals: EventProposal[];
  excludeEventId?: string;
}): EventProposal | null {
  const { musicianId, date, startTime, endTime, eventProposals, excludeEventId } = params;
  for (const ev of eventProposals) {
    if (excludeEventId && ev.id === excludeEventId) continue;
    if (ev.status === 'cancelada' || ev.status === 'archivado') continue;
    const confirmedSlots = ev.slots.filter(
      (s) => s.assignedMusicianId === musicianId && s.status === 'confirmado'
    );
    for (const slot of confirmedSlots) {
      if (
        hasScheduleOverlap(
          { date, startTime, endTime },
          { date: ev.date, startTime: slot.startTime || ev.startTime, endTime: slot.endTime || ev.endTime }
        )
      ) {
        return ev;
      }
    }
  }
  return null;
}

function buildAuditEntry(params: {
  actorRole: UserRole | 'sistema';
  actorId: string;
  actorName: string;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  previousCachetARS?: number;
  newCachetARS?: number;
  previousPercentage?: number | null;
  newPercentage?: number | null;
  previousCalculationBase?: string;
  newCalculationBase?: string;
  proposalId?: string;
  proposalVersion?: number;
  venueId?: string;
  reason?: string;
  nowIso: string;
}): OpportunityAuditEntry {
  return {
    id: makeUniqueId('audit'),
    timestamp: params.nowIso,
    actorRole: params.actorRole,
    actorId: params.actorId,
    actorName: params.actorName,
    action: params.action,
    ...(params.previousStatus ? { previousStatus: params.previousStatus } : {}),
    ...(params.newStatus ? { newStatus: params.newStatus } : {}),
    ...(params.previousCachetARS !== undefined ? { previousCachetARS: params.previousCachetARS } : {}),
    ...(params.newCachetARS !== undefined ? { newCachetARS: params.newCachetARS } : {}),
    ...(params.previousPercentage !== undefined ? { previousPercentage: params.previousPercentage } : {}),
    ...(params.newPercentage !== undefined ? { newPercentage: params.newPercentage } : {}),
    ...(params.previousCalculationBase ? { previousCalculationBase: params.previousCalculationBase } : {}),
    ...(params.newCalculationBase ? { newCalculationBase: params.newCalculationBase } : {}),
    ...(params.proposalId ? { proposalId: params.proposalId } : {}),
    ...(params.proposalVersion !== undefined ? { proposalVersion: params.proposalVersion } : {}),
    ...(params.venueId ? { venueId: params.venueId } : {}),
    ...(params.reason ? { reason: params.reason } : {}),
  };
}

export interface CreateOpportunityInput {
  musicianId: string;
  musicianName: string;
  musicianAvatar?: string;
  musicianRatingSnapshot?: MusicianRatingSnapshot;
  ownerUid?: string;
  title: string;
  description?: string;
  genreOrType?: string;
  desiredDate?: string;
  desiredEndDate?: string;
  desiredStartTime?: string;
  desiredEndTime?: string;
  proposedDates?: ProposedDateOption[];
  demoLinks?: string[];
  estimatedDurationMinutes?: number;
  membersCount: number;
  technicalRequirements: string;
  estimatedCapacity?: number;
  publicEntryMode: PublicEntryMode;
  expectedTicketPriceARS: number;
  expectedEconomicTerms: EconomicTerms;
  proposalsDeadlineAt?: string;
  timezone?: string;
  visibility?: OpportunityVisibility;
  preferredNeighborhoods?: NeighborhoodBA[];
  publishImmediately: boolean;
}

function isValidHttpUrl(url: string): boolean {
  return /^https?:\/\/\S+\.\S+/i.test(url.trim()) || /^https?:\/\/localhost/i.test(url.trim());
}

export function createMusicianOpportunityState(params: {
  input: CreateOpportunityInput;
  actorMusicianId: string;
  nowMs?: number;
}): { ok: boolean; opportunity?: MusicianOpportunity; reason?: string } {
  const { input, actorMusicianId, nowMs = Date.now() } = params;
  const timezone = input.timezone || DEFAULT_OPPORTUNITY_TIMEZONE;

  // Identity guardrail (BRD 9.1): musician can only create for their own active musician/band profile
  if (!input.musicianId || input.musicianId !== actorMusicianId) {
    return {
      ok: false,
      reason: 'Un músico solo puede crear oportunidades en nombre propio o de su agrupación activa.',
    };
  }

  if (!input.title.trim()) {
    return { ok: false, reason: 'Ingresá un título para el evento.' };
  }

  const musicianModeCheck = canMusicianUseEntryMode(
    input.publicEntryMode,
    input.expectedTicketPriceARS
  );
  if (!musicianModeCheck.ok) {
    return { ok: false, reason: musicianModeCheck.reason };
  }

  const membersCount = Math.round(Number(input.membersCount) || 0);
  if (membersCount < 1 || membersCount > 50) {
    return { ok: false, reason: 'Indicá cuántos músicos integran el show (entre 1 y 50).' };
  }

  const techReq = (input.technicalRequirements || '').trim();
  if (!techReq) {
    return { ok: false, reason: 'Indicá qué equipamiento lleva la banda o requerimientos técnicos.' };
  }

  // Validate demo links (1 to 3 links when provided by form)
  let cleanDemoLinks: string[] | undefined;
  if (input.demoLinks !== undefined) {
    const cleaned = input.demoLinks.map((u) => u.trim()).filter((u) => u.length > 0);
    if (cleaned.length < 1 || cleaned.length > 3) {
      return {
        ok: false,
        reason: 'Ingresá entre 1 y 3 links a demos de canciones.',
      };
    }
    const invalidLink = cleaned.find((u) => !isValidHttpUrl(u));
    if (invalidLink) {
      return {
        ok: false,
        reason: `El link de demo "${invalidLink}" debe ser una URL válida que empiece con http:// o https://.`,
      };
    }
    cleanDemoLinks = cleaned;
  }

  // Normalize & validate proposedDates (1..3 dates, 1..3 slots each) or legacy single desiredDate
  let normalizedProposedDates: ProposedDateOption[];
  if (input.proposedDates !== undefined) {
    if (!Array.isArray(input.proposedDates) || input.proposedDates.length < 1 || input.proposedDates.length > 3) {
      return {
        ok: false,
        reason: 'Proponé entre 1 y 3 fechas posibles para el evento.',
      };
    }
    const seenDates = new Set<string>();
    normalizedProposedDates = [];
    for (let dIdx = 0; dIdx < input.proposedDates.length; dIdx++) {
      const dateOpt = input.proposedDates[dIdx];
      const dateStr = (dateOpt.date || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return { ok: false, reason: `La fecha propuesta #${dIdx + 1} no es válida.` };
      }
      if (seenDates.has(dateStr)) {
        return { ok: false, reason: `La fecha ${dateStr} está repetida; elegí fechas distintas.` };
      }
      seenDates.add(dateStr);

      if (!Array.isArray(dateOpt.slots) || dateOpt.slots.length < 1 || dateOpt.slots.length > 3) {
        return {
          ok: false,
          reason: `Cada fecha debe incluir entre 1 y 3 horarios posibles (${dateStr}).`,
        };
      }
      const cleanSlots = [];
      for (let sIdx = 0; sIdx < dateOpt.slots.length; sIdx++) {
        const slot = dateOpt.slots[sIdx];
        const bounds = getIntervalUtcBounds(dateStr, slot.startTime, slot.endTime, timezone);
        if (!bounds) {
          return { ok: false, reason: `El horario #${sIdx + 1} de la fecha ${dateStr} no es válido.` };
        }
        if (bounds.startMs <= nowMs) {
          return {
            ok: false,
            reason: `La fecha y horario (${dateStr} ${slot.startTime}) debe ser futura.`,
          };
        }
        cleanSlots.push({
          id: slot.id || `slot-${dIdx + 1}-${sIdx + 1}`,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
      }
      normalizedProposedDates.push({
        id: dateOpt.id || `date-${dIdx + 1}`,
        date: dateStr,
        slots: cleanSlots,
      });
    }
    normalizedProposedDates.sort((a, b) => a.date.localeCompare(b.date));
  } else {
    const desiredDate = (input.desiredDate || '').trim();
    const desiredStartTime = input.desiredStartTime || '21:00';
    const desiredEndTime = input.desiredEndTime || '23:00';
    const endDate = input.desiredEndDate?.trim() || desiredDate;
    const startBounds = getIntervalUtcBounds(desiredDate, desiredStartTime, desiredEndTime, timezone);
    const endBounds = getIntervalUtcBounds(endDate, desiredStartTime, desiredEndTime, timezone);
    if (!startBounds || !endBounds) {
      return { ok: false, reason: 'Indicá fecha y horario deseados válidos.' };
    }
    if (endBounds.endMs <= nowMs) {
      return {
        ok: false,
        reason: 'No se puede crear una oportunidad con fecha y horario completamente pasados.',
      };
    }
    normalizedProposedDates = [
      {
        id: 'date-1',
        date: desiredDate,
        slots: [{ id: 'slot-1-1', startTime: desiredStartTime, endTime: desiredEndTime }],
      },
    ];
  }

  const primaryDate = normalizedProposedDates[0];
  const lastDate = normalizedProposedDates[normalizedProposedDates.length - 1];
  const derivedDesiredDate = input.desiredDate?.trim() || primaryDate.date;
  const derivedDesiredEndDate =
    input.desiredEndDate?.trim() || (lastDate.date !== primaryDate.date ? lastDate.date : undefined);
  const derivedStartTime = input.desiredStartTime || primaryDate.slots[0].startTime;
  const derivedEndTime = input.desiredEndTime || primaryDate.slots[0].endTime;

  const derivedDeadlineAt =
    input.proposalsDeadlineAt?.trim() || `${lastDate.date}T23:59:00-03:00`;

  const deadlineMs = parseIsoWithDefaultOffsetMs(derivedDeadlineAt);
  if (!Number.isFinite(deadlineMs) || deadlineMs <= nowMs) {
    return {
      ok: false,
      reason: 'La fecha límite para recibir propuestas debe ser futura.',
    };
  }

  const normalizedTerms = sanitizeEconomicTermsForMode(
    input.expectedEconomicTerms,
    input.publicEntryMode
  );
  const normalizedTicketPrice =
    input.publicEntryMode === 'a_la_gorra' || input.publicEntryMode === 'gratuita'
      ? 0
      : Math.max(0, Number(input.expectedTicketPriceARS) || 0);

  const econCheck = validateEconomicTerms({
    terms: normalizedTerms,
    publicEntryMode: input.publicEntryMode,
    ticketPriceARS: normalizedTicketPrice,
    phase: input.publishImmediately ? 'opportunity_publish' : 'opportunity_draft',
  });
  if (!econCheck.valid) {
    return { ok: false, reason: econCheck.reason };
  }

  const firstBounds = getIntervalUtcBounds(derivedDesiredDate, derivedStartTime, derivedEndTime, timezone);
  const derivedDurationMinutes = firstBounds
    ? Math.max(15, Math.min(600, Math.round((firstBounds.endMs - firstBounds.startMs) / 60000)))
    : 90;

  const nowIso = new Date(nowMs).toISOString();
  const initialStatus: MusicianOpportunityStatus = input.publishImmediately ? 'publicada' : 'borrador';
  const cleanDescription =
    input.description?.trim() ||
    `${membersCount} ${membersCount === 1 ? 'músico' : 'músicos'} · Equipamiento: ${techReq}`;

  const opportunity: MusicianOpportunity = {
    id: makeUniqueId('opp', nowMs),
    musicianId: input.musicianId,
    musicianName: input.musicianName,
    ...(input.musicianAvatar ? { musicianAvatar: input.musicianAvatar } : {}),
    ...(input.musicianRatingSnapshot ? { musicianRatingSnapshot: input.musicianRatingSnapshot } : {}),
    ...(input.ownerUid ? { ownerUid: input.ownerUid } : {}),
    title: input.title.trim(),
    description: cleanDescription,
    genreOrType: input.genreOrType?.trim() || 'Música en vivo',
    desiredDate: derivedDesiredDate,
    ...(derivedDesiredEndDate ? { desiredEndDate: derivedDesiredEndDate } : {}),
    desiredStartTime: derivedStartTime,
    desiredEndTime: derivedEndTime,
    proposedDates: normalizedProposedDates,
    ...(cleanDemoLinks ? { demoLinks: cleanDemoLinks } : {}),
    estimatedDurationMinutes: Math.max(
      15,
      Math.min(600, Math.round(Number(input.estimatedDurationMinutes) || derivedDurationMinutes))
    ),
    membersCount,
    technicalRequirements: techReq,
    estimatedCapacity: Math.max(1, Math.min(10000, Math.round(Number(input.estimatedCapacity) || 80))),
    publicEntryMode: input.publicEntryMode,
    expectedTicketPriceARS: normalizedTicketPrice,
    expectedEconomicTerms: normalizedTerms,
    proposalsDeadlineAt: derivedDeadlineAt,
    timezone,
    visibility: input.visibility || 'todos_bares',
    ...(input.preferredNeighborhoods && input.preferredNeighborhoods.length > 0
      ? { preferredNeighborhoods: input.preferredNeighborhoods }
      : {}),
    status: initialStatus,
    ...(input.publishImmediately ? { publishedAt: nowIso } : {}),
    auditTrail: [
      buildAuditEntry({
        actorRole: 'musico',
        actorId: input.musicianId,
        actorName: input.musicianName,
        action: input.publishImmediately ? 'Oportunidad creada y publicada para anfitriones' : 'Oportunidad guardada como borrador',
        newStatus: initialStatus,
        newCachetARS: normalizedTerms.fixedCachetARS,
        newPercentage: normalizedTerms.percentageConfig?.percentage ?? null,
        newCalculationBase: normalizedTerms.percentageConfig?.calculationBase,
        nowIso,
      }),
    ],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { ok: true, opportunity };
}

export function publishMusicianOpportunityTransition(params: {
  opportunity: MusicianOpportunity;
  actorMusicianId: string;
  actorName: string;
  nowMs?: number;
}): { ok: boolean; updatedOpportunity?: MusicianOpportunity; reason?: string } {
  const { opportunity, actorMusicianId, actorName, nowMs = Date.now() } = params;
  if (opportunity.musicianId !== actorMusicianId) {
    return { ok: false, reason: 'Solo el músico creador puede publicar esta oportunidad.' };
  }
  if (opportunity.status !== 'borrador') {
    return { ok: false, reason: 'Solo una oportunidad en borrador puede publicarse.' };
  }
  if (isOpportunityExpired(opportunity, nowMs)) {
    return { ok: false, reason: 'La fecha u hora límite ya venció; actualizala antes de publicar.' };
  }
  const musicianModeCheck = canMusicianUseEntryMode(
    opportunity.publicEntryMode,
    opportunity.expectedTicketPriceARS
  );
  if (!musicianModeCheck.ok) {
    return { ok: false, reason: musicianModeCheck.reason };
  }
  const econCheck = validateEconomicTerms({
    terms: opportunity.expectedEconomicTerms,
    publicEntryMode: opportunity.publicEntryMode,
    ticketPriceARS: opportunity.expectedTicketPriceARS,
    phase: 'opportunity_publish',
  });
  if (!econCheck.valid) {
    return { ok: false, reason: econCheck.reason };
  }
  const nowIso = new Date(nowMs).toISOString();
  return {
    ok: true,
    updatedOpportunity: {
      ...opportunity,
      status: 'publicada',
      publishedAt: nowIso,
      updatedAt: nowIso,
      auditTrail: [
        ...opportunity.auditTrail,
        buildAuditEntry({
          actorRole: 'musico',
          actorId: actorMusicianId,
          actorName,
          action: 'Oportunidad publicada para anfitriones',
          previousStatus: opportunity.status,
          newStatus: 'publicada',
          nowIso,
        }),
      ],
    },
  };
}

export function withdrawMusicianOpportunityTransition(params: {
  opportunity: MusicianOpportunity;
  proposals: BarOpportunityProposal[];
  actorMusicianId: string;
  actorName: string;
  reason?: string;
  nowMs?: number;
}): {
  ok: boolean;
  updatedOpportunity?: MusicianOpportunity;
  updatedProposals?: BarOpportunityProposal[];
  reason?: string;
} {
  const { opportunity, proposals, actorMusicianId, actorName, reason, nowMs = Date.now() } = params;
  if (opportunity.musicianId !== actorMusicianId) {
    return { ok: false, reason: 'Solo el músico creador puede retirar esta oportunidad.' };
  }
  if (isTerminalOpportunityStatus(opportunity.status)) {
    return { ok: false, reason: 'Esta oportunidad ya se encuentra cerrada.' };
  }
  const nowIso = new Date(nowMs).toISOString();
  const cleanReason = reason?.trim() || 'Retirada y archivada por el músico';

  const updatedProposals = proposals.map((p) => {
    if (
      p.opportunityId !== opportunity.id ||
      p.status === 'confirmada' ||
      p.status === 'rechazada' ||
      p.status === 'retirada' ||
      p.status === 'vencida'
    ) {
      return p;
    }
    return {
      ...p,
      status: 'no_disponible' as const,
      unavailableReason: `Oportunidad retirada y archivada por el músico (${cleanReason})`,
      updatedAt: nowIso,
    };
  });

  return {
    ok: true,
    updatedProposals,
    updatedOpportunity: {
      ...opportunity,
      status: 'archivada',
      withdrawalReason: cleanReason,
      updatedAt: nowIso,
      auditTrail: [
        ...opportunity.auditTrail,
        buildAuditEntry({
          actorRole: 'musico',
          actorId: actorMusicianId,
          actorName,
          action: 'Oportunidad retirada y archivada para todos por el músico',
          previousStatus: opportunity.status,
          newStatus: 'archivada',
          reason: cleanReason,
          nowIso,
        }),
      ],
    },
  };
}

export function closeOpportunityWithoutAgreementTransition(params: {
  opportunity: MusicianOpportunity;
  proposals: BarOpportunityProposal[];
  actorMusicianId: string;
  actorName: string;
  reason?: string;
  nowMs?: number;
}): {
  ok: boolean;
  updatedOpportunity?: MusicianOpportunity;
  updatedProposals?: BarOpportunityProposal[];
  reason?: string;
} {
  const { opportunity, proposals, actorMusicianId, actorName, reason, nowMs = Date.now() } = params;
  if (opportunity.musicianId !== actorMusicianId) {
    return { ok: false, reason: 'Solo el músico creador puede cerrar esta oportunidad.' };
  }
  if (isTerminalOpportunityStatus(opportunity.status)) {
    return { ok: false, reason: 'Esta oportunidad ya se encuentra cerrada.' };
  }
  const nowIso = new Date(nowMs).toISOString();
  const cleanReason = reason?.trim() || 'Cerrada sin acuerdo';

  const updatedProposals = proposals.map((p) => {
    if (
      p.opportunityId !== opportunity.id ||
      p.status === 'confirmada' ||
      p.status === 'rechazada' ||
      p.status === 'retirada' ||
      p.status === 'vencida'
    ) {
      return p;
    }
    return {
      ...p,
      status: 'no_disponible' as const,
      unavailableReason: `Oportunidad cerrada sin acuerdo: ${cleanReason}`,
      updatedAt: nowIso,
    };
  });

  return {
    ok: true,
    updatedProposals,
    updatedOpportunity: {
      ...opportunity,
      status: 'cerrada_sin_acuerdo',
      cancellationReason: cleanReason,
      updatedAt: nowIso,
      auditTrail: [
        ...opportunity.auditTrail,
        buildAuditEntry({
          actorRole: 'musico',
          actorId: actorMusicianId,
          actorName,
          action: 'Oportunidad cerrada sin acuerdo',
          previousStatus: opportunity.status,
          newStatus: 'cerrada_sin_acuerdo',
          reason: cleanReason,
          nowIso,
        }),
      ],
    },
  };
}

export function submitBarProposalTransition(params: {
  opportunity: MusicianOpportunity;
  venue: VenueProfile;
  barOwnerId: string;
  barOwnerName: string;
  ownerUid?: string;
  ownedVenueIds: Set<string>;
  proposedDate: string;
  proposedStartTime: string;
  proposedEndTime: string;
  publicEntryMode: PublicEntryMode;
  ticketPriceARS: number;
  economicTerms: EconomicTerms;
  additionalConditions: string;
  expiresAt: string;
  note?: string;
  barDecision?: 'aceptar_todo' | 'contraofertar_pago';
  eventProposals: EventProposal[];
  existingProposals?: BarOpportunityProposal[];
  nowMs?: number;
}): {
  ok: boolean;
  proposal?: BarOpportunityProposal;
  updatedOpportunity?: MusicianOpportunity;
  reason?: string;
} {
  const {
    opportunity,
    venue,
    barOwnerId,
    barOwnerName,
    ownerUid,
    ownedVenueIds,
    proposedDate,
    proposedStartTime,
    proposedEndTime,
    publicEntryMode,
    ticketPriceARS,
    economicTerms,
    additionalConditions,
    expiresAt,
    note,
    barDecision,
    eventProposals,
    existingProposals,
    nowMs = Date.now(),
  } = params;

  if (!venue || !venue.id || !ownedVenueIds.has(venue.id)) {
    return {
      ok: false,
      reason: 'Debés seleccionar un local propio perteneciente a tu cuenta de anfitrión.',
    };
  }

  const duplicatePending = existingProposals?.find(
    (p) =>
      p.opportunityId === opportunity.id &&
      p.venueId === venue.id &&
      ACTIVE_BAR_PROPOSAL_STATUSES.has(p.status) &&
      !isProposalExpired(p, nowMs)
  );
  if (duplicatePending) {
    return {
      ok: false,
      reason: `Ya tenés una propuesta pendiente o en curso (${BAR_PROPOSAL_STATUS_LABELS[duplicatePending.status]}) con "${venue.name}" para esta oportunidad.`,
    };
  }

  if (opportunity.status === 'borrador') {
    return { ok: false, reason: 'Esta oportunidad aún es un borrador privado.' };
  }

  if (!ACTIVE_OPPORTUNITY_STATUSES.has(opportunity.status) && opportunity.status !== 'propuesta_seleccionada') {
    return {
      ok: false,
      reason: `La oportunidad está en estado "${OPPORTUNITY_STATUS_LABELS[opportunity.status]}" y no admite nuevas propuestas.`,
    };
  }

  if (isOpportunityExpired(opportunity, nowMs)) {
    return {
      ok: false,
      reason: 'Venció la fecha límite para recibir propuestas en esta oportunidad.',
    };
  }

  // Enforce selecting one of the musician's proposed date+time options when proposedDates exist
  if (opportunity.proposedDates && opportunity.proposedDates.length > 0) {
    const matchedDate = opportunity.proposedDates.find((d) => d.date === proposedDate);
    const matchedSlot = matchedDate?.slots.find(
      (s) => s.startTime === proposedStartTime && s.endTime === proposedEndTime
    );
    if (!matchedDate || !matchedSlot) {
      return {
        ok: false,
        reason: 'Elegí una de las fechas y horarios propuestos por el músico.',
      };
    }
  }

  const propBounds = getIntervalUtcBounds(proposedDate, proposedStartTime, proposedEndTime, opportunity.timezone);
  if (!propBounds || propBounds.startMs <= nowMs) {
    return { ok: false, reason: 'La fecha y horario propuestos deben ser futuros.' };
  }

  const expMs = parseIsoWithDefaultOffsetMs(expiresAt);
  if (!Number.isFinite(expMs) || expMs <= nowMs) {
    return { ok: false, reason: 'El vencimiento de la propuesta debe ser posterior a ahora.' };
  }

  const normalizedTerms = sanitizeEconomicTermsForMode(economicTerms, publicEntryMode);
  const normalizedTicketPrice =
    publicEntryMode === 'a_la_gorra' || publicEntryMode === 'gratuita'
      ? 0
      : Math.max(0, Number(ticketPriceARS) || 0);

  const econCheck = validateEconomicTerms({
    terms: normalizedTerms,
    publicEntryMode,
    ticketPriceARS: normalizedTicketPrice,
    phase: 'proposal_submit',
  });
  if (!econCheck.valid) {
    return { ok: false, reason: econCheck.reason };
  }

  const venueClash = detectVenueScheduleConflict({
    venueId: venue.id,
    date: proposedDate,
    startTime: proposedStartTime,
    endTime: proposedEndTime,
    eventProposals,
  });
  if (venueClash) {
    return {
      ok: false,
      reason: `Tu local "${venue.name}" ya tiene otro evento ("${venueClash.title}") en ese horario.`,
    };
  }

  const musicianClash = detectMusicianScheduleConflict({
    musicianId: opportunity.musicianId,
    date: proposedDate,
    startTime: proposedStartTime,
    endTime: proposedEndTime,
    eventProposals,
  });
  if (musicianClash) {
    return {
      ok: false,
      reason: `${opportunity.musicianName} ya tiene una presentación confirmada ("${musicianClash.title}") en ese horario.`,
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const propId = makeUniqueId('bprop', nowMs);
  const resolvedDecision = barDecision || 'aceptar_todo';
  const v1: BarProposalVersion = {
    version: 1,
    actor: 'bar',
    actorId: barOwnerId,
    actorName: barOwnerName,
    proposedDate,
    proposedStartTime,
    proposedEndTime,
    publicEntryMode,
    ticketPriceARS: normalizedTicketPrice,
    economicTerms: normalizedTerms,
    additionalConditions: additionalConditions.trim(),
    expiresAt,
    barDecision: resolvedDecision,
    note:
      note?.trim() ||
      (resolvedDecision === 'aceptar_todo'
        ? `${venue.name} aceptó fecha, horario y modalidad de pago`
        : `${venue.name} eligió fecha/horario y contrapropuso modalidad de pago`),
    createdAt: nowIso,
  };

  const proposal: BarOpportunityProposal = {
    id: propId,
    opportunityId: opportunity.id,
    barOwnerId,
    barOwnerName,
    ...(ownerUid ? { ownerUid } : {}),
    venueId: venue.id,
    venueName: venue.name,
    venueAddress: venue.address,
    venueNeighborhood: venue.neighborhood,
    venueCapacity: venue.capacity,
    proposedDate,
    proposedStartTime,
    proposedEndTime,
    publicEntryMode,
    ticketPriceARS: normalizedTicketPrice,
    economicTerms: normalizedTerms,
    additionalConditions: additionalConditions.trim(),
    expiresAt,
    timezone: opportunity.timezone,
    currentVersion: 1,
    status: 'enviada',
    acceptedByBarVersion: 1,
    versions: [v1],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextOppStatus: MusicianOpportunityStatus =
    opportunity.status === 'publicada' ? 'con_propuestas' : opportunity.status;

  const updatedOpportunity: MusicianOpportunity = {
    ...opportunity,
    status: nextOppStatus,
    updatedAt: nowIso,
    auditTrail: [
      ...opportunity.auditTrail,
      buildAuditEntry({
        actorRole: 'bar',
        actorId: barOwnerId,
        actorName: barOwnerName,
        action:
          resolvedDecision === 'aceptar_todo'
            ? `Propuesta v1 enviada por ${venue.name} (aceptó fecha, horario y pago)`
            : `Propuesta v1 enviada por ${venue.name} (contraoferta de modalidad de pago)`,
        previousStatus: opportunity.status,
        newStatus: nextOppStatus,
        newCachetARS: normalizedTerms.fixedCachetARS,
        newPercentage: normalizedTerms.percentageConfig?.percentage ?? null,
        newCalculationBase: normalizedTerms.percentageConfig?.calculationBase,
        proposalId: propId,
        proposalVersion: 1,
        venueId: venue.id,
        nowIso,
      }),
    ],
  };

  return { ok: true, proposal, updatedOpportunity };
}

export function counterBarProposalTransition(params: {
  opportunity: MusicianOpportunity;
  proposal: BarOpportunityProposal;
  actor: 'bar' | 'musico';
  actorId: string;
  actorName: string;
  proposedDate: string;
  proposedStartTime: string;
  proposedEndTime: string;
  publicEntryMode: PublicEntryMode;
  ticketPriceARS: number;
  economicTerms: EconomicTerms;
  additionalConditions: string;
  expiresAt?: string;
  note: string;
  eventProposals: EventProposal[];
  nowMs?: number;
}): {
  ok: boolean;
  updatedProposal?: BarOpportunityProposal;
  updatedOpportunity?: MusicianOpportunity;
  reason?: string;
} {
  const {
    opportunity,
    proposal,
    actor,
    actorId,
    actorName,
    proposedDate,
    proposedStartTime,
    proposedEndTime,
    publicEntryMode,
    ticketPriceARS,
    economicTerms,
    additionalConditions,
    expiresAt,
    note,
    eventProposals,
    nowMs = Date.now(),
  } = params;

  if (actor === 'musico' && opportunity.musicianId !== actorId) {
    return { ok: false, reason: 'Solo el músico creador de la oportunidad puede contraofertar.' };
  }
  if (actor === 'bar' && proposal.barOwnerId !== actorId) {
    return { ok: false, reason: 'Solo el anfitrión emisor de la propuesta puede contraofertar.' };
  }

  if (isTerminalOpportunityStatus(opportunity.status)) {
    return { ok: false, reason: 'Esta oportunidad está cerrada y no admite nuevas contraofertas.' };
  }
  if (
    proposal.status === 'rechazada' ||
    proposal.status === 'retirada' ||
    proposal.status === 'confirmada' ||
    proposal.status === 'no_disponible' ||
    proposal.status === 'vencida'
  ) {
    return {
      ok: false,
      reason: `La propuesta está "${BAR_PROPOSAL_STATUS_LABELS[proposal.status]}" y no puede contraofertarse.`,
    };
  }
  if (isProposalExpired(proposal, nowMs)) {
    return { ok: false, reason: 'Esta propuesta ya venció.' };
  }

  if (actor === 'musico' && proposal.status === 'contraoferta_musico') {
    return {
      ok: false,
      reason: 'Ya enviaste una contraoferta; esperá la respuesta del anfitrión.',
    };
  }
  if (actor === 'bar' && (proposal.status === 'enviada' || proposal.status === 'contraoferta_bar')) {
    return {
      ok: false,
      reason: 'Ya enviaste tu propuesta; esperá la revisión del músico.',
    };
  }

  // Keep the Bar's chosen date & time locked during payment negotiation
  const effectiveDate = actor === 'musico' ? proposal.proposedDate : proposedDate;
  const effectiveStartTime = actor === 'musico' ? proposal.proposedStartTime : proposedStartTime;
  const effectiveEndTime = actor === 'musico' ? proposal.proposedEndTime : proposedEndTime;

  if (
    actor === 'musico' &&
    proposal.publicEntryMode !== 'paga' &&
    (publicEntryMode === 'paga' || Number(ticketPriceARS) > 0)
  ) {
    return {
      ok: false,
      reason:
        'Solo los anfitriones pueden definir entradas pagas para publicar en cartelera. Como músico solo podés proponer eventos gratuitos o a la gorra ($ 0).',
    };
  }

  const normalizedTerms = sanitizeEconomicTermsForMode(economicTerms, publicEntryMode);
  const normalizedTicketPrice =
    publicEntryMode === 'a_la_gorra' || publicEntryMode === 'gratuita'
      ? 0
      : Math.max(0, Number(ticketPriceARS) || 0);

  const econCheck = validateEconomicTerms({
    terms: normalizedTerms,
    publicEntryMode,
    ticketPriceARS: normalizedTicketPrice,
    phase: 'proposal_submit',
  });
  if (!econCheck.valid) {
    return { ok: false, reason: econCheck.reason };
  }

  const venueClash = detectVenueScheduleConflict({
    venueId: proposal.venueId,
    date: effectiveDate,
    startTime: effectiveStartTime,
    endTime: effectiveEndTime,
    eventProposals,
  });
  if (venueClash) {
    return {
      ok: false,
      reason: `El local "${proposal.venueName}" ya tiene otro evento ("${venueClash.title}") en ese horario.`,
    };
  }

  const musicianClash = detectMusicianScheduleConflict({
    musicianId: opportunity.musicianId,
    date: effectiveDate,
    startTime: effectiveStartTime,
    endTime: effectiveEndTime,
    eventProposals,
  });
  if (musicianClash) {
    return {
      ok: false,
      reason: `${opportunity.musicianName} ya tiene un show confirmado ("${musicianClash.title}") en ese horario.`,
    };
  }

  const nextVersionNum = proposal.currentVersion + 1;
  const nowIso = new Date(nowMs).toISOString();
  const nextExpiresAt = expiresAt || proposal.expiresAt;

  const newVersion: BarProposalVersion = {
    version: nextVersionNum,
    actor,
    actorId,
    actorName,
    proposedDate: effectiveDate,
    proposedStartTime: effectiveStartTime,
    proposedEndTime: effectiveEndTime,
    publicEntryMode,
    ticketPriceARS: normalizedTicketPrice,
    economicTerms: normalizedTerms,
    additionalConditions: additionalConditions.trim(),
    expiresAt: nextExpiresAt,
    note: note.trim() || `Contraoferta v${nextVersionNum}`,
    createdAt: nowIso,
  };

  const nextStatus: BarProposalStatus =
    actor === 'musico' ? 'contraoferta_musico' : 'contraoferta_bar';

  const prevTerms = proposal.economicTerms;

  // Bar countering v3 pre-commits Bar to v3 so Musician holds final approval.
  // Musician countering v2 clears both flags so Bar responds first and Musician ALWAYS retains final approval.
  const updatedProposal: BarOpportunityProposal = {
    ...proposal,
    proposedDate: effectiveDate,
    proposedStartTime: effectiveStartTime,
    proposedEndTime: effectiveEndTime,
    publicEntryMode,
    ticketPriceARS: normalizedTicketPrice,
    economicTerms: normalizedTerms,
    additionalConditions: additionalConditions.trim(),
    expiresAt: nextExpiresAt,
    currentVersion: nextVersionNum,
    status: nextStatus,
    acceptedByMusicianVersion: undefined,
    acceptedByBarVersion: actor === 'bar' ? nextVersionNum : undefined,
    versions: [...proposal.versions, newVersion],
    updatedAt: nowIso,
  };

  const updatedOpportunity: MusicianOpportunity = {
    ...opportunity,
    status: 'en_negociacion',
    updatedAt: nowIso,
    auditTrail: [
      ...opportunity.auditTrail,
      buildAuditEntry({
        actorRole: actor,
        actorId,
        actorName,
        action: `Contraoferta v${nextVersionNum} (${actor === 'musico' ? 'Músico' : proposal.venueName})`,
        previousStatus: proposal.status,
        newStatus: nextStatus,
        previousCachetARS: prevTerms.fixedCachetARS,
        newCachetARS: normalizedTerms.fixedCachetARS,
        previousPercentage: prevTerms.percentageConfig?.percentage ?? null,
        newPercentage: normalizedTerms.percentageConfig?.percentage ?? null,
        previousCalculationBase: prevTerms.percentageConfig?.calculationBase,
        newCalculationBase: normalizedTerms.percentageConfig?.calculationBase,
        proposalId: proposal.id,
        proposalVersion: nextVersionNum,
        venueId: proposal.venueId,
        reason: note.trim() || undefined,
        nowIso,
      }),
    ],
  };

  return { ok: true, updatedProposal, updatedOpportunity };
}

export function rejectBarProposalTransition(params: {
  opportunity: MusicianOpportunity;
  proposal: BarOpportunityProposal;
  actor: 'bar' | 'musico';
  actorId: string;
  actorName: string;
  reason?: string;
  nowMs?: number;
}): {
  ok: boolean;
  updatedProposal?: BarOpportunityProposal;
  updatedOpportunity?: MusicianOpportunity;
  reason?: string;
} {
  const { opportunity, proposal, actor, actorId, actorName, reason, nowMs = Date.now() } = params;
  if (actor === 'musico' && opportunity.musicianId !== actorId) {
    return { ok: false, reason: 'Sin permiso para rechazar esta propuesta.' };
  }
  if (actor === 'bar' && proposal.barOwnerId !== actorId) {
    return { ok: false, reason: 'Sin permiso para rechazar esta propuesta.' };
  }
  if (proposal.status === 'confirmada') {
    return { ok: false, reason: 'Una propuesta ya confirmada no puede rechazarse.' };
  }
  const nowIso = new Date(nowMs).toISOString();
  const cleanReason = reason?.trim() || 'Rechazada durante la negociación';

  return {
    ok: true,
    updatedProposal: {
      ...proposal,
      status: 'rechazada',
      rejectedBy: actor,
      rejectionReason: cleanReason,
      updatedAt: nowIso,
    },
    updatedOpportunity: {
      ...opportunity,
      updatedAt: nowIso,
      auditTrail: [
        ...opportunity.auditTrail,
        buildAuditEntry({
          actorRole: actor,
          actorId,
          actorName,
          action: `Propuesta v${proposal.currentVersion} de ${proposal.venueName} rechazada`,
          previousStatus: proposal.status,
          newStatus: 'rechazada',
          proposalId: proposal.id,
          proposalVersion: proposal.currentVersion,
          venueId: proposal.venueId,
          reason: cleanReason,
          nowIso,
        }),
      ],
    },
  };
}

export function withdrawBarProposalTransition(params: {
  opportunity: MusicianOpportunity;
  proposal: BarOpportunityProposal;
  barOwnerId: string;
  actorName: string;
  reason?: string;
  nowMs?: number;
}): {
  ok: boolean;
  updatedProposal?: BarOpportunityProposal;
  updatedOpportunity?: MusicianOpportunity;
  reason?: string;
} {
  const { opportunity, proposal, barOwnerId, actorName, reason, nowMs = Date.now() } = params;
  if (proposal.barOwnerId !== barOwnerId) {
    return { ok: false, reason: 'Solo el anfitrión propietario puede retirar su propuesta.' };
  }
  if (proposal.status === 'confirmada') {
    return { ok: false, reason: 'No se puede retirar una propuesta ya confirmada.' };
  }
  if (proposal.status === 'retirada') {
    return { ok: false, reason: 'La propuesta ya fue retirada.' };
  }
  const nowIso = new Date(nowMs).toISOString();
  const cleanReason = reason?.trim() || 'Retirada por el anfitrión';

  return {
    ok: true,
    updatedProposal: {
      ...proposal,
      status: 'retirada',
      withdrawalReason: cleanReason,
      updatedAt: nowIso,
    },
    updatedOpportunity: {
      ...opportunity,
      updatedAt: nowIso,
      auditTrail: [
        ...opportunity.auditTrail,
        buildAuditEntry({
          actorRole: 'bar',
          actorId: barOwnerId,
          actorName,
          action: `Anfitrión ${proposal.venueName} retiró su propuesta v${proposal.currentVersion}`,
          previousStatus: proposal.status,
          newStatus: 'retirada',
          proposalId: proposal.id,
          proposalVersion: proposal.currentVersion,
          venueId: proposal.venueId,
          reason: cleanReason,
          nowIso,
        }),
      ],
    },
  };
}

export function acceptProposalVersionTransition(params: {
  opportunity: MusicianOpportunity;
  proposal: BarOpportunityProposal;
  allProposalsForOpportunity: BarOpportunityProposal[];
  actor: 'bar' | 'musico';
  actorId: string;
  actorName: string;
  targetVersion: number;
  venue: VenueProfile;
  eventProposals: EventProposal[];
  nowMs?: number;
}): {
  ok: boolean;
  bilaterallyConfirmed?: boolean;
  updatedOpportunity?: MusicianOpportunity;
  updatedProposal?: BarOpportunityProposal;
  updatedCompetingProposals?: BarOpportunityProposal[];
  createdEvent?: EventProposal;
  reason?: string;
} {
  const {
    opportunity,
    proposal,
    allProposalsForOpportunity,
    actor,
    actorId,
    actorName,
    targetVersion,
    venue,
    eventProposals,
    nowMs = Date.now(),
  } = params;

  if (actor === 'musico' && opportunity.musicianId !== actorId) {
    return { ok: false, reason: 'Solo el músico creador puede aceptar esta propuesta.' };
  }
  if (actor === 'bar' && proposal.barOwnerId !== actorId) {
    return { ok: false, reason: 'Solo el anfitrión emisor puede confirmar esta propuesta.' };
  }

  if (isTerminalOpportunityStatus(opportunity.status)) {
    return { ok: false, reason: 'La oportunidad ya está cerrada o confirmada.' };
  }

  if (
    proposal.status === 'rechazada' ||
    proposal.status === 'retirada' ||
    proposal.status === 'confirmada' ||
    proposal.status === 'no_disponible' ||
    proposal.status === 'vencida'
  ) {
    return {
      ok: false,
      reason: `La propuesta está en estado "${BAR_PROPOSAL_STATUS_LABELS[proposal.status]}" y no puede aceptarse.`,
    };
  }

  if (isOpportunityExpired(opportunity, nowMs) || isProposalExpired(proposal, nowMs)) {
    return { ok: false, reason: 'No se puede confirmar una oportunidad o propuesta vencida.' };
  }

  if (targetVersion !== proposal.currentVersion) {
    return {
      ok: false,
      reason: `Debés aceptar la última versión vigente (v${proposal.currentVersion}), no una versión anterior (v${targetVersion}).`,
    };
  }

  if (!proposal.venueId || !venue || venue.id !== proposal.venueId) {
    return { ok: false, reason: 'El local asociado a la propuesta no es válido.' };
  }

  const econCheck = validateEconomicTerms({
    terms: proposal.economicTerms,
    publicEntryMode: proposal.publicEntryMode,
    ticketPriceARS: proposal.ticketPriceARS,
    phase: 'confirm_agreement',
  });
  if (!econCheck.valid) {
    return { ok: false, reason: econCheck.reason };
  }

  const venueClash = detectVenueScheduleConflict({
    venueId: proposal.venueId,
    date: proposal.proposedDate,
    startTime: proposal.proposedStartTime,
    endTime: proposal.proposedEndTime,
    eventProposals,
  });
  if (venueClash) {
    const nowIso = new Date(nowMs).toISOString();
    return {
      ok: false,
      reason: `El local "${proposal.venueName}" ya tiene otro evento confirmado/activo ("${venueClash.title}") en ese horario.`,
      updatedProposal: {
        ...proposal,
        status: 'no_disponible',
        unavailableReason: `Conflicto de horario con "${venueClash.title}"`,
        updatedAt: nowIso,
      },
    };
  }

  const musicianClash = detectMusicianScheduleConflict({
    musicianId: opportunity.musicianId,
    date: proposal.proposedDate,
    startTime: proposal.proposedStartTime,
    endTime: proposal.proposedEndTime,
    eventProposals,
  });
  if (musicianClash) {
    const nowIso = new Date(nowMs).toISOString();
    return {
      ok: false,
      reason: `${opportunity.musicianName} ya tiene otro show confirmado ("${musicianClash.title}") en ese horario.`,
      updatedProposal: {
        ...proposal,
        status: 'no_disponible',
        unavailableReason: `Conflicto de agenda del músico con "${musicianClash.title}"`,
        updatedAt: nowIso,
      },
    };
  }

  const nowIso = new Date(nowMs).toISOString();

  // Creator Final Approval Rule:
  // Musician is the opportunity creator and ALWAYS holds final approval before creating the EventProposal.
  // - Bar cannot accept/confirm its own v1 ('enviada') or own counter ('contraoferta_bar'), nor double-accept.
  // - If Musician sent counter vN ('contraoferta_musico'), Bar accepts -> 'aceptada_parcial' (returns to Musician).
  // - Musician cannot approve their own 'contraoferta_musico' before Bar accepts or counters.
  // - Once Bar has submitted/accepted vN (acceptedByBarVersion === targetVersion), Musician approves -> CONFIRMED!
  if (actor === 'bar') {
    if (
      proposal.status === 'enviada' ||
      proposal.status === 'contraoferta_bar' ||
      proposal.acceptedByBarVersion === targetVersion
    ) {
      return {
        ok: false,
        reason: 'Ya enviaste o aceptaste estas condiciones; el músico creador tiene la aprobación final.',
      };
    }
    const updatedProposal: BarOpportunityProposal = {
      ...proposal,
      status: 'aceptada_parcial',
      acceptedByMusicianVersion: undefined,
      acceptedByBarVersion: targetVersion,
      updatedAt: nowIso,
    };
    const updatedOpportunity: MusicianOpportunity = {
      ...opportunity,
      status: 'propuesta_seleccionada',
      selectedProposalId: proposal.id,
      updatedAt: nowIso,
      auditTrail: [
        ...opportunity.auditTrail,
        buildAuditEntry({
          actorRole: 'bar',
          actorId,
          actorName,
          action: `${proposal.venueName} aceptó v${targetVersion} (vuelve al músico para aprobación final)`,
          previousStatus: opportunity.status,
          newStatus: 'propuesta_seleccionada',
          proposalId: proposal.id,
          proposalVersion: targetVersion,
          venueId: proposal.venueId,
          nowIso,
        }),
      ],
    };
    return {
      ok: true,
      bilaterallyConfirmed: false,
      updatedOpportunity,
      updatedProposal,
    };
  }

  // actor === 'musico'
  if (proposal.status === 'contraoferta_musico' || proposal.acceptedByBarVersion !== targetVersion) {
    return {
      ok: false,
      reason: 'El anfitrión todavía no aceptó ni respondió a esta versión.',
    };
  }

  const nextMusicianAcc = targetVersion;
  const nextBarAcc = targetVersion;
  const isBilateralComplete = nextMusicianAcc === targetVersion && nextBarAcc === targetVersion;
  if (!isBilateralComplete) {
    return { ok: false, reason: 'No se pudo completar la aprobación bilateral.' };
  }

  // Bilateral confirmation complete! Materialize EventProposal in status 'para_publicar' (never public until Bar publishes!)
  const newEventId = makeUniqueId('ev-opp', nowMs);
  const legacyCachetMode: CachetMode =
    proposal.economicTerms.remunerationMode === 'a_la_gorra' ? 'a_la_gorra' : 'fijo';
  const fixedAmount =
    legacyCachetMode === 'a_la_gorra'
      ? 0
      : Math.max(0, proposal.economicTerms.fixedCachetARS || 0);

  const shortVenueTag = venue.name
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase() || 'BAR';
  const rand4 = Math.floor(1000 + (nowMs % 9000));

  const createdEvent: EventProposal = {
    id: newEventId,
    venueId: venue.id,
    venueName: venue.name,
    venueAddress: venue.address,
    venueNeighborhood: venue.neighborhood,
    venuePhoto:
      venue.photos?.[0] ||
      venue.coverPhoto ||
      '',
    title: opportunity.title,
    date: proposal.proposedDate,
    startTime: proposal.proposedStartTime,
    endTime: proposal.proposedEndTime,
    totalCapacity: venue.capacity,
    remainingCapacity: venue.capacity,
    baseCachetARS: fixedAmount,
    cachetType: legacyCachetMode,
    publicEntryMode: proposal.publicEntryMode,
    agreedEconomicTerms: proposal.economicTerms,
    originType: 'musico',
    originOpportunityId: opportunity.id,
    acceptedProposalId: proposal.id,
    acceptedEconomicVersion: targetVersion,
    ...(Array.isArray(opportunity.demoLinks) ? { demoLinks: [...opportunity.demoLinks] } : {}),
    ticketPriceARS: proposal.ticketPriceARS,
    targetGenres: ['Jazz'],
    slots: [
      {
        id: `slot-opp-${nowMs}`,
        startTime: proposal.proposedStartTime,
        endTime: proposal.proposedEndTime,
        requiredMusicians: opportunity.membersCount,
        genrePreference: opportunity.genreOrType,
        assignedMusicianId: opportunity.musicianId,
        assignedMusicianName: opportunity.musicianName,
        agreedCachetARS: fixedAmount,
        agreedCachetType: legacyCachetMode,
        agreedEconomicTerms: proposal.economicTerms,
        status: 'confirmado',
      },
    ],
    rider: venue.defaultRiderTemplate || {
      stageSize: 'Escenario estándar del local',
      soundSystem: 'Sonido de sala',
      micCount: 4,
      backline: venue.backline || [],
      lighting: 'Iluminación de escenario',
    },
    status: 'para_publicar',
    eventCode: `DG-${shortVenueTag}-${rand4}`,
    platformFeePercent: PLATFORM_COMMISSION_PERCENT,
    cancellationPolicy: venue.cancellationPolicy || DEFAULT_CANCELLATION_POLICY,
    mpEscrowCustody: proposal.publicEntryMode === 'paga' && proposal.ticketPriceARS > 0,
    lastActionAt: nowIso,
    lastActionSummary: `Confirmado desde oportunidad de ${opportunity.musicianName} (v${targetVersion})`,
    lastActionActor: actorName,
    createdAt: nowIso,
  };

  const confirmedProposal: BarOpportunityProposal = {
    ...proposal,
    status: 'confirmada',
    acceptedByMusicianVersion: targetVersion,
    acceptedByBarVersion: targetVersion,
    updatedAt: nowIso,
  };

  const updatedCompetingProposals = allProposalsForOpportunity.map((other) => {
    if (other.id === proposal.id) return confirmedProposal;
    if (
      other.status === 'rechazada' ||
      other.status === 'retirada' ||
      other.status === 'vencida' ||
      other.status === 'no_disponible'
    ) {
      return other;
    }
    return {
      ...other,
      status: 'no_disponible' as const,
      unavailableReason: `Se confirmó otra propuesta (${venue.name}) para esta oportunidad`,
      updatedAt: nowIso,
    };
  });

  const confirmedOpportunity: MusicianOpportunity = {
    ...opportunity,
    status: 'confirmada',
    selectedProposalId: proposal.id,
    confirmedEventId: newEventId,
    confirmedAt: nowIso,
    updatedAt: nowIso,
    auditTrail: [
      ...opportunity.auditTrail,
      buildAuditEntry({
        actorRole: actor,
        actorId,
        actorName,
        action: `Confirmación bilateral completada (v${targetVersion}) — Evento ${createdEvent.eventCode} listo para publicar`,
        previousStatus: opportunity.status,
        newStatus: 'confirmada',
        newCachetARS: fixedAmount,
        newPercentage: proposal.economicTerms.percentageConfig?.percentage ?? null,
        newCalculationBase: proposal.economicTerms.percentageConfig?.calculationBase,
        proposalId: proposal.id,
        proposalVersion: targetVersion,
        venueId: venue.id,
        nowIso,
      }),
    ],
  };

  return {
    ok: true,
    bilaterallyConfirmed: true,
    updatedOpportunity: confirmedOpportunity,
    updatedProposal: confirmedProposal,
    updatedCompetingProposals,
    createdEvent,
  };
}

export function expireStaleOpportunitiesAndProposals(params: {
  opportunities: MusicianOpportunity[];
  proposals: BarOpportunityProposal[];
  nowMs?: number;
}): {
  opportunities: MusicianOpportunity[];
  proposals: BarOpportunityProposal[];
  changed: boolean;
} {
  const { opportunities, proposals, nowMs = Date.now() } = params;
  let changed = false;
  const nowIso = new Date(nowMs).toISOString();

  const nextOpps = opportunities.map((opp) => {
    if (!isTerminalOpportunityStatus(opp.status) && opp.status !== 'borrador' && isOpportunityExpired(opp, nowMs)) {
      changed = true;
      return {
        ...opp,
        status: 'vencida' as const,
        updatedAt: nowIso,
        auditTrail: [
          ...opp.auditTrail,
          buildAuditEntry({
            actorRole: 'sistema',
            actorId: 'system',
            actorName: 'Sistema DeGira',
            action: 'Oportunidad vencida automáticamente por límite de fecha/hora',
            previousStatus: opp.status,
            newStatus: 'vencida',
            nowIso,
          }),
        ],
      };
    }
    return opp;
  });

  const oppMap = new Map(nextOpps.map((o) => [o.id, o]));

  const nextProps = proposals.map((prop) => {
    const parent = oppMap.get(prop.opportunityId);
    const shouldExpire =
      (prop.status === 'enviada' ||
        prop.status === 'contraoferta_bar' ||
        prop.status === 'contraoferta_musico' ||
        prop.status === 'aceptada_parcial') &&
      (isProposalExpired(prop, nowMs) || parent?.status === 'vencida');
    if (shouldExpire) {
      changed = true;
      return {
        ...prop,
        status: 'vencida' as const,
        updatedAt: nowIso,
      };
    }
    return prop;
  });

  return { opportunities: nextOpps, proposals: nextProps, changed };
}

export interface ExtendedBorderauxResult {
  originType: 'bar' | 'musico';
  originOpportunityId?: string;
  acceptedProposalId?: string;
  acceptedEconomicVersion?: number;
  attendees: number;
  ticketPriceARS: number;
  grossRevenueARS: number;
  discountsARS: number;
  platformFeesARS: number;
  netRevenueARS: number;
  fixedCachetARS: number;
  percentageRate: number | null;
  percentageCalculationBaseLabel?: string;
  percentageAmountARS: number;
  hatEnabled: boolean;
  totalMusicianRemunerationARS: number;
  barNetMarginARS: number;
  canLiquidate: boolean;
  liquidationBlockReason?: string;
}

export function computeExtendedBorderaux(
  event: EventProposal,
  publicEventReservations: PublicEventReservation[]
): ExtendedBorderauxResult {
  const confirmed = publicEventReservations.filter(
    (r) => r.eventId === event.id && r.status === 'confirmada'
  );
  const attendees = confirmed.reduce((sum, r) => sum + r.partySize, 0);
  const ticketPriceARS = event.ticketPriceARS ?? 0;
  const grossRevenueARS = attendees * ticketPriceARS;
  const discountsARS = Math.max(0, Number(event.discountsARS) || 0);
  const feePct = Math.max(0, Number(event.platformFeePercent) || 0);
  const platformFeesARS = Math.round((grossRevenueARS * feePct) / 100);
  const refundsARS = Math.max(0, Number(event.refundsARS) || 0);
  const netRevenueARS = Math.max(0, grossRevenueARS - discountsARS - platformFeesARS - refundsARS);

  const terms = event.agreedEconomicTerms;
  let fixedCachetARS = 0;
  let percentageRate: number | null = null;
  let percentageCalculationBaseLabel: string | undefined;
  let percentageAmountARS = 0;
  let hatEnabled = event.cachetType === 'a_la_gorra';
  let canLiquidate = true;
  let liquidationBlockReason: string | undefined;

  if (event.status === 'cancelada') {
    canLiquidate = false;
    liquidationBlockReason = 'Evento cancelado sin regla de liquidación habilitada.';
  } else if (event.status === 'propuesta' && event.originType === 'musico') {
    canLiquidate = false;
    liquidationBlockReason = 'La propuesta aún no tiene confirmación bilateral completa.';
  }

  if (terms) {
    hatEnabled = terms.remunerationMode === 'a_la_gorra' || Boolean(terms.hatEnabled);
    fixedCachetARS =
      terms.remunerationMode === 'a_la_gorra'
        ? 0
        : Math.max(0, Number(terms.fixedCachetARS) || 0);

    if (terms.remunerationMode === 'a_definir') {
      canLiquidate = false;
      liquidationBlockReason =
        liquidationBlockReason || 'La modalidad económica del evento sigue "A definir".';
    }

    if (terms.percentageConfig) {
      const pct = terms.percentageConfig;
      if (pct.isPendingNegotiation || pct.percentage === null || pct.percentage === undefined) {
        canLiquidate = false;
        liquidationBlockReason =
          liquidationBlockReason || 'El porcentaje de entradas aún está pendiente de confirmación.';
      } else if (!pct.calculationBase) {
        canLiquidate = false;
        liquidationBlockReason =
          liquidationBlockReason || 'La base de cálculo del porcentaje no fue definida.';
      } else {
        const primaryParty = (pct.beneficiaryParty || 'musico').trim().toLowerCase();
        const isMusicianPrimary = primaryParty === 'musico' || primaryParty === 'músico';
        const isBarPrimary =
          primaryParty === 'bar' || primaryParty === 'anfitrion' || primaryParty === 'anfitrión';
        const explicitMusicianShare = (pct.additionalShares || []).find((s) => {
          const k = (s.beneficiaryParty || '').trim().toLowerCase();
          return k === 'musico' || k === 'músico';
        });

        const musicianPercentage = isMusicianPrimary
          ? pct.percentage
          : explicitMusicianShare
          ? Math.max(0, Number(explicitMusicianShare.percentage) || 0)
          : isBarPrimary
          ? Math.max(0, 100 - pct.percentage)
          : 0;

        percentageRate = musicianPercentage;
        percentageCalculationBaseLabel = CALCULATION_BASE_LABELS[pct.calculationBase];
        let baseAmount = grossRevenueARS;
        if (pct.calculationBase === 'ingresos_netos_descuentos') {
          baseAmount = Math.max(0, grossRevenueARS - discountsARS);
        } else if (
          pct.calculationBase === 'ingresos_netos_cargos' ||
          pct.calculationBase === 'ingresos_cobrados'
        ) {
          baseAmount = netRevenueARS;
        }
        percentageAmountARS = Math.round((baseAmount * musicianPercentage) / 100);
        if (
          musicianPercentage > 0 &&
          pct.minGuaranteedARS !== undefined &&
          percentageAmountARS < pct.minGuaranteedARS
        ) {
          percentageAmountARS = pct.minGuaranteedARS;
        }
        if (
          musicianPercentage > 0 &&
          pct.maxCapARS !== undefined &&
          pct.maxCapARS > 0 &&
          percentageAmountARS > pct.maxCapARS
        ) {
          percentageAmountARS = pct.maxCapARS;
        }
      }
    }
  } else {
    const confirmedSlots = event.slots.filter(
      (s) => s.status === 'confirmado' || Boolean(s.assignedMusicianId)
    );
    if (confirmedSlots.length === 0) {
      fixedCachetARS = event.cachetType === 'a_la_gorra' ? 0 : Math.max(0, event.baseCachetARS || 0);
    } else {
      for (const s of confirmedSlots) {
        if (s.agreedCachetType !== 'a_la_gorra') {
          fixedCachetARS += Math.max(0, s.agreedCachetARS ?? event.baseCachetARS ?? 0);
        } else {
          hatEnabled = true;
        }
      }
    }
  }

  const totalMusicianRemunerationARS = fixedCachetARS + percentageAmountARS;
  const barNetMarginARS = netRevenueARS - totalMusicianRemunerationARS;

  return {
    originType: event.originType || 'bar',
    originOpportunityId: event.originOpportunityId,
    acceptedProposalId: event.acceptedProposalId,
    acceptedEconomicVersion: event.acceptedEconomicVersion,
    attendees,
    ticketPriceARS,
    grossRevenueARS,
    discountsARS,
    platformFeesARS,
    netRevenueARS,
    fixedCachetARS,
    percentageRate,
    percentageCalculationBaseLabel,
    percentageAmountARS,
    hatEnabled,
    totalMusicianRemunerationARS,
    barNetMarginARS,
    canLiquidate,
    ...(liquidationBlockReason ? { liquidationBlockReason } : {}),
  };
}
