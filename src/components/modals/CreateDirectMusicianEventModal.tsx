import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  CachetMode,
  EconomicTerms,
  EventProposal,
  MusicGenre,
  NeighborhoodBA,
  PublicEntryMode,
} from '../../types/index.ts';
import { offsetIsoDate, sanitizeNumericInput } from '../../utils/bookingLogic.ts';
import {
  findMusicianDirectDateConflicts,
  formatMusicianDateConflictMessage,
} from '../../utils/slotBidding.ts';
import { sanitizeEconomicTermsForMode, validateEconomicTerms } from '../../utils/musicianOpportunities.ts';
import { canMusicianUseEntryMode } from '../../domain/cuentaYOrdenRules.ts';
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
import { CreationStepHeader } from '../common/CreationStepHeader.tsx';
import { CreationStepGuide } from '../common/CreationStepGuide.tsx';
import {
  DirectEventIllustration,
  TitleNoteIllustration,
  LocationStageIllustration,
  CalendarClockIllustration,
  MusicLinksIllustration,
  PaymentCoinIllustration,
} from '../common/ActionIllustrations.tsx';

interface CreateDirectMusicianEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (eventId: string) => void;
  editingEvent?: EventProposal | null;
  onSaved?: (message: string) => void;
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
  editingEvent = null,
  onSaved,
}) => {
  const isEditing = Boolean(editingEvent);
  const { currentMusician, eventProposals, createEventProposal, editEventProposalDetails } = useApp();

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

  const [publicEntryMode, setPublicEntryMode] = useState<PublicEntryMode>('a_la_gorra');
  const [ticketPriceARS, setTicketPriceARS] = useState<number>(0);
  const [economicTerms, setEconomicTerms] = useState<EconomicTerms>({
    remunerationMode: 'a_la_gorra',
    fixedCachetARS: 0,
    hatEnabled: true,
    currency: 'ARS',
  });
  const [demoLinks, setDemoLinks] = useState<string[]>([]);
  const defaultMusicianPhoto = resolveEventPhotoUrl(
    currentMusician?.photos?.[0] || currentMusician?.avatarUrl,
    DEFAULT_EVENT_PHOTO
  );
  const [venuePhoto, setVenuePhoto] = useState<string>(defaultMusicianPhoto);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedSteps, setConfirmedSteps] = useState<Record<string, boolean>>({});
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [touchedSteps, setTouchedSteps] = useState<Record<string, boolean>>({});

  const defaultMusicianLinks = buildDefaultEventDemoLinks(currentMusician);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setConfirmedSteps({});
    setEditingStepId(null);
    setExpandedSteps({});
    setTouchedSteps({});
    if (editingEvent) {
      setTitle(editingEvent.title || '');
      setDirectEventType(editingEvent.directEventType || '');
      setDirectLineupDescription(editingEvent.directLineupDescription || currentMusician?.stageName || '');
      setVenueName(editingEvent.venueName || '');
      setVenueAddress(editingEvent.venueAddress || '');
      setVenueNeighborhood((editingEvent.venueNeighborhood as NeighborhoodBA) || 'Palermo Soho');
      setDate(editingEvent.date || offsetIsoDate(14));
      setStartTime(editingEvent.startTime || '21:00');
      setEndTime(editingEvent.endTime || '01:00');
      setTotalCapacityText(String(editingEvent.totalCapacity || 120));
      setCancelDaysBeforeText(
        editingEvent.cancelDaysBefore !== undefined && editingEvent.cancelDaysBefore !== null
          ? String(editingEvent.cancelDaysBefore)
          : ''
      );
      setSelectedGenres(
        editingEvent.targetGenres?.length ? [...editingEvent.targetGenres] : ['Indie', 'Rock']
      );
      setDemoLinks(editingEvent.demoLinks ? [...editingEvent.demoLinks] : []);
      setVenuePhoto(
        resolveEventPhotoUrl(
          editingEvent.venuePhoto || currentMusician?.photos?.[0] || currentMusician?.avatarUrl,
          DEFAULT_EVENT_PHOTO
        )
      );
      const entryMode: PublicEntryMode =
        editingEvent.publicEntryMode === 'gratuita' ? 'gratuita' : 'a_la_gorra';
      setPublicEntryMode(entryMode);
      setTicketPriceARS(0);
      setEconomicTerms(
        editingEvent.agreedEconomicTerms || {
          remunerationMode: entryMode === 'gratuita' ? 'a_la_gorra' : 'a_la_gorra',
          fixedCachetARS: 0,
          hatEnabled: entryMode === 'a_la_gorra',
          currency: 'ARS',
        }
      );
      return;
    }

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
    setPublicEntryMode('a_la_gorra');
    setTicketPriceARS(0);
    setEconomicTerms({
      remunerationMode: 'a_la_gorra',
      fixedCachetARS: 0,
      hatEnabled: true,
      currency: 'ARS',
    });
  }, [isOpen, editingEvent?.id, currentMusician]);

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
      setFormError('Ingresá el nombre del espacio o lugar donde se realiza el evento.');
      return;
    }

    const parsedCapacity = Number(totalCapacityText);
    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 1) {
      setFormError('Ingresá una capacidad válida (mínimo 1 persona).');
      return;
    }

    const effectiveEntryMode: PublicEntryMode =
      economicTerms.remunerationMode === 'a_la_gorra'
        ? 'a_la_gorra'
        : publicEntryMode === 'gratuita'
        ? 'gratuita'
        : 'a_la_gorra';
    const effectiveTicketPrice = 0;

    const musicianCheck = canMusicianUseEntryMode(effectiveEntryMode, effectiveTicketPrice);
    if (!musicianCheck.ok) {
      setFormError(
        musicianCheck.reason ||
          'Los músicos solo pueden publicar eventos a la gorra o con entrada gratis ($ 0).'
      );
      return;
    }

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

    const conflicts = findMusicianDirectDateConflicts({
      musicianId: currentMusician?.id || 'mus-1',
      date,
      startTime,
      endTime,
      eventProposals,
      excludeEventId: editingEvent?.id,
    });
    if (conflicts.length > 0) {
      setFormError(formatMusicianDateConflictMessage(conflicts[0]));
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

    if (editingEvent) {
      const res = editEventProposalDetails(editingEvent.id, {
        title: title.trim(),
        venueName: venueName.trim(),
        venueAddress: venueAddress.trim() || 'Buenos Aires',
        venueNeighborhood,
        venuePhoto: photoValidation.sanitized,
        date,
        startTime,
        endTime,
        totalCapacity: parsedCapacity,
        baseCachetARS,
        cachetType,
        publicEntryMode: effectiveEntryMode,
        agreedEconomicTerms: sanitizedTerms,
        directEventType: directEventType.trim(),
        directLineupDescription: directLineupDescription.trim(),
        directPaymentSummary,
        demoLinks: demoValidation.sanitized,
        ticketPriceARS: effectiveTicketPrice,
        ...(parsedCancelDays !== undefined ? { cancelDaysBefore: parsedCancelDays } : {}),
        clearCancelDaysBefore: parsedCancelDays === undefined,
        targetGenres: selectedGenres.length > 0 ? selectedGenres : ['Indie'],
        slots: [
          {
            id: editingEvent.slots?.[0]?.id || 'slot-1',
            startTime,
            endTime,
            requiredMusicians: currentMusician?.membersCount || 3,
            status: 'libre',
          },
        ],
        reopenToProposal: editingEvent.status === 'cancelada',
      });
      if (!res.ok) {
        setFormError(res.message || 'No se pudieron guardar los cambios.');
        return;
      }
      onSaved?.(res.message || 'Evento directo actualizado.');
      onClose();
      return;
    }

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

  const toggleStep = (id: string) => {
    setExpandedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };
  const markConfirmed = (id: string) => {
    setConfirmedSteps((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
    setEditingStepId((prev) => (prev === id ? null : prev));
    setExpandedSteps((prev) => ({ ...prev, [id]: false }));
  };
  const unconfirmStep = (id: string) => {
    setConfirmedSteps((prev) => ({ ...prev, [id]: false }));
    setEditingStepId(id);
    setExpandedSteps((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };
  const markTouched = (id: string) => {
    setTouchedSteps((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };
  const stepBodyTouchHandlers = (id: string) => ({
    onInputCapture: () => markTouched(id),
    onChangeCapture: () => markTouched(id),
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button, input, select, textarea')) {
        markTouched(id);
      }
    },
  });

  const step1Valid = Boolean(title.trim() && directEventType.trim() && directLineupDescription.trim());
  const step2Valid = Boolean(venueName.trim() && venueAddress.trim() && Number(totalCapacityText) >= 1);
  const step3Valid = Boolean(date && startTime && endTime);
  const step4Valid = selectedGenres.length > 0 && demoLinks.some((l) => l.trim().length > 0);
  const step5Valid =
    economicTerms.remunerationMode !== 'fijo' || Number(economicTerms.fixedCachetARS || 0) > 0;

  const step1Done = Boolean(confirmedSteps['direct-mus-step-1'] && step1Valid);
  const step2Done = Boolean(confirmedSteps['direct-mus-step-2'] && step2Valid);
  const step3Done = Boolean(confirmedSteps['direct-mus-step-3'] && step3Valid);
  const step4Done = Boolean(confirmedSteps['direct-mus-step-4'] && step4Valid);
  const step5Done = Boolean(confirmedSteps['direct-mus-step-5'] && step5Valid);

  const guideSteps = [
    { id: 'direct-mus-step-1', step: 1, label: 'Show', completed: step1Done },
    { id: 'direct-mus-step-2', step: 2, label: 'Lugar', completed: step2Done },
    { id: 'direct-mus-step-3', step: 3, label: 'Fecha', completed: step3Done },
    { id: 'direct-mus-step-4', step: 4, label: 'Música', completed: step4Done },
    { id: 'direct-mus-step-5', step: 5, label: 'Pago', completed: step5Done },
  ];
  const nextStepId =
    (editingStepId && guideSteps.find((s) => s.id === editingStepId && !s.completed)?.id) ||
    guideSteps.find((s) => !s.completed)?.id;
  const jumpToStep = (id: string) => {
    setExpandedSteps((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };
  const cardCls = (done: boolean, isHighlighted: boolean) =>
    `scroll-mt-4 p-3.5 rounded-2xl border transition-colors ${
      isHighlighted
        ? 'bg-amber-500/[0.05] border-amber-400/75 ring-1 ring-inset ring-amber-400/25'
        : done
        ? 'bg-slate-950/70 border-emerald-500/35'
        : 'bg-slate-950/70 border-slate-800'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-direct-mus-title"
        data-testid="create-direct-musician-modal"
        className="w-full max-w-xl max-h-[90vh] flex flex-col bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center gap-3 bg-slate-900 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Volver"
            className="min-h-[38px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/80 flex items-center justify-center gap-1.5 text-slate-200 hover:text-white text-xs font-semibold shrink-0 transition-all active:scale-[0.97]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver</span>
          </button>
          <div className="w-10 h-10 rounded-xl bg-slate-950/90 border border-emerald-500/35 flex items-center justify-center shadow-sm shrink-0">
            <DirectEventIllustration className="w-7 h-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="create-direct-mus-title" className="text-sm sm:text-base font-extrabold text-white truncate">
              {isEditing
                ? editingEvent?.status === 'cancelada'
                  ? 'Editar y reabrir evento'
                  : 'Editar evento directo'
                : 'Evento Directo'}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {isEditing
                ? `${editingEvent?.eventCode || ''} · ${editingEvent?.status === 'cancelada' ? 'Volverá a Propuesta al guardar' : 'Actualizá los datos del show'}`
                : `${currentMusician?.stageName || 'Músico / Banda'} · Sin convocatoria`}
            </p>
          </div>
        </div>

        <CreationStepGuide steps={guideSteps} onJumpToStep={jumpToStep} activeStepId={editingStepId} />

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 text-xs text-slate-300 bg-slate-900">
          {/* Paso 1: Datos y bandas */}
          <div
            id="direct-mus-step-1"
            className={`${cardCls(step1Done, nextStepId === 'direct-mus-step-1')} space-y-3`}
          >
            <CreationStepHeader
              step={1}
              title="Datos y bandas"
              tooltip="Poné título, tipo de show y quiénes tocan."
              illustration={<TitleNoteIllustration className="w-7 h-7" />}
              hint="Título, tipo y bandas"
              completed={step1Done}
              isNext={nextStepId === 'direct-mus-step-1'}
              isEditing={editingStepId === 'direct-mus-step-1' && !step1Done}
              canConfirm={Boolean(touchedSteps['direct-mus-step-1']) && step1Valid}
              onConfirm={() => markConfirmed('direct-mus-step-1')}
              onEdit={() => unconfirmStep('direct-mus-step-1')}
              collapsible
              expanded={Boolean(expandedSteps['direct-mus-step-1'])}
              onToggleExpand={() => toggleStep('direct-mus-step-1')}
            />
            {expandedSteps['direct-mus-step-1'] && (
            <div {...stepBodyTouchHandlers('direct-mus-step-1')} className={`space-y-2.5 ${step1Done ? 'opacity-70 pointer-events-none select-none' : ''}`}>
              <div>
                <label htmlFor="direct-mus-title-input" className="block text-[11px] font-semibold text-slate-300 mb-1">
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
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-type-input" className="block text-[11px] font-semibold text-slate-300 mb-1">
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
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-lineup-input" className="block text-[11px] font-semibold text-slate-300 mb-1">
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
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                />
              </div>
            </div>
            )}
          </div>

          {/* Paso 2: Lugar y capacidad */}
          <div
            id="direct-mus-step-2"
            className={`${cardCls(step2Done, nextStepId === 'direct-mus-step-2')} space-y-2.5`}
          >
            <CreationStepHeader
              step={2}
              title="Lugar y capacidad"
              tooltip="Indicá dónde es y cuánta gente entra."
              illustration={<LocationStageIllustration className="w-7 h-7" />}
              hint="Espacio, dirección y capacidad"
              completed={step2Done}
              isNext={nextStepId === 'direct-mus-step-2'}
              isEditing={editingStepId === 'direct-mus-step-2' && !step2Done}
              canConfirm={Boolean(touchedSteps['direct-mus-step-2']) && step2Valid}
              onConfirm={() => markConfirmed('direct-mus-step-2')}
              onEdit={() => unconfirmStep('direct-mus-step-2')}
              collapsible
              expanded={Boolean(expandedSteps['direct-mus-step-2'])}
              onToggleExpand={() => toggleStep('direct-mus-step-2')}
            />
            {expandedSteps['direct-mus-step-2'] && (
            <div {...stepBodyTouchHandlers('direct-mus-step-2')} className={`space-y-2.5 ${step2Done ? 'opacity-70 pointer-events-none select-none' : ''}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="direct-mus-venue-name" className="block text-[11px] text-slate-300 mb-1">
                  Nombre del espacio / lugar
                </label>
                <input
                  id="direct-mus-venue-name"
                  data-testid="direct-mus-venue-name"
                  type="text"
                  required
                  placeholder="Ej: Club Cultural Matienzo"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-venue-neighborhood" className="block text-[11px] text-slate-300 mb-1">
                  Barrio de Buenos Aires
                </label>
                <select
                  id="direct-mus-venue-neighborhood"
                  data-testid="direct-mus-venue-neighborhood"
                  value={venueNeighborhood}
                  onChange={(e) => setVenueNeighborhood(e.target.value as NeighborhoodBA)}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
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
                <label htmlFor="direct-mus-venue-address" className="block text-[11px] text-slate-300 mb-1">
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
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-capacity" className="block text-[11px] text-slate-300 mb-1">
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
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white tabular-nums outline-none focus:border-amber-500"
                />
              </div>
            </div>
            </div>
            )}
          </div>

          {/* Paso 3: Fecha y horario */}
          <div
            id="direct-mus-step-3"
            className={`${cardCls(step3Done, nextStepId === 'direct-mus-step-3')} space-y-2.5`}
          >
            <CreationStepHeader
              step={3}
              title="Fecha y horario"
              tooltip="Elegí día, inicio, cierre y plazo."
              illustration={<CalendarClockIllustration className="w-7 h-7" />}
              hint="Día y horario del show"
              completed={step3Done}
              isNext={nextStepId === 'direct-mus-step-3'}
              isEditing={editingStepId === 'direct-mus-step-3' && !step3Done}
              canConfirm={Boolean(touchedSteps['direct-mus-step-3']) && step3Valid}
              onConfirm={() => markConfirmed('direct-mus-step-3')}
              onEdit={() => unconfirmStep('direct-mus-step-3')}
              collapsible
              expanded={Boolean(expandedSteps['direct-mus-step-3'])}
              onToggleExpand={() => toggleStep('direct-mus-step-3')}
            />
            {expandedSteps['direct-mus-step-3'] && (
            <div {...stepBodyTouchHandlers('direct-mus-step-3')} className={step3Done ? 'opacity-70 pointer-events-none select-none' : ''}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="direct-mus-date" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Fecha
                </label>
                <input
                  id="direct-mus-date"
                  data-testid="direct-mus-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-start-time" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Inicio
                </label>
                <input
                  id="direct-mus-start-time"
                  data-testid="direct-mus-start-time"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-end-time" className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Cierre
                </label>
                <input
                  id="direct-mus-end-time"
                  data-testid="direct-mus-end-time"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label htmlFor="direct-mus-cancel-days" className="block text-[11px] font-semibold text-slate-300 mb-1">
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
                  className="w-full min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white outline-none focus:border-amber-500"
                />
              </div>
            </div>
            </div>
            )}
          </div>

          {/* Paso 4: Estilo, foto y demos */}
          <div
            id="direct-mus-step-4"
            className={`${cardCls(step4Done, nextStepId === 'direct-mus-step-4')} space-y-3`}
          >
            <CreationStepHeader
              step={4}
              title="Estilo, foto y demos"
              tooltip="Sumá géneros, imagen y links de música."
              illustration={<MusicLinksIllustration className="w-7 h-7" />}
              hint="Géneros, portada y demos"
              completed={step4Done}
              isNext={nextStepId === 'direct-mus-step-4'}
              isEditing={editingStepId === 'direct-mus-step-4' && !step4Done}
              canConfirm={Boolean(touchedSteps['direct-mus-step-4']) && step4Valid}
              onConfirm={() => markConfirmed('direct-mus-step-4')}
              onEdit={() => unconfirmStep('direct-mus-step-4')}
              collapsible
              expanded={Boolean(expandedSteps['direct-mus-step-4'])}
              onToggleExpand={() => toggleStep('direct-mus-step-4')}
            />
            {expandedSteps['direct-mus-step-4'] && (
            <div {...stepBodyTouchHandlers('direct-mus-step-4')} className={`space-y-3 ${step4Done ? 'opacity-70 pointer-events-none select-none' : ''}`}>
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-slate-300">Géneros musicales:</span>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_GENRES.map((g) => {
                  const active = selectedGenres.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleGenre(g)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                        active
                          ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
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
              helperText="Usamos tu foto por defecto; podés cambiarla."
              testIdPrefix="direct-mus-photo"
              accent="cyan"
            />

            <EventDemoLinksEditor
              links={demoLinks}
              onChange={setDemoLinks}
              defaultLinks={defaultMusicianLinks}
              accent="cyan"
              testIdPrefix="direct-mus-demos"
              helperText="Sumá links de Spotify o YouTube."
            />
            </div>
            )}
          </div>

          {/* Paso 5: Entrada y pago */}
          <div
            id="direct-mus-step-5"
            className={`${cardCls(step5Done, nextStepId === 'direct-mus-step-5')} space-y-2.5`}
          >
            <CreationStepHeader
              step={5}
              title="Entrada y pago"
              tooltip="Solo gratis o a la gorra ($ 0)."
              illustration={<PaymentCoinIllustration className="w-7 h-7" />}
              hint="Gratis o a la gorra ($ 0)"
              completed={step5Done}
              isNext={nextStepId === 'direct-mus-step-5'}
              isEditing={editingStepId === 'direct-mus-step-5' && !step5Done}
              canConfirm={Boolean(touchedSteps['direct-mus-step-5']) && step5Valid}
              onConfirm={() => markConfirmed('direct-mus-step-5')}
              onEdit={() => unconfirmStep('direct-mus-step-5')}
              collapsible
              expanded={Boolean(expandedSteps['direct-mus-step-5'])}
              onToggleExpand={() => toggleStep('direct-mus-step-5')}
            />
            {expandedSteps['direct-mus-step-5'] && (
            <div {...stepBodyTouchHandlers('direct-mus-step-5')} className={step5Done ? 'opacity-70 pointer-events-none select-none' : ''}>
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
              allowedEntryModes={['a_la_gorra', 'gratuita']}
              testIdPrefix="direct-mus-econ"
            />
            </div>
            )}
          </div>

          {formError && (
            <div
              data-testid="direct-mus-form-error"
              className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 font-semibold"
            >
              {formError}
            </div>
          )}

          <button
            type="submit"
            data-testid="direct-mus-submit-btn"
            className="w-full min-h-[54px] py-2.5 px-3.5 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 border border-amber-300/80 text-slate-950 font-black text-xs sm:text-[13px] flex items-center justify-between gap-3 transition-all shadow-lg shadow-amber-500/20 ring-1 ring-inset ring-white/30 active:scale-[0.98]"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-950/90 border border-amber-200/30 flex items-center justify-center shrink-0">
                <DirectEventIllustration className="w-6 h-6" />
              </div>
              <span>
                {isEditing
                  ? editingEvent?.status === 'cancelada'
                    ? 'Guardar y volver a Propuesta'
                    : 'Guardar cambios del evento'
                  : 'Publicar Directo en Cartelera'}
              </span>
            </div>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </form>
      </div>
    </div>
  );
};
