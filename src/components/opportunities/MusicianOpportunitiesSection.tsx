import React, { useState } from 'react';
import {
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
  Star,
  ExternalLink,
  Link2,
  Calendar,
  Plus,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BarOpportunityProposal,
  MusicianOpportunity,
  MusicianOpportunityStatus,
} from '../../types/index.ts';
import { formatARS, formatDateBA } from '../../utils/bookingLogic.ts';
import {
  ACTIVE_BAR_PROPOSAL_STATUSES,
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
  onViewVenue?: (venueId: string) => void;
  onViewMusician?: (musicianId: string) => void;
  onCreateOpportunity?: () => void;
}

type OppFilterTab = 'todas' | 'activas' | 'borradores' | 'confirmadas' | 'cerradas';

function getStatusTextClass(status: MusicianOpportunityStatus): string {
  switch (status) {
    case 'confirmada':
      return 'text-emerald-400';
    case 'propuesta_seleccionada':
    case 'en_negociacion':
    case 'con_propuestas':
      return 'text-amber-400';
    case 'publicada':
      return 'text-cyan-400';
    case 'borrador':
      return 'text-slate-400';
    case 'retirada':
    case 'cerrada_sin_acuerdo':
    case 'cancelada':
    case 'vencida':
    case 'archivada':
    default:
      return 'text-rose-400';
  }
}

export const MusicianOpportunitiesSection: React.FC<MusicianOpportunitiesSectionProps> = ({
  mode,
  onViewVenue,
  onViewMusician,
  onCreateOpportunity,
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
    publishEventProposal,
    updateEventProposal,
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
        (p) =>
          p.opportunityId === opp.id &&
          (p.barOwnerId === resolvedBarOwnerId || myOwnedVenueIds.has(p.venueId))
      );
      if (hasMyProp) return true;
      return (
        matchesBarVisibility(opp) &&
        !isTerminalOpportunityStatus(opp.status) &&
        !isOpportunityExpired(opp)
      );
    }
    // 'acuerdos': show opportunities with proposals involving the active actor
    if (role === 'musico') {
      if (currentMusician && opp.musicianId !== currentMusician.id) return false;
      return barOpportunityProposals.some((p) => p.opportunityId === opp.id);
    }
    return barOpportunityProposals.some(
      (p) =>
        p.opportunityId === opp.id &&
        (p.barOwnerId === resolvedBarOwnerId || myOwnedVenueIds.has(p.venueId))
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
      role === 'bar' &&
      (prop.barOwnerId === resolvedBarOwnerId || myOwnedVenueIds.has(prop.venueId));

    const musicianAcceptedCurrent = prop.acceptedByMusicianVersion === prop.currentVersion;
    const barAcceptedCurrent = prop.acceptedByBarVersion === prop.currentVersion;

    // Turn & Creator Final Approval Logic:
    // - enviada / contraoferta_bar / aceptada_parcial -> Musician's turn (final approval or counter payment)
    // - contraoferta_musico -> Bar's turn (accept -> returns to Musician, or counter payment)
    const isMusicianTurn =
      prop.status === 'enviada' ||
      prop.status === 'contraoferta_bar' ||
      prop.status === 'aceptada_parcial';
    const isBarTurn = prop.status === 'contraoferta_musico';

    const canMusicianApprove =
      actorIsMusician && isMusicianTurn && barAcceptedCurrent && !musicianAcceptedCurrent;
    const canMusicianCounter = actorIsMusician && isMusicianTurn;
    const canBarAccept = actorIsBar && isBarTurn && !barAcceptedCurrent;
    const canBarCounter = actorIsBar && isBarTurn;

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
                className="font-bold text-sm text-white hover:text-amber-400 text-left transition-colors"
              >
                {prop.venueName}
              </button>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-400">
                {prop.venueNeighborhood} (Cap. <span className="tabular-nums">{prop.venueCapacity}</span>)
              </span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-amber-400 font-semibold">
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
                {prop.publicEntryMode === 'paga' && prop.ticketPriceARS > 0
                  ? ` (${formatARS(prop.ticketPriceARS)})`
                  : ''}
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
                  ? 'text-cyan-400'
                  : prop.status === 'rechazada' ||
                    prop.status === 'retirada' ||
                    prop.status === 'no_disponible' ||
                    prop.status === 'vencida'
                  ? 'text-rose-400'
                  : 'text-amber-400'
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
          <p className="text-[11px] text-rose-400">
            Motivo: {prop.unavailableReason || prop.rejectionReason || prop.withdrawalReason}
          </p>
        )}

        {/* Turn / Creator Final Approval status strip */}
        {prop.status !== 'confirmada' && !isClosed && (
          <div
            data-testid={`bar-opp-bilateral-status-${prop.id}`}
            className="text-[11px] text-cyan-200 bg-cyan-950/40 border border-cyan-500/30 rounded-lg px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1"
          >
            <span>
              Anfitrión {barAcceptedCurrent ? `✓ conforme con v${prop.currentVersion}` : 'pendiente de respuesta'}
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span>
              Músico (creador){' '}
              {musicianAcceptedCurrent
                ? `✓ aprobó v${prop.currentVersion}`
                : isMusicianTurn
                ? 'pendiente de aprobación final'
                : `envió v${prop.currentVersion}`}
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
          <div className="pt-2 border-t border-slate-800 space-y-1.5 text-[11px]">
            {prop.versions.map((ver) => (
              <div key={ver.version} className="text-slate-300 flex flex-wrap items-baseline gap-x-2">
                <strong className="text-amber-400 font-mono">v{ver.version}</strong>
                <span className="text-slate-400">({ver.actor === 'musico' ? 'Músico' : 'Anfitrión'})</span>
                <span>
                  {formatDateBA(ver.proposedDate)} {ver.proposedStartTime}–{ver.proposedEndTime}
                </span>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-emerald-400">{formatEconomicTermsSummary(ver.economicTerms)}</span>
                {ver.note && <span className="text-slate-400">— &quot;{ver.note}&quot;</span>}
              </div>
            ))}
          </div>
        )}

        {/* Action Buttons */}
        {!isClosed && (actorIsMusician || actorIsBar) && (
          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
            {actorIsMusician && canMusicianApprove && (
              <button
                type="button"
                data-testid={`accept-bar-opp-proposal-${prop.id}`}
                onClick={() => {
                  const res = acceptBarOpportunityProposalVersion(prop.id, prop.currentVersion);
                  if (!res.ok) {
                    handleFeedback(false, res.message || 'No se pudo aprobar esta versión.');
                    return;
                  }
                  if (res.bilaterallyConfirmed && res.createdEvent) {
                    handleFeedback(
                      true,
                      `Aprobación final completada (v${prop.currentVersion}). Se creó el evento "${res.createdEvent.title}" listo para publicar en Cartelera.`
                    );
                  }
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>Aprobar y confirmar v{prop.currentVersion}</span>
              </button>
            )}

            {actorIsBar && canBarAccept && (
              <button
                type="button"
                data-testid={`accept-bar-opp-proposal-${prop.id}`}
                onClick={() => {
                  const res = acceptBarOpportunityProposalVersion(prop.id, prop.currentVersion);
                  if (!res.ok) {
                    handleFeedback(false, res.message || 'No se pudo aceptar esta versión.');
                    return;
                  }
                  handleFeedback(
                    true,
                    `Aceptaste la contraoferta v${prop.currentVersion}. Vuelve al músico creador para su aprobación final.`
                  );
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>Aceptar condiciones v{prop.currentVersion}</span>
              </button>
            )}

            {actorIsMusician && !isMusicianTurn && (
              <span className="min-h-[40px] px-3 py-1.5 rounded-lg bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 text-[11px] font-semibold inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Esperando respuesta del anfitrión</span>
              </span>
            )}

            {actorIsBar && !isBarTurn && (
              <span
                data-testid={`bar-waiting-musician-${prop.id}`}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-cyan-950/40 border border-cyan-500/30 text-cyan-200 text-[11px] font-semibold inline-flex items-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {prop.status === 'aceptada_parcial'
                    ? 'Aceptaste — esperando aprobación final del músico'
                    : 'Esperando revisión del músico'}
                </span>
              </span>
            )}

            {(canMusicianCounter || canBarCounter) && (
              <button
                type="button"
                data-testid={`counter-bar-opp-proposal-${prop.id}`}
                onClick={() => {
                  setModalOpp(opp);
                  setModalProposal(prop);
                  setModalMode('counter');
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Contraofertar pago</span>
              </button>
            )}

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
              className="min-h-[44px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-400 font-semibold text-xs"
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
      <div className="w-full flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto no-scrollbar flex-nowrap">
        {(
          [
            { key: 'todas', label: 'Todas' },
            { key: 'activas', label: 'Activas' },
            ...(mode === 'convocatorias_musico' ? [{ key: 'borradores' as const, label: 'Borradores' }] : []),
            { key: 'confirmadas', label: 'Confirmadas' },
            { key: 'cerradas', label: 'Cerradas' },
          ] as Array<{ key: OppFilterTab; label: string }>
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilterTab(t.key)}
            className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              filterTab === t.key
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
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
              ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/30 text-rose-200'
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
        <div className="p-6 sm:p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-100">
            {mode === 'convocatorias_musico'
              ? 'Sin oportunidades todavía.'
              : mode === 'convocatorias_bar'
              ? 'Sin oportunidades publicadas.'
              : 'Sin negociaciones todavía.'}
          </p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {mode === 'convocatorias_musico'
              ? 'Publicá fechas, horarios y modalidad de pago para recibir invitaciones.'
              : mode === 'convocatorias_bar'
              ? 'Cuando los músicos busquen sala van a aparecer acá.'
              : 'Acá ves tus propuestas y contraofertas activas.'}
          </p>
          {mode === 'convocatorias_musico' && onCreateOpportunity && (
            <button
              type="button"
              onClick={onCreateOpportunity}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Crear oportunidad</span>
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

            const isConfirmedPaidEvent =
              Boolean(confirmedEvent) &&
              (confirmedEvent!.publicEntryMode === 'paga' ||
                Number(confirmedEvent!.ticketPriceARS || 0) > 0);
            const canPublishConfirmed =
              Boolean(confirmedEvent) &&
              confirmedEvent!.status !== 'cancelada' &&
              confirmedEvent!.status !== 'archivado' &&
              ((role === 'musico' &&
                !isConfirmedPaidEvent &&
                opp.musicianId === currentMusician?.id) ||
                (role === 'bar' && myOwnedVenueIds.has(confirmedEvent!.venueId)));

            const dateOptions =
              opp.proposedDates && opp.proposedDates.length > 0
                ? opp.proposedDates
                : [
                    {
                      id: 'legacy-date',
                      date: opp.desiredDate,
                      slots: [
                        {
                          id: 'legacy-slot',
                          startTime: opp.desiredStartTime,
                          endTime: opp.desiredEndTime,
                        },
                      ],
                    },
                  ];

            const barActiveProposalsOnOpp =
              role === 'bar'
                ? oppProposals.filter(
                    (p) =>
                      myOwnedVenueIds.has(p.venueId) &&
                      ACTIVE_BAR_PROPOSAL_STATUSES.has(p.status) &&
                      !isProposalExpired(p)
                  )
                : [];
            const eligibleOwnedVenuesForOpp =
              role === 'bar'
                ? ownedVenues.filter((v) => !barActiveProposalsOnOpp.some((p) => p.venueId === v.id))
                : [];
            const activeVenuePendingProposal =
              role === 'bar' && currentVenue
                ? barActiveProposalsOnOpp.find((p) => p.venueId === currentVenue.id)
                : undefined;
            const hasPendingProposalForAllVenues =
              role === 'bar' &&
              (Boolean(activeVenuePendingProposal) ||
                (ownedVenues.length > 0 && eligibleOwnedVenuesForOpp.length === 0));
            const primaryBarActiveProposal =
              activeVenuePendingProposal || barActiveProposalsOnOpp[0];

            return (
              <article
                key={opp.id}
                data-testid={`musician-opportunity-card-${opp.id}`}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                {/* Title & Status */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base font-bold text-white leading-snug">
                      {opp.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <button
                        type="button"
                        onClick={() => onViewMusician?.(opp.musicianId)}
                        className="text-amber-400 hover:text-amber-300 font-semibold inline-flex items-center gap-1"
                      >
                        <span>{opp.musicianName}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      {opp.musicianRatingSnapshot && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-400 font-semibold tabular-nums">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>
                              {opp.musicianRatingSnapshot.reviewCount > 0
                                ? `${opp.musicianRatingSnapshot.rating.toFixed(1)} (${opp.musicianRatingSnapshot.reviewCount})`
                                : 'Sin reseñas'}
                            </span>
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {opp.membersCount} {opp.membersCount === 1 ? 'músico' : 'músicos'}
                      </span>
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

                {/* Proposed Dates & Time Slots + Payment Mode */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-amber-400" />
                      <span>Fechas y horarios propuestos</span>
                    </span>
                    <div className="space-y-1">
                      {dateOptions.map((dOpt) => (
                        <div key={dOpt.id} className="text-slate-100 tabular-nums">
                          <strong>{formatDateBA(dOpt.date)}:</strong>{' '}
                          <span className="text-slate-300">
                            {dOpt.slots.map((s) => `${s.startTime}–${s.endTime} hs`).join(' / ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Modalidad de pago propuesta</span>
                    <strong className="text-emerald-400 tabular-nums block">
                      {formatEconomicTermsSummary(opp.expectedEconomicTerms)}
                    </strong>
                    {opp.publicEntryMode === 'paga' && opp.expectedTicketPriceARS > 0 && (
                      <span className="text-[11px] text-slate-400 block">
                        Entrada estimada: {formatARS(opp.expectedTicketPriceARS)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Equipment & Demo Links */}
                <div className="space-y-1.5 text-[11px] text-slate-400">
                  <div>
                    <span className="text-slate-400">Equipamiento:</span>{' '}
                    <span className="text-slate-200">{opp.technicalRequirements}</span>
                  </div>
                  {opp.demoLinks && opp.demoLinks.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Link2 className="w-3 h-3 text-amber-400" />
                        <span>Demos:</span>
                      </span>
                      {opp.demoLinks.map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-400 hover:text-cyan-300 underline inline-flex items-center gap-1"
                        >
                          <span>Demo {idx + 1}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Explicit non-event / confirmed event banner */}
                {opp.status !== 'confirmada' ? (
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      {opp.status === 'archivada'
                        ? 'Oportunidad retirada y archivada para todos — solo lectura.'
                        : 'Oportunidad en gestión — no aparece en Cartelera ni bloquea salas ni emite entradas.'}
                    </span>
                  </div>
                ) : (
                  <div
                    data-testid={`opp-confirmed-event-banner-${opp.id}`}
                    className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="space-y-0.5">
                      <div>
                        Evento confirmado:{' '}
                        <strong className="text-white">{confirmedEvent?.title || opp.title}</strong> (
                        {confirmedEvent?.venueName || 'Anfitrión confirmado'}) · Estado:{' '}
                        <strong className="text-emerald-300">
                          {confirmedEvent?.status === 'publicada'
                            ? 'Publicada en Cartelera'
                            : confirmedEvent?.status === 'para_publicar'
                            ? 'Lista para Publicar'
                            : confirmedEvent?.status || 'para_publicar'}
                        </strong>
                      </div>
                      <div className="font-mono text-[11px] text-emerald-300">
                        {confirmedEvent?.eventCode || opp.confirmedEventId}
                      </div>
                    </div>

                    {isConfirmedPaidEvent && role === 'musico' && (
                      <div
                        data-testid={`opp-confirmed-paid-bar-only-${opp.id}`}
                        className="px-3 py-1.5 rounded-lg bg-cyan-950/50 border border-cyan-500/30 text-[11px] text-cyan-200 font-semibold"
                      >
                        Solo el anfitrión puede publicar eventos pagos en Cartelera bajo Cuenta y Orden.
                      </div>
                    )}

                    {canPublishConfirmed && confirmedEvent && (
                      <div className="flex flex-wrap items-center gap-2">
                        {(confirmedEvent.status === 'para_publicar' ||
                          confirmedEvent.status === 'propuesta') && (
                          <button
                            type="button"
                            data-testid={`publish-confirmed-opp-event-${opp.id}`}
                            onClick={() => {
                              publishEventProposal(confirmedEvent.id);
                              handleFeedback(
                                true,
                                `"${confirmedEvent.title}" publicada en Cartelera.`
                              );
                            }}
                            className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-1.5"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Publicar en Cartelera</span>
                          </button>
                        )}
                        {confirmedEvent.status === 'publicada' && (
                          <button
                            type="button"
                            data-testid={`pause-confirmed-opp-event-${opp.id}`}
                            onClick={() => {
                              updateEventProposal(confirmedEvent.id, { status: 'para_publicar' });
                              handleFeedback(
                                true,
                                `"${confirmedEvent.title}" volvió a Lista para Publicar.`
                              );
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-semibold text-xs"
                          >
                            Pausar publicación
                          </button>
                        )}
                      </div>
                    )}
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
                              ? `"${opp.title}" quedó publicada para anfitriones habilitados.`
                              : res.message || 'No se pudo publicar.'
                          );
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Publicar para anfitriones</span>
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
                              res.ok
                                ? `Oportunidad "${opp.title}" retirada y archivada para todos.`
                                : res.message || 'Error al retirar.'
                            );
                          }}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-400 font-semibold text-xs inline-flex items-center gap-1.5"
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
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 hover:border-slate-500 text-slate-200 font-semibold text-xs"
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
                    {barConflictPreview && !hasPendingProposalForAllVenues && (
                      <div className="text-[11px] text-amber-400 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Tu local activo ({barVenueForConflict?.name}) tiene &quot;{barConflictPreview.title}&quot; en esa fecha/horario; elegí otro horario propuesto.
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={hasPendingProposalForAllVenues}
                      data-testid={`bar-propose-for-opp-${opp.id}`}
                      onClick={() => {
                        if (hasPendingProposalForAllVenues) return;
                        setModalOpp(opp);
                        setModalProposal(null);
                        setModalMode('create');
                      }}
                      className={`min-h-[44px] px-4 py-2 rounded-xl font-bold text-xs inline-flex items-center gap-2 transition-colors ${
                        hasPendingProposalForAllVenues
                          ? 'bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                    >
                      <Building2 className="w-4 h-4" />
                      <span>Enviar propuesta con mi local</span>
                    </button>
                    {hasPendingProposalForAllVenues && primaryBarActiveProposal && (
                      <p
                        data-testid={`bar-propose-disabled-reason-${opp.id}`}
                        className="text-[11px] text-cyan-300 flex items-center gap-1.5"
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {primaryBarActiveProposal.status === 'contraoferta_musico'
                            ? 'Tenés una contraoferta del músico pendiente de tu respuesta en la propuesta de abajo.'
                            : primaryBarActiveProposal.status === 'aceptada_parcial'
                            ? 'Tu aceptación ya fue enviada; esperando aprobación final del músico.'
                            : primaryBarActiveProposal.status === 'confirmada'
                            ? 'Ya tenés una propuesta confirmada con tu local para esta oportunidad.'
                            : 'Ya enviaste una propuesta pendiente de revisión del músico con tu local.'}
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {/* Audit Trail */}
                {isAuditOpen && (
                  <div
                    data-testid={`opp-audit-trail-${opp.id}`}
                    className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5 text-[11px]"
                  >
                    {opp.auditTrail.map((entry) => (
                      <div key={entry.id} className="flex flex-wrap items-baseline justify-between gap-2 text-slate-300">
                        <span>
                          <strong className="text-amber-400">{entry.actorName}</strong>: {entry.action}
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
                      Propuestas de anfitriones ({oppProposals.length})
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
        onViewMusician={onViewMusician}
        onSubmitted={() => {
          handleFeedback(
            true,
            modalMode === 'counter'
              ? 'Contraoferta de pago registrada en el historial de negociación.'
              : 'Propuesta enviada al músico creador para su revisión y aprobación.'
          );
        }}
      />
    </div>
  );
};
