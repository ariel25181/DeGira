import React, { useEffect, useState } from 'react';
import { X, Ticket, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  CachetMode,
  EconomicTerms,
  MusicGenre,
  NeighborhoodBA,
  PublicEntryMode,
} from '../../types/index.ts';
import { offsetIsoDate, sanitizeNumericInput } from '../../utils/bookingLogic.ts';
import { sanitizeEconomicTermsForMode, validateEconomicTerms } from '../../utils/musicianOpportunities.ts';
import { buildDirectPaymentSummary } from '../../utils/directEvents.ts';
import {
  buildDefaultEventDemoLinks,
  validateEventDemoLinkInputs,
} from '../../utils/eventDemoLinks.ts';
import {
  DEFAULT_EVENT_PHOTO,
  resolveEventPhotoUrl,
  validateEventPhotoInput,
} from '../../utils/eventPhoto.ts';
import { EconomicTermsEditor } from '../common/EconomicTermsEditor.tsx';
import { EventDemoLinksEditor } from '../common/EventDemoLinksEditor.tsx';
import { EventPhotoEditor } from '../common/EventPhotoEditor.tsx';

interface CreateDirectMusicianEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (eventId: string) => void;
}

const BA_NEIGHBORHOODS: NeighborhoodBA[] = [
  'Palermo Soho',
  'Palermo Hollywood',
  'San Telmo',
  'Colegiales',
  'Recoleta',
  'Villa Crespo',
  'Almagro',
  'Chacarita',
  'Belgrano',
  'Barracas',
  'San Nicolás (Centro)',
];

const AVAILABLE_GENRES: MusicGenre[] = [
  'Jazz',
  'Rock',
  'Acústico',
  'Tango & Fusión',
  'Indie',
  'Bossa & MPB',
  'Blues & Soul',
  'Folklore',
  'Funk & Groove',
];

export const CreateDirectMusicianEventModal: React.FC<CreateDirectMusicianEventModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { currentMusician, createEventProposal } = useApp();

  const [title, setTitle] = useState('');
  const [directEventType, setDirectEventType] = useState('');
  const [directLineupDescription, setDirectLineupDescription] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [venueNeighborhood, setVenueNeighborhood] = useState<NeighborhoodBA>('Palermo Soho');
  const [date, setDate] = useState(() => offsetIsoDate(14));
  const [startTime, setStartTime] = useState('21:00');
  const [endTime, setEndTime] = useState('01:00');
  const [totalCapacityText, setTotalCapacityText] = useState('120');
  const [cancelDaysBeforeText, setCancelDaysBeforeText] = useState('2');
  const [selectedGenres, setSelectedGenres] = useState<MusicGenre[]>(['Indie', 'Rock']);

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
  const [demoLinks, setDemoLinks] = useState<string[]>([]);
  const defaultMusicianPhoto = resolveEventPhotoUrl(
    currentMusician?.photos?.[0] || currentMusician?.avatarUrl,
    DEFAULT_EVENT_PHOTO
  );
  const [venuePhoto, setVenuePhoto] = useState<string>(defaultMusicianPhoto);
  const [formError, setFormError] = useState<string | null>(null);

  const defaultMusicianLinks = buildDefaultEventDemoLinks(currentMusician);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setTitle('');
    setDirectEventType('');
    setDirectLineupDescription(currentMusician?.stageName || '');
    setVenueName('');
    setVenueAddress('');
    setVenueNeighborhood('Palermo Soho');
    setDate(offsetIsoDate(14));
    setStartTime('21:00');
    setEndTime('01:00');
    setTotalCapacityText('120');
    setCancelDaysBeforeText('2');
    setSelectedGenres(
      currentMusician?.genres?.length ? currentMusician.genres : ['Indie', 'Rock']
    );
    setDemoLinks(buildDefaultEventDemoLinks(currentMusician));
    setVenuePhoto(
      resolveEventPhotoUrl(
        currentMusician?.photos?.[0] || currentMusician?.avatarUrl,
        DEFAULT_EVENT_PHOTO
      )
    );
    setPublicEntryMode('paga');
    setTicketPriceARS(8000);
    setEconomicTerms({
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
  }, [isOpen, currentMusician]);

  if (!isOpen) return null;

  const toggleGenre = (genre: MusicGenre) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Ingresá un título para el evento.');
      return;
    }
    if (!directEventType.trim()) {
      setFormError('Describí el tipo de evento (ej: Fiesta, Fecha Propia, Lanzamiento).');
      return;
    }
    if (!directLineupDescription.trim()) {
      setFormError('Describí las bandas o músicos que van a tocar.');
      return;
    }
    if (!venueName.trim()) {
      setFormError('Ingresá el nombre del lugar o bar donde se realiza el evento.');
      return;
    }

    const parsedCapacity = Number(totalCapacityText);
    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 1) {
      setFormError('Ingresá una capacidad válida (mínimo 1 persona).');
      return;
    }

    const effectiveTicketPrice =
      economicTerms.remunerationMode === 'a_la_gorra' || publicEntryMode === 'gratuita'
        ? 0
        : ticketPriceARS;
    const effectiveEntryMode: PublicEntryMode =
      economicTerms.remunerationMode === 'a_la_gorra' ? 'a_la_gorra' : publicEntryMode;

    const sanitizedTerms = sanitizeEconomicTermsForMode(economicTerms, effectiveEntryMode);
    const econValidation = validateEconomicTerms({
      terms: sanitizedTerms,
      publicEntryMode: effectiveEntryMode,
      ticketPriceARS: effectiveTicketPrice,
      phase: 'confirm_agreement',
    });
    if (!econValidation.valid) {
      setFormError(econValidation.reason || 'Revisá la modalidad de pago y entrada.');
      return;
    }

    let parsedCancelDays: number | undefined;
    if (cancelDaysBeforeText.trim() !== '') {
      const n = Number(cancelDaysBeforeText);
      if (!Number.isFinite(n) || n < 0 || n > 365 || !Number.isInteger(n)) {
        setFormError('Ingresá días previos enteros (0 a 365) o dejalo vacío.');
        return;
      }
      parsedCancelDays = n;
    }

    const demoValidation = validateEventDemoLinkInputs(demoLinks);
    if (!demoValidation.valid) {
      setFormError(demoValidation.error || 'Revisá los links de demos (Spotify / YouTube).');
      return;
    }

    const photoValidation = validateEventPhotoInput(venuePhoto);
    if (!photoValidation.valid || !photoValidation.sanitized) {
      setFormError(photoValidation.error || 'Revisá la foto seleccionada para el evento.');
      return;
    }

    const cachetType: CachetMode =
      sanitizedTerms.remunerationMode === 'a_la_gorra' ? 'a_la_gorra' : 'fijo';
    const baseCachetARS =
      cachetType === 'a_la_gorra' ? 0 : sanitizedTerms.fixedCachetARS || 0;
    const directPaymentSummary = buildDirectPaymentSummary({
      economicTerms: sanitizedTerms,
      publicEntryMode: effectiveEntryMode,
      ticketPriceARS: effectiveTicketPrice,
    });

    const created = createEventProposal({
      venueId: `ext-mus-${Date.now()}`,
      venueName: venueName.trim(),
      venueAddress: venueAddress.trim() || 'Buenos Aires',
      venueNeighborhood,
      venuePhoto: photoValidation.sanitized,
      title: title.trim(),
      date,
      startTime,
      endTime,
      totalCapacity: parsedCapacity,
      baseCachetARS,
      cachetType,
      publicEntryMode: effectiveEntryMode,
      agreedEconomicTerms: sanitizedTerms,
      originType: 'musico',
      isDirectEvent: true,
      directCreatorRole: 'musico',
      directCreatorId: currentMusician?.id || 'mus-1',
      directEventType: directEventType.trim(),
      directLineupDescription: directLineupDescription.trim(),
      directPaymentSummary,
      demoLinks: demoValidation.sanitized,
      ticketPriceARS: effectiveTicketPrice,
      ...(parsedCancelDays !== undefined ? { cancelDaysBefore: parsedCancelDays } : {}),
      targetGenres: selectedGenres.length > 0 ? selectedGenres : ['Indie'],
      slots: [
        {
          id: 'slot-1',
          startTime,
          endTime,
          requiredMusicians: currentMusician?.membersCount || 3,
          status: 'libre',
        },
      ],
      rider: {
        stageSize: 'Escenario del evento',
        soundSystem: currentMusician?.technicalRider || 'Equipamiento de banda y sala',
        micCount: 4,
        backline: ['Equipamiento propio / sala'],
        lighting: 'Iluminación de sala',
      },
      status: 'publicada',
    });

    onCreated?.(created.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-direct-mus-title"
        data-testid="create-direct-musician-modal"
        className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shrink-0">
              <Ticket className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="create-direct-mus-title" className="text-base font-bold text-slate-100 truncate">
                Publicar Evento Directo (Ticketera)
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {currentMusician?.stageName || 'Músico / Banda'} · Sin convocatoria abierta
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

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs text-slate-300 max-h-[80vh] overflow-y-auto">
          <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-[11px] text-cyan-200 leading-relaxed">
            Subí tu evento cerrado directamente a <strong>Cartelera y Ticketera</strong>. La sección de convocatorias, negociaciones y propuestas quedará como <strong>No aplica</strong>, y vas a poder convocar bares hasta <strong>5 días hábiles antes</strong> de la fecha del show.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="direct-mus-title-input" className="block text-xs font-semibold text-slate-200 mb-1">
                Título del evento
              </label>
              <input
                id="direct-mus-title-input"
                data-testid="direct-mus-title-input"
                type="text"
                required
                placeholder="Ej: Fiesta Clapper - Fecha Propia"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-cyan-400 outline-none"
              />
            </div>
            <div>
              <label htmlFor="direct-mus-type-input" className="block text-xs font-semibold text-slate-200 mb-1">
                Tipo de evento
              </label>
              <input
                id="direct-mus-type-input"
                data-testid="direct-mus-type-input"
                type="text"
                required
                placeholder="Ej: Fiesta / Recital propio / Lanzamiento"
                value={directEventType}
                onChange={(e) => setDirectEventType(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-cyan-400 outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="direct-mus-lineup-input" className="block text-xs font-semibold text-slate-200 mb-1">
              Bandas o músicos que van a tocar
            </label>
            <textarea
              id="direct-mus-lineup-input"
              data-testid="direct-mus-lineup-input"
              required
              rows={2}
              placeholder="Ej: Clapper Band + DJ Set invitado"
              value={directLineupDescription}
              onChange={(e) => setDirectLineupDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-cyan-400 outline-none"
            />
          </div>

          <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
            <span className="block text-[11px] font-bold text-amber-400 uppercase tracking-wide">
              Lugar / Local donde se realiza
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="direct-mus-venue-name" className="block text-[11px] text-slate-400 mb-1">
                  Nombre del lugar / bar
                </label>
                <input
                  id="direct-mus-venue-name"
                  data-testid="direct-mus-venue-name"
                  type="text"
                  required
                  placeholder="Ej: Club Cultural Matienzo"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-venue-neighborhood" className="block text-[11px] text-slate-400 mb-1">
                  Barrio de Buenos Aires
                </label>
                <select
                  id="direct-mus-venue-neighborhood"
                  data-testid="direct-mus-venue-neighborhood"
                  value={venueNeighborhood}
                  onChange={(e) => setVenueNeighborhood(e.target.value as NeighborhoodBA)}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 outline-none"
                >
                  {BA_NEIGHBORHOODS.map((nb) => (
                    <option key={nb} value={nb}>
                      {nb}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label htmlFor="direct-mus-venue-address" className="block text-[11px] text-slate-400 mb-1">
                  Dirección
                </label>
                <input
                  id="direct-mus-venue-address"
                  data-testid="direct-mus-venue-address"
                  type="text"
                  required
                  placeholder="Ej: Pringles 1249"
                  value={venueAddress}
                  onChange={(e) => setVenueAddress(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-100 outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-capacity" className="block text-[11px] text-slate-400 mb-1">
                  Capacidad (personas)
                </label>
                <input
                  id="direct-mus-capacity"
                  data-testid="direct-mus-capacity"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={5000}
                  required
                  value={totalCapacityText}
                  onChange={(e) => setTotalCapacityText(sanitizeNumericInput(e.target.value))}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-bold text-slate-100 outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="direct-mus-date" className="block text-[11px] font-semibold text-slate-400 mb-1">
                Fecha
              </label>
              <input
                id="direct-mus-date"
                data-testid="direct-mus-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label htmlFor="direct-mus-start-time" className="block text-[11px] font-semibold text-slate-400 mb-1">
                Inicio
              </label>
              <input
                id="direct-mus-start-time"
                data-testid="direct-mus-start-time"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label htmlFor="direct-mus-end-time" className="block text-[11px] font-semibold text-slate-400 mb-1">
                Cierre
              </label>
              <input
                id="direct-mus-end-time"
                data-testid="direct-mus-end-time"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label htmlFor="direct-mus-cancel-days" className="block text-[11px] font-semibold text-slate-400 mb-1">
                Días p/ cancelar
              </label>
              <input
                id="direct-mus-cancel-days"
                data-testid="direct-mus-cancel-days"
                type="number"
                inputMode="numeric"
                min={0}
                max={365}
                value={cancelDaysBeforeText}
                onChange={(e) => setCancelDaysBeforeText(sanitizeNumericInput(e.target.value))}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-amber-300 outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-300">Géneros musicales:</span>
            <div className="flex flex-wrap gap-1.5">
              {AVAILABLE_GENRES.map((g) => {
                const active = selectedGenres.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => toggleGenre(g)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                      active
                        ? 'bg-cyan-500 text-slate-950 border-cyan-500'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    {active ? `✓ ${g}` : g}
                  </button>
                );
              })}
            </div>
          </div>

          <EventPhotoEditor
            photoUrl={venuePhoto}
            onChange={setVenuePhoto}
            defaultPhotoUrl={defaultMusicianPhoto}
            label="Foto del evento en Cartelera"
            helperText="Se usa tu foto de perfil por defecto, pero podés subir otra imagen o pegar una URL."
            testIdPrefix="direct-mus-photo"
            accent="cyan"
          />

          <EventDemoLinksEditor
            links={demoLinks}
            onChange={setDemoLinks}
            defaultLinks={defaultMusicianLinks}
            accent="cyan"
            testIdPrefix="direct-mus-demos"
            helperText="Se precargan los links de tu perfil como base. Podés modificarlos, eliminar los que no apliquen o agregar más enlaces de Spotify/YouTube."
          />

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-200">
              Modalidad de pago y entrada al público
            </span>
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
              showEntryModeSection={true}
              testIdPrefix="direct-mus-econ"
            />
          </div>

          {formError && (
            <div
              data-testid="direct-mus-form-error"
              className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-semibold"
            >
              {formError}
            </div>
          )}

          <button
            type="submit"
            data-testid="direct-mus-submit-btn"
            className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-colors shadow-lg shadow-cyan-500/20"
          >
            <span>Publicar Directo en Cartelera</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
