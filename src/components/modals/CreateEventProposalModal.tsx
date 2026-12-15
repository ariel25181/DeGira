import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Clock,
  Users,
  DollarSign,
  Plus,
  Trash2,
  Speaker,
  Music,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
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
import { makeUniqueId } from '../../utils/slotBidding.ts';
import {
  CALCULATION_BASE_LABELS,
  formatEconomicTermsSummary,
  sanitizeEconomicTermsForMode,
  validateEconomicTerms,
} from '../../utils/musicianOpportunities.ts';
import { buildDirectPaymentSummary } from '../../utils/directEvents.ts';
import { validateEventDemoLinkInputs } from '../../utils/eventDemoLinks.ts';
import {
  DEFAULT_EVENT_PHOTO,
  resolveEventPhotoUrl,
  validateEventPhotoInput,
} from '../../utils/eventPhoto.ts';
import { EconomicTermsEditor } from '../common/EconomicTermsEditor.tsx';
import { EventDemoLinksEditor } from '../common/EventDemoLinksEditor.tsx';
import { EventPhotoEditor } from '../common/EventPhotoEditor.tsx';
import { AirbnbVenueOnboardingFields } from '../common/AirbnbVenueOnboardingFields.tsx';
import {
  AIRBNB_POLICY_DETAILS,
  canBarPublishEventToCartelera,
  validateVenueAirbnbOnboarding,
  type AirbnbCancellationTier,
  type VenueFiscalProfile,
} from '../../domain/cuentaYOrdenRules.ts';
import { DEFAULT_CANCELLATION_POLICY, PLATFORM_COMMISSION_PERCENT } from '../../config/platformConfig.ts';

interface CreateEventProposalModalProps {
  isOpen: boolean;
  onClose: () => void;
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
}) => {
  const {
    currentVenue,
    venues,
    ownedVenues,
    venueFiscalProfiles,
    activeBarAccountId,
    userDisplayName,
    saveVenueFiscalProfile,
    createEventProposal,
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
    ivaCondition: 'responsable_inscripto',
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
  const [baseCachetText, setBaseCachetText] = useState('70000');
  const [percentageRateText, setPercentageRateText] = useState('70');
  const [percentageBeneficiary, setPercentageBeneficiary] = useState<'musico' | 'bar'>('musico');
  const [calculationBase, setCalculationBase] =
    useState<PercentageCalculationBase>('ingresos_netos_cargos');
  const [includeHatInMixto, setIncludeHatInMixto] = useState(false);
  const [isFreeEntry, setIsFreeEntry] = useState(false);
  const [ticketPriceText, setTicketPriceText] = useState('8000');
  const [cancelDaysBeforeText, setCancelDaysBeforeText] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<MusicGenre[]>(['Jazz', 'Blues & Soul']);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [creationMode, setCreationMode] = useState<'convocatoria' | 'directo'>('convocatoria');
  const [directEventType, setDirectEventType] = useState('');
  const [directLineupDescription, setDirectLineupDescription] = useState('');
  const [directPublicEntryMode, setDirectPublicEntryMode] = useState<PublicEntryMode>('paga');
  const [directTicketPriceARS, setDirectTicketPriceARS] = useState<number>(8000);
  const [directEconomicTerms, setDirectEconomicTerms] = useState<EconomicTerms>({
    remunerationMode: 'fijo',
    fixedCachetARS: 70000,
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
    const hasExisting = barOwnedVenues.length > 0;
    if (hasExisting) {
      setSelectedVenueId(currentVenue?.id || barOwnedVenues[0]?.id || '');
      setIsCreatingNewVenue(false);
    } else {
      setSelectedVenueId('');
      setIsCreatingNewVenue(true);
    }
    setFormError(null);
    setCancelDaysBeforeText('');
    setCachetType('fijo');
    setRemunerationMode('fijo');
    setBaseCachetText('70000');
    setPercentageRateText('70');
    setPercentageBeneficiary('musico');
    setCalculationBase('ingresos_netos_cargos');
    setIncludeHatInMixto(false);
    setIsFreeEntry(false);
    setTicketPriceText('8000');
    setCreationMode('convocatoria');
    setDirectEventType('');
    setDirectLineupDescription('');
    setDirectPublicEntryMode('paga');
    setDirectTicketPriceARS(8000);
    setDirectEconomicTerms({
      remunerationMode: 'fijo',
      fixedCachetARS: 70000,
      hatEnabled: false,
      currency: 'ARS',
    });
    setDemoLinks([]);
    setCustomVenuePhoto('');
    setHasCustomPhoto(false);
    setNewVenueFiscalDraft({
      ownerFullName: userDisplayName || '',
      ivaCondition: 'responsable_inscripto',
      defaultCancellationPolicy: DEFAULT_CANCELLATION_POLICY,
      mandateAccepted: false,
    });
    const initVenueId = currentVenue?.id || barOwnedVenues[0]?.id || '';
    setEventCancellationPolicy(
      (initVenueId && venueFiscalProfiles[initVenueId]?.defaultCancellationPolicy) ||
        DEFAULT_CANCELLATION_POLICY
    );
  }, [isOpen, currentVenue?.id, barOwnedVenues.length, userDisplayName]);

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
          setFormError('Ingresá el nombre de tu local o bar para crear el evento.');
          return;
        }
        const fiscalCandidate: Partial<VenueFiscalProfile> = {
          ...newVenueFiscalDraft,
          address: newVenueAddress.trim() || newVenueFiscalDraft.address,
          neighborhood: newVenueNeighborhood,
          capacity: parsedCapacity,
          photoCount: Math.max(3, Number(newVenueFiscalDraft.photoCount || 3)),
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
        activeVenue = addNewVenue({
          name: newVenueName.trim(),
          address: newVenueAddress.trim() || 'Av. Corrientes 1500',
          neighborhood: newVenueNeighborhood,
          coverPhoto: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=600&auto=format&fit=crop&q=80',
          photos: ['https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=600&auto=format&fit=crop&q=80'],
          capacity: parsedCapacity,
          type: 'Cervecería',
          bio: `Nuevo local y sala de música en vivo en ${newVenueNeighborhood}.`,
          backline: ['Escenario', 'Consola de sonido', 'Barra'],
          acousticCharacteristics: 'Acústica cuidada para música en vivo',
          hospitality: 'Consumición y camarín para músicos',
          venueCbuAlias: newVenueFiscalDraft.payoutCbuOrAlias || 'degira.nuevo.bar.mp',
          cancellationPolicy:
            newVenueFiscalDraft.defaultCancellationPolicy || eventCancellationPolicy,
        });
        saveVenueFiscalProfile({
          venueId: activeVenue.id,
          ownerUserId: activeBarAccountId || activeVenue.id,
          ownerFullName: String(newVenueFiscalDraft.ownerFullName || userDisplayName || '').trim(),
          ownerDni: String(newVenueFiscalDraft.ownerDni || '').trim(),
          ownerPhone: String(newVenueFiscalDraft.ownerPhone || '').trim(),
          cuit: String(newVenueFiscalDraft.cuit || '').trim(),
          razonSocial: String(newVenueFiscalDraft.razonSocial || activeVenue.name).trim(),
          ivaCondition: newVenueFiscalDraft.ivaCondition || 'responsable_inscripto',
          puntoVenta: String(newVenueFiscalDraft.puntoVenta || '0001').trim(),
          payoutCbuOrAlias: String(newVenueFiscalDraft.payoutCbuOrAlias || '').trim(),
          payoutHolderName: String(newVenueFiscalDraft.payoutHolderName || '').trim(),
          defaultCancellationPolicy:
            newVenueFiscalDraft.defaultCancellationPolicy || eventCancellationPolicy,
          mandateAccepted: true,
          mandateAcceptedAt: new Date().toISOString(),
          address: activeVenue.address,
          neighborhood: activeVenue.neighborhood,
          capacity: parsedCapacity,
          photoCount: Math.max(3, Number(newVenueFiscalDraft.photoCount || 3)),
          houseRules: String(newVenueFiscalDraft.houseRules || '').trim(),
          updatedAt: new Date().toISOString(),
        });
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
        setFormError('Ingresá el nombre de tu local o bar para crear el evento.');
        return;
      }
      const fiscalCandidate: Partial<VenueFiscalProfile> = {
        ...newVenueFiscalDraft,
        address: newVenueAddress.trim() || newVenueFiscalDraft.address,
        neighborhood: newVenueNeighborhood,
        capacity: parsedCapacity,
        photoCount: Math.max(3, Number(newVenueFiscalDraft.photoCount || 3)),
      };
      const fiscalValidation = validateVenueAirbnbOnboarding(fiscalCandidate, {
        requireVenueDetails: true,
      });

      activeVenue = addNewVenue({
        name: newVenueName.trim(),
        address: newVenueAddress.trim() || 'Av. Corrientes 1500',
        neighborhood: newVenueNeighborhood,
        coverPhoto: 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=600&auto=format&fit=crop&q=80',
        photos: ['https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=600&auto=format&fit=crop&q=80'],
        capacity: parsedCapacity,
        type: 'Cervecería',
        bio: `Nuevo local y sala de música en vivo en ${newVenueNeighborhood}.`,
        backline: ['Escenario', 'Consola de sonido', 'Barra'],
        acousticCharacteristics: 'Acústica cuidada para música en vivo',
        hospitality: 'Consumición y camarín para músicos',
        venueCbuAlias: newVenueFiscalDraft.payoutCbuOrAlias || 'degira.nuevo.bar.mp',
        cancellationPolicy:
          newVenueFiscalDraft.defaultCancellationPolicy || eventCancellationPolicy,
      });

      if (fiscalValidation.ok) {
        saveVenueFiscalProfile({
          venueId: activeVenue.id,
          ownerUserId: activeBarAccountId || activeVenue.id,
          ownerFullName: String(newVenueFiscalDraft.ownerFullName || userDisplayName || '').trim(),
          ownerDni: String(newVenueFiscalDraft.ownerDni || '').trim(),
          ownerPhone: String(newVenueFiscalDraft.ownerPhone || '').trim(),
          cuit: String(newVenueFiscalDraft.cuit || '').trim(),
          razonSocial: String(newVenueFiscalDraft.razonSocial || activeVenue.name).trim(),
          ivaCondition: newVenueFiscalDraft.ivaCondition || 'responsable_inscripto',
          puntoVenta: String(newVenueFiscalDraft.puntoVenta || '0001').trim(),
          payoutCbuOrAlias: String(newVenueFiscalDraft.payoutCbuOrAlias || '').trim(),
          payoutHolderName: String(newVenueFiscalDraft.payoutHolderName || '').trim(),
          defaultCancellationPolicy:
            newVenueFiscalDraft.defaultCancellationPolicy || eventCancellationPolicy,
          mandateAccepted: true,
          mandateAcceptedAt: new Date().toISOString(),
          address: activeVenue.address,
          neighborhood: activeVenue.neighborhood,
          capacity: parsedCapacity,
          photoCount: Math.max(3, Number(newVenueFiscalDraft.photoCount || 3)),
          houseRules: String(newVenueFiscalDraft.houseRules || '').trim(),
          updatedAt: new Date().toISOString(),
        });
      }
    } else if (!activeVenue) {
      setFormError('No hay ningún local seleccionado. Activá "+ Registrar Nuevo Local" para crear el primero.');
      return;
    }

    if (saveAsTemplate) {
      saveVenueRiderTemplate(activeVenue.id, newRider);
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 text-slate-100 rounded-3xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Proponer Nuevo Evento Musical
              </h3>
              <p className="text-xs text-slate-400">
                {isCreatingNewVenue
                  ? newVenueName || 'Nuevo Local'
                  : barOwnedVenues.find((v) => v.id === selectedVenueId)?.name ||
                    currentVenue?.name ||
                    'Seleccioná un local'}{' '}
                • Estado inicial: Propuesta
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar modal"
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs text-slate-300 max-h-[75vh] overflow-y-auto">
          {/* Creation Mode: Con convocatoria vs Sin convocatoria */}
          <div className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-2">
            <span className="block text-[11px] font-bold text-slate-200 uppercase tracking-wide">
              Modalidad de Creación del Evento:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="bar-create-mode-convocatoria"
                onClick={() => setCreationMode('convocatoria')}
                className={`min-h-[42px] py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  creationMode === 'convocatoria'
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50'
                }`}
              >
                Con convocatoria (Negociación)
              </button>
              <button
                type="button"
                data-testid="bar-create-mode-directo"
                onClick={() => {
                  setCreationMode('directo');
                  if (cancelDaysBeforeText === '') {
                    setCancelDaysBeforeText('2');
                  }
                }}
                className={`min-h-[42px] py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  creationMode === 'directo'
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50'
                }`}
              >
                Sin convocatoria (Cartelera y Ticketera)
              </button>
            </div>
            {creationMode === 'directo' && (
              <p
                data-testid="bar-direct-mode-hint"
                className="text-[11px] text-cyan-300 bg-cyan-950/40 border border-cyan-500/30 rounded-xl p-2.5 leading-relaxed"
              >
                Este evento se publica directamente en Cartelera y Ticketera. La sección de convocatorias, negociaciones y propuestas quedará como <strong className="text-white">No aplica</strong>, con posibilidad de convocar músicos hasta <strong className="text-white">5 días hábiles antes</strong> de la fecha.
              </p>
            )}
          </div>

          {/* Venue Selector: Existing vs New Venue */}
          <div className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-2.5">
            <label className="block text-xs font-bold text-slate-200 uppercase tracking-wide">
              🏢 Local / Sala del Evento:
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!hasExistingVenues}
                onClick={() => {
                  if (!hasExistingVenues) return;
                  setIsCreatingNewVenue(false);
                }}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  !hasExistingVenues
                    ? 'bg-slate-900 text-slate-500 border-slate-800 opacity-50 cursor-not-allowed'
                    : !isCreatingNewVenue
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50'
                }`}
              >
                Local Existente
              </button>
              <button
                type="button"
                onClick={() => setIsCreatingNewVenue(true)}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  isCreatingNewVenue
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50'
                }`}
              >
                + Registrar Nuevo Local
              </button>
            </div>

            {!isCreatingNewVenue ? (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Seleccionar sala:</label>
                <select
                  value={selectedVenueId}
                  onChange={(e) => setSelectedVenueId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs focus:border-amber-500 outline-none"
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
                    placeholder="Ej: Cervecería San Telmo Bar & Jazz"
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

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1">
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
            helperText="Se toma la foto de portada de tu sala por defecto. Podés cambiarla subiendo una foto o pegando un enlace."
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
            <div className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-3">
              <div>
                <label htmlFor="bar-direct-event-type" className="block text-xs font-semibold text-slate-200 mb-1">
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
                <label htmlFor="bar-direct-lineup" className="block text-xs font-semibold text-slate-200 mb-1">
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

          {/* Cachet & Percentage Modes */}
          {creationMode === 'directo' ? (
            <div className="space-y-3">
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
          ) : (
          <div className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-2.5">
            <label className="block text-[11px] font-bold text-slate-200">
              Modalidad de Remuneración al Músico:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                data-testid="create-event-cachet-fijo"
                onClick={() => {
                  setRemunerationMode('fijo');
                  setCachetType('fijo');
                  if (baseCachetText === '0' || baseCachetText === '') {
                    setBaseCachetText('70000');
                  }
                }}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  remunerationMode === 'fijo'
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50'
                }`}
              >
                Caché fijo
              </button>
              <button
                type="button"
                data-testid="create-event-cachet-gorra"
                onClick={() => {
                  setRemunerationMode('a_la_gorra');
                  setCachetType('a_la_gorra');
                  setBaseCachetText('0');
                  setIsFreeEntry(true);
                  setTicketPriceText('0');
                }}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  remunerationMode === 'a_la_gorra'
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50'
                }`}
              >
                🎩 A la gorra
              </button>
              <button
                type="button"
                data-testid="create-event-cachet-porcentaje"
                onClick={() => {
                  setRemunerationMode('porcentaje_entradas');
                  setCachetType('fijo');
                  setBaseCachetText('0');
                  setIsFreeEntry(false);
                  if (ticketPriceText === '0' || ticketPriceText === '') {
                    setTicketPriceText('8000');
                  }
                  if (!percentageRateText || percentageRateText === '0') {
                    setPercentageRateText('70');
                  }
                }}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                  remunerationMode === 'porcentaje_entradas'
                    ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-500/50'
                }`}
              >
                Porcentaje de entradas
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
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="create-event-pct-beneficiary-musico"
                      onClick={() => setPercentageBeneficiary('musico')}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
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
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                        percentageBeneficiary === 'bar'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      Para el Bar / Anfitrión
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
                        ? '% para el Bar (0–100%)'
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
                      onChange={(e) => setPercentageRateText(sanitizeNumericInput(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100 tabular-nums outline-none focus:border-amber-500"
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
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="create-event-ticket-paid"
                  disabled={remunerationMode === 'a_la_gorra'}
                  onClick={() => {
                    if (remunerationMode === 'a_la_gorra') return;
                    setIsFreeEntry(false);
                    if (ticketPriceText === '0' || ticketPriceText === '') {
                      setTicketPriceText('8000');
                    }
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    remunerationMode === 'a_la_gorra'
                      ? 'bg-slate-800 text-slate-500 border-slate-700 opacity-45 cursor-not-allowed'
                      : !isFreeEntry
                      ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                      : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                  }`}
                >
                  Entrada Paga (ARS)
                </button>
                <button
                  type="button"
                  data-testid="create-event-ticket-free"
                  disabled={remunerationMode === 'porcentaje_entradas'}
                  onClick={() => {
                    if (remunerationMode === 'porcentaje_entradas') return;
                    setIsFreeEntry(true);
                    setTicketPriceText('0');
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    remunerationMode === 'porcentaje_entradas'
                      ? 'bg-slate-800 text-slate-500 border-slate-700 opacity-45 cursor-not-allowed'
                      : isFreeEntry || remunerationMode === 'a_la_gorra'
                      ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                      : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                  }`}
                >
                  🎫 Entrada Gratis ($ 0)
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
                  placeholder="8000"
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
                Si dejás este campo vacío, el bar no tendrá botón de cancelación directa y solo podrá enviar una urgencia al administrador (<strong className="text-slate-200">ariel.najlis@gmail.com</strong>).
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

          {/* Spotify / YouTube Demo Links */}
          <EventDemoLinksEditor
            links={demoLinks}
            onChange={setDemoLinks}
            accent={creationMode === 'directo' ? 'cyan' : 'amber'}
            testIdPrefix="bar-event-demos"
            helperText="Agregá enlaces de Spotify o YouTube de las bandas que tocan en el evento para que se muestren en la Cartelera."
          />

          {/* Genres */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-white">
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

          {/* Slots Configuration (only when Con convocatoria) */}
          {creationMode === 'convocatoria' && (
          <div className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-white text-xs flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>Horarios y Músicos Solicitados ({slots.length})</span>
              </span>
              <button
                type="button"
                onClick={addSlot}
                className="text-[11px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Agregar Horario</span>
              </button>
            </div>

            <div className="space-y-2">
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
          </div>
          )}

          {/* Rider and Venue Technical Setup (only when Con convocatoria) */}
          {creationMode === 'convocatoria' && (
          <div className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white text-xs flex items-center gap-1.5">
                <Speaker className="w-3.5 h-3.5 text-amber-400" />
                <span>Rider Técnico y Equipos de la Sala</span>
              </span>
              {currentVenue?.defaultRiderTemplate && (
                <button
                  type="button"
                  onClick={loadVenueRiderTemplate}
                  className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[10px] font-bold rounded-lg border border-amber-500/30 transition flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" />
                  Cargar mi Ficha Técnica de Sala
                </button>
              )}
            </div>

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

          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-300 font-semibold">
              {formError}
            </div>
          )}

          <button
            type="submit"
            data-testid="bar-create-event-submit"
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-all flex items-center justify-center gap-2"
          >
            <span>{creationMode === 'directo' ? 'Publicar Directo en Cartelera' : 'Crear Propuesta de Evento'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

      </div>
    </div>
  );
};
