import React, { useState, useEffect } from 'react';
import { X, Sparkles, Info, Send, Save } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  EconomicTerms,
  NeighborhoodBA,
  OpportunityVisibility,
  PublicEntryMode,
} from '../../types/index.ts';
import { offsetIsoDate, sanitizeNumericInput } from '../../utils/bookingLogic.ts';
import { EconomicTermsEditor } from '../common/EconomicTermsEditor.tsx';

interface CreateMusicianOpportunityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (opportunityId: string, published: boolean) => void;
}

const ALL_NEIGHBORHOODS: NeighborhoodBA[] = [
  'Palermo Soho',
  'Palermo Hollywood',
  'San Telmo',
  'Colegiales',
  'Villa Crespo',
  'Almagro',
  'Chacarita',
  'Recoleta',
  'Belgrano',
  'San Nicolás (Centro)',
  'Barracas',
];

export const CreateMusicianOpportunityModal: React.FC<CreateMusicianOpportunityModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { currentMusician, createMusicianOpportunity } = useApp();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [genreOrType, setGenreOrType] = useState(
    currentMusician?.genres?.join(' / ') || 'Jazz / Acústico'
  );
  const [desiredDate, setDesiredDate] = useState(() => offsetIsoDate(10));
  const [desiredEndDate, setDesiredEndDate] = useState('');
  const [desiredStartTime, setDesiredStartTime] = useState('21:00');
  const [desiredEndTime, setDesiredEndTime] = useState('23:00');
  const [estimatedDurationText, setEstimatedDurationText] = useState('90');
  const [membersCountText, setMembersCountText] = useState('3');
  const [estimatedCapacityText, setEstimatedCapacityText] = useState('80');
  const [technicalRequirements, setTechnicalRequirements] = useState(
    currentMusician?.technicalRider || 'Sonido de sala, 3 micrófonos, monitoreo de piso'
  );
  const [deadlineDate, setDeadlineDate] = useState(() => offsetIsoDate(5));
  const [deadlineTime, setDeadlineTime] = useState('23:59');
  const [visibility, setVisibility] = useState<OpportunityVisibility>('todos_bares');
  const [preferredNeighborhoods, setPreferredNeighborhoods] = useState<NeighborhoodBA[]>([]);

  const [publicEntryMode, setPublicEntryMode] = useState<PublicEntryMode>('paga');
  const [expectedTicketPriceARS, setExpectedTicketPriceARS] = useState<number>(8000);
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

  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setTitle('');
    setDescription('');
    setGenreOrType(currentMusician?.genres?.join(' / ') || 'Jazz / Acústico');
    setDesiredDate(offsetIsoDate(10));
    setDesiredEndDate('');
    setDesiredStartTime('21:00');
    setDesiredEndTime('23:00');
    setEstimatedDurationText('90');
    setMembersCountText('3');
    setEstimatedCapacityText('80');
    setTechnicalRequirements(
      currentMusician?.technicalRider || 'Sonido de sala, 3 micrófonos, monitoreo de piso'
    );
    setDeadlineDate(offsetIsoDate(5));
    setDeadlineTime('23:59');
    setVisibility('todos_bares');
    setPreferredNeighborhoods([]);
    setPublicEntryMode('paga');
    setExpectedTicketPriceARS(8000);
    setEconomicTerms({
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
  }, [isOpen, currentMusician]);

  if (!isOpen) return null;

  const toggleHood = (hood: NeighborhoodBA) => {
    setPreferredNeighborhoods((prev) =>
      prev.includes(hood) ? prev.filter((h) => h !== hood) : [...prev, hood]
    );
  };

  const handleAction = (publishImmediately: boolean) => {
    setFormError(null);

    if (visibility === 'barrios_preferidos' && preferredNeighborhoods.length === 0) {
      setFormError('Seleccioná al menos un barrio preferido o elegí "Todos los bares habilitados".');
      return;
    }

    const proposalsDeadlineAt = `${deadlineDate}T${deadlineTime || '23:59'}:00-03:00`;

    const res = createMusicianOpportunity({
      title,
      description,
      genreOrType,
      desiredDate,
      ...(desiredEndDate.trim() ? { desiredEndDate: desiredEndDate.trim() } : {}),
      desiredStartTime,
      desiredEndTime,
      estimatedDurationMinutes: Number(estimatedDurationText) || 90,
      membersCount: Number(membersCountText) || 1,
      technicalRequirements,
      estimatedCapacity: Number(estimatedCapacityText) || 60,
      publicEntryMode,
      expectedTicketPriceARS,
      expectedEconomicTerms: economicTerms,
      proposalsDeadlineAt,
      visibility,
      ...(visibility === 'barrios_preferidos' ? { preferredNeighborhoods } : {}),
      publishImmediately,
    });

    if (!res.ok || !res.opportunity) {
      setFormError(res.message || 'No se pudo guardar la oportunidad.');
      return;
    }

    onCreated?.(res.opportunity.id, publishImmediately);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-opp-modal-title"
        className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="create-opp-modal-title" className="text-base font-bold text-slate-100 truncate">
                Crear oportunidad para bares
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {currentMusician?.stageName || 'Músico'} · Propuesta de fecha abierta a locales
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAction(true);
          }}
          className="p-4 sm:p-5 space-y-4 text-xs text-slate-300 max-h-[78vh] overflow-y-auto"
        >
          {/* Non-event guardrail notice */}
          <div
            data-testid="opportunity-non-event-notice"
            className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-cyan-200 flex items-start gap-2.5 leading-relaxed"
          >
            <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              Esta oportunidad busca propuestas de bares. Publicarla <strong>no confirma un evento</strong>, no reserva salas, no vende entradas ni aparece en la Cartelera pública hasta que un acuerdo bilateral sea confirmado y publicado por el bar.
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="opp-title-input" className="block text-xs font-semibold text-slate-200 mb-1">
                Nombre tentativo del evento
              </label>
              <input
                id="opp-title-input"
                data-testid="opp-title-input"
                type="text"
                required
                placeholder="Ej: Noche de Jazz Trío & Invitados"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label htmlFor="opp-description-input" className="block text-xs font-semibold text-slate-200 mb-1">
                Descripción y propuesta artística
              </label>
              <textarea
                id="opp-description-input"
                data-testid="opp-description-input"
                required
                rows={3}
                placeholder="Contale a los bares qué formato proponen, repertorio, duración del show y convocatoria estimada..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="opp-genre-input" className="block text-xs font-semibold text-slate-200 mb-1">
                  Género o tipo de presentación
                </label>
                <input
                  id="opp-genre-input"
                  data-testid="opp-genre-input"
                  type="text"
                  value={genreOrType}
                  onChange={(e) => setGenreOrType(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label htmlFor="opp-members-input" className="block text-xs font-semibold text-slate-200 mb-1">
                  Cantidad de integrantes
                </label>
                <input
                  id="opp-members-input"
                  data-testid="opp-members-input"
                  type="number"
                  min={1}
                  max={50}
                  value={membersCountText}
                  onChange={(e) => setMembersCountText(sanitizeNumericInput(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 tabular-nums focus:border-amber-500 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label htmlFor="opp-desired-date" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Fecha deseada
                </label>
                <input
                  id="opp-desired-date"
                  data-testid="opp-desired-date"
                  type="date"
                  required
                  value={desiredDate}
                  onChange={(e) => setDesiredDate(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="opp-desired-end-date" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Hasta fecha (opc.)
                </label>
                <input
                  id="opp-desired-end-date"
                  type="date"
                  value={desiredEndDate}
                  onChange={(e) => setDesiredEndDate(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="opp-start-time" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Horario inicio
                </label>
                <input
                  id="opp-start-time"
                  type="time"
                  required
                  value={desiredStartTime}
                  onChange={(e) => setDesiredStartTime(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="opp-end-time" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Horario cierre
                </label>
                <input
                  id="opp-end-time"
                  type="time"
                  required
                  value={desiredEndTime}
                  onChange={(e) => setDesiredEndTime(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label htmlFor="opp-duration" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Duración (min)
                </label>
                <input
                  id="opp-duration"
                  type="number"
                  min={15}
                  max={600}
                  value={estimatedDurationText}
                  onChange={(e) => setEstimatedDurationText(sanitizeNumericInput(e.target.value))}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 tabular-nums outline-none"
                />
              </div>
              <div>
                <label htmlFor="opp-capacity" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Capacidad est.
                </label>
                <input
                  id="opp-capacity"
                  type="number"
                  min={1}
                  max={10000}
                  value={estimatedCapacityText}
                  onChange={(e) => setEstimatedCapacityText(sanitizeNumericInput(e.target.value))}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 tabular-nums outline-none"
                />
              </div>
              <div>
                <label htmlFor="opp-deadline-date" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Límite propuestas
                </label>
                <input
                  id="opp-deadline-date"
                  data-testid="opp-deadline-date"
                  type="date"
                  required
                  value={deadlineDate}
                  onChange={(e) => setDeadlineDate(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none"
                />
              </div>
              <div>
                <label htmlFor="opp-deadline-time" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Hora límite
                </label>
                <input
                  id="opp-deadline-time"
                  type="time"
                  required
                  value={deadlineTime}
                  onChange={(e) => setDeadlineTime(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="opp-tech-req" className="block text-xs font-semibold text-slate-200 mb-1">
                Requerimientos técnicos
              </label>
              <input
                id="opp-tech-req"
                type="text"
                value={technicalRequirements}
                onChange={(e) => setTechnicalRequirements(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
              />
            </div>

            {/* Visibility */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-200">
                Visibilidad de la oportunidad
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVisibility('todos_bares')}
                  className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold ${
                    visibility === 'todos_bares'
                      ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                      : 'bg-slate-950 text-slate-300 border-slate-700'
                  }`}
                >
                  Todos los bares habilitados
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('barrios_preferidos')}
                  className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold ${
                    visibility === 'barrios_preferidos'
                      ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                      : 'bg-slate-950 text-slate-300 border-slate-700'
                  }`}
                >
                  Solo barrios preferidos
                </button>
              </div>
              {visibility === 'barrios_preferidos' && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ALL_NEIGHBORHOODS.map((hood) => {
                    const selected = preferredNeighborhoods.includes(hood);
                    return (
                      <button
                        key={hood}
                        type="button"
                        onClick={() => toggleHood(hood)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                          selected
                            ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        {hood}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Economic Terms */}
          <EconomicTermsEditor
            publicEntryMode={publicEntryMode}
            onChangePublicEntryMode={setPublicEntryMode}
            ticketPriceARS={expectedTicketPriceARS}
            onChangeTicketPriceARS={setExpectedTicketPriceARS}
            economicTerms={economicTerms}
            onChangeEconomicTerms={setEconomicTerms}
            allowPendingMode={true}
            allowPendingPercentageNegotiation={true}
            testIdPrefix="opp-econ"
          />

          {formError && (
            <div
              data-testid="opp-form-error"
              className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-semibold"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              data-testid="opp-save-draft-btn"
              onClick={() => handleAction(false)}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>Guardar como borrador</span>
            </button>
            <button
              type="submit"
              data-testid="opp-publish-btn"
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>Publicar para bares</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
