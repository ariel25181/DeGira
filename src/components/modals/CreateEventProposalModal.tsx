import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Sparkles,
  ArrowRight,
  Check,
  DollarSign,
  Percent,
  Ticket,
  Music,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  EventProposal,
  EventSlot,
  MusicGenre,
  NeighborhoodBA,
  CachetMode,
  EconomicTerms,
  PercentageCalculationBase,
  PublicEntryMode,
  RemunerationMode,
} from '../../types/index.ts';
import { formatCachet, offsetIsoDate, sanitizeNumericInput } from '../../utils/bookingLogic.ts';
import {
  findVenueDateConflicts,
  formatVenueDateConflictMessage,
  makeUniqueId,
} from '../../utils/slotBidding.ts';
import {
  CALCULATION_BASE_LABELS,
  formatEconomicTermsSummary,
  sanitizeEconomicTermsForMode,
  validateEconomicTerms,
} from '../../utils/musicianOpportunities.ts';
import { buildDirectPaymentSummary } from '../../utils/directEvents.ts';
import { validateEventDemoLinkInputs } from '../../utils/eventDemoLinks.ts';
import {
  DEFAULT_BAR_PHOTO,
  DEFAULT_EVENT_PHOTO,
  resolveEventPhotoUrl,
  validateEventPhotoInput,
} from '../../utils/eventPhoto.ts';
import { EconomicTermsEditor } from '../common/EconomicTermsEditor.tsx';
import { EventDemoLinksEditor } from '../common/EventDemoLinksEditor.tsx';
import { EventPhotoEditor } from '../common/EventPhotoEditor.tsx';
import { AirbnbVenueOnboardingFields } from '../common/AirbnbVenueOnboardingFields.tsx';
import { CreationStepHeader } from '../common/CreationStepHeader.tsx';
import { CreationStepGuide } from '../common/CreationStepGuide.tsx';
import {
  CallsSearchIllustration,
  DirectEventIllustration,
  VenueStageIllustration,
  CreateEventIllustration,
  MusicianProposalsIllustration,
  TitleNoteIllustration,
  PaymentCoinIllustration,
  MusicLinksIllustration,
  CalendarClockIllustration,
  GuitarAmpIllustration,
} from '../common/ActionIllustrations.tsx';
import {
  AIRBNB_POLICY_DETAILS,
  canBarPublishEventToCartelera,
  createLightweightVenueRegistration,
  validateVenueAirbnbOnboarding,
  type AirbnbCancellationTier,
  type VenueFiscalProfile,
} from '../../domain/cuentaYOrdenRules.ts';
import { DEFAULT_CANCELLATION_POLICY, PLATFORM_COMMISSION_PERCENT } from '../../config/platformConfig.ts';

interface CreateEventProposalModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingEvent?: EventProposal | null;
  onSaved?: (message: string) => void;
}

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

export const CreateEventProposalModal: React.FC<CreateEventProposalModalProps> = ({
  isOpen,
  onClose,
  editingEvent = null,
  onSaved,
}) => {
  const isEditing = Boolean(editingEvent);
  const {
    currentVenue,
    venues,
    ownedVenues,
    venueFiscalProfiles,
    activeBarAccountId,
    userDisplayName,
    eventProposals,
    saveVenueFiscalProfile,
    createEventProposal,
    editEventProposalDetails,
    saveVenueRiderTemplate,
    addNewVenue,
  } = useApp();
  const barOwnedVenues = ownedVenues && ownedVenues.length > 0 ? ownedVenues : venues;
  const hasExistingVenues = barOwnedVenues.length > 0;

  const [selectedVenueId, setSelectedVenueId] = useState<string>(currentVenue?.id || barOwnedVenues[0]?.id || '');
  const [isCreatingNewVenue, setIsCreatingNewVenue] = useState(!hasExistingVenues);
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenueAddress, setNewVenueAddress] = useState('');
  const [newVenueNeighborhood, setNewVenueNeighborhood] = useState<NeighborhoodBA>('San Telmo');
  const [newVenueFiscalDraft, setNewVenueFiscalDraft] = useState<Partial<VenueFiscalProfile>>({
    ownerFullName: userDisplayName || '',
    photoUrl: DEFAULT_BAR_PHOTO,
    payoutAccountType: 'mercadopago',
    defaultCancellationPolicy: DEFAULT_CANCELLATION_POLICY,
    mandateAccepted: false,
  });
  const [eventCancellationPolicy, setEventCancellationPolicy] =
    useState<AirbnbCancellationTier>(DEFAULT_CANCELLATION_POLICY);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => offsetIsoDate(7));
  const [startTime, setStartTime] = useState('20:30');
  const [endTime, setEndTime] = useState('01:00');
  const [totalCapacityText, setTotalCapacityText] = useState('80');
  const [cachetType, setCachetType] = useState<CachetMode>('fijo');
  const [remunerationMode, setRemunerationMode] = useState<RemunerationMode>('fijo');
  const [baseCachetText, setBaseCachetText] = useState('');
  const [percentageRateText, setPercentageRateText] = useState('');
  const [percentageBeneficiary, setPercentageBeneficiary] = useState<'musico' | 'bar'>('musico');
  const [calculationBase, setCalculationBase] =
    useState<PercentageCalculationBase>('ingresos_netos_cargos');
  const [includeHatInMixto, setIncludeHatInMixto] = useState(false);
  const [isFreeEntry, setIsFreeEntry] = useState(false);
  const [ticketPriceText, setTicketPriceText] = useState('');
  const [cancelDaysBeforeText, setCancelDaysBeforeText] = useState('2');
  const [selectedGenres, setSelectedGenres] = useState<MusicGenre[]>(['Jazz', 'Blues & Soul']);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const formErrorRef = useRef<HTMLDivElement | null>(null);
  const [confirmedSteps, setConfirmedSteps] = useState<Record<string, boolean>>({});
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [touchedSteps, setTouchedSteps] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (formError && formErrorRef.current) {
      formErrorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [formError]);

  const [creationMode, setCreationMode] = useState<'convocatoria' | 'directo'>('convocatoria');
  const [directEventType, setDirectEventType] = useState('');
  const [directLineupDescription, setDirectLineupDescription] = useState('');
  const [directPublicEntryMode, setDirectPublicEntryMode] = useState<PublicEntryMode>('paga');
  const [directTicketPriceARS, setDirectTicketPriceARS] = useState<number>(0);
  const [directEconomicTerms, setDirectEconomicTerms] = useState<EconomicTerms>({
    remunerationMode: 'fijo',
    fixedCachetARS: undefined,
    hatEnabled: false,
    currency: 'ARS',
  });
  const [demoLinks, setDemoLinks] = useState<string[]>([]);
  const [customVenuePhoto, setCustomVenuePhoto] = useState<string>('');
  const [hasCustomPhoto, setHasCustomPhoto] = useState<boolean>(false);

  // Rider details
  const [stageSize, setStageSize] = useState('6x4 metros');
  const [soundSystem, setSoundSystem] = useState('Consola digital 16 canales, 2 cajas activas 1000W');
  const [micCountText, setMicCountText] = useState('4');
  const [lighting, setLighting] = useState('Tachos LED RGB dimeables y frontales cálidas');
  const [backline, setBackline] = useState('Batería armada, ampli Fender Twin Reverb, ampli bajo Ampeg');

  const loadVenueRiderTemplate = () => {
    if (currentVenue?.defaultRiderTemplate) {
      const t = currentVenue.defaultRiderTemplate;
      setStageSize(t.stageSize);
      setSoundSystem(t.soundSystem);
      setMicCountText(String(t.micCount || 4));
      setLighting(t.lighting);
      setBackline(t.backline.join(', '));
    }
  };

  // Slots (1 or more musicians for different times)
  const [slots, setSlots] = useState<Array<{ id: string; startTime: string; endTime: string; requiredMusicians: number }>>([
    { id: 'slot-1', startTime: '21:00', endTime: '22:15', requiredMusicians: 2 },
    { id: 'slot-2', startTime: '22:45', endTime: '00:15', requiredMusicians: 3 },
  ]);

  useEffect(() => {
    if (!isOpen) return;
    if (editingEvent) {
      setSelectedVenueId(editingEvent.venueId);
      setIsCreatingNewVenue(false);
      setFormError(null);
      setConfirmedSteps({});
      setEditingStepId(null);
      setExpandedSteps({});
      setTouchedSteps({});
      setTitle(editingEvent.title || '');
      setDate(editingEvent.date || offsetIsoDate(7));
      setStartTime(editingEvent.startTime || '20:30');
      setEndTime(editingEvent.endTime || '01:00');
      setTotalCapacityText(String(editingEvent.totalCapacity || 80));
      const mode: 'convocatoria' | 'directo' = editingEvent.isDirectEvent ? 'directo' : 'convocatoria';
      setCreationMode(mode);
      const terms = editingEvent.agreedEconomicTerms;
      const inferredRemMode: RemunerationMode =
        terms?.remunerationMode ||
        (editingEvent.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo');
      setRemunerationMode(inferredRemMode);
      setCachetType(
        inferredRemMode === 'a_la_gorra' || editingEvent.cachetType === 'a_la_gorra'
          ? 'a_la_gorra'
          : 'fijo'
      );
      setBaseCachetText(
        terms?.fixedCachetARS && terms.fixedCachetARS > 0
          ? String(terms.fixedCachetARS)
          : editingEvent.baseCachetARS > 0
          ? String(editingEvent.baseCachetARS)
          : ''
      );
      setPercentageRateText(
        terms?.percentageConfig?.percentage !== undefined &&
          terms?.percentageConfig?.percentage !== null
          ? String(terms.percentageConfig.percentage)
          : ''
      );
      setPercentageBeneficiary(
        terms?.percentageConfig?.beneficiaryParty === 'bar' ? 'bar' : 'musico'
      );
      setCalculationBase(terms?.percentageConfig?.calculationBase || 'ingresos_netos_cargos');
      setIncludeHatInMixto(Boolean(terms?.hatEnabled && inferredRemMode === 'mixto'));
      const entryMode: PublicEntryMode =
        editingEvent.publicEntryMode ||
        (editingEvent.cachetType === 'a_la_gorra'
          ? 'a_la_gorra'
          : Number(editingEvent.ticketPriceARS || 0) === 0
          ? 'gratuita'
          : 'paga');
      setIsFreeEntry(entryMode === 'gratuita');
      setTicketPriceText(
        entryMode === 'gratuita' || entryMode === 'a_la_gorra'
          ? '0'
          : editingEvent.ticketPriceARS && editingEvent.ticketPriceARS > 0
          ? String(editingEvent.ticketPriceARS)
          : ''
      );
      setCancelDaysBeforeText(
        editingEvent.cancelDaysBefore !== undefined && editingEvent.cancelDaysBefore !== null
          ? String(editingEvent.cancelDaysBefore)
          : ''
      );
      setSelectedGenres(
        editingEvent.targetGenres && editingEvent.targetGenres.length > 0
          ? [...editingEvent.targetGenres]
          : ['Jazz']
      );
      setDirectEventType(editingEvent.directEventType || '');
      setDirectLineupDescription(editingEvent.directLineupDescription || '');
      setDirectPublicEntryMode(entryMode);
      setDirectTicketPriceARS(
        entryMode === 'gratuita' || entryMode === 'a_la_gorra'
          ? 0
          : Number(editingEvent.ticketPriceARS || 0)
      );
      setDirectEconomicTerms(
        terms || {
          remunerationMode: inferredRemMode,
          fixedCachetARS: editingEvent.baseCachetARS || 0,
          hatEnabled: inferredRemMode === 'a_la_gorra',
          currency: 'ARS',
        }
      );
      setDemoLinks(editingEvent.demoLinks ? [...editingEvent.demoLinks] : []);
      if (editingEvent.venuePhoto) {
        setCustomVenuePhoto(editingEvent.venuePhoto);
        setHasCustomPhoto(true);
      } else {
        setCustomVenuePhoto('');
        setHasCustomPhoto(false);
      }
      if (editingEvent.rider) {
        setStageSize(editingEvent.rider.stageSize || '6x4 metros');
        setSoundSystem(
          editingEvent.rider.soundSystem ||
            'Consola digital 16 canales, 2 cajas activas 1000W'
        );
        setMicCountText(String(editingEvent.rider.micCount || 4));
        setLighting(
          editingEvent.rider.lighting || 'Tachos LED RGB dimeables y frontales cálidas'
        );
        setBackline(
          Array.isArray(editingEvent.rider.backline)
            ? editingEvent.rider.backline.join(', ')
            : ''
        );
      }
      setSlots(
        editingEvent.slots && editingEvent.slots.length > 0
          ? editingEvent.slots.map((s) => ({
              id: s.id,
              startTime: s.startTime,
              endTime: s.endTime,
              requiredMusicians: s.requiredMusicians,
            }))
          : [{ id: 'slot-1', startTime: '21:00', endTime: '22:15', requiredMusicians: 2 }]
      );
      setEventCancellationPolicy(
        editingEvent.cancellationPolicy ||
          venueFiscalProfiles[editingEvent.venueId]?.defaultCancellationPolicy ||
          DEFAULT_CANCELLATION_POLICY
      );
      return;
    }

    const hasExisting = barOwnedVenues.length > 0;
    if (hasExisting) {
      setSelectedVenueId(currentVenue?.id || barOwnedVenues[0]?.id || '');
      setIsCreatingNewVenue(false);
    } else {
      setSelectedVenueId('');
      setIsCreatingNewVenue(true);
    }
    setTitle('');
    setFormError(null);
    setConfirmedSteps({});
    setEditingStepId(null);
    setExpandedSteps({});
    setTouchedSteps({});
    setCancelDaysBeforeText('2');
    setCachetType('fijo');
    setRemunerationMode('fijo');
    setBaseCachetText('');
    setPercentageRateText('');
    setPercentageBeneficiary('musico');
    setCalculationBase('ingresos_netos_cargos');
    setIncludeHatInMixto(false);
    setIsFreeEntry(false);
    setTicketPriceText('');
    setCreationMode('convocatoria');
    setDirectEventType('');
    setDirectLineupDescription('');
    setDirectPublicEntryMode('paga');
    setDirectTicketPriceARS(0);
    setDirectEconomicTerms({
      remunerationMode: 'fijo',
      fixedCachetARS: undefined,
      hatEnabled: false,
      currency: 'ARS',
    });
    setDemoLinks([]);
    setCustomVenuePhoto('');
    setHasCustomPhoto(false);
    setNewVenueFiscalDraft({
      ownerFullName: userDisplayName || '',
      photoUrl: DEFAULT_BAR_PHOTO,
      payoutAccountType: 'mercadopago',
      defaultCancellationPolicy: DEFAULT_CANCELLATION_POLICY,
      mandateAccepted: false,
    });
    const initVenueId = currentVenue?.id || barOwnedVenues[0]?.id || '';
    setEventCancellationPolicy(
      (initVenueId && venueFiscalProfiles[initVenueId]?.defaultCancellationPolicy) ||
        DEFAULT_CANCELLATION_POLICY
    );
  }, [isOpen, editingEvent?.id, currentVenue?.id, barOwnedVenues.length, userDisplayName]);

  if (!isOpen) return null;

  const previewVenue =
    !isCreatingNewVenue
      ? barOwnedVenues.find((v) => v.id === selectedVenueId) || currentVenue || barOwnedVenues[0]
      : null;
  const defaultVenuePhoto = resolveEventPhotoUrl(
    previewVenue?.photos?.[0] || previewVenue?.coverPhoto,
    DEFAULT_EVENT_PHOTO
  );
  const effectiveEventPhoto =
    hasCustomPhoto && customVenuePhoto ? customVenuePhoto : defaultVenuePhoto;

  const toggleGenre = (genre: MusicGenre) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const addSlot = () => {
    const newId = makeUniqueId('slot');
    setSlots((prev) => [
      ...prev,
      { id: newId, startTime: '00:30', endTime: '01:30', requiredMusicians: 1 },
    ]);
  };

  const removeSlot = (id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const updateSlot = (id: string, field: 'startTime' | 'endTime' | 'requiredMusicians', val: any) => {
    setSlots((prev) =>
      prev.map((s) => (s.id === id ? { ...s, [field]: val } : s))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedCapacity = Number(totalCapacityText);
    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 1) {
      setFormError('Ingresá una capacidad de sala válida (mínimo 1 persona).');
      return;
    }

    const demoValidation = validateEventDemoLinkInputs(demoLinks);
    if (!demoValidation.valid) {
      setFormError(demoValidation.error || 'Revisá los links de demos (Spotify / YouTube).');
      return;
    }

    const photoValidation = validateEventPhotoInput(effectiveEventPhoto);
    if (!photoValidation.valid || !photoValidation.sanitized) {
      setFormError(photoValidation.error || 'Revisá la foto seleccionada para el evento.');
      return;
    }

    if (creationMode === 'directo') {
      if (!directEventType.trim()) {
        setFormError('Describí el tipo de evento (ej: Fiesta Indie, Ciclo Acústico, Show propio).');
        return;
      }
      if (!directLineupDescription.trim()) {
        setFormError('Describí las bandas o músicos que van a tocar en el evento.');
        return;
      }

      const effectiveDirectTicketPrice =
        directEconomicTerms.remunerationMode === 'a_la_gorra' || directPublicEntryMode === 'gratuita'
          ? 0
          : directTicketPriceARS;
      const effectiveDirectEntryMode: PublicEntryMode =
        directEconomicTerms.remunerationMode === 'a_la_gorra'
          ? 'a_la_gorra'
          : directPublicEntryMode;
      const sanitizedDirectTerms = sanitizeEconomicTermsForMode(
        directEconomicTerms,
        effectiveDirectEntryMode
      );
      const directEconValidation = validateEconomicTerms({
        terms: sanitizedDirectTerms,
        publicEntryMode: effectiveDirectEntryMode,
        ticketPriceARS: effectiveDirectTicketPrice,
        phase: 'confirm_agreement',
      });
      if (!directEconValidation.valid) {
        setFormError(directEconValidation.reason || 'Revisá la modalidad de pago y entrada del evento.');
        return;
      }

      let parsedDirectCancelDays: number | undefined = 2;
      if (cancelDaysBeforeText.trim() !== '') {
        const n = Number(cancelDaysBeforeText);
        if (!Number.isFinite(n) || n < 0 || n > 365 || !Number.isInteger(n)) {
          setFormError('Ingresá una cantidad entera de días (0 a 365) para cancelar, o dejalo vacío.');
          return;
        }
        parsedDirectCancelDays = n;
      } else {
        parsedDirectCancelDays = undefined;
      }

      let activeVenue = barOwnedVenues.find((v) => v.id === selectedVenueId) || currentVenue || barOwnedVenues[0];
      let fiscalForGate: Partial<VenueFiscalProfile> | undefined = activeVenue
        ? venueFiscalProfiles[activeVenue.id]
        : undefined;

      if (isCreatingNewVenue) {
        if (!newVenueName.trim()) {
          setFormError('Ingresá el nombre de tu espacio o anfitrión para crear el evento.');
          return;
        }
        const fiscalCandidate: Partial<VenueFiscalProfile> = {
          ...newVenueFiscalDraft,
          address: newVenueAddress.trim() || newVenueFiscalDraft.address,
          neighborhood: newVenueNeighborhood,
          capacity: parsedCapacity,
          photoCount: Math.max(1, Number(newVenueFiscalDraft.photoCount || 1)),
        };
        const airbnbCheck = validateVenueAirbnbOnboarding(fiscalCandidate, {
          requireVenueDetails: true,
        });
        if (!airbnbCheck.ok) {
          setFormError(airbnbCheck.errors[0]);
          return;
        }
        fiscalForGate = fiscalCandidate;
      } else if (!activeVenue) {
        setFormError('No hay ningún local seleccionado. Activá "+ Registrar Nuevo Local" para crear el primero.');
        return;
      }

      if (!isCreatingNewVenue && activeVenue) {
        const directConflicts = findVenueDateConflicts({
          venueId: activeVenue.id,
          date,
          startTime,
          endTime,
          eventProposals,
          excludeEventId: editingEvent?.id,
        });
        if (directConflicts.length > 0) {
          setFormError(formatVenueDateConflictMessage(directConflicts[0]));
          return;
        }
      }

      const barGate = canBarPublishEventToCartelera({
        creatorRole: 'bar',
        publicEntryMode: effectiveDirectEntryMode,
        ticketPriceARS: effectiveDirectTicketPrice,
        onlinePaymentEnabled: true,
        venueFiscalProfile: fiscalForGate,
        requireVenueDetails: false,
      });
      if (!barGate.ok) {
        setFormError(barGate.errors[0]);
        return;
      }

      if (isCreatingNewVenue) {
        const resolvedNewVenuePhoto = resolveEventPhotoUrl(
          newVenueFiscalDraft.photoUrl,
          DEFAULT_BAR_PHOTO
        );
        activeVenue = addNewVenue({
          name: newVenueName.trim(),
          address: newVenueAddress.trim() || 'Av. Corrientes 1500',
          neighborhood: newVenueNeighborhood,
          coverPhoto: resolvedNewVenuePhoto,
          photos: [resolvedNewVenuePhoto],
          capacity: parsedCapacity,
          type: 'Cervecería',
          bio: `Nuevo local y sala de música en vivo en ${newVenueNeighborhood}.`,
          backline: ['Escenario', 'Consola de sonido', 'Barra'],
          acousticCharacteristics: 'Acústica cuidada para música en vivo',
          hospitality: 'Consumición y camarín para músicos',
          venueCbuAlias: newVenueFiscalDraft.payoutCbuOrAlias || 'degira.nuevo.anfitrion.mp',
          cancellationPolicy:
            newVenueFiscalDraft.defaultCancellationPolicy || eventCancellationPolicy,
        });
        saveVenueFiscalProfile(
          createLightweightVenueRegistration({
            ...newVenueFiscalDraft,
            venueId: activeVenue.id,
            ownerUserId: activeBarAccountId || activeVenue.id,
            fallbackName: userDisplayName || activeVenue.name,
            photoUrl: resolvedNewVenuePhoto,
            defaultCancellationPolicy:
              newVenueFiscalDraft.defaultCancellationPolicy || eventCancellationPolicy,
            mandateAccepted: true,
            address: activeVenue.address,
            neighborhood: activeVenue.neighborhood,
            capacity: parsedCapacity,
            photoCount: 1,
            houseRules: String(newVenueFiscalDraft.houseRules || '').trim(),
          })
        );
      }

      const directCachetType: CachetMode =
        sanitizedDirectTerms.remunerationMode === 'a_la_gorra' ? 'a_la_gorra' : 'fijo';
      const directBaseCachet =
        directCachetType === 'a_la_gorra' ? 0 : sanitizedDirectTerms.fixedCachetARS || 0;
      const directPaymentSummary = buildDirectPaymentSummary({
        economicTerms: sanitizedDirectTerms,
        publicEntryMode: effectiveDirectEntryMode,
        ticketPriceARS: effectiveDirectTicketPrice,
      });

      if (editingEvent) {
        const res = editEventProposalDetails(editingEvent.id, {
          venuePhoto: photoValidation.sanitized,
          title: title.trim() || `${directEventType.trim()} en ${activeVenue.name}`,
          date,
          startTime,
          endTime,
          totalCapacity: parsedCapacity,
          baseCachetARS: directBaseCachet,
          cachetType: directCachetType,
          publicEntryMode: effectiveDirectEntryMode,
          agreedEconomicTerms: sanitizedDirectTerms,
          isDirectEvent: true,
          directEventType: directEventType.trim(),
          directLineupDescription: directLineupDescription.trim(),
          directPaymentSummary,
          demoLinks: demoValidation.sanitized,
          ticketPriceARS: effectiveDirectTicketPrice,
          cancellationPolicy:
            fiscalForGate?.defaultCancellationPolicy || eventCancellationPolicy,
          platformFeePercent: PLATFORM_COMMISSION_PERCENT,
          mpEscrowCustody: effectiveDirectEntryMode === 'paga' && effectiveDirectTicketPrice > 0,
          ...(parsedDirectCancelDays !== undefined ? { cancelDaysBefore: parsedDirectCancelDays } : {}),
          clearCancelDaysBefore: parsedDirectCancelDays === undefined,
          targetGenres: selectedGenres.length > 0 ? selectedGenres : ['Jazz'],
          slots: [
            {
              id: editingEvent.slots?.[0]?.id || 'slot-1',
              startTime,
              endTime,
              requiredMusicians: 1,
              status: 'libre',
            },
          ],
          rider: activeVenue.defaultRiderTemplate || {
            stageSize,
            soundSystem,
            micCount: Math.max(1, Number(micCountText) || 4),
            backline: backline.split(',').map((s) => s.trim()),
            lighting,
          },
          reopenToProposal: editingEvent.status === 'cancelada',
        });
        if (!res.ok) {
          setFormError(res.message || 'No se pudieron guardar los cambios.');
          return;
        }
        onSaved?.(res.message || 'Evento actualizado.');
        onClose();
        return;
      }

      createEventProposal({
        venueId: activeVenue.id,
        venueName: activeVenue.name,
        venueAddress: activeVenue.address,
        venueNeighborhood: activeVenue.neighborhood as NeighborhoodBA,
        venuePhoto: photoValidation.sanitized,
        title: title.trim() || `${directEventType.trim()} en ${activeVenue.name}`,
        date,
        startTime,
        endTime,
        totalCapacity: parsedCapacity,
        baseCachetARS: directBaseCachet,
        cachetType: directCachetType,
        publicEntryMode: effectiveDirectEntryMode,
        agreedEconomicTerms: sanitizedDirectTerms,
        originType: 'bar',
        isDirectEvent: true,
        directCreatorRole: 'bar',
        directCreatorId: activeVenue.id,
        directEventType: directEventType.trim(),
        directLineupDescription: directLineupDescription.trim(),
        directPaymentSummary,
        demoLinks: demoValidation.sanitized,
        ticketPriceARS: effectiveDirectTicketPrice,
        cancellationPolicy:
          fiscalForGate?.defaultCancellationPolicy || eventCancellationPolicy,
        platformFeePercent: PLATFORM_COMMISSION_PERCENT,
        mpEscrowCustody: true,
        ...(parsedDirectCancelDays !== undefined ? { cancelDaysBefore: parsedDirectCancelDays } : {}),
        targetGenres: selectedGenres.length > 0 ? selectedGenres : ['Jazz'],
        slots: [
          {
            id: 'slot-1',
            startTime,
            endTime,
            requiredMusicians: 1,
            status: 'libre',
          },
        ],
        rider: activeVenue.defaultRiderTemplate || {
          stageSize,
          soundSystem,
          micCount: Math.max(1, Number(micCountText) || 4),
          backline: backline.split(',').map((s) => s.trim()),
          lighting,
        },
        status: 'publicada',
      });

      onClose();
      return;
    }

    const effectiveCachetType: CachetMode =
      remunerationMode === 'a_la_gorra' ? 'a_la_gorra' : 'fijo';
    const parsedBaseCachet =
      remunerationMode === 'a_la_gorra' || remunerationMode === 'porcentaje_entradas'
        ? 0
        : Number(baseCachetText);
    if (
      remunerationMode === 'fijo' &&
      (!Number.isFinite(parsedBaseCachet) || parsedBaseCachet <= 0)
    ) {
      setFormError('Ingresá un monto de caché válido en ARS o seleccioná otra modalidad.');
      return;
    }

    const parsedTicketPrice =
      remunerationMode === 'a_la_gorra' || isFreeEntry
        ? 0
        : ticketPriceText === ''
        ? 0
        : Number(ticketPriceText);
    if (
      remunerationMode !== 'a_la_gorra' &&
      !isFreeEntry &&
      (!Number.isFinite(parsedTicketPrice) || parsedTicketPrice < 0)
    ) {
      setFormError('Ingresá un precio de entrada válido (0 o mayor).');
      return;
    }

    const publicEntryMode: PublicEntryMode =
      remunerationMode === 'a_la_gorra' ? 'a_la_gorra' : isFreeEntry ? 'gratuita' : 'paga';

    const rawPercentage = percentageRateText.trim() === '' ? null : Number(percentageRateText);
    const rawTerms: EconomicTerms = {
      remunerationMode,
      fixedCachetARS:
        remunerationMode === 'fijo' || remunerationMode === 'mixto' ? parsedBaseCachet : 0,
      hatEnabled: remunerationMode === 'a_la_gorra' || (remunerationMode === 'mixto' && includeHatInMixto),
      currency: 'ARS',
      ...((remunerationMode === 'porcentaje_entradas' || remunerationMode === 'mixto') && {
        percentageConfig: {
          percentage: rawPercentage,
          isPendingNegotiation: false,
          beneficiaryParty: percentageBeneficiary,
          calculationBase,
          includeServiceFees: false,
          promoTicketsPolicy: 'excluidas',
          refundsPolicy: 'descontar_devoluciones',
          settlementTiming: 'post_evento_24h',
          currency: 'ARS',
        },
      }),
    };

    const agreedEconomicTerms = sanitizeEconomicTermsForMode(rawTerms, publicEntryMode);
    const econValidation = validateEconomicTerms({
      terms: agreedEconomicTerms,
      publicEntryMode,
      ticketPriceARS: parsedTicketPrice,
      phase: 'confirm_agreement',
    });
    if (!econValidation.valid) {
      setFormError(econValidation.reason || 'Revisá la configuración económica del evento.');
      return;
    }

    let parsedCancelDays: number | undefined;
    if (cancelDaysBeforeText.trim() !== '') {
      const n = Number(cancelDaysBeforeText);
      if (!Number.isFinite(n) || n < 0 || n > 365 || !Number.isInteger(n)) {
        setFormError('Ingresá una cantidad entera de días (0 a 365) para cancelar, o dejalo vacío.');
        return;
      }
      parsedCancelDays = n;
    }

    const parsedMicCount = Math.max(1, Number(micCountText) || 4);

    const formattedSlots: EventSlot[] = slots.map((s) => ({
      id: s.id,
      startTime: s.startTime,
      endTime: s.endTime,
      requiredMusicians: s.requiredMusicians,
      status: 'libre',
    }));

    const newRider = {
      stageSize,
      soundSystem,
      micCount: parsedMicCount,
      backline: backline.split(',').map((s) => s.trim()),
      lighting,
    };

    let activeVenue = barOwnedVenues.find((v) => v.id === selectedVenueId) || currentVenue || barOwnedVenues[0];

    if (isCreatingNewVenue) {
      if (!newVenueName.trim()) {
        setFormError('Ingresá el nombre de tu espacio o anfitrión para crear el evento.');
        return;
      }
      const fiscalCandidate: Partial<VenueFiscalProfile> = {
        ...newVenueFiscalDraft,
        address: newVenueAddress.trim() || newVenueFiscalDraft.address,
        neighborhood: newVenueNeighborhood,
        capacity: parsedCapacity,
        photoCount: Math.max(1, Number(newVenueFiscalDraft.photoCount || 1)),
      };
      const fiscalValidation = validateVenueAirbnbOnboarding(fiscalCandidate, {
        requireVenueDetails: true,
      });

      const resolvedNewVenuePhoto = resolveEventPhotoUrl(
        newVenueFiscalDraft.photoUrl,
        DEFAULT_BAR_PHOTO
      );
      activeVenue = addNewVenue({
        name: newVenueName.trim(),
        address: newVenueAddress.trim() || 'Av. Corrientes 1500',
        neighborhood: newVenueNeighborhood,
        coverPhoto: resolvedNewVenuePhoto,
        photos: [resolvedNewVenuePhoto],
        capacity: parsedCapacity,
        type: 'Cervecería',
        bio: `Nuevo local y sala de música en vivo en ${newVenueNeighborhood}.`,
        backline: ['Escenario', 'Consola de sonido', 'Barra'],
        acousticCharacteristics: 'Acústica cuidada para música en vivo',
        hospitality: 'Consumición y camarín para músicos',
        venueCbuAlias: newVenueFiscalDraft.payoutCbuOrAlias || 'degira.nuevo.anfitrion.mp',
        cancellationPolicy:
          newVenueFiscalDraft.defaultCancellationPolicy || eventCancellationPolicy,
      });

      if (fiscalValidation.ok) {
        saveVenueFiscalProfile(
          createLightweightVenueRegistration({
            ...newVenueFiscalDraft,
            venueId: activeVenue.id,
            ownerUserId: activeBarAccountId || activeVenue.id,
            fallbackName: userDisplayName || activeVenue.name,
            photoUrl: resolvedNewVenuePhoto,
            defaultCancellationPolicy:
              newVenueFiscalDraft.defaultCancellationPolicy || eventCancellationPolicy,
            mandateAccepted: true,
            address: activeVenue.address,
            neighborhood: activeVenue.neighborhood,
            capacity: parsedCapacity,
            photoCount: 1,
            houseRules: String(newVenueFiscalDraft.houseRules || '').trim(),
          })
        );
      }
    } else if (!activeVenue) {
      setFormError('No hay ningún local seleccionado. Activá "+ Registrar Nuevo Local" para crear el primero.');
      return;
    }

    if (!isCreatingNewVenue && activeVenue) {
      const callConflicts = findVenueDateConflicts({
        venueId: activeVenue.id,
        date,
        startTime,
        endTime,
        eventProposals,
        excludeEventId: editingEvent?.id,
      });
      if (callConflicts.length > 0) {
        setFormError(formatVenueDateConflictMessage(callConflicts[0]));
        return;
      }
    }

    if (saveAsTemplate) {
      saveVenueRiderTemplate(activeVenue.id, newRider);
    }

    if (editingEvent) {
      const existingSlotsById = new Map((editingEvent.slots || []).map((s) => [s.id, s]));
      const mergedSlots: EventSlot[] = slots.map((s) => {
        const prev = existingSlotsById.get(s.id);
        if (prev && editingEvent.status !== 'cancelada') {
          return {
            ...prev,
            startTime: s.startTime,
            endTime: s.endTime,
            requiredMusicians: s.requiredMusicians,
          };
        }
        return {
          id: s.id,
          startTime: s.startTime,
          endTime: s.endTime,
          requiredMusicians: s.requiredMusicians,
          status: 'libre',
        };
      });

      const res = editEventProposalDetails(editingEvent.id, {
        venuePhoto: photoValidation.sanitized,
        title: title.trim() || `Noche Musical en ${activeVenue.name}`,
        date,
        startTime,
        endTime,
        totalCapacity: parsedCapacity,
        baseCachetARS: parsedBaseCachet,
        cachetType: effectiveCachetType,
        publicEntryMode,
        agreedEconomicTerms,
        isDirectEvent: false,
        demoLinks: demoValidation.sanitized,
        ticketPriceARS: parsedTicketPrice,
        cancellationPolicy:
          venueFiscalProfiles[activeVenue.id]?.defaultCancellationPolicy ||
          eventCancellationPolicy,
        platformFeePercent: PLATFORM_COMMISSION_PERCENT,
        mpEscrowCustody: publicEntryMode === 'paga' && parsedTicketPrice > 0,
        ...(parsedCancelDays !== undefined ? { cancelDaysBefore: parsedCancelDays } : {}),
        clearCancelDaysBefore: parsedCancelDays === undefined,
        targetGenres: selectedGenres.length > 0 ? selectedGenres : ['Jazz'],
        slots: mergedSlots,
        rider: newRider,
        reopenToProposal: editingEvent.status === 'cancelada',
      });
      if (!res.ok) {
        setFormError(res.message || 'No se pudieron guardar los cambios.');
        return;
      }
      onSaved?.(res.message || 'Evento actualizado.');
      onClose();
      return;
    }

    createEventProposal({
      venueId: activeVenue.id,
      venueName: activeVenue.name,
      venueAddress: activeVenue.address,
      venueNeighborhood: activeVenue.neighborhood as NeighborhoodBA,
      venuePhoto: photoValidation.sanitized,
      title: title.trim() || `Noche Musical en ${activeVenue.name}`,
      date,
      startTime,
      endTime,
      totalCapacity: parsedCapacity,
      baseCachetARS: parsedBaseCachet,
      cachetType: effectiveCachetType,
      publicEntryMode,
      agreedEconomicTerms,
      originType: 'bar',
      demoLinks: demoValidation.sanitized,
      ticketPriceARS: parsedTicketPrice,
      cancellationPolicy:
        newVenueFiscalDraft.defaultCancellationPolicy ||
        venueFiscalProfiles[activeVenue.id]?.defaultCancellationPolicy ||
        eventCancellationPolicy,
      platformFeePercent: PLATFORM_COMMISSION_PERCENT,
      mpEscrowCustody: publicEntryMode === 'paga' && parsedTicketPrice > 0,
      ...(parsedCancelDays !== undefined ? { cancelDaysBefore: parsedCancelDays } : {}),
      targetGenres: selectedGenres.length > 0 ? selectedGenres : ['Jazz'],
      slots: formattedSlots,
      rider: newRider,
      status: 'propuesta',
    });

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

  const step1Valid = true;
  const stepVenueValid = isCreatingNewVenue
    ? Boolean(newVenueName.trim())
    : Boolean(selectedVenueId || previewVenue?.id);
  const stepDataValid = Boolean(
    title.trim() &&
      date &&
      startTime &&
      endTime &&
      (creationMode === 'convocatoria' || (directEventType.trim() && directLineupDescription.trim()))
  );
  const stepPayValid =
    creationMode === 'directo'
      ? Number(totalCapacityText) >= 1 &&
        (directEconomicTerms.remunerationMode === 'a_la_gorra' ||
          directPublicEntryMode === 'gratuita' ||
          directTicketPriceARS > 0) &&
        (directEconomicTerms.remunerationMode !== 'fijo' ||
          Number(directEconomicTerms.fixedCachetARS || 0) > 0)
      : Number(totalCapacityText) >= 1 &&
        (remunerationMode === 'a_la_gorra' ||
          ((remunerationMode !== 'fijo' || Number(baseCachetText) > 0) &&
            (isFreeEntry || Number(ticketPriceText) > 0)));
  const stepMusicValid = selectedGenres.length > 0;
  const stepSlotsValid = slots.length > 0;
  const stepRiderValid = Boolean(stageSize.trim() && soundSystem.trim());

  const step1CanConfirm = Boolean(touchedSteps['bar-event-step-1'] && step1Valid);
  const stepVenueCanConfirm = Boolean(touchedSteps['bar-event-step-2'] && stepVenueValid);
  const stepDataCanConfirm = Boolean(touchedSteps['bar-event-step-3'] && stepDataValid);
  const stepPayCanConfirm = Boolean(touchedSteps['bar-event-step-4'] && stepPayValid);
  const stepMusicCanConfirm = Boolean(touchedSteps['bar-event-step-5'] && stepMusicValid);
  const stepSlotsCanConfirm = Boolean(touchedSteps['bar-event-step-6'] && stepSlotsValid);
  const stepRiderCanConfirm = Boolean(touchedSteps['bar-event-step-7'] && stepRiderValid);

  const step1Done = Boolean(confirmedSteps['bar-event-step-1'] && step1Valid);
  const stepVenueDone = Boolean(confirmedSteps['bar-event-step-2'] && stepVenueValid);
  const stepDataDone = Boolean(confirmedSteps['bar-event-step-3'] && stepDataValid);
  const stepPayDone = Boolean(confirmedSteps['bar-event-step-4'] && stepPayValid);
  const stepMusicDone = Boolean(confirmedSteps['bar-event-step-5'] && stepMusicValid);
  const stepSlotsDone = Boolean(confirmedSteps['bar-event-step-6'] && stepSlotsValid);
  const stepRiderDone = Boolean(confirmedSteps['bar-event-step-7'] && stepRiderValid);

  const guideSteps = [
    { id: 'bar-event-step-1', step: 1, label: 'Modalidad', completed: step1Done },
    { id: 'bar-event-step-2', step: 2, label: 'Local', completed: stepVenueDone },
    { id: 'bar-event-step-3', step: 3, label: 'Evento', completed: stepDataDone },
    { id: 'bar-event-step-4', step: 4, label: 'Pago', completed: stepPayDone },
    { id: 'bar-event-step-5', step: 5, label: 'Música', completed: stepMusicDone },
    ...(creationMode === 'convocatoria'
      ? [
          { id: 'bar-event-step-6', step: 6, label: 'Horarios', completed: stepSlotsDone },
          { id: 'bar-event-step-7', step: 7, label: 'Rider', completed: stepRiderDone },
        ]
      : []),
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
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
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
          <div className="w-10 h-10 rounded-xl bg-slate-950/90 border border-amber-400/35 flex items-center justify-center shadow-sm shrink-0">
            <CreateEventIllustration className="w-7 h-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
              {isEditing
                ? editingEvent?.status === 'cancelada'
                  ? 'Editar y volver a propuesta'
                  : 'Editar evento'
                : 'Crear evento'}
            </h3>
            <p className="text-[11px] text-slate-400 truncate">
              {isCreatingNewVenue
                ? newVenueName || 'Nuevo Local'
                : barOwnedVenues.find((v) => v.id === selectedVenueId)?.name ||
                  currentVenue?.name ||
                  'Seleccioná un local'}{' '}
              • {creationMode === 'directo' ? 'Cartelera directa' : 'Propuesta'}
              {isEditing && editingEvent?.eventCode ? ` • ${editingEvent.eventCode}` : ''}
            </p>
          </div>
        </div>

        <CreationStepGuide steps={guideSteps} onJumpToStep={jumpToStep} activeStepId={editingStepId} />

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 text-xs text-slate-300">
          {/* Paso 1: Modalidad (orden vertical con botones ilustrados) */}
          <div id="bar-event-step-1" className={`${cardCls(step1Done, nextStepId === 'bar-event-step-1')} space-y-2.5`}>
            <CreationStepHeader
              step={1}
              title="Modalidad del evento"
              tooltip="Elegí si buscás bandas o si ya tenés fecha cerrada."
              illustration={
                creationMode === 'directo' ? (
                  <DirectEventIllustration className="w-7 h-7" />
                ) : (
                  <CallsSearchIllustration className="w-7 h-7" />
                )
              }
              hint={creationMode === 'directo' ? 'Cartelera directa' : 'Con convocatoria'}
              completed={step1Done}
              isNext={nextStepId === 'bar-event-step-1'}
              isEditing={editingStepId === 'bar-event-step-1' && !step1Done}
              canConfirm={step1CanConfirm}
              onConfirm={() => markConfirmed('bar-event-step-1')}
              onEdit={() => unconfirmStep('bar-event-step-1')}
              collapsible
              expanded={Boolean(expandedSteps['bar-event-step-1'])}
              onToggleExpand={() => toggleStep('bar-event-step-1')}
            />
            {expandedSteps['bar-event-step-1'] && (
            <div {...stepBodyTouchHandlers('bar-event-step-1')} className={`space-y-2.5 ${step1Done ? 'opacity-70 pointer-events-none select-none' : ''}`}>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-testid="bar-create-mode-convocatoria"
                aria-pressed={creationMode === 'convocatoria'}
                onClick={() => {
                  setCreationMode('convocatoria');
                }}
                className={`group w-full min-h-[62px] p-2.5 rounded-2xl border transition-all active:scale-[0.985] flex items-center gap-3 text-left ${
                  creationMode === 'convocatoria'
                    ? 'bg-gradient-to-br from-amber-400 to-amber-500 border-amber-300/80 text-slate-950 shadow-lg shadow-amber-500/20 ring-1 ring-inset ring-white/30'
                    : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-amber-500/45 text-slate-200'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-slate-950/90 border border-amber-200/25 flex items-center justify-center shadow-sm shrink-0">
                  <CallsSearchIllustration className="w-8 h-8" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`text-xs sm:text-[13px] font-black leading-tight ${creationMode === 'convocatoria' ? 'text-slate-950' : 'text-white'}`}>
                    Con convocatoria
                  </div>
                  <div className={`text-[11px] leading-snug mt-0.5 ${creationMode === 'convocatoria' ? 'text-slate-900/85 font-medium' : 'text-slate-400'}`}>
                    Recibí propuestas y negociá horarios.
                  </div>
                </div>
                {creationMode === 'convocatoria' && (
                  <span className="w-6 h-6 rounded-full bg-slate-950 text-amber-400 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
              </button>
              <button
                type="button"
                data-testid="bar-create-mode-directo"
                aria-pressed={creationMode === 'directo'}
                onClick={() => {
                  setCreationMode('directo');
                  if (cancelDaysBeforeText === '') {
                    setCancelDaysBeforeText('2');
                  }
                }}
                className={`group w-full min-h-[62px] p-2.5 rounded-2xl border transition-all active:scale-[0.985] flex items-center gap-3 text-left ${
                  creationMode === 'directo'
                    ? 'bg-gradient-to-br from-emerald-500/30 to-slate-900 border-emerald-400/75 text-white shadow-lg shadow-emerald-500/15 ring-1 ring-inset ring-emerald-400/25'
                    : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-emerald-500/45 text-slate-200'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-slate-950/90 border border-emerald-500/30 flex items-center justify-center shadow-sm shrink-0">
                  <DirectEventIllustration className="w-8 h-8" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-[13px] font-black leading-tight text-white">
                    Sin convocatoria
                  </div>
                  <div className={`text-[11px] leading-snug mt-0.5 ${creationMode === 'directo' ? 'text-emerald-100/90' : 'text-slate-400'}`}>
                    Publicá directo en Cartelera y Ticketera.
                  </div>
                </div>
                {creationMode === 'directo' && (
                  <span className="w-6 h-6 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
              </button>
            </div>
            {creationMode === 'directo' && (
              <p
                data-testid="bar-direct-mode-hint"
                className="text-[11px] text-cyan-300 bg-cyan-950/40 border border-cyan-500/30 rounded-xl p-2.5 leading-relaxed"
              >
                Se publica directo en Cartelera y Ticketera (podés convocar músicos hasta <strong className="text-white">5 días hábiles antes</strong>).
              </p>
            )}
            </div>
            )}
          </div>

          {/* Paso 2: Local / Sala (orden vertical con botones ilustrados) */}
          <div id="bar-event-step-2" className={`${cardCls(stepVenueDone, nextStepId === 'bar-event-step-2')} space-y-2.5`}>
            <CreationStepHeader
              step={2}
              title="Local o sala"
              tooltip="Elegí un local guardado o registrá uno nuevo."
              illustration={<VenueStageIllustration className="w-7 h-7" />}
              hint={isCreatingNewVenue ? 'Nuevo espacio' : 'Sala existente'}
              completed={stepVenueDone}
              isNext={nextStepId === 'bar-event-step-2'}
              isEditing={editingStepId === 'bar-event-step-2' && !stepVenueDone}
              canConfirm={stepVenueCanConfirm}
              onConfirm={() => markConfirmed('bar-event-step-2')}
              onEdit={() => unconfirmStep('bar-event-step-2')}
              collapsible
              expanded={Boolean(expandedSteps['bar-event-step-2'])}
              onToggleExpand={() => toggleStep('bar-event-step-2')}
            />
            {expandedSteps['bar-event-step-2'] && (
            <div {...stepBodyTouchHandlers('bar-event-step-2')} className={`space-y-2.5 ${stepVenueDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={!hasExistingVenues}
                aria-pressed={!isCreatingNewVenue && hasExistingVenues}
                onClick={() => {
                  if (!hasExistingVenues) return;
                  setIsCreatingNewVenue(false);
                }}
                className={`group w-full min-h-[60px] p-2.5 rounded-2xl border transition-all flex items-center gap-3 text-left ${
                  !hasExistingVenues
                    ? 'bg-slate-900 text-slate-500 border-slate-800 opacity-50 cursor-not-allowed'
                    : !isCreatingNewVenue
                    ? 'bg-gradient-to-br from-amber-500/20 to-slate-900 border-amber-400/70 text-white shadow-md shadow-amber-500/15 ring-1 ring-inset ring-amber-400/25 active:scale-[0.985]'
                    : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-amber-500/45 text-slate-200 active:scale-[0.985]'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-slate-950/90 border border-slate-700/80 flex items-center justify-center shrink-0">
                  <VenueStageIllustration className="w-8 h-8" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-[13px] font-black leading-tight text-white">
                    Local existente
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Usá una de tus salas registradas.
                  </div>
                </div>
                {!isCreatingNewVenue && hasExistingVenues && (
                  <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
              </button>
              <button
                type="button"
                disabled={isEditing}
                aria-pressed={isCreatingNewVenue}
                onClick={() => {
                  if (isEditing) return;
                  setIsCreatingNewVenue(true);
                }}
                className={`group w-full min-h-[60px] p-2.5 rounded-2xl border transition-all flex items-center gap-3 text-left ${
                  isEditing
                    ? 'bg-slate-900 text-slate-500 border-slate-800 opacity-50 cursor-not-allowed'
                    : isCreatingNewVenue
                    ? 'bg-gradient-to-br from-amber-500/20 to-slate-900 border-amber-400/70 text-white shadow-md shadow-amber-500/15 ring-1 ring-inset ring-amber-400/25 active:scale-[0.985]'
                    : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-amber-500/45 text-slate-200 active:scale-[0.985]'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-slate-950/90 border border-slate-700/80 flex items-center justify-center shrink-0">
                  <CreateEventIllustration className="w-8 h-8" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-[13px] font-black leading-tight text-white">
                    Registrar nuevo local
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {isEditing
                      ? 'El local no cambia al editar un evento existente.'
                      : 'Cargá un nuevo espacio con sus datos.'}
                  </div>
                </div>
                {isCreatingNewVenue && (
                  <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
              </button>
            </div>

            {!isCreatingNewVenue ? (
              <div className="pt-1">
                <label className="block text-[11px] text-slate-400 mb-1">
                  {isEditing ? 'Sala asignada (fija al editar):' : 'Seleccionar sala:'}
                </label>
                <select
                  value={selectedVenueId}
                  disabled={isEditing}
                  onChange={(e) => {
                    if (isEditing) return;
                    setSelectedVenueId(e.target.value);
                  }}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs font-semibold focus:border-amber-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {barOwnedVenues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.neighborhood} - Cap: {v.capacity})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Nombre del nuevo local:</label>
                  <input
                    type="text"
                    required={isCreatingNewVenue}
                    placeholder="Ej: Espacio Cultural San Telmo"
                    value={newVenueName}
                    onChange={(e) => setNewVenueName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs outline-none focus:border-amber-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Barrio de Buenos Aires:</label>
                    <select
                      value={newVenueNeighborhood}
                      onChange={(e) => setNewVenueNeighborhood(e.target.value as NeighborhoodBA)}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs outline-none focus:border-amber-500"
                    >
                      {[
                        'Palermo Soho',
                        'Palermo Hollywood',
                        'San Telmo',
                        'Colegiales',
                        'Recoleta',
                        'Villa Crespo',
                        'Almagro',
                        'Chacarita',
                        'Boedo',
                        'Caballito',
                      ].map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Dirección:</label>
                    <input
                      type="text"
                      placeholder="Ej: Defensa 850"
                      value={newVenueAddress}
                      onChange={(e) => setNewVenueAddress(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
                <AirbnbVenueOnboardingFields
                  value={newVenueFiscalDraft}
                  onChange={setNewVenueFiscalDraft}
                  includeVenueDetails={true}
                  compact={true}
                  testIdPrefix="new-venue-airbnb"
                />
              </div>
            )}
            </div>
            )}
          </div>

          {/* Paso 3: Datos del evento */}
          <div
            id="bar-event-step-3"
            className={`${cardCls(stepDataDone, nextStepId === 'bar-event-step-3')} space-y-3`}
          >
            <CreationStepHeader
              step={3}
              title="Datos del evento"
              tooltip="Poné título, foto, fecha y horario."
              illustration={<TitleNoteIllustration className="w-7 h-7" />}
              hint="Título, portada y fecha"
              completed={stepDataDone}
              isNext={nextStepId === 'bar-event-step-3'}
              isEditing={editingStepId === 'bar-event-step-3' && !stepDataDone}
              canConfirm={stepDataCanConfirm}
              onConfirm={() => markConfirmed('bar-event-step-3')}
              onEdit={() => unconfirmStep('bar-event-step-3')}
              collapsible
              expanded={Boolean(expandedSteps['bar-event-step-3'])}
              onToggleExpand={() => toggleStep('bar-event-step-3')}
            />
            {expandedSteps['bar-event-step-3'] && (
            <div {...stepBodyTouchHandlers('bar-event-step-3')} className={`space-y-3 ${stepDataDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>

            {/* Title */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Título del Evento
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Noche de Jazz & Blues en Palermo"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
              />
            </div>

            <EventPhotoEditor
              photoUrl={effectiveEventPhoto}
              onChange={(nextUrl) => {
                if (nextUrl === defaultVenuePhoto) {
                  setHasCustomPhoto(false);
                  setCustomVenuePhoto('');
                } else {
                  setHasCustomPhoto(true);
                  setCustomVenuePhoto(nextUrl);
                }
              }}
              defaultPhotoUrl={defaultVenuePhoto}
              label="Foto del Evento"
              helperText="Usamos la portada de tu sala; podés cambiarla."
              testIdPrefix="bar-create-event-photo"
              accent="amber"
            />

            {/* Date & Global Times */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Inicio Sala
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Cierre Sala
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                />
              </div>
            </div>

            {/* Direct Mode Extra Fields: Event Type & Lineup */}
            {creationMode === 'directo' && (
              <div className="pt-2 border-t border-slate-800 space-y-3">
                <div>
                  <label htmlFor="bar-direct-event-type" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Tipo de Evento
                  </label>
                  <input
                    id="bar-direct-event-type"
                    data-testid="bar-direct-event-type"
                    type="text"
                    required
                    placeholder="Ej: Fiesta Indie / Noche de Jazz / Fecha Propia"
                    value={directEventType}
                    onChange={(e) => setDirectEventType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="bar-direct-lineup" className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Bandas o Músicos que van a tocar
                  </label>
                  <textarea
                    id="bar-direct-lineup"
                    data-testid="bar-direct-lineup"
                    required
                    rows={2}
                    placeholder="Ej: Banda Clapper (21:30 hs) + Invitados"
                    value={directLineupDescription}
                    onChange={(e) => setDirectLineupDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                  />
                </div>
              </div>
            )}
            </div>
            )}
          </div>

          {/* Paso 4: Pago y entradas */}
          {creationMode === 'directo' ? (
            <div
              id="bar-event-step-4"
              className={`${cardCls(stepPayDone, nextStepId === 'bar-event-step-4')} space-y-3`}
            >
              <CreationStepHeader
                step={4}
                title="Pago y entradas"
                tooltip="Definí capacidad y precio de entrada."
                illustration={<PaymentCoinIllustration className="w-7 h-7" />}
                hint="Capacidad y entrada paga"
                completed={stepPayDone}
                isNext={nextStepId === 'bar-event-step-4'}
                isEditing={editingStepId === 'bar-event-step-4' && !stepPayDone}
                canConfirm={stepPayCanConfirm}
                onConfirm={() => markConfirmed('bar-event-step-4')}
                onEdit={() => unconfirmStep('bar-event-step-4')}
                collapsible
                expanded={Boolean(expandedSteps['bar-event-step-4'])}
                onToggleExpand={() => toggleStep('bar-event-step-4')}
              />
              {expandedSteps['bar-event-step-4'] && (
              <div {...stepBodyTouchHandlers('bar-event-step-4')} className={`space-y-3 ${stepPayDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                    Capacidad Sala
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={1000}
                    required
                    value={totalCapacityText}
                    onChange={(e) => setTotalCapacityText(sanitizeNumericInput(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100 focus:border-amber-500 outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="bar-direct-cancel-days-input"
                    className="block text-[10px] font-semibold text-slate-400 mb-1"
                  >
                    Días previos límite para cancelar (opcional)
                  </label>
                  <input
                    id="bar-direct-cancel-days-input"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={365}
                    value={cancelDaysBeforeText}
                    onChange={(e) => setCancelDaysBeforeText(sanitizeNumericInput(e.target.value))}
                    placeholder="Ej: 2"
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100 focus:border-amber-500 outline-none"
                  />
                </div>
              </div>
              <EconomicTermsEditor
                publicEntryMode={directPublicEntryMode}
                onChangePublicEntryMode={setDirectPublicEntryMode}
                ticketPriceARS={directTicketPriceARS}
                onChangeTicketPriceARS={setDirectTicketPriceARS}
                economicTerms={directEconomicTerms}
                onChangeEconomicTerms={setDirectEconomicTerms}
                allowPendingMode={false}
                allowPendingPercentageNegotiation={false}
                simplified={true}
                showEntryModeSection={true}
                allowedEntryModes={['paga']}
                testIdPrefix="bar-direct-econ"
              />
              <div
                data-testid="bar-direct-cuenta-y-orden-notice"
                className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-200 leading-relaxed"
              >
                <strong className="text-amber-300">Cuenta y Orden de Terceros:</strong> Para publicar en Cartelera las entradas deben ser pagas (&gt; $ 0) y cobradas online vía Mercado Pago bajo custodia DeGira (comisión {PLATFORM_COMMISSION_PERCENT}% · {AIRBNB_POLICY_DETAILS[eventCancellationPolicy].shortLabel}).
              </div>
              </div>
              )}
            </div>
          ) : (
          <div
            id="bar-event-step-4"
            className={`${cardCls(stepPayDone, nextStepId === 'bar-event-step-4')} space-y-3`}
          >
            <CreationStepHeader
              step={4}
              title="Pago y entradas"
              tooltip="Definí cómo se paga al músico y el precio."
              illustration={<PaymentCoinIllustration className="w-7 h-7" />}
              hint="Caché y entradas"
              completed={stepPayDone}
              isNext={nextStepId === 'bar-event-step-4'}
              isEditing={editingStepId === 'bar-event-step-4' && !stepPayDone}
              canConfirm={stepPayCanConfirm}
              onConfirm={() => markConfirmed('bar-event-step-4')}
              onEdit={() => unconfirmStep('bar-event-step-4')}
              collapsible
              expanded={Boolean(expandedSteps['bar-event-step-4'])}
              onToggleExpand={() => toggleStep('bar-event-step-4')}
            />
            {expandedSteps['bar-event-step-4'] && (
            <div {...stepBodyTouchHandlers('bar-event-step-4')} className={`space-y-3 ${stepPayDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
            <label className="block text-[11px] font-bold text-slate-300">
              Modalidad de remuneración al músico:
            </label>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-testid="create-event-cachet-fijo"
                aria-pressed={remunerationMode === 'fijo'}
                onClick={() => {
                  setRemunerationMode('fijo');
                  setCachetType('fijo');
                }}
                className={`w-full min-h-[54px] p-2.5 rounded-2xl border transition-all active:scale-[0.985] flex items-center gap-3 text-left ${
                  remunerationMode === 'fijo'
                    ? 'bg-gradient-to-br from-amber-500/25 to-slate-900 border-amber-400/75 text-white shadow-md shadow-amber-500/15 ring-1 ring-inset ring-amber-400/25'
                    : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-amber-500/45 text-slate-200'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-slate-950/90 border border-amber-400/30 flex items-center justify-center shrink-0">
                  <DollarSign className="w-5 h-5 text-amber-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-white">Caché fijo</div>
                  <div className="text-[11px] text-slate-400">Monto acordado en ARS.</div>
                </div>
                {remunerationMode === 'fijo' && (
                  <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
              <button
                type="button"
                data-testid="create-event-cachet-gorra"
                aria-pressed={remunerationMode === 'a_la_gorra'}
                onClick={() => {
                  setRemunerationMode('a_la_gorra');
                  setCachetType('a_la_gorra');
                  setBaseCachetText('0');
                  setIsFreeEntry(true);
                  setTicketPriceText('0');
                }}
                className={`w-full min-h-[54px] p-2.5 rounded-2xl border transition-all active:scale-[0.985] flex items-center gap-3 text-left ${
                  remunerationMode === 'a_la_gorra'
                    ? 'bg-gradient-to-br from-amber-500/25 to-slate-900 border-amber-400/75 text-white shadow-md shadow-amber-500/15 ring-1 ring-inset ring-amber-400/25'
                    : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-amber-500/45 text-slate-200'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-slate-950/90 border border-cyan-400/30 flex items-center justify-center shrink-0">
                  <MusicianProposalsIllustration className="w-7 h-7" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-white">A la gorra</div>
                  <div className="text-[11px] text-slate-400">Entrada $ 0; aporte libre del público.</div>
                </div>
                {remunerationMode === 'a_la_gorra' && (
                  <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
              <button
                type="button"
                data-testid="create-event-cachet-porcentaje"
                aria-pressed={remunerationMode === 'porcentaje_entradas'}
                onClick={() => {
                  setRemunerationMode('porcentaje_entradas');
                  setCachetType('fijo');
                  setBaseCachetText('0');
                  setIsFreeEntry(false);
                }}
                className={`w-full min-h-[54px] p-2.5 rounded-2xl border transition-all active:scale-[0.985] flex items-center gap-3 text-left ${
                  remunerationMode === 'porcentaje_entradas'
                    ? 'bg-gradient-to-br from-amber-500/25 to-slate-900 border-amber-400/75 text-white shadow-md shadow-amber-500/15 ring-1 ring-inset ring-amber-400/25'
                    : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-amber-500/45 text-slate-200'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-slate-950/90 border border-emerald-400/30 flex items-center justify-center shrink-0">
                  <Percent className="w-5 h-5 text-emerald-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-white">Porcentaje de entradas</div>
                  <div className="text-[11px] text-slate-400">Se reparte según lo recaudado.</div>
                </div>
                {remunerationMode === 'porcentaje_entradas' && (
                  <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </button>
            </div>

            {remunerationMode === 'a_la_gorra' && (
              <div className="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-[11px] text-cyan-200">
                Evento publicado como <strong>{formatCachet(0, 'a_la_gorra')}</strong> ($ 0 caché fijo y entrada bloqueada en $ 0; el público aporta a la gorra).
              </div>
            )}

            {(remunerationMode === 'porcentaje_entradas' || remunerationMode === 'mixto') && (
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="space-y-1.5">
                  <span className="block text-[10px] font-semibold text-slate-400">
                    ¿A quién corresponde este porcentaje de las entradas?
                  </span>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      data-testid="create-event-pct-beneficiary-musico"
                      onClick={() => setPercentageBeneficiary('musico')}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors text-left ${
                        percentageBeneficiary === 'musico'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      Para el Músico
                    </button>
                    <button
                      type="button"
                      data-testid="create-event-pct-beneficiary-bar"
                      onClick={() => setPercentageBeneficiary('bar')}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors text-left ${
                        percentageBeneficiary === 'bar'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      Para el Anfitrión
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-1">
                    <label
                      htmlFor="create-event-percentage-input"
                      className="block text-[10px] font-semibold text-slate-400 mb-1"
                    >
                      {percentageBeneficiary === 'bar'
                        ? '% para el Anfitrión (0–100%)'
                        : '% para el Músico (0–100%)'}
                    </label>
                    <input
                      id="create-event-percentage-input"
                      data-testid="create-event-percentage-input"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      value={percentageRateText}
                      placeholder={percentageBeneficiary === 'bar' ? 'Ej: 30' : 'Ej: 70'}
                      onChange={(e) => setPercentageRateText(sanitizeNumericInput(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100 placeholder-slate-500 tabular-nums outline-none focus:border-amber-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="create-event-calc-base-select"
                      className="block text-[10px] font-semibold text-slate-400 mb-1"
                    >
                      Base de Cálculo
                    </label>
                    <select
                      id="create-event-calc-base-select"
                      data-testid="create-event-calc-base-select"
                      value={calculationBase}
                      onChange={(e) =>
                        setCalculationBase(e.target.value as PercentageCalculationBase)
                      }
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                    >
                      {(
                        Object.entries(CALCULATION_BASE_LABELS) as Array<
                          [PercentageCalculationBase, string]
                        >
                      ).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {remunerationMode === 'mixto' && (
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeHatInMixto}
                      onChange={(e) => setIncludeHatInMixto(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-950 text-amber-500"
                    />
                    <span>Incluir aporte opcional a la gorra además del fijo + porcentaje</span>
                  </label>
                )}
                <p data-testid="create-event-pct-summary" className="text-[11px] text-amber-300">
                  Resumen:{' '}
                  <strong>
                    {formatEconomicTermsSummary({
                      remunerationMode,
                      fixedCachetARS:
                        remunerationMode === 'mixto' ? Number(baseCachetText) || 0 : 0,
                      hatEnabled: remunerationMode === 'mixto' && includeHatInMixto,
                      percentageConfig: {
                        percentage: Number(percentageRateText) || 0,
                        isPendingNegotiation: false,
                        beneficiaryParty: percentageBeneficiary,
                        calculationBase,
                        includeServiceFees: false,
                        promoTicketsPolicy: 'excluidas',
                        refundsPolicy: 'descontar_devoluciones',
                        settlementTiming: 'post_evento_24h',
                        currency: 'ARS',
                      },
                      currency: 'ARS',
                    })}
                  </strong>
                </p>
              </div>
            )}

            {/* Entrada al público: Paga vs Gratis ($ 0) */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <label className="block text-[11px] font-bold text-white">
                Entrada para el Público:
              </label>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="create-event-ticket-paid"
                  disabled={remunerationMode === 'a_la_gorra'}
                  aria-pressed={!isFreeEntry && remunerationMode !== 'a_la_gorra'}
                  onClick={() => {
                    if (remunerationMode === 'a_la_gorra') return;
                    setIsFreeEntry(false);
                  }}
                  className={`w-full min-h-[50px] p-2.5 rounded-2xl border transition-all flex items-center gap-3 text-left ${
                    remunerationMode === 'a_la_gorra'
                      ? 'bg-slate-900 text-slate-500 border-slate-800 opacity-45 cursor-not-allowed'
                      : !isFreeEntry
                      ? 'bg-gradient-to-br from-amber-500/20 to-slate-900 border-amber-400/70 text-white shadow-sm ring-1 ring-inset ring-amber-400/20 active:scale-[0.985]'
                      : 'bg-slate-900 text-slate-300 border-slate-700/80 hover:border-slate-500 active:scale-[0.985]'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-slate-950/90 border border-amber-400/30 flex items-center justify-center shrink-0">
                    <Ticket className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold">Entrada Paga (ARS)</div>
                    <div className="text-[11px] text-slate-400">Cobro online bajo custodia DeGira.</div>
                  </div>
                </button>
                <button
                  type="button"
                  data-testid="create-event-ticket-free"
                  disabled={remunerationMode === 'porcentaje_entradas'}
                  aria-pressed={isFreeEntry || remunerationMode === 'a_la_gorra'}
                  onClick={() => {
                    if (remunerationMode === 'porcentaje_entradas') return;
                    setIsFreeEntry(true);
                    setTicketPriceText('0');
                  }}
                  className={`w-full min-h-[50px] p-2.5 rounded-2xl border transition-all flex items-center gap-3 text-left ${
                    remunerationMode === 'porcentaje_entradas'
                      ? 'bg-slate-900 text-slate-500 border-slate-800 opacity-45 cursor-not-allowed'
                      : isFreeEntry || remunerationMode === 'a_la_gorra'
                      ? 'bg-gradient-to-br from-emerald-500/20 to-slate-900 border-emerald-400/70 text-white shadow-sm ring-1 ring-inset ring-emerald-400/20 active:scale-[0.985]'
                      : 'bg-slate-900 text-slate-300 border-slate-700/80 hover:border-slate-500 active:scale-[0.985]'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-slate-950/90 border border-emerald-400/30 flex items-center justify-center shrink-0">
                    <Music className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold">Entrada Gratis ($ 0)</div>
                    <div className="text-[11px] text-slate-400">Pase QR instantáneo sin costo.</div>
                  </div>
                </button>
              </div>
              {(isFreeEntry || remunerationMode === 'a_la_gorra') && (
                <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-[11px] text-emerald-300">
                  {remunerationMode === 'a_la_gorra'
                    ? 'Entrada Gratis ($ 0) es la única opción para modalidad A la gorra.'
                    : 'Entrada Gratis ($ 0): el público obtiene confirmación y pase QR al instante sin transferencia bancaria.'}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                  Capacidad Sala
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1000}
                  required
                  value={totalCapacityText}
                  onChange={(e) => setTotalCapacityText(sanitizeNumericInput(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100 focus:border-amber-500 outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="create-event-base-cachet-input"
                  className="block text-[10px] font-semibold text-slate-400 mb-1"
                >
                  Caché Fijo Músico (ARS)
                </label>
                <input
                  id="create-event-base-cachet-input"
                  data-testid="create-event-base-cachet-input"
                  type="number"
                  inputMode="numeric"
                  min={remunerationMode === 'a_la_gorra' || remunerationMode === 'porcentaje_entradas' ? 0 : 1}
                  required={remunerationMode === 'fijo'}
                  disabled={remunerationMode === 'a_la_gorra' || remunerationMode === 'porcentaje_entradas'}
                  readOnly={remunerationMode === 'a_la_gorra' || remunerationMode === 'porcentaje_entradas'}
                  placeholder="Ej: 70000"
                  value={
                    remunerationMode === 'a_la_gorra' || remunerationMode === 'porcentaje_entradas'
                      ? '0'
                      : baseCachetText
                  }
                  onChange={(e) => {
                    if (remunerationMode === 'a_la_gorra' || remunerationMode === 'porcentaje_entradas') return;
                    setBaseCachetText(sanitizeNumericInput(e.target.value));
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl border text-xs font-bold outline-none ${
                    remunerationMode === 'a_la_gorra' || remunerationMode === 'porcentaje_entradas'
                      ? 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-amber-500'
                  }`}
                />
                {(remunerationMode === 'a_la_gorra' || remunerationMode === 'porcentaje_entradas') && (
                  <span className="mt-1 block text-[10px] text-cyan-400 font-semibold">
                    {remunerationMode === 'a_la_gorra'
                      ? 'Bloqueado en $ 0 (A la gorra)'
                      : 'Sin caché fijo ($ 0 • % de entradas)'}
                  </span>
                )}
              </div>
              <div>
                <label
                  htmlFor="create-event-ticket-price-input"
                  className="block text-[10px] font-semibold text-slate-400 mb-1"
                >
                  Precio Entrada (ARS)
                </label>
                <input
                  id="create-event-ticket-price-input"
                  data-testid="create-event-ticket-price-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  required
                  disabled={remunerationMode === 'a_la_gorra' || isFreeEntry}
                  readOnly={remunerationMode === 'a_la_gorra' || isFreeEntry}
                  placeholder="Ej: 8000"
                  value={remunerationMode === 'a_la_gorra' || isFreeEntry ? '0' : ticketPriceText}
                  onChange={(e) => {
                    if (remunerationMode === 'a_la_gorra' || isFreeEntry) return;
                    const clean = sanitizeNumericInput(e.target.value);
                    setTicketPriceText(clean);
                    if (clean === '0') setIsFreeEntry(true);
                  }}
                  className={`w-full px-2.5 py-2 rounded-xl border text-xs font-bold outline-none ${
                    remunerationMode === 'a_la_gorra' || isFreeEntry
                      ? 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-slate-950 border-slate-700 text-emerald-400 focus:border-amber-500'
                  }`}
                />
                {(remunerationMode === 'a_la_gorra' || isFreeEntry) && (
                  <span className="mt-1 block text-[10px] text-emerald-400 font-semibold">
                    {remunerationMode === 'a_la_gorra' ? 'Bloqueado en $ 0 (A la gorra)' : 'Bloqueado en $ 0 (Gratis)'}
                  </span>
                )}
              </div>
            </div>

            {remunerationMode === 'porcentaje_entradas' && (
              <div className="space-y-1.5">
                <span className="block text-[10px] font-semibold text-slate-400">
                  Seleccionar valor de entrada sugerido:
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {[5000, 8000, 10000, 12000, 15000].map((preset) => {
                    const selected = !isFreeEntry && ticketPriceText === String(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`create-event-ticket-preset-${preset}`}
                        onClick={() => {
                          setIsFreeEntry(false);
                          setTicketPriceText(String(preset));
                        }}
                        className={`min-h-[36px] px-2 py-1 rounded-lg border text-[11px] font-bold tabular-nums transition-colors ${
                          selected
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        $ {preset.toLocaleString('es-AR')}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Política de Cancelación del Bar (Opcional) */}
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
              <label
                htmlFor="create-event-cancel-days-input"
                className="block text-[11px] font-bold text-white"
              >
                Días previos límite para cancelar el evento (Opcional):
              </label>
              <input
                id="create-event-cancel-days-input"
                data-testid="create-event-cancel-days-input"
                type="number"
                inputMode="numeric"
                min={0}
                max={365}
                placeholder="Ej: 7 (vacío = sin cancelación directa)"
                value={cancelDaysBeforeText}
                onChange={(e) => setCancelDaysBeforeText(sanitizeNumericInput(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
              />
              <p className="text-[10px] text-slate-400 leading-relaxed">
                Si dejás este campo vacío, el anfitrión no tendrá botón de cancelación directa y solo podrá enviar una urgencia al administrador (<strong className="text-slate-200">ariel.najlis@gmail.com</strong>).
                {!isFreeEntry && (
                  <>
                    {' '}
                    <strong className="text-amber-300">
                      Además, como la entrada es paga, apenas haya entradas compradas o reservadas se deshabilitará la cancelación directa y solo quedará disponible la urgencia al administrador.
                    </strong>
                  </>
                )}
              </p>
            </div>
          </div>
          )}
          </div>
          )}

          {/* Paso 5: Música y demos */}
          <div
            id="bar-event-step-5"
            className={`${cardCls(stepMusicDone, nextStepId === 'bar-event-step-5')} space-y-3`}
          >
            <CreationStepHeader
              step={5}
              title="Música y demos"
              tooltip="Indicá el estilo y links para escuchar."
              illustration={<MusicLinksIllustration className="w-7 h-7" />}
              hint={`${selectedGenres.length} género${selectedGenres.length === 1 ? '' : 's'}`}
              completed={stepMusicDone}
              isNext={nextStepId === 'bar-event-step-5'}
              isEditing={editingStepId === 'bar-event-step-5' && !stepMusicDone}
              canConfirm={stepMusicCanConfirm}
              onConfirm={() => markConfirmed('bar-event-step-5')}
              onEdit={() => unconfirmStep('bar-event-step-5')}
              collapsible
              expanded={Boolean(expandedSteps['bar-event-step-5'])}
              onToggleExpand={() => toggleStep('bar-event-step-5')}
            />
            {expandedSteps['bar-event-step-5'] && (
            <div {...stepBodyTouchHandlers('bar-event-step-5')} className={`space-y-3 ${stepMusicDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
            <EventDemoLinksEditor
              links={demoLinks}
              onChange={setDemoLinks}
              accent={creationMode === 'directo' ? 'cyan' : 'amber'}
              testIdPrefix="bar-event-demos"
              helperText="Agregá links de Spotify o YouTube."
            />

            {/* Genres */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-300">
                {creationMode === 'directo' ? 'Géneros Musicales del Evento:' : 'Tipo de Música o Músico que se Busca:'}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_GENRES.map((g) => {
                  const isSelected = selectedGenres.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleGenre(g)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                        isSelected
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {isSelected ? `✓ ${g}` : g}
                    </button>
                  );
                })}
              </div>
            </div>
            </div>
            )}
          </div>

          {/* Paso 6: Horarios y músicos (only when Con convocatoria) */}
          {creationMode === 'convocatoria' && (
          <div
            id="bar-event-step-6"
            className={`${cardCls(stepSlotsDone, nextStepId === 'bar-event-step-6')} space-y-3`}
          >
            <CreationStepHeader
              step={6}
              title={`Horarios y músicos (${slots.length})`}
              tooltip="Armá los turnos de bandas que necesitás."
              illustration={<CalendarClockIllustration className="w-7 h-7" />}
              hint={`${slots.length} turno${slots.length === 1 ? '' : 's'}`}
              completed={stepSlotsDone}
              isNext={nextStepId === 'bar-event-step-6'}
              isEditing={editingStepId === 'bar-event-step-6' && !stepSlotsDone}
              canConfirm={stepSlotsCanConfirm}
              onConfirm={() => markConfirmed('bar-event-step-6')}
              onEdit={() => unconfirmStep('bar-event-step-6')}
              collapsible
              expanded={Boolean(expandedSteps['bar-event-step-6'])}
              onToggleExpand={() => toggleStep('bar-event-step-6')}
              action={
                expandedSteps['bar-event-step-6'] && !stepSlotsDone ? (
                  <button
                    type="button"
                    onClick={addSlot}
                    className="text-[11px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Agregar</span>
                  </button>
                ) : null
              }
            />

            {expandedSteps['bar-event-step-6'] && (
            <div {...stepBodyTouchHandlers('bar-event-step-6')} className={`space-y-2 ${stepSlotsDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
              {slots.map((s, idx) => (
                <div
                  key={s.id}
                  className="p-2.5 bg-slate-900 rounded-xl border border-slate-800 flex flex-wrap items-center gap-2 text-xs"
                >
                  <span className="text-amber-400 font-bold text-[11px] shrink-0">#{idx + 1}</span>
                  <input
                    type="time"
                    value={s.startTime}
                    onChange={(e) => updateSlot(s.id, 'startTime', e.target.value)}
                    className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-[11px] focus:border-amber-500 outline-none"
                  />
                  <span className="text-slate-400">a</span>
                  <input
                    type="time"
                    value={s.endTime}
                    onChange={(e) => updateSlot(s.id, 'endTime', e.target.value)}
                    className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 text-[11px] focus:border-amber-500 outline-none"
                  />
                  <div className="flex items-center gap-1 ml-auto">
                    <span className="text-slate-400 text-[10px]">Músicos:</span>
                    <select
                      value={s.requiredMusicians}
                      onChange={(e) => updateSlot(s.id, 'requiredMusicians', Number(e.target.value))}
                      className="bg-slate-950 border border-slate-700 rounded-lg text-[11px] px-1.5 py-1 text-slate-100 focus:border-amber-500 outline-none"
                    >
                      <option value={1}>1 (Solista)</option>
                      <option value={2}>2 (Dúo)</option>
                      <option value={3}>3 (Trío)</option>
                      <option value={4}>4 (Banda)</option>
                      <option value={5}>5+ (Completa)</option>
                    </select>
                  </div>
                  {slots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSlot(s.id)}
                      className="text-slate-400 hover:text-rose-400 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            )}
          </div>
          )}

          {/* Paso 7: Rider técnico (only when Con convocatoria) */}
          {creationMode === 'convocatoria' && (
          <div
            id="bar-event-step-7"
            className={`${cardCls(stepRiderDone, nextStepId === 'bar-event-step-7')} space-y-2.5`}
          >
            <CreationStepHeader
              step={7}
              title="Rider técnico"
              tooltip="Detallá sonido, luces e instrumentos."
              illustration={<GuitarAmpIllustration className="w-7 h-7" />}
              hint="Escenario, sonido y backline"
              completed={stepRiderDone}
              isNext={nextStepId === 'bar-event-step-7'}
              isEditing={editingStepId === 'bar-event-step-7' && !stepRiderDone}
              canConfirm={stepRiderCanConfirm}
              onConfirm={() => markConfirmed('bar-event-step-7')}
              onEdit={() => unconfirmStep('bar-event-step-7')}
              collapsible
              expanded={Boolean(expandedSteps['bar-event-step-7'])}
              onToggleExpand={() => toggleStep('bar-event-step-7')}
              action={
                expandedSteps['bar-event-step-7'] && !stepRiderDone && currentVenue?.defaultRiderTemplate ? (
                  <button
                    type="button"
                    onClick={loadVenueRiderTemplate}
                    className="px-2 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[10px] font-bold rounded-lg border border-amber-500/30 transition flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Cargar ficha</span>
                  </button>
                ) : null
              }
            />

            {expandedSteps['bar-event-step-7'] && (
            <div {...stepBodyTouchHandlers('bar-event-step-7')} className={`space-y-2.5 ${stepRiderDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-400 block mb-0.5">Tamaño del Escenario</label>
                <input
                  type="text"
                  value={stageSize}
                  onChange={(e) => setStageSize(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-0.5">Cantidad de Micrófonos</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={16}
                  value={micCountText}
                  onChange={(e) => setMicCountText(sanitizeNumericInput(e.target.value))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] text-slate-400 block mb-0.5">Equipos de Sonido y Consola</label>
              <input
                type="text"
                value={soundSystem}
                onChange={(e) => setSoundSystem(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] text-slate-400 block mb-0.5">Luces y Escenario</label>
              <input
                type="text"
                value={lighting}
                onChange={(e) => setLighting(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] text-slate-400 block mb-0.5">Backline e Instrumentos Disponibles</label>
              <input
                type="text"
                value={backline}
                onChange={(e) => setBackline(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
              />
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center gap-2">
              <input
                type="checkbox"
                id="saveAsTemplate"
                checked={saveAsTemplate}
                onChange={(e) => setSaveAsTemplate(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-500/30"
              />
              <label htmlFor="saveAsTemplate" className="text-[11px] text-slate-300 cursor-pointer">
                Guardar este rider técnico como mi <strong className="text-white">Ficha Técnica de Sala</strong> predeterminada
              </label>
            </div>
            </div>
            )}
          </div>
          )}

          {formError && (
            <div
              ref={formErrorRef}
              data-testid="bar-create-event-error"
              className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200 font-semibold"
            >
              {formError}
            </div>
          )}

          <button
            type="submit"
            data-testid="bar-create-event-submit"
            className="w-full min-h-[54px] py-2.5 px-3.5 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 border border-amber-300/80 text-slate-950 font-black text-xs sm:text-[13px] shadow-lg shadow-amber-500/20 ring-1 ring-inset ring-white/30 transition-all active:scale-[0.98] flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-950/90 border border-amber-200/30 flex items-center justify-center shrink-0">
                {creationMode === 'directo' ? (
                  <DirectEventIllustration className="w-6 h-6" />
                ) : (
                  <CreateEventIllustration className="w-6 h-6" />
                )}
              </div>
              <span>
                {isEditing
                  ? editingEvent?.status === 'cancelada'
                    ? 'Guardar y volver a Propuesta'
                    : 'Guardar cambios del evento'
                  : creationMode === 'directo'
                  ? 'Publicar Directo en Cartelera'
                  : 'Crear Propuesta de Evento'}
              </span>
            </div>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </form>

      </div>
    </div>
  );
};
