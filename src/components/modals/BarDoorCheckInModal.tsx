import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.tsx';
import { X, QrCode, CheckCircle2, AlertTriangle, Search, Users, Clock, ShieldCheck, Ticket } from 'lucide-react';

interface BarDoorCheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventId?: string;
  eventTitle?: string;
}

export const BarDoorCheckInModal: React.FC<BarDoorCheckInModalProps> = ({
  isOpen,
  onClose,
  eventId,
  eventTitle,
}) => {
  const { role, currentVenue, currentMusician, eventProposals, publicEventReservations, checkInReservation } = useApp();
  const [inputCode, setInputCode] = useState('');
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
    reservation?: any;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setInputCode('');
      setResult(null);
      return;
    }
    setInputCode('');
    setResult(null);
  }, [isOpen, eventId]);

  if (!isOpen) return null;

  const scopedEvent = eventId ? eventProposals.find((ev) => ev.id === eventId) : undefined;
  const resolvedEventTitle = eventTitle || scopedEvent?.title;

  const musicianDirectEventIds = new Set(
    role === 'musico' && currentMusician
      ? eventProposals
          .filter(
            (ev) =>
              ev.isDirectEvent &&
              ev.directCreatorRole === 'musico' &&
              ev.directCreatorId === currentMusician.id
          )
          .map((ev) => ev.id)
      : []
  );

  // Filtrar reservas confirmadas del evento seleccionado (o del bar / eventos directos del músico)
  const venueReservations = publicEventReservations.filter((r) => {
    if (r.status !== 'confirmada') return false;
    if (eventId) return r.eventId === eventId;
    return role === 'musico'
      ? musicianDirectEventIds.has(r.eventId)
      : currentVenue?.id
      ? r.venueId === currentVenue.id
      : false;
  });

  const checkedInCount = venueReservations.filter((r) => r.checkInStatus === 'checked_in').length;
  const totalTickets = venueReservations.length;
  const totalPeople = venueReservations.reduce(
    (sum, r) => sum + (r.checkInStatus === 'checked_in' ? r.partySize : 0),
    0
  );

  const handleValidate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = inputCode.trim();
    if (!cleaned) return;

    if (eventId) {
      const normalized = cleaned.toLowerCase();
      const matched = publicEventReservations.find(
        (r) =>
          r.id.toLowerCase() === normalized ||
          String(r.eventCode || '').toLowerCase() === normalized ||
          String(r.qrTicketCode || '').toLowerCase() === normalized
      );
      if (matched && matched.eventId !== eventId) {
        setResult({
          success: false,
          message: `Esa entrada corresponde a otro evento (${matched.eventTitle || 'otro show'}).`,
        });
        return;
      }
    }

    const res = checkInReservation(cleaned);
    setResult(res);
    if (res.success) {
      setInputCode('');
    }
  };

  const handleQuickCheckIn = (resCode: string) => {
    const res = checkInReservation(resCode);
    setResult(res);
  };

  return (
    <div
      data-testid={eventId ? `door-checkin-modal-${eventId}` : 'door-checkin-modal'}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-800">
          <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 sm:p-2.5 bg-amber-500/15 text-amber-400 rounded-xl border border-amber-500/30 shrink-0">
              <QrCode className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-bold text-white flex flex-wrap items-center gap-2 leading-tight">
                <span>Control de Puerta & Check-in QR</span>
                <span className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 rounded-full shrink-0">
                  En Vivo
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-1 break-words">
                {resolvedEventTitle ? (
                  <>
                    <strong className="text-amber-300">{resolvedEventTitle}</strong>
                    {' • '}
                  </>
                ) : null}
                {role === 'musico'
                  ? currentMusician?.stageName || 'Mis Eventos Directos'
                  : currentVenue?.name || 'Sin local activo'}{' '}
                • Validación de entradas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar control de puerta"
            className="p-2 text-slate-400 hover:text-white rounded-full hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Métricas rápidas de sala */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 my-4">
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-2.5 sm:p-3 text-center">
            <div className="text-[11px] sm:text-xs text-slate-400 flex items-center justify-center gap-1">
              <Ticket className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Confirmadas</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-white mt-1 tabular-nums">{totalTickets}</div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-2.5 sm:p-3 text-center">
            <div className="text-[11px] sm:text-xs text-slate-400 flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Ingresados</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-emerald-400 mt-1 tabular-nums">
              {checkedInCount} / {totalTickets}
            </div>
          </div>
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-2.5 sm:p-3 text-center">
            <div className="text-[11px] sm:text-xs text-slate-400 flex items-center justify-center gap-1">
              <Users className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">En Sala</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-cyan-300 mt-1 tabular-nums">{totalPeople} pers.</div>
          </div>
        </div>

        {/* Formulario de escaneo / código */}
        <form onSubmit={handleValidate} className="mb-4">
          <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
            Escanear QR o Ingresar Código Oficial de Entrada
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="Pegá el QR o código (ej. DG-BAR1-7482)"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-10 pr-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 font-mono text-sm"
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="px-5 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl transition flex items-center justify-center gap-2 shrink-0 shadow-sm w-full sm:w-auto"
            >
              <CheckCircle2 className="w-5 h-5" />
              Validar Entrada
            </button>
          </div>
        </form>

        {/* Mensaje de Resultado */}
        {result && (
          <div
            className={`p-4 rounded-2xl border mb-4 flex items-start gap-3 transition animate-fadeIn ${
              result.success
                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-950/40 border-rose-500/30 text-rose-200'
            }`}
          >
            {result.success ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1">
              <p className="font-bold text-sm">{result.message}</p>
              {result.reservation && (
                <div className="mt-2 text-xs grid grid-cols-2 gap-2 p-2.5 bg-slate-950/70 rounded-xl border border-slate-800 font-mono text-slate-100">
                  <div>
                    <span className="text-slate-400">Titular:</span> {result.reservation.userName}
                  </div>
                  <div>
                    <span className="text-slate-400">Lugares:</span> {result.reservation.partySize} personas
                  </div>
                  <div>
                    <span className="text-slate-400">Evento:</span> {result.reservation.eventTitle}
                  </div>
                  <div>
                    <span className="text-slate-400">Código:</span> {result.reservation.eventCode}
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={() => setResult(null)}
              aria-label="Cerrar resultado"
              className="text-slate-400 hover:text-white p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Lista de entradas de la noche */}
        <div className="flex-1 overflow-y-auto pr-1">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex flex-wrap items-center justify-between gap-1">
            <span>{eventId ? 'Entradas Confirmadas del Evento' : 'Listado de Entradas Confirmadas'}</span>
            <span className="text-slate-500 font-normal normal-case">Tocá &quot;Dar Ingreso&quot; para check-in directo</span>
          </h3>

          <div className="space-y-2">
            {venueReservations.length === 0 ? (
              <div className="p-6 sm:p-8 text-center text-sm text-slate-400 bg-slate-950/70 rounded-2xl border border-slate-800">
                {eventId
                  ? 'No hay reservas confirmadas para este evento.'
                  : 'No hay reservas confirmadas pendientes para esta sala.'}
              </div>
            ) : (
              venueReservations.map((res) => {
                const isChecked = res.checkInStatus === 'checked_in';
                return (
                  <div
                    key={res.id}
                    className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition ${
                      isChecked
                        ? 'bg-emerald-950/20 border-emerald-500/30 text-slate-300'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                          isChecked
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {res.partySize}p
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white flex flex-wrap items-center gap-1.5">
                          <span className="break-words">{res.userName}</span>
                          {isChecked && (
                            <span className="px-2 py-0.5 text-[10px] bg-emerald-500/15 text-emerald-300 rounded-full border border-emerald-500/30 font-semibold shrink-0">
                              Ingresó {res.checkedInAt || ''}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span className="font-mono font-semibold text-amber-400">{res.eventCode}</span>
                          {!eventId && (
                            <>
                              <span>•</span>
                              <span className="truncate">{res.eventTitle}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 self-end sm:self-center">
                      {isChecked ? (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-300 font-semibold px-3 py-1.5 bg-emerald-500/15 rounded-xl border border-emerald-500/30">
                          <CheckCircle2 className="w-4 h-4" />
                          Ingresado
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleQuickCheckIn(res.id)}
                          className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl transition shadow-sm flex items-center gap-1.5"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Dar Ingreso
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 mt-2 border-t border-slate-800 flex flex-col-reverse sm:flex-row sm:justify-between sm:items-center gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-1.5 justify-center sm:justify-start">
            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Check-in sincronizado con DeGira</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 sm:py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl transition font-semibold w-full sm:w-auto"
          >
            Cerrar Control de Puerta
          </button>
        </div>
      </div>
    </div>
  );
};
