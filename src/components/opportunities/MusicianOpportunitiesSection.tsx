import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  Check,
  XCircle,
  MessageSquare,
  History,
  Building2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Send,
  RotateCcw,
  Lock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BarOpportunityProposal,
  MusicianOpportunity,
  MusicianOpportunityStatus,
} from '../../types/index.ts';
import { formatARS, formatDateBA } from '../../utils/bookingLogic.ts';
import {
  BAR_PROPOSAL_STATUS_LABELS,
  OPPORTUNITY_STATUS_LABELS,
  PUBLIC_ENTRY_MODE_LABELS,
  detectVenueScheduleConflict,
  formatEconomicTermsSummary,
  isOpportunityExpired,
  isProposalExpired,
  isTerminalOpportunityStatus,
} from '../../utils/musicianOpportunities.ts';
import { SubmitBarProposalModal } from '../modals/SubmitBarProposalModal.tsx';

interface MusicianOpportunitiesSectionProps {
  mode: 'convocatorias_musico' | 'convocatorias_bar' | 'acuerdos';
  onOpenCreateOpportunity?: () => void;
  onViewVenue?: (venueId: string) => void;
  onViewMusician?: (musicianId: string) => void;
}

type OppFilterTab = 'todas' | 'activas' | 'borradores' | 'confirmadas' | 'cerradas';

function getStatusTextClass(status: MusicianOpportunityStatus): string {
  switch (status) {
    case 'confirmada':
      return 'text-emerald-400';
    case 'propuesta_seleccionada':
    case 'en_negociacion':
    case 'con_propuestas':
      return 'text-amber-300';
    case 'publicada':
      return 'text-cyan-300';
    case 'borrador':
      return 'text-slate-300';
    case 'retirada':
    case 'cerrada_sin_acuerdo':
    case 'cancelada':
    case 'vencida':
    case 'archivada':
    default:
      return 'text-rose-300';
  }
}

export const MusicianOpportunitiesSection: React.FC<MusicianOpportunitiesSectionProps> = ({
  mode,
  onOpenCreateOpportunity,
  onViewVenue,
  onViewMusician,
}) => {
  const {
    role,
    currentMusician,
    currentVenue,
    ownedVenues,
    musicianOpportunities,
    barOpportunityProposals,
    eventProposals,
    publishMusicianOpportunity,
    withdrawMusicianOpportunity,
    closeOpportunityWithoutAgreement,
    rejectBarOpportunityProposal,
    withdrawBarOpportunityProposal,
    acceptBarOpportunityProposalVersion,
  } = useApp();

  const [filterTab, setFilterTab] = useState<OppFilterTab>('todas');
  const [expandedAuditOppId, setExpandedAuditOppId] = useState<string | null>(null);
  const [expandedHistoryPropId, setExpandedHistoryPropId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Modal state for Submit / Counter Bar Proposal
  const [modalOpp, setModalOpp] = useState<MusicianOpportunity | null>(null);
  const [modalProposal, setModalProposal] = useState<BarOpportunityProposal | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'counter'>('create');

  const resolvedBarOwnerId = currentVenue?.ownerBarId || ownedVenues[0]?.ownerBarId || 'bar-1';
  const myOwnedVenueIds = new Set(ownedVenues.map((v) => v.id));

  const matchesBarVisibility = (opp: MusicianOpportunity): boolean => {
    if (opp.status === 'borrador') return false;
    if (opp.visibility === 'todos_bares') return true;
    if (!opp.preferredNeighborhoods || opp.preferredNeighborhoods.length === 0) return true;
    if (ownedVenues.length === 0) return true;
    return ownedVenues.some((v) => opp.preferredNeighborhoods!.includes(v.neighborhood));
  };

  // Scope opportunities cleanly by mode & actor
  const scopedOpportunities = musicianOpportunities.filter((opp) => {
    if (mode === 'convocatorias_musico') {
      return currentMusician ? opp.musicianId === currentMusician.id : true;
    }
    if (mode === 'convocatorias_bar') {
      if (opp.status === 'borrador') return false;
      const hasMyProp = barOpportunityProposals.some(
        (p) => p.opportunityId === opp.id && (p.barOwnerId === resolvedBarOwnerId || myOwnedVenueIds.has(p.venueId))
      );
      if (hasMyProp) return true;
      return matchesBarVisibility(opp) && !isTerminalOpportunityStatus(opp.status) && !isOpportunityExpired(opp);
    }
    // 'acuerdos': show opportunities with proposals involving the active actor
    if (role === 'musico') {
      if (currentMusician && opp.musicianId !== currentMusician.id) return false;
      return barOpportunityProposals.some((p) => p.opportunityId === opp.id);
    }
    return barOpportunityProposals.some(
      (p) => p.opportunityId === opp.id && (p.barOwnerId === resolvedBarOwnerId || myOwnedVenueIds.has(p.venueId))
    );
  });

  const filteredOpportunities = scopedOpportunities.filter((opp) => {
    if (filterTab === 'todas') return true;
    if (filterTab === 'borradores') return opp.status === 'borrador';
    if (filterTab === 'activas') {
      return (
        opp.status === 'publicada' ||
        opp.status === 'con_propuestas' ||
        opp.status === 'en_negociacion' ||
        opp.status === 'propuesta_seleccionada'
      );
    }
    if (filterTab === 'confirmadas') return opp.status === 'confirmada';
    return (
      opp.status === 'retirada' ||
      opp.status === 'cerrada_sin_acuerdo' ||
      opp.status === 'vencida' ||
      opp.status === 'cancelada' ||
      opp.status === 'archivada'
    );
  });

  const handleFeedback = (ok: boolean, msg: string) => {
    setActionFeedback({ ok, msg });
  };

  const renderProposalRow = (opp: MusicianOpportunity, prop: BarOpportunityProposal) => {
    const isHistOpen = expandedHistoryPropId === prop.id;
    const oppExpired = isOpportunityExpired(opp);
    const propExpired = isProposalExpired(prop);
    const isClosed =
      isTerminalOpportunityStatus(opp.status) ||
      prop.status === 'confirmada' ||
      prop.status === 'rechazada' ||
      prop.status === 'retirada' ||
      prop.status === 'no_disponible' ||
      prop.status === 'vencida' ||
      oppExpired ||
      propExpired;

    const actorIsMusician = role === 'musico' && opp.musicianId === currentMusician?.id;
    const actorIsBar =
      role === 'bar' && (prop.barOwnerId === resolvedBarOwnerId || myOwnedVenueIds.has(prop.venueId));

    const musicianAcceptedCurrent = prop.acceptedByMusicianVersion === prop.currentVersion;
    const barAcceptedCurrent = prop.acceptedByBarVersion === prop.currentVersion;
    const currentActorAccepted = actorIsMusician
      ? musicianAcceptedCurrent
      : actorIsBar
      ? barAcceptedCurrent
      : false;
    const counterpartAccepted = actorIsMusician ? barAcceptedCurrent : musicianAcceptedCurrent;

    return (
      <div
        key={prop.id}
        data-testid={`bar-opp-proposal-${prop.id}`}
        className="p-3.5 bg-slate-950/70 rounded-xl border border-slate-800 space-y-2.5 text-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <button
                type="button"
                onClick={() => onViewVenue?.(prop.venueId)}
                className="font-bold text-sm text-slate-100 hover:text-amber-400 text-left"
              >
                {prop.venueName}
              </button>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-400">
                {prop.venueNeighborhood} (Cap. <span className="tabular-nums">{prop.venueCapacity}</span>)
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-amber-300 font-semibold">
                v{prop.currentVersion}
              </span>
            </div>

            <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{formatDateBA(prop.proposedDate)}</span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="tabular-nums">
                {prop.proposedStartTime} a {prop.proposedEndTime} hs
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span>
                {PUBLIC_ENTRY_MODE_LABELS[prop.publicEntryMode]}
                {prop.ticketPriceARS > 0 ? ` (${formatARS(prop.ticketPriceARS)})` : ' ($ 0)'}
              </span>
            </div>

            <div className="text-xs font-semibold text-emerald-400 tabular-nums">
              {formatEconomicTermsSummary(prop.economicTerms)}
            </div>
          </div>

          <div className="sm:text-right shrink-0 space-y-0.5">
            <div
              data-testid={`bar-opp-proposal-status-${prop.id}`}
              className={`font-bold text-[11px] ${
                prop.status === 'confirmada'
                  ? 'text-emerald-400'
                  : prop.status === 'aceptada_parcial'
                  ? 'text-cyan-300'
                  : prop.status === 'rechazada' || prop.status === 'retirada' || prop.status === 'no_disponible' || prop.status === 'vencida'
                  ? 'text-rose-300'
                  : 'text-amber-300'
              }`}
            >
              {BAR_PROPOSAL_STATUS_LABELS[prop.status]}
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              Vence: {prop.expiresAt.slice(0, 16).replace('T', ' ')}
            </div>
          </div>
        </div>

        {prop.additionalConditions && (
          <p className="text-[11px] text-slate-300">
            <span className="text-slate-400">Condiciones:</span> {prop.additionalConditions}
          </p>
        )}

        {(prop.unavailableReason || prop.rejectionReason || prop.withdrawalReason) && (
          <p className="text-[11px] text-rose-300">
            Motivo: {prop.unavailableReason || prop.rejectionReason || prop.withdrawalReason}
          </p>
        )}

        {/* Bilateral acceptance status line */}
        {(musicianAcceptedCurrent || barAcceptedCurrent) && prop.status !== 'confirmada' && (
          <div
            data-testid={`bar-opp-bilateral-status-${prop.id}`}
            className="text-[11px] text-cyan-200 bg-cyan-950/30 border border-cyan-500/30 rounded-lg px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1"
          >
            <span>
              Músico {musicianAcceptedCurrent ? `✓ aceptó v${prop.currentVersion}` : 'pendiente'}
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span>
              Bar {barAcceptedCurrent ? `✓ aceptó v${prop.currentVersion}` : 'pendiente'}
            </span>
          </div>
        )}

        {/* Version History Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setExpandedHistoryPropId(isHistOpen ? null : prop.id)}
            className="text-[11px] text-slate-400 hover:text-slate-200 font-semibold inline-flex items-center gap-1"
          >
            <History className="w-3.5 h-3.5" />
            <span>Historial de versiones ({prop.versions.length})</span>
            {isHistOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {isHistOpen && (
          <div className="pt-2 border-t border-slate-800/80 space-y-1.5 text-[11px]">
            {prop.versions.map((ver) => (
              <div key={ver.version} className="text-slate-300 flex flex-wrap items-baseline gap-x-2">
                <strong className="text-amber-400 font-mono">v{ver.version}</strong>
                <span className="text-slate-400">({ver.actor === 'musico' ? 'Músico' : 'Bar'})</span>
                <span>{formatDateBA(ver.proposedDate)} {ver.proposedStartTime}–{ver.proposedEndTime}</span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-emerald-300">{formatEconomicTermsSummary(ver.economicTerms)}</span>
                {ver.note && <span className="text-slate-400">— &quot;{ver.note}&quot;</span>}
              </div>
            ))}
          </div>
        )}

        {/* Action Buttons */}
        {!isClosed && (actorIsMusician || actorIsBar) && (
          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
            {!currentActorAccepted ? (
              <button
                type="button"
                data-testid={`accept-bar-opp-proposal-${prop.id}`}
                onClick={() => {
                  const res = acceptBarOpportunityProposalVersion(prop.id, prop.currentVersion);
                  if (!res.ok) {
                    handleFeedback(false, res.message || 'No se pudo aceptar esta versión.');
                    return;
                  }
                  if (res.bilaterallyConfirmed && res.createdEvent) {
                    handleFeedback(
                      true,
                      `Acuerdo confirmado bilateralmente (v${prop.currentVersion}). Se generó el evento "${res.createdEvent.title}" en estado Lista para Publicar.`
                    );
                  } else {
                    handleFeedback(
                      true,
                      `Aceptaste la versión v${prop.currentVersion}. Falta la confirmación final de la contraparte para crear el evento.`
                    );
                  }
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>
                  {counterpartAccepted
                    ? `Confirmación final v${prop.currentVersion}`
                    : `Aceptar condiciones v${prop.currentVersion}`}
                </span>
              </button>
            ) : (
              <span className="min-h-[40px] px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 text-[11px] font-semibold inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Esperando confirmación final de la contraparte</span>
              </span>
            )}

            <button
              type="button"
              data-testid={`counter-bar-opp-proposal-${prop.id}`}
              onClick={() => {
                setModalOpp(opp);
                setModalProposal(prop);
                setModalMode('counter');
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold text-xs inline-flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Contraofertar</span>
            </button>

            <button
              type="button"
              data-testid={`reject-bar-opp-proposal-${prop.id}`}
              onClick={() => {
                const res = rejectBarOpportunityProposal(prop.id);
                if (!res.ok) {
                  handleFeedback(false, res.message || 'No se pudo rechazar la propuesta.');
                } else {
                  handleFeedback(true, `Propuesta v${prop.currentVersion} de ${prop.venueName} rechazada.`);
                }
              }}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 font-semibold text-xs"
            >
              Rechazar
            </button>

            {actorIsBar && (
              <button
                type="button"
                data-testid={`withdraw-bar-opp-proposal-${prop.id}`}
                onClick={() => {
                  const res = withdrawBarOpportunityProposal(prop.id);
                  if (!res.ok) {
                    handleFeedback(false, res.message || 'No se pudo retirar la propuesta.');
                  } else {
                    handleFeedback(true, 'Retiraste tu propuesta.');
                  }
                }}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 text-xs inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retirar propuesta</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header / Filter Tabs */}
      <div className="w-full flex flex-wrap items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
        {(
          [
            { key: 'todas', label: 'Todas' },
            { key: 'activas', label: 'Activas / Negociación' },
            ...(mode === 'convocatorias_musico' ? [{ key: 'borradores' as const, label: 'Borradores' }] : []),
            { key: 'confirmadas', label: 'Confirmadas' },
            { key: 'cerradas', label: 'Cerradas / Vencidas' },
          ] as Array<{ key: OppFilterTab; label: string }>
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilterTab(t.key)}
            className={`min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              filterTab === t.key
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-slate-100 hover:bg-slate-800/60'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {actionFeedback && (
        <div
          data-testid="opportunity-action-feedback"
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            actionFeedback.ok
              ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
              : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
          }`}
        >
          <span>{actionFeedback.msg}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-[11px] font-bold underline shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {filteredOpportunities.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-900/50 border border-slate-800 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-200">
            {mode === 'convocatorias_musico'
              ? 'Todavía no creaste oportunidades en este estado.'
              : mode === 'convocatorias_bar'
              ? 'No hay oportunidades publicadas por músicos disponibles en este momento.'
              : 'No hay negociaciones de oportunidades registradas.'}
          </p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {mode === 'convocatorias_musico'
              ? 'Creá una oportunidad para que los bares puedan consultar tu propuesta artística, ofrecer un local y negociar caché o porcentaje de entradas.'
              : mode === 'convocatorias_bar'
              ? 'Cuando los músicos publiquen oportunidades compatibles con tu local, aparecerán aquí para que envíes una propuesta formal.'
              : 'Las propuestas y contraofertas de oportunidades aparecerán aquí.'}
          </p>
          {mode === 'convocatorias_musico' && onOpenCreateOpportunity && (
            <button
              type="button"
              onClick={onOpenCreateOpportunity}
              className="mt-2 min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-2"
            >
              <span>Crear primera oportunidad para bares</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOpportunities.map((opp) => {
            const oppProposals = barOpportunityProposals.filter((p) => {
              if (p.opportunityId !== opp.id) return false;
              if (role === 'bar') {
                return p.barOwnerId === resolvedBarOwnerId || myOwnedVenueIds.has(p.venueId);
              }
              return true;
            });

            const expired = isOpportunityExpired(opp);
            const isAuditOpen = expandedAuditOppId === opp.id;
            const confirmedEvent = opp.confirmedEventId
              ? eventProposals.find((e) => e.id === opp.confirmedEventId)
              : undefined;

            const barVenueForConflict = currentVenue || ownedVenues[0];
            const barConflictPreview =
              role === 'bar' && barVenueForConflict
                ? detectVenueScheduleConflict({
                    venueId: barVenueForConflict.id,
                    date: opp.desiredDate,
                    startTime: opp.desiredStartTime,
                    endTime: opp.desiredEndTime,
                    eventProposals,
                  })
                : null;

            return (
              <article
                key={opp.id}
                data-testid={`musician-opportunity-card-${opp.id}`}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                {/* Title & Status */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-bold text-slate-100 leading-snug">
                      {opp.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <button
                        type="button"
                        onClick={() => onViewMusician?.(opp.musicianId)}
                        className="text-amber-300 hover:text-amber-200 font-semibold"
                      >
                        {opp.musicianName}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>{opp.genreOrType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {opp.membersCount} {opp.membersCount === 1 ? 'integrante' : 'integrantes'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Cap. est. {opp.estimatedCapacity}</span>
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0 space-y-0.5">
                    <div
                      data-testid={`opp-status-${opp.id}`}
                      className={`text-xs font-bold ${getStatusTextClass(opp.status)}`}
                    >
                      {OPPORTUNITY_STATUS_LABELS[opp.status]}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      Límite: {opp.proposalsDeadlineAt.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                </div>

                {/* Details */}
                <p className="text-xs text-slate-300 leading-relaxed">{opp.description}</p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Fecha y horario deseado</span>
                    <strong className="text-slate-100 tabular-nums">
                      {formatDateBA(opp.desiredDate)}
                      {opp.desiredEndDate ? ` al ${formatDateBA(opp.desiredEndDate)}` : ''} · {opp.desiredStartTime}–{opp.desiredEndTime} hs
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Entrada esperada</span>
                    <strong className="text-slate-100 tabular-nums">
                      {PUBLIC_ENTRY_MODE_LABELS[opp.publicEntryMode]}
                      {opp.expectedTicketPriceARS > 0 ? ` (${formatARS(opp.expectedTicketPriceARS)})` : ' ($ 0)'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Condición económica esperada</span>
                    <strong className="text-emerald-400 tabular-nums">
                      {formatEconomicTermsSummary(opp.expectedEconomicTerms)}
                    </strong>
                  </div>
                </div>

                <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Rider: {opp.technicalRequirements}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Visibilidad:{' '}
                    {opp.visibility === 'barrios_preferidos' && opp.preferredNeighborhoods?.length
                      ? opp.preferredNeighborhoods.join(', ')
                      : 'Todos los bares habilitados'}
                  </span>
                </div>

                {/* Explicit non-event / confirmed event banner */}
                {opp.status !== 'confirmada' ? (
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      Oportunidad en gestión — no aparece en Cartelera ni bloquea salas ni emite entradas.
                    </span>
                  </div>
                ) : (
                  <div
                    data-testid={`opp-confirmed-event-banner-${opp.id}`}
                    className="p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/35 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      Evento confirmado:{' '}
                      <strong>{confirmedEvent?.title || opp.title}</strong> ({confirmedEvent?.venueName || 'Bar confirmado'}) · Estado:{' '}
                      <strong>{confirmedEvent?.status || 'para_publicar'}</strong>
                    </span>
                    <span className="font-mono text-[11px] text-emerald-300">
                      {confirmedEvent?.eventCode || opp.confirmedEventId}
                    </span>
                  </div>
                )}

                {/* Musician Owner Actions */}
                {role === 'musico' && opp.musicianId === currentMusician?.id && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {opp.status === 'borrador' && (
                      <button
                        type="button"
                        data-testid={`publish-opportunity-${opp.id}`}
                        onClick={() => {
                          const res = publishMusicianOpportunity(opp.id);
                          handleFeedback(
                            res.ok,
                            res.ok
                              ? `"${opp.title}" quedó publicada para bares habilitados.`
                              : res.message || 'No se pudo publicar.'
                          );
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Publicar para bares</span>
                      </button>
                    )}

                    {!isTerminalOpportunityStatus(opp.status) && !expired && (
                      <>
                        <button
                          type="button"
                          data-testid={`withdraw-opportunity-${opp.id}`}
                          onClick={() => {
                            const res = withdrawMusicianOpportunity(opp.id);
                            handleFeedback(
                              res.ok,
                              res.ok ? `Oportunidad "${opp.title}" retirada.` : res.message || 'Error al retirar.'
                            );
                          }}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 font-semibold text-xs inline-flex items-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Retirar oportunidad</span>
                        </button>
                        {oppProposals.length > 0 && (
                          <button
                            type="button"
                            data-testid={`close-no-agreement-${opp.id}`}
                            onClick={() => {
                              const res = closeOpportunityWithoutAgreement(opp.id);
                              handleFeedback(
                                res.ok,
                                res.ok ? 'Oportunidad cerrada sin acuerdo.' : res.message || 'Error al cerrar.'
                              );
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 hover:border-slate-500 text-slate-300 font-semibold text-xs"
                          >
                            Cerrar sin acuerdo
                          </button>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedAuditOppId(isAuditOpen ? null : opp.id)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg text-slate-400 hover:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 ml-auto"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Trazabilidad ({opp.auditTrail.length})</span>
                    </button>
                  </div>
                )}

                {/* Bar Propose Action */}
                {role === 'bar' && !isTerminalOpportunityStatus(opp.status) && !expired && (
                  <div className="space-y-2 pt-1">
                    {barConflictPreview && (
                      <div className="text-[11px] text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Tu local activo ({barVenueForConflict?.name}) tiene &quot;{barConflictPreview.title}&quot; en esa fecha/horario; podés proponer otro horario o fecha alternativa.
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      data-testid={`bar-propose-for-opp-${opp.id}`}
                      onClick={() => {
                        setModalOpp(opp);
                        setModalProposal(null);
                        setModalMode('create');
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-2"
                    >
                      <Building2 className="w-4 h-4" />
                      <span>Enviar propuesta con mi local</span>
                    </button>
                  </div>
                )}

                {/* Audit Trail */}
                {isAuditOpen && (
                  <div
                    data-testid={`opp-audit-trail-${opp.id}`}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-[11px]"
                  >
                    {opp.auditTrail.map((entry) => (
                      <div key={entry.id} className="flex flex-wrap items-baseline justify-between gap-2 text-slate-300">
                        <span>
                          <strong className="text-amber-300">{entry.actorName}</strong>: {entry.action}
                          {entry.reason ? ` (${entry.reason})` : ''}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {entry.timestamp.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Proposals received for this Opportunity */}
                {oppProposals.length > 0 && (
                  <div className="pt-3 border-t border-slate-800 space-y-2.5">
                    <div className="text-xs font-bold text-slate-200">
                      Propuestas de bares ({oppProposals.length})
                    </div>
                    <div className="space-y-2.5">
                      {oppProposals.map((p) => renderProposalRow(opp, p))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Submit / Counter Bar Proposal Modal */}
      <SubmitBarProposalModal
        isOpen={Boolean(modalOpp)}
        onClose={() => {
          setModalOpp(null);
          setModalProposal(null);
        }}
        opportunity={modalOpp}
        existingProposal={modalProposal}
        mode={modalMode}
        onSubmitted={() => {
          handleFeedback(
            true,
            modalMode === 'counter'
              ? 'Contraoferta registrada en el historial de negociación.'
              : 'Propuesta formal enviada al músico.'
          );
        }}
      />
    </div>
  );
};
