import React, { useState, useEffect } from 'react';
import { X, Building2, AlertTriangle, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BarOpportunityProposal,
  EconomicTerms,
  MusicianOpportunity,
  PublicEntryMode,
} from '../../types/index.ts';
import { formatDateBA, offsetIsoDate } from '../../utils/bookingLogic.ts';
import {
  detectMusicianScheduleConflict,
  detectVenueScheduleConflict,
  formatEconomicTermsSummary,
  sanitizeEconomicTermsForMode,
} from '../../utils/musicianOpportunities.ts';
import { EconomicTermsEditor } from '../common/EconomicTermsEditor.tsx';

interface SubmitBarProposalModalProps {
  isOpen: boolean;
  onClose: () => void;
  opportunity: MusicianOpportunity | null;
  existingProposal?: BarOpportunityProposal | null;
  mode: 'create' | 'counter';
  onSubmitted?: () => void;
}

export const SubmitBarProposalModal: React.FC<SubmitBarProposalModalProps> = ({
  isOpen,
  onClose,
  opportunity,
  existingProposal,
  mode,
  onSubmitted,
}) => {
  const {
    role,
    ownedVenues,
    currentVenue,
    eventProposals,
    submitBarOpportunityProposal,
    counterBarOpportunityProposal,
  } = useApp();

  const [selectedVenueId, setSelectedVenueId] = useState<string>('');
  const [proposedDate, setProposedDate] = useState<string>('');
  const [proposedStartTime, setProposedStartTime] = useState<string>('21:00');
  const [proposedEndTime, setProposedEndTime] = useState<string>('23:00');
  const [publicEntryMode, setPublicEntryMode] = useState<PublicEntryMode>('paga');
  const [ticketPriceARS, setTicketPriceARS] = useState<number>(8000);
  const [economicTerms, setEconomicTerms] = useState<EconomicTerms>({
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
  });
  const [additionalConditions, setAdditionalConditions] = useState<string>('');
  const [expiryDate, setExpiryDate] = useState<string>(() => offsetIsoDate(4));
  const [expiryTime, setExpiryTime] = useState<string>('23:59');
  const [note, setNote] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !opportunity) return;
    setFormError(null);

    if (mode === 'counter' && existingProposal) {
      setSelectedVenueId(existingProposal.venueId);
      setProposedDate(existingProposal.proposedDate);
      setProposedStartTime(existingProposal.proposedStartTime);
      setProposedEndTime(existingProposal.proposedEndTime);
      setPublicEntryMode(existingProposal.publicEntryMode);
      setTicketPriceARS(existingProposal.ticketPriceARS);
      setEconomicTerms(
        sanitizeEconomicTermsForMode(existingProposal.economicTerms, existingProposal.publicEntryMode)
      );
      setAdditionalConditions(existingProposal.additionalConditions || '');
      const expPart = existingProposal.expiresAt.slice(0, 10) || offsetIsoDate(4);
      setExpiryDate(expPart);
      setExpiryTime(existingProposal.expiresAt.slice(11, 16) || '23:59');
      setNote('');
      return;
    }

    const defaultVenueId = currentVenue?.id && ownedVenues.some((v) => v.id === currentVenue.id)
      ? currentVenue.id
      : ownedVenues[0]?.id || '';
    setSelectedVenueId(defaultVenueId);
    setProposedDate(opportunity.desiredDate);
    setProposedStartTime(opportunity.desiredStartTime);
    setProposedEndTime(opportunity.desiredEndTime);
    setPublicEntryMode(opportunity.publicEntryMode);
    setTicketPriceARS(opportunity.expectedTicketPriceARS);

    const oppTerms = opportunity.expectedEconomicTerms;
    let initialTerms: EconomicTerms;
    if (oppTerms.remunerationMode === 'a_definir') {
      initialTerms = {
        remunerationMode: opportunity.publicEntryMode === 'a_la_gorra' ? 'a_la_gorra' : 'porcentaje_entradas',
        ...(opportunity.publicEntryMode === 'a_la_gorra'
          ? { fixedCachetARS: 0, hatEnabled: true }
          : {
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
          calculationBase: oppTerms.percentageConfig.calculationBase || 'ingresos_netos_cargos',
        },
      };
    } else {
      initialTerms = sanitizeEconomicTermsForMode(oppTerms, opportunity.publicEntryMode);
    }

    setEconomicTerms(initialTerms);
    setAdditionalConditions('Prueba de sonido 19:30 hs, backline de sala disponible.');
    const oppDeadline = opportunity.proposalsDeadlineAt.slice(0, 10) || offsetIsoDate(4);
    setExpiryDate(oppDeadline);
    setExpiryTime(opportunity.proposalsDeadlineAt.slice(11, 16) || '23:59');
    setNote('');
  }, [isOpen, opportunity, existingProposal, mode, currentVenue?.id, ownedVenues]);

  if (!isOpen || !opportunity) return null;

  const activeVenueId = mode === 'counter' && existingProposal ? existingProposal.venueId : selectedVenueId;
  const venueConflict = activeVenueId && proposedDate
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (noOwnedVenues) {
      setFormError('Necesitás al menos un local propio registrado para enviar una propuesta.');
      return;
    }

    const expiresAt = `${expiryDate}T${expiryTime || '23:59'}:00-03:00`;

    if (mode === 'create') {
      const res = submitBarOpportunityProposal({
        opportunityId: opportunity.id,
        venueId: selectedVenueId,
        proposedDate,
        proposedStartTime,
        proposedEndTime,
        publicEntryMode,
        ticketPriceARS,
        economicTerms,
        additionalConditions,
        expiresAt,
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
      const res = counterBarOpportunityProposal({
        proposalId: existingProposal.id,
        proposedDate,
        proposedStartTime,
        proposedEndTime,
        publicEntryMode,
        ticketPriceARS,
        economicTerms,
        additionalConditions,
        expiresAt,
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
        className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="submit-bar-proposal-title" className="text-base font-bold text-slate-100 truncate">
                {mode === 'counter' && existingProposal
                  ? `Enviar contraoferta v${existingProposal.currentVersion + 1}`
                  : 'Enviar propuesta formal de bar'}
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
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs text-slate-300 max-h-[78vh] overflow-y-auto">
          {/* Opportunity reference summary */}
          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
            <div className="font-semibold text-slate-200">
              Pedido original del músico ({formatDateBA(opportunity.desiredDate)} · {opportunity.desiredStartTime} a {opportunity.desiredEndTime} hs)
            </div>
            <p className="text-[11px] text-slate-400">
              {formatEconomicTermsSummary(opportunity.expectedEconomicTerms)} · {opportunity.membersCount}{' '}
              {opportunity.membersCount === 1 ? 'integrante' : 'integrantes'} · Cap. est. {opportunity.estimatedCapacity} pers.
            </p>
          </div>

          {/* Mandatory owned venue selection */}
          {mode === 'create' ? (
            noOwnedVenues ? (
              <div
                data-testid="bar-no-owned-venues-warning"
                className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-500/40 text-rose-200 space-y-1.5"
              >
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>No tenés un local registrado en tu cuenta</span>
                </div>
                <p className="text-[11px] text-rose-300/90">
                  Todo bar debe asociar un local concreto propio antes de enviar una propuesta formal. Registrá primero tu local desde &quot;Crear Local y Proponer Fecha&quot;.
                </p>
              </div>
            ) : (
              <div>
                <label htmlFor="proposal-venue-select" className="block text-xs font-semibold text-slate-200 mb-1">
                  Local propuesto (obligatorio)
                </label>
                <select
                  id="proposal-venue-select"
                  data-testid="proposal-venue-select"
                  value={selectedVenueId}
                  onChange={(e) => setSelectedVenueId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                >
                  {ownedVenues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} · {v.neighborhood} (Cap: {v.capacity} pers.)
                    </option>
                  ))}
                </select>
              </div>
            )
          ) : existingProposal ? (
            <div className="text-xs text-slate-300">
              Local acordado: <strong className="text-amber-300">{existingProposal.venueName}</strong> ({existingProposal.venueNeighborhood}, Cap. {existingProposal.venueCapacity})
            </div>
          ) : null}

          {/* Schedule fields */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="proposal-date-input" className="block text-[11px] font-semibold text-slate-300 mb-1">
                Fecha propuesta
              </label>
              <input
                id="proposal-date-input"
                data-testid="proposal-date-input"
                type="date"
                required
                value={proposedDate}
                onChange={(e) => setProposedDate(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label htmlFor="proposal-start-time" className="block text-[11px] font-semibold text-slate-300 mb-1">
                Inicio
              </label>
              <input
                id="proposal-start-time"
                type="time"
                required
                value={proposedStartTime}
                onChange={(e) => setProposedStartTime(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label htmlFor="proposal-end-time" className="block text-[11px] font-semibold text-slate-300 mb-1">
                Cierre
              </label>
              <input
                id="proposal-end-time"
                type="time"
                required
                value={proposedEndTime}
                onChange={(e) => setProposedEndTime(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Live Schedule Conflict Warnings */}
          {(venueConflict || musicianConflict) && (
            <div
              data-testid="proposal-conflict-warning"
              className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>
                {venueConflict
                  ? `Conflicto de agenda en el local: "${venueConflict.title}" ocupa esa franja (${venueConflict.date} ${venueConflict.startTime}–${venueConflict.endTime}).`
                  : `El músico ya tiene un show confirmado ("${musicianConflict?.title}") en esa franja horaria.`}
              </span>
            </div>
          )}

          {/* Economic Terms */}
          <EconomicTermsEditor
            publicEntryMode={publicEntryMode}
            onChangePublicEntryMode={setPublicEntryMode}
            ticketPriceARS={ticketPriceARS}
            onChangeTicketPriceARS={setTicketPriceARS}
            economicTerms={economicTerms}
            onChangeEconomicTerms={setEconomicTerms}
            allowPendingMode={false}
            allowPendingPercentageNegotiation={false}
            testIdPrefix="prop-econ"
          />

          {/* Additional Conditions & Expiry */}
          <div className="space-y-3">
            <div>
              <label htmlFor="proposal-conditions" className="block text-xs font-semibold text-slate-200 mb-1">
                Condiciones adicionales (hospitalidad, prueba de sonido, rider)
              </label>
              <textarea
                id="proposal-conditions"
                rows={2}
                value={additionalConditions}
                onChange={(e) => setAdditionalConditions(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="proposal-expiry-date" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Vencimiento de propuesta (fecha)
                </label>
                <input
                  id="proposal-expiry-date"
                  type="date"
                  required
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none"
                />
              </div>
              <div>
                <label htmlFor="proposal-expiry-time" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Hora vencimiento
                </label>
                <input
                  id="proposal-expiry-time"
                  type="time"
                  required
                  value={expiryTime}
                  onChange={(e) => setExpiryTime(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="proposal-note" className="block text-xs font-semibold text-slate-200 mb-1">
                {mode === 'counter' ? 'Mensaje / motivo de la contraoferta' : 'Nota para el músico (opcional)'}
              </label>
              <input
                id="proposal-note"
                data-testid="proposal-note-input"
                type="text"
                required={mode === 'counter'}
                placeholder={
                  mode === 'counter'
                    ? role === 'musico'
                      ? 'Ej: Aceptamos el local, proponemos ajustar % al 75%...'
                      : 'Ej: Podemos mejorar el caché fijo y mantener prueba a las 19:00'
                    : 'Ej: Nos interesa muchísimo la fecha para nuestro ciclo de viernes'
                }
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {formError && (
            <div
              data-testid="proposal-form-error"
              className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-semibold"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={noOwnedVenues || Boolean(venueConflict) || Boolean(musicianConflict)}
              data-testid="submit-bar-proposal-btn"
              className={`min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-colors ${
                noOwnedVenues || venueConflict || musicianConflict
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              <Send className="w-4 h-4" />
              <span>
                {mode === 'counter' ? 'Enviar contraoferta' : 'Enviar propuesta formal'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
