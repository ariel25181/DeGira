import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Clock,
  MapPin,
  Music,
  Lock,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type { EventProposal, PostShowOutcome, PublicEventReservation } from '../../types/index.ts';
import { formatARS, formatDateBA, getConfirmedSlotLineup } from '../../utils/bookingLogic.ts';
import { PLATFORM_CONFIG } from '../../config/platformConfig.ts';

interface PostShowConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  events: EventProposal[];
  publicEventReservations: PublicEventReservation[];
  selectedEventId?: string | null;
  onSubmitConfirmation: (
    eventId: string,
    params: { outcome: PostShowOutcome; description: string }
  ) => { ok: boolean; message?: string };
}

export const PostShowConfirmationModal: React.FC<PostShowConfirmationModalProps> = ({
  isOpen,
  onClose,
  events,
  publicEventReservations,
  selectedEventId,
  onSubmitConfirmation,
}) => {
  const orderedEvents = React.useMemo(() => {
    if (!selectedEventId) return events;
    const match = events.find((e) => e.id === selectedEventId);
    if (!match) return events;
    return [match, ...events.filter((e) => e.id !== selectedEventId)];
  }, [events, selectedEventId]);

  const [outcomes, setOutcomes] = useState<Record<string, PostShowOutcome>>({});
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
  }, [isOpen, orderedEvents.length]);

  if (!isOpen || orderedEvents.length === 0) {
    return null;
  }

  const handleConfirmEvent = (ev: EventProposal) => {
    const outcome: PostShowOutcome = outcomes[ev.id] || 'completed_ok';
    const description = (descriptions[ev.id] || '').trim();
    if (description.length < 5) {
      setErrors((prev) => ({
        ...prev,
        [ev.id]: 'Ingresá una descripción obligatoria (mín. 5 caracteres) sobre cómo finalizó el evento.',
      }));
      return;
    }

    const res = onSubmitConfirmation(ev.id, { outcome, description });
    if (!res.ok) {
      setErrors((prev) => ({
        ...prev,
        [ev.id]: res.message || 'No se pudo registrar la confirmación post-show.',
      }));
      return;
    }

    setErrors((prev) => {
      const next = { ...prev };
      delete next[ev.id];
      return next;
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-show-confirmation-title"
      data-testid="post-show-confirmation-modal"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 bg-slate-900 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Confirmación obligatoria (+1 h post-show)
              </span>
              <h3
                id="post-show-confirmation-title"
                className="text-base sm:text-lg font-extrabold text-white mt-1.5 font-display"
              >
                Confirmá si finalizó correctamente {orderedEvents.length === 1 ? 'el show' : `${orderedEvents.length} shows`}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                No se calcularán cobros ni liquidaciones en Borderaux hasta que confirmes con una descripción. Al confirmar notificamos a los músicos, a{' '}
                <strong className="text-white">{PLATFORM_CONFIG.ADMIN_SETTLEMENT_RECIPIENTS.ariel}</strong> y a{' '}
                <strong className="text-white">{PLATFORM_CONFIG.ADMIN_SETTLEMENT_RECIPIENTS.matias}</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Posponer confirmación post-show"
            className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto bg-slate-900">
          {orderedEvents.map((ev) => {
            const selectedOutcome: PostShowOutcome = outcomes[ev.id] || 'completed_ok';
            const descValue = descriptions[ev.id] || '';
            const lineup = getConfirmedSlotLineup(ev.slots);
            const confirmedRes = publicEventReservations.filter(
              (r) =>
                r.eventId === ev.id &&
                (r.status === 'confirmada' || r.checkInStatus === 'checked_in')
            );
            const grossARS = confirmedRes.reduce((acc, r) => acc + (Number(r.totalARS) || 0), 0);
            const errMsg = errors[ev.id];

            return (
              <div
                key={ev.id}
                data-testid={`post-show-card-${ev.id}`}
                className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-bold">
                        <Lock className="w-3 h-3" />
                        Liquidación retenida hasta confirmar
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300">
                        {ev.eventCode}
                      </span>
                    </div>
                    <h4 className="text-sm sm:text-base font-bold text-white mt-1.5">
                      {ev.title}
                    </h4>
                  </div>
                  <div className="text-right text-xs">
                    <span className="text-[10px] text-slate-400 block">En custodia MP:</span>
                    <strong className="text-emerald-400 font-extrabold tabular-nums">
                      {formatARS(grossARS)}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-300 bg-slate-900 p-3 rounded-xl border border-slate-800">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>
                      <strong className="text-white">{ev.venueName}</strong> • {ev.venueNeighborhood}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{formatDateBA(ev.date)}</span>
                    <span className="text-slate-600">•</span>
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      {ev.startTime} a {ev.endTime} hs
                    </span>
                  </div>
                  {lineup.length > 0 && (
                    <div className="flex items-center gap-2">
                      <Music className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        Participaron: <strong className="text-white">{lineup.map((l) => l.musicianName).join(', ')}</strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Outcome selection */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold text-white">
                    ¿Cómo finalizó el evento? *
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid={`post-show-outcome-ok-${ev.id}`}
                      onClick={() =>
                        setOutcomes((prev) => ({ ...prev, [ev.id]: 'completed_ok' }))
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        selectedOutcome === 'completed_ok'
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Finalizó correctamente</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`post-show-outcome-issues-${ev.id}`}
                      onClick={() =>
                        setOutcomes((prev) => ({ ...prev, [ev.id]: 'had_issues' }))
                      }
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        selectedOutcome === 'had_issues'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Hubo inconvenientes</span>
                    </button>
                  </div>
                </div>

                {/* Mandatory description */}
                <div className="space-y-1">
                  <label
                    htmlFor={`post-show-desc-${ev.id}`}
                    className="block text-[11px] font-bold text-white"
                  >
                    Descripción obligatoria de cierre del show *
                  </label>
                  <textarea
                    id={`post-show-desc-${ev.id}`}
                    data-testid={`post-show-desc-${ev.id}`}
                    rows={2}
                    placeholder="Ej: El show comenzó a horario, sonó excelente y asistieron todas las reservas confirmadas."
                    value={descValue}
                    onChange={(e) =>
                      setDescriptions((prev) => ({ ...prev, [ev.id]: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                  />
                </div>

                {errMsg && (
                  <div
                    data-testid={`post-show-error-${ev.id}`}
                    className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-[11px] text-rose-300 font-semibold"
                  >
                    {errMsg}
                  </div>
                )}

                <button
                  type="button"
                  data-testid={`post-show-submit-${ev.id}`}
                  onClick={() => handleConfirmEvent(ev)}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-all"
                >
                  <Send className="w-4 h-4" />
                  <span>Confirmar Cierre y Habilitar Liquidación</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            Mientras quede pendiente volverá a aparecer al ingresar.
          </span>
          <button
            type="button"
            data-testid="post-show-postpone-btn"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition-colors shrink-0"
          >
            Recordarme luego
          </button>
        </div>
      </div>
    </div>
  );
};
