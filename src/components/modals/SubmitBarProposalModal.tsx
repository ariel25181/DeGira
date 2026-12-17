import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  AlertTriangle,
  Send,
  Star,
  ExternalLink,
  Calendar,
  Check,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BarOpportunityProposal,
  EconomicTerms,
  MusicianOpportunity,
  PublicEntryMode,
} from '../../types/index.ts';
import { formatDateBA, offsetIsoDate } from '../../utils/bookingLogic.ts';
import {
  ACTIVE_BAR_PROPOSAL_STATUSES,
  detectMusicianScheduleConflict,
  detectVenueScheduleConflict,
  formatEconomicTermsSummary,
  isProposalExpired,
  sanitizeEconomicTermsForMode,
} from '../../utils/musicianOpportunities.ts';
import { EconomicTermsEditor } from '../common/EconomicTermsEditor.tsx';
import { canMusicianUseEntryMode } from '../../domain/cuentaYOrdenRules.ts';

interface SubmitBarProposalModalProps {
  isOpen: boolean;
  onClose: () => void;
  opportunity: MusicianOpportunity | null;
  existingProposal?: BarOpportunityProposal | null;
  mode: 'create' | 'counter';
  onSubmitted?: () => void;
  onViewMusician?: (musicianId: string) => void;
}

export const SubmitBarProposalModal: React.FC<SubmitBarProposalModalProps> = ({
  isOpen,
  onClose,
  opportunity,
  existingProposal,
  mode,
  onSubmitted,
  onViewMusician,
}) => {
  const {
    role,
    ownedVenues,
    currentVenue,
    eventProposals,
    barOpportunityProposals,
    submitBarOpportunityProposal,
    counterBarOpportunityProposal,
  } = useApp();

  const [selectedVenueId, setSelectedVenueId] = useState<string>('');
  const [proposedDate, setProposedDate] = useState<string>('');
  const [proposedStartTime, setProposedStartTime] = useState<string>('21:00');
  const [proposedEndTime, setProposedEndTime] = useState<string>('23:00');
  const [barDecision, setBarDecision] = useState<'aceptar_todo' | 'contraofertar_pago'>('aceptar_todo');

  const [publicEntryMode, setPublicEntryMode] = useState<PublicEntryMode>('paga');
  const [ticketPriceARS, setTicketPriceARS] = useState<number>(8000);
  const [economicTerms, setEconomicTerms] = useState<EconomicTerms>({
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
  });
  const [note, setNote] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const oppRequiresConcretePayment = Boolean(
    opportunity &&
      (opportunity.expectedEconomicTerms.remunerationMode === 'a_definir' ||
        opportunity.expectedEconomicTerms.percentageConfig?.isPendingNegotiation)
  );

  const activeProposalVenueIds = new Set(
    opportunity
      ? barOpportunityProposals
          .filter(
            (p) =>
              p.opportunityId === opportunity.id &&
              ACTIVE_BAR_PROPOSAL_STATUSES.has(p.status) &&
              !isProposalExpired(p)
          )
          .map((p) => p.venueId)
      : []
  );

  useEffect(() => {
    if (!isOpen || !opportunity) return;
    setFormError(null);

    if (mode === 'counter' && existingProposal) {
      setSelectedVenueId(existingProposal.venueId);
      setProposedDate(existingProposal.proposedDate);
      setProposedStartTime(existingProposal.proposedStartTime);
      setProposedEndTime(existingProposal.proposedEndTime);
      const normEntry: PublicEntryMode =
        existingProposal.economicTerms.remunerationMode === 'a_la_gorra'
          ? 'gratuita'
          : existingProposal.economicTerms.remunerationMode === 'porcentaje_entradas'
          ? 'paga'
          : existingProposal.publicEntryMode;
      setPublicEntryMode(normEntry);
      setTicketPriceARS(
        normEntry === 'paga'
          ? existingProposal.ticketPriceARS > 0
            ? existingProposal.ticketPriceARS
            : 8000
          : 0
      );
      setEconomicTerms(
        sanitizeEconomicTermsForMode(existingProposal.economicTerms, normEntry)
      );
      setNote('');
      return;
    }

    const activeOnThisOpp = new Set(
      barOpportunityProposals
        .filter(
          (p) =>
            p.opportunityId === opportunity.id &&
            ACTIVE_BAR_PROPOSAL_STATUSES.has(p.status) &&
            !isProposalExpired(p)
        )
        .map((p) => p.venueId)
    );
    const eligibleVenues = ownedVenues.filter((v) => !activeOnThisOpp.has(v.id));
    const defaultVenueId =
      currentVenue?.id && eligibleVenues.some((v) => v.id === currentVenue.id)
        ? currentVenue.id
        : eligibleVenues[0]?.id ||
          (currentVenue?.id && ownedVenues.some((v) => v.id === currentVenue.id)
            ? currentVenue.id
            : ownedVenues[0]?.id || '');
    setSelectedVenueId(defaultVenueId);

    const firstDate = opportunity.proposedDates?.[0];
    const firstSlot = firstDate?.slots?.[0];
    setProposedDate(firstDate?.date || opportunity.desiredDate);
    setProposedStartTime(firstSlot?.startTime || opportunity.desiredStartTime);
    setProposedEndTime(firstSlot?.endTime || opportunity.desiredEndTime);

    const oppTerms = opportunity.expectedEconomicTerms;
    const defaultEntry: PublicEntryMode =
      oppTerms.remunerationMode === 'a_la_gorra'
        ? 'gratuita'
        : oppTerms.remunerationMode === 'porcentaje_entradas'
        ? 'paga'
        : opportunity.publicEntryMode === 'a_la_gorra'
        ? 'gratuita'
        : opportunity.publicEntryMode;
    setPublicEntryMode(defaultEntry);
    setTicketPriceARS(
      defaultEntry === 'paga'
        ? opportunity.expectedTicketPriceARS > 0
          ? opportunity.expectedTicketPriceARS
          : 8000
        : 0
    );

    const mustCounter =
      oppTerms.remunerationMode === 'a_definir' ||
      Boolean(oppTerms.percentageConfig?.isPendingNegotiation);
    setBarDecision(mustCounter ? 'contraofertar_pago' : 'aceptar_todo');

    let initialTerms: EconomicTerms;
    if (oppTerms.remunerationMode === 'a_definir') {
      initialTerms = {
        remunerationMode:
          defaultEntry === 'gratuita' ? 'a_la_gorra' : 'porcentaje_entradas',
        ...(defaultEntry === 'gratuita'
          ? { fixedCachetARS: 0, hatEnabled: true }
          : {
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
            }),
        currency: oppTerms.currency || 'ARS',
      };
    } else if (oppTerms.percentageConfig?.isPendingNegotiation) {
      initialTerms = {
        ...oppTerms,
        percentageConfig: {
          ...oppTerms.percentageConfig,
          isPendingNegotiation: false,
          percentage: 70,
          calculationBase: oppTerms.percentageConfig.calculationBase || 'ingresos_brutos',
        },
      };
    } else {
      initialTerms = sanitizeEconomicTermsForMode(oppTerms, defaultEntry);
    }

    setEconomicTerms(initialTerms);
    setNote('');
  }, [isOpen, opportunity, existingProposal, mode, currentVenue?.id, ownedVenues, barOpportunityProposals]);

  if (!isOpen || !opportunity) return null;

  const activeVenueId =
    mode === 'counter' && existingProposal ? existingProposal.venueId : selectedVenueId;
  const venueConflict =
    activeVenueId && proposedDate
      ? detectVenueScheduleConflict({
          venueId: activeVenueId,
          date: proposedDate,
          startTime: proposedStartTime,
          endTime: proposedEndTime,
          eventProposals,
        })
      : null;
  const musicianConflict = proposedDate
    ? detectMusicianScheduleConflict({
        musicianId: opportunity.musicianId,
        date: proposedDate,
        startTime: proposedStartTime,
        endTime: proposedEndTime,
        eventProposals,
      })
    : null;

  const noOwnedVenues = mode === 'create' && ownedVenues.length === 0;
  const dateOptions =
    opportunity.proposedDates && opportunity.proposedDates.length > 0
      ? opportunity.proposedDates
      : [
          {
            id: 'legacy-date',
            date: opportunity.desiredDate,
            slots: [
              {
                id: 'legacy-slot',
                startTime: opportunity.desiredStartTime,
                endTime: opportunity.desiredEndTime,
              },
            ],
          },
        ];

  const selectedVenueHasActiveProposal =
    mode === 'create' && Boolean(selectedVenueId) && activeProposalVenueIds.has(selectedVenueId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (noOwnedVenues) {
      setFormError('Necesitás al menos un local propio registrado para enviar una propuesta.');
      return;
    }

    if (selectedVenueHasActiveProposal) {
      setFormError('Ya tenés una propuesta pendiente de revisión con este local para esta oportunidad.');
      return;
    }

    const effectiveExpiresAt = `${proposedDate || offsetIsoDate(4)}T23:59:00-03:00`;

    if (mode === 'create') {
      const acceptedEntry: PublicEntryMode =
        opportunity.expectedEconomicTerms.remunerationMode === 'a_la_gorra'
          ? 'gratuita'
          : opportunity.expectedEconomicTerms.remunerationMode === 'porcentaje_entradas'
          ? 'paga'
          : opportunity.publicEntryMode === 'a_la_gorra'
          ? 'gratuita'
          : opportunity.publicEntryMode;
      const effectiveTerms =
        barDecision === 'aceptar_todo'
          ? sanitizeEconomicTermsForMode(
              opportunity.expectedEconomicTerms,
              acceptedEntry
            )
          : economicTerms;
      const effectiveEntry =
        barDecision === 'aceptar_todo' ? acceptedEntry : publicEntryMode;
      const effectivePrice =
        effectiveEntry === 'paga'
          ? barDecision === 'aceptar_todo'
            ? opportunity.expectedTicketPriceARS > 0
              ? opportunity.expectedTicketPriceARS
              : 8000
            : ticketPriceARS
          : 0;

      const res = submitBarOpportunityProposal({
        opportunityId: opportunity.id,
        venueId: selectedVenueId,
        proposedDate,
        proposedStartTime,
        proposedEndTime,
        publicEntryMode: effectiveEntry,
        ticketPriceARS: effectivePrice,
        economicTerms: effectiveTerms,
        additionalConditions: '',
        expiresAt: effectiveExpiresAt,
        barDecision,
        note: note.trim() || undefined,
      });
      if (!res.ok) {
        setFormError(res.message || 'No se pudo enviar la propuesta.');
        return;
      }
      onSubmitted?.();
      onClose();
      return;
    }

    if (existingProposal) {
      const barOfferedPaid =
        existingProposal.publicEntryMode === 'paga' && Number(existingProposal.ticketPriceARS || 0) > 0;
      const keepBarPaidTicket =
        role === 'musico' && barOfferedPaid && economicTerms.remunerationMode !== 'a_la_gorra';

      const normalizedCounterEntry: PublicEntryMode =
        role === 'musico'
          ? keepBarPaidTicket
            ? 'paga'
            : economicTerms.remunerationMode === 'a_la_gorra'
            ? 'a_la_gorra'
            : 'gratuita'
          : economicTerms.remunerationMode === 'a_la_gorra'
          ? 'gratuita'
          : economicTerms.remunerationMode === 'porcentaje_entradas'
          ? 'paga'
          : publicEntryMode;
      const normalizedCounterPrice =
        role === 'musico'
          ? keepBarPaidTicket
            ? existingProposal.ticketPriceARS
            : 0
          : normalizedCounterEntry === 'paga'
          ? ticketPriceARS > 0
            ? ticketPriceARS
            : 8000
          : 0;
      if (role === 'musico' && !keepBarPaidTicket) {
        const musCheck = canMusicianUseEntryMode(normalizedCounterEntry, normalizedCounterPrice);
        if (!musCheck.ok) {
          setFormError(musCheck.reason || 'Los músicos solo pueden proponer eventos gratuitos o a la gorra ($ 0).');
          return;
        }
      }
      const res = counterBarOpportunityProposal({
        proposalId: existingProposal.id,
        proposedDate: existingProposal.proposedDate,
        proposedStartTime: existingProposal.proposedStartTime,
        proposedEndTime: existingProposal.proposedEndTime,
        publicEntryMode: normalizedCounterEntry,
        ticketPriceARS: normalizedCounterPrice,
        economicTerms,
        additionalConditions: existingProposal.additionalConditions || '',
        expiresAt: existingProposal.expiresAt || effectiveExpiresAt,
        note: note.trim() || `Contraoferta v${existingProposal.currentVersion + 1}`,
      });
      if (!res.ok) {
        setFormError(res.message || 'No se pudo enviar la contraoferta.');
        return;
      }
      onSubmitted?.();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-bar-proposal-title"
        className="w-full max-w-xl bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="submit-bar-proposal-title" className="text-base font-bold text-white truncate">
                {mode === 'counter' && existingProposal
                  ? `Contraproponer modalidad de pago (v${existingProposal.currentVersion + 1})`
                  : 'Responder oportunidad del músico'}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {opportunity.title} · {opportunity.musicianName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 sm:p-5 space-y-4 text-xs text-slate-300 max-h-[80vh] overflow-y-auto bg-slate-900"
        >
          {/* Opportunity reference summary (profile + rating + equipment + demos + expected payment) */}
          <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onViewMusician?.(opportunity.musicianId)}
                  className="font-bold text-white hover:text-amber-400 inline-flex items-center gap-1"
                >
                  <span>{opportunity.musicianName}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
                {opportunity.musicianRatingSnapshot && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 tabular-nums">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    <span>
                      {opportunity.musicianRatingSnapshot.reviewCount > 0
                        ? `${opportunity.musicianRatingSnapshot.rating.toFixed(1)} (${opportunity.musicianRatingSnapshot.reviewCount})`
                        : 'Sin reseñas aún'}
                    </span>
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold text-emerald-400">
                Pago propuesto: {formatEconomicTermsSummary(opportunity.expectedEconomicTerms)}
              </span>
            </div>

            <div className="text-[11px] text-slate-400">
              {opportunity.membersCount} {opportunity.membersCount === 1 ? 'músico' : 'músicos'} · Equipamiento:{' '}
              <span className="text-slate-200">{opportunity.technicalRequirements}</span>
            </div>

            {opportunity.demoLinks && opportunity.demoLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="text-slate-400">Demos:</span>
                {opportunity.demoLinks.map((url, idx) => (
                  <a
                    key={idx}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 hover:underline inline-flex items-center gap-1 font-semibold"
                  >
                    <span>Demo {idx + 1}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {mode === 'create' ? (
            <>
              {/* Venue Selector */}
              {noOwnedVenues ? (
                <div
                  data-testid="bar-no-owned-venues-warning"
                  className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-200 space-y-1.5"
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>No tenés un local registrado en tu cuenta</span>
                  </div>
                  <p className="text-[11px] text-rose-300">
                    Todo anfitrión debe asociar un espacio concreto propio antes de enviar una propuesta.
                  </p>
                </div>
              ) : (
                <div>
                  <label htmlFor="proposal-venue-select" className="block text-xs font-semibold text-white mb-1">
                    Local propuesto
                  </label>
                  <select
                    id="proposal-venue-select"
                    data-testid="proposal-venue-select"
                    value={selectedVenueId}
                    onChange={(e) => setSelectedVenueId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                  >
                    {ownedVenues.map((v) => {
                      const isPending = activeProposalVenueIds.has(v.id);
                      return (
                        <option key={v.id} value={v.id} disabled={isPending}>
                          {v.name} · {v.neighborhood} (Cap: {v.capacity} pers.)
                          {isPending ? ' · Propuesta pendiente' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Choose 1 date & 1 time slot from Musician's proposed options */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-400" />
                  <span>Elegí una fecha y un horario propuestos por el músico</span>
                </span>
                <div className="space-y-2">
                  {dateOptions.map((dOpt) => (
                    <div
                      key={dOpt.id}
                      className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2"
                    >
                      <div className="font-semibold text-white">{formatDateBA(dOpt.date)}</div>
                      <div className="flex flex-wrap gap-2">
                        {dOpt.slots.map((slot) => {
                          const selected =
                            proposedDate === dOpt.date &&
                            proposedStartTime === slot.startTime &&
                            proposedEndTime === slot.endTime;
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              data-testid={`proposal-pick-${dOpt.date}-${slot.startTime}`}
                              onClick={() => {
                                setProposedDate(dOpt.date);
                                setProposedStartTime(slot.startTime);
                                setProposedEndTime(slot.endTime);
                              }}
                              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums transition-colors ${
                                selected
                                  ? 'bg-amber-500 text-slate-950 border-amber-500 font-black'
                                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                              }`}
                            >
                              {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                              <span>
                                {slot.startTime} a {slot.endTime} hs
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Decision: Accept payment mode vs Counter-offer payment mode */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-white">
                  Decisión sobre modalidad de pago
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={oppRequiresConcretePayment}
                    data-testid="bar-decision-accept-all"
                    onClick={() => setBarDecision('aceptar_todo')}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-colors ${
                      oppRequiresConcretePayment
                        ? 'bg-slate-800 border-slate-700 text-slate-500 opacity-60 cursor-not-allowed'
                        : barDecision === 'aceptar_todo'
                        ? 'bg-emerald-950/50 border-emerald-500 text-emerald-300 font-bold'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    Aceptar fecha, horario y pago ({formatEconomicTermsSummary(opportunity.expectedEconomicTerms)}
                    {opportunity.expectedEconomicTerms.remunerationMode === 'porcentaje_entradas' &&
                    opportunity.expectedTicketPriceARS > 0
                      ? ` · Entrada $ ${opportunity.expectedTicketPriceARS.toLocaleString('es-AR')}`
                      : ''}
                    )
                  </button>
                  <button
                    type="button"
                    data-testid="bar-decision-counter-pay"
                    onClick={() => setBarDecision('contraofertar_pago')}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-colors ${
                      barDecision === 'contraofertar_pago'
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300 font-bold'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    Contraproponer modalidad de pago
                  </button>
                </div>
              </div>
            </>
          ) : existingProposal ? (
            <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1 text-xs">
              <div>
                Local: <strong className="text-white">{existingProposal.venueName}</strong> ({existingProposal.venueNeighborhood})
              </div>
              <div>
                Fecha y horario elegidos:{' '}
                <strong className="text-white">
                  {formatDateBA(existingProposal.proposedDate)} · {existingProposal.proposedStartTime} a{' '}
                  {existingProposal.proposedEndTime} hs
                </strong>
              </div>
            </div>
          ) : null}

          {/* Live Schedule Conflict Warnings */}
          {(venueConflict || musicianConflict) && (
            <div
              data-testid="proposal-conflict-warning"
              className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>
                {venueConflict
                  ? `Conflicto de agenda en tu local: "${venueConflict.title}" ocupa esa franja (${venueConflict.date} ${venueConflict.startTime}–${venueConflict.endTime}).`
                  : `El músico ya tiene un show confirmado ("${musicianConflict?.title}") en esa franja horaria.`}
              </span>
            </div>
          )}

          {/* Economic Terms Editor (shown when countering payment or in counter mode) */}
          {(mode === 'counter' || barDecision === 'contraofertar_pago') && (
            <EconomicTermsEditor
              publicEntryMode={publicEntryMode}
              onChangePublicEntryMode={setPublicEntryMode}
              ticketPriceARS={ticketPriceARS}
              onChangeTicketPriceARS={setTicketPriceARS}
              economicTerms={economicTerms}
              onChangeEconomicTerms={setEconomicTerms}
              allowPendingMode={false}
              allowPendingPercentageNegotiation={false}
              simplified={true}
              showEntryModeSection={role === 'bar'}
              allowedEntryModes={role === 'musico' ? ['a_la_gorra', 'gratuita'] : ['paga', 'gratuita', 'a_la_gorra']}
              testIdPrefix="prop-econ"
            />
          )}

          <div>
            <label htmlFor="proposal-note" className="block text-xs font-semibold text-white mb-1">
              {mode === 'counter' ? 'Mensaje de contraoferta' : 'Nota opcional'}
            </label>
            <input
              id="proposal-note"
              data-testid="proposal-note-input"
              type="text"
              required={mode === 'counter'}
              placeholder={
                mode === 'counter'
                  ? role === 'musico'
                    ? 'Ej: Acepto la fecha y el espacio, propongo ajustar el pago...'
                    : 'Ej: Podemos ofrecer esta alternativa de pago'
                  : 'Ej: Nos encantaría recibirlos en esta fecha'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
            />
          </div>

          <p className="text-[11px] text-cyan-200 bg-cyan-950/40 border border-cyan-500/30 rounded-xl px-3 py-2">
            {role === 'bar'
              ? 'Al enviar, la propuesta vuelve al músico creador para que revise y apruebe definitivamente o contraproponga.'
              : 'Al contraproponer, el anfitrión podrá aceptar o ajustar el pago, y luego vos tendrás la aprobación final del evento.'}
          </p>

          {formError && (
            <div
              data-testid="proposal-form-error"
              className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 font-semibold"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                noOwnedVenues ||
                selectedVenueHasActiveProposal ||
                Boolean(venueConflict) ||
                Boolean(musicianConflict)
              }
              data-testid="submit-bar-proposal-btn"
              className={`min-h-[44px] px-5 py-2.5 rounded-xl font-black text-xs flex items-center gap-2 transition-colors ${
                noOwnedVenues ||
                selectedVenueHasActiveProposal ||
                venueConflict ||
                musicianConflict
                  ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              <Send className="w-4 h-4" />
              <span>
                {mode === 'counter'
                  ? 'Enviar contraoferta'
                  : barDecision === 'aceptar_todo'
                  ? 'Aceptar fecha y pago (enviar al músico)'
                  : 'Enviar fecha + contraoferta de pago'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
