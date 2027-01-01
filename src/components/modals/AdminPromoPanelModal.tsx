import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  Users,
  LogIn,
  Music2,
  MapPin,
  Calendar,
  ExternalLink,
  Megaphone,
  Plus,
  Pencil,
  Ban,
  Eye,
  PauseCircle,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Play,
  Disc3,
  Instagram,
  Send,
  Loader2,
  ChevronDown,
  ChevronUp,
  Ticket,
  Film,
  Images,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isAdminEmail } from '../../config/platformConfig.ts';
import type { EventProposal, MusicGenre, NeighborhoodBA, PublicEntryMode } from '../../types/index.ts';
import { formatDateBA, offsetIsoDate } from '../../utils/bookingLogic.ts';
import { isValidDemoLinkUrl, normalizeDemoLinkInput } from '../../utils/eventDemoLinks.ts';
import { resolveEventMusicLinks } from '../../utils/musicLinks.ts';
import { cleanTicketUrl, resolveEventTicketLink } from '../../utils/ticketLinks.ts';
import { resolveEventEntryType } from '../../utils/eventEntryType.ts';
import {
  resolvePromoContributedDateLabel,
  resolvePromoContributorName,
} from '../../utils/promoAttribution.ts';
import {
  DEFAULT_EVENT_PHOTO,
  resolveEventPhotoUrl,
  validateEventPhotoInput,
} from '../../utils/eventPhoto.ts';
import { ModalBackButton } from '../common/ModalBackButton.tsx';
import { CreationStepGuide } from '../common/CreationStepGuide.tsx';
import { CreationStepHeader } from '../common/CreationStepHeader.tsx';
import { EventPhotoEditor } from '../common/EventPhotoEditor.tsx';
import {
  CommunityDateFilter,
  type CommunityDateFilterValue,
  matchesCommunityDateFilter,
} from '../common/CommunityDateFilter.tsx';
import {
  TitleNoteIllustration,
  LocationStageIllustration,
  CalendarClockIllustration,
} from '../common/ActionIllustrations.tsx';
import { InstagramPublishModal } from './InstagramPublishModal.tsx';
import { MonthlyReelModal } from './MonthlyReelModal.tsx';
import { WeeklyCarouselModal } from './WeeklyCarouselModal.tsx';
import {
  buildInstagramEventPayload,
  fetchInstagramStatus,
  type InstagramStatusResponse,
  isEventPublishedToInstagram,
  markInstagramEventPublished,
  readPublishedInstagramIds,
  renderInstagramFlyerDataUrl,
  uploadInstagramFlyerDataUrl,
} from '../../utils/instagramShare.ts';

interface AdminPromoPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  inline?: boolean;
  showBackButton?: boolean;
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
  'Flores',
  'Abasto',
  'Núñez',
  'Gran Buenos Aires',
  'Córdoba',
  'Rosario',
  'La Plata',
  'Mendoza',
  'Mar del Plata',
  'Bariloche',
  'Baradero',
  'Caballito',
  'Parque Patricios',
  'Liniers',
  'Paternal',
];

const AVAILABLE_GENRES: MusicGenre[] = [
  'Jazz',
  'Rock',
  'Pop',
  'Acústico',
  'Tango & Fusión',
  'Indie',
  'Bossa & MPB',
  'Blues & Soul',
  'Folklore',
  'Funk & Groove',
];

const STEP_IDS = {
  show: 'admin-promo-step-show',
  place: 'admin-promo-step-place',
  when: 'admin-promo-step-when',
} as const;

export const AdminPromoPanelModal: React.FC<AdminPromoPanelModalProps> = ({
  isOpen,
  onClose,
  inline = false,
  showBackButton = true,
}) => {
  const {
    isAdminUser,
    firebaseUser,
    role,
    connectCloudWithGoogle,
    eventProposals,
    createAdminPromoEvent,
    updateAdminPromoEvent,
    setAdminPromoEventStatus,
    deleteAdminPromoEvent,
    markPromoInstagramPublished,
    getAuthIdToken,
  } = useApp();

  const [panelTab, setPanelTab] = useState<'form' | 'list'>('form');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [directLineupDescription, setDirectLineupDescription] = useState('');
  const [directEventType, setDirectEventType] = useState('');
  const [venuePhoto, setVenuePhoto] = useState<string>(DEFAULT_EVENT_PHOTO);
  const [selectedGenres, setSelectedGenres] = useState<MusicGenre[]>([]);
  const [publicEntryMode, setPublicEntryMode] = useState<PublicEntryMode>('gratuita');
  const [ticketPriceText, setTicketPriceText] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [ticketUrl, setTicketUrl] = useState('');
  const [promoNote, setPromoNote] = useState('');
  const [contributorName, setContributorName] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueNeighborhood, setVenueNeighborhood] = useState<NeighborhoodBA>('Palermo Soho');
  const [venueAddress, setVenueAddress] = useState('');
  const [date, setDate] = useState(() => offsetIsoDate(7));
  const [startTime, setStartTime] = useState('21:00');
  const [endTime, setEndTime] = useState('23:30');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [listFilter, setListFilter] = useState<'all' | 'pending'>('all');
  const [dateFilter, setDateFilter] = useState<CommunityDateFilterValue | null>(null);

  // Step confirmation & accordion state (collapsed by default)
  const [confirmedSteps, setConfirmedSteps] = useState<Record<string, boolean>>({});
  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [touchedSteps, setTouchedSteps] = useState<Record<string, boolean>>({});

  // Feedback messages
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [savedIgPromptEvent, setSavedIgPromptEvent] = useState<EventProposal | null>(null);
  const [instagramEvent, setInstagramEvent] = useState<EventProposal | null>(null);
  const [showMonthlyReelModal, setShowMonthlyReelModal] = useState(false);
  const [showWeeklyCarouselModal, setShowWeeklyCarouselModal] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [igFilter, setIgFilter] = useState<'all' | 'published' | 'unpublished'>('all');

  // Admin Make/Zapier webhook queue state
  const [igStatus, setIgStatus] = useState<InstagramStatusResponse | null>(null);
  const [publishedIgIds, setPublishedIgIds] = useState<string[]>(() => readPublishedInstagramIds());
  const [isSendingBatch, setIsSendingBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number; failed: number }>({
    done: 0,
    total: 0,
    failed: 0,
  });
  const [showWebhookGuide, setShowWebhookGuide] = useState(false);
  const stopBatchRef = useRef(false);

  const promoEvents = useMemo(
    () =>
      eventProposals
        .filter(
          (ev) =>
            ev.isPromoOnly === true &&
            !(ev.status === 'archivado' && ev.lastActionSummary === 'Eliminado por administrador')
        )
        .sort((a, b) => {
          if (isAdminUser) {
            const aPending = a.status === 'propuesta' ? 0 : 1;
            const bPending = b.status === 'propuesta' ? 0 : 1;
            if (aPending !== bPending) return aPending - bPending;
          }
          return (a.date || '').localeCompare(b.date || '');
        }),
    [eventProposals, isAdminUser]
  );

  const archivedPromoEvents = useMemo(
    () => promoEvents.filter((ev) => ev.status === 'archivado'),
    [promoEvents]
  );
  const archivedPromoCount = archivedPromoEvents.length;

  const activePromoEvents = useMemo(
    () => promoEvents.filter((ev) => ev.status !== 'archivado'),
    [promoEvents]
  );

  const pendingApprovalEvents = useMemo(
    () => activePromoEvents.filter((ev) => ev.status === 'propuesta'),
    [activePromoEvents]
  );

  const baseListEvents = useMemo(
    () =>
      showArchived
        ? archivedPromoEvents
        : isAdminUser && listFilter === 'pending'
        ? pendingApprovalEvents
        : activePromoEvents,
    [showArchived, archivedPromoEvents, isAdminUser, listFilter, pendingApprovalEvents, activePromoEvents]
  );

  const eventDatesForCalendar = useMemo(
    () => baseListEvents.map((ev) => ev.date || '').filter(Boolean),
    [baseListEvents]
  );

  const hasDateFilter = Boolean(dateFilter);

  const dateFilteredEvents = useMemo(
    () => baseListEvents.filter((ev) => matchesCommunityDateFilter(ev.date, dateFilter)),
    [baseListEvents, dateFilter]
  );

  const igPublishedCount = useMemo(
    () => dateFilteredEvents.filter((ev) => isEventPublishedToInstagram(ev, publishedIgIds)).length,
    [dateFilteredEvents, publishedIgIds]
  );

  const igUnpublishedCount = dateFilteredEvents.length - igPublishedCount;

  const displayedPromoEvents = useMemo(() => {
    if (igFilter === 'published') {
      return dateFilteredEvents.filter((ev) => isEventPublishedToInstagram(ev, publishedIgIds));
    }
    if (igFilter === 'unpublished') {
      return dateFilteredEvents.filter((ev) => !isEventPublishedToInstagram(ev, publishedIgIds));
    }
    return dateFilteredEvents;
  }, [dateFilteredEvents, igFilter, publishedIgIds]);

  const publishedPromoEvents = useMemo(
    () => promoEvents.filter((ev) => ev.status === 'publicada'),
    [promoEvents]
  );

  const pendingIgEvents = useMemo(
    () => publishedPromoEvents.filter((ev) => !isEventPublishedToInstagram(ev, publishedIgIds)),
    [publishedPromoEvents, publishedIgIds]
  );

  const sentIgCount = publishedPromoEvents.length - pendingIgEvents.length;

  const resetForm = () => {
    setEditingEventId(null);
    setTitle('');
    setDirectLineupDescription('');
    setDirectEventType('');
    setVenuePhoto(DEFAULT_EVENT_PHOTO);
    setSelectedGenres([]);
    setPublicEntryMode('gratuita');
    setTicketPriceText('');
    setYoutubeUrl('');
    setSpotifyUrl('');
    setTicketUrl('');
    setPromoNote('');
    setContributorName('');
    setVenueName('');
    setVenueNeighborhood('Palermo Soho');
    setVenueAddress('');
    setDate(offsetIsoDate(7));
    setStartTime('21:00');
    setEndTime('23:30');
    setConfirmedSteps({});
    setEditingStepId(null);
    setExpandedSteps({});
    setTouchedSteps({});
  };

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setSavedIgPromptEvent(null);
    setConfirmDeleteId(null);
    setExpandedSteps({});
    setTouchedSteps({});
    setPublishedIgIds(readPublishedInstagramIds());
    stopBatchRef.current = false;
    if (isAdminUser) {
      let cancelled = false;
      fetchInstagramStatus().then((status) => {
        if (!cancelled) setIgStatus(status);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [isOpen, isAdminUser]);

  const handleSendPendingBatch = async () => {
    if (!isAdminUser || !igStatus?.configured || isSendingBatch) return;
    const isVerifiedCloudAdmin = Boolean(
      firebaseUser && firebaseUser.emailVerified === true && isAdminEmail(firebaseUser.email)
    );
    if (!isVerifiedCloudAdmin) {
      setFeedback({
        tone: 'error',
        text: 'Iniciá sesión con tu cuenta Google de administrador verificada antes de enviar a Instagram, para asegurar que todos los dispositivos se actualicen.',
      });
      return;
    }
    const queue = [...pendingIgEvents];
    if (queue.length === 0) return;

    const idToken = await getAuthIdToken();
    if (!idToken) {
      setFeedback({
        tone: 'error',
        text: 'Iniciá sesión con tu cuenta Google de administrador para enviar a Instagram.',
      });
      return;
    }

    stopBatchRef.current = false;
    setIsSendingBatch(true);
    setFeedback(null);
    setBatchProgress({ done: 0, total: queue.length, failed: 0 });

    let done = 0;
    let failed = 0;
    let withFlyer = 0;
    let cloudFailed = 0;
    let lastError = '';
    let lastCloudError = '';
    const delayMs = igStatus.provider === 'webhook' ? 650 : 1400;

    for (const ev of queue) {
      if (stopBatchRef.current) break;
      const latestEv = eventProposals.find((item) => item.id === ev.id) || ev;
      if (isEventPublishedToInstagram(latestEv, readPublishedInstagramIds())) {
        continue;
      }
      try {
        let hostedFlyerUrl: string | undefined;
        try {
          const rendered = await renderInstagramFlyerDataUrl(latestEv, 'image/jpeg');
          const uploaded = await uploadInstagramFlyerDataUrl(latestEv.id, rendered.dataUrl, idToken);
          if (uploaded.url) {
            hostedFlyerUrl = uploaded.url;
          }
        } catch {
          // Fall back safely to original public photo URL
        }

        const resp = await fetch('/api/instagram/publish', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'degira-instagram',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(
            buildInstagramEventPayload(
              eventProposals.find((item) => item.id === ev.id) || ev,
              undefined,
              'initial_batch',
              hostedFlyerUrl
            )
          ),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          mediaId?: string;
          permalink?: string;
          error?: string;
        };
        if (resp.ok && data.ok) {
          const saveRes = await markPromoInstagramPublished(ev.id, {
            mediaId: data.mediaId,
            permalink: data.permalink,
          });
          if (saveRes.ok) {
            const nextIds = markInstagramEventPublished(ev.id);
            setPublishedIgIds(nextIds);
          } else {
            cloudFailed += 1;
            lastCloudError = saveRes.error || 'Error guardando en la nube';
          }
          done += 1;
          if (hostedFlyerUrl) withFlyer += 1;
        } else if (resp.status === 409) {
          const saveRes = await markPromoInstagramPublished(ev.id, {
            mediaId: data.mediaId,
            permalink: data.permalink,
          });
          if (saveRes.ok) {
            const nextIds = markInstagramEventPublished(ev.id);
            setPublishedIgIds(nextIds);
          } else {
            cloudFailed += 1;
            lastCloudError = saveRes.error || 'Error guardando en la nube';
          }
        } else {
          failed += 1;
          lastError = data.error || `Error HTTP ${resp.status}`;
          if (resp.status === 401 || resp.status === 403 || resp.status === 429 || resp.status === 503) {
            setBatchProgress({ done, total: queue.length, failed });
            break;
          }
        }
      } catch {
        failed += 1;
        lastError = 'Error de conexión con el servidor.';
      }
      setBatchProgress({ done, total: queue.length, failed });
      if (!stopBatchRef.current && done + failed < queue.length) {
        await new Promise((r) => window.setTimeout(r, delayMs));
      }
    }

    setIsSendingBatch(false);
    const flyerSummary =
      done > 0
        ? withFlyer === done
          ? ' Todas con el flyer completo (fecha, lugar y links sobre la imagen).'
          : withFlyer > 0
          ? ` ${withFlyer} con flyer completo y ${done - withFlyer} con foto original.`
          : ' Se usó la foto original (habilitá Firebase Storage o publicá en degira.onrender.com para enviar el flyer).'
        : '';
    const cloudWarning =
      cloudFailed > 0
        ? ` Atención: ${cloudFailed} no se pudieron guardar en la nube (${lastCloudError}).`
        : '';
    if (stopBatchRef.current) {
      setFeedback({
        tone: cloudFailed > 0 ? 'error' : 'ok',
        text: `Envío pausado: ${done} enviados${failed > 0 ? `, ${failed} fallaron` : ''}.${flyerSummary}${cloudWarning}`,
      });
    } else if (failed === 0 && cloudFailed === 0) {
      setFeedback({
        tone: 'ok',
        text: `¡Listo! Se enviaron ${done} publicaciones a @${igStatus.handle}.${flyerSummary}`,
      });
    } else if (failed === 0 && cloudFailed > 0) {
      setFeedback({
        tone: 'error',
        text: `Se enviaron ${done} publicaciones a @${igStatus.handle}, pero falló la sincronización con la nube.${flyerSummary}${cloudWarning}`,
      });
    } else {
      setFeedback({
        tone: 'error',
        text: `Se enviaron ${done} de ${queue.length}. ${failed} fallaron${lastError ? `: ${lastError}` : '.'}${flyerSummary}${cloudWarning}`,
      });
    }
  };

  if (!isOpen) return null;

  const loadEventIntoForm = (ev: EventProposal) => {
    setEditingEventId(ev.id);
    setTitle(ev.title || '');
    setDirectLineupDescription(ev.directLineupDescription || '');
    setDirectEventType(ev.directEventType || '');
    setVenuePhoto(resolveEventPhotoUrl(ev.venuePhoto, DEFAULT_EVENT_PHOTO));
    setSelectedGenres(ev.targetGenres || []);
    setPublicEntryMode(ev.publicEntryMode || 'gratuita');
    setTicketPriceText(
      ev.publicEntryMode === 'paga' && Number(ev.ticketPriceARS) > 0
        ? String(Math.round(Number(ev.ticketPriceARS)))
        : ''
    );
    setYoutubeUrl(ev.youtubeUrl || '');
    setSpotifyUrl(ev.spotifyUrl || '');
    setTicketUrl(ev.ticketUrl || '');
    setPromoNote(ev.promoNote || '');
    setVenueName(ev.venueName || '');
    setVenueNeighborhood(ev.venueNeighborhood || 'Palermo Soho');
    setVenueAddress(ev.venueAddress || '');
    setDate(ev.date || offsetIsoDate(7));
    setStartTime(ev.startTime || '21:00');
    setEndTime(ev.endTime || '23:30');
    setConfirmedSteps({});
    setEditingStepId(STEP_IDS.show);
    setExpandedSteps({});
    setTouchedSteps({});
    setFeedback(null);
    setPanelTab('form');
  };

  const toggleGenre = (genre: MusicGenre) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const markTouched = (stepId: string) => {
    setTouchedSteps((prev) => (prev[stepId] ? prev : { ...prev, [stepId]: true }));
  };

  const stepBodyTouchHandlers = (stepId: string) => ({
    onInputCapture: () => markTouched(stepId),
    onChangeCapture: () => markTouched(stepId),
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button, input, select, textarea')) {
        markTouched(stepId);
      }
    },
  });

  const toggleStep = (stepId: string) => {
    setExpandedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const confirmStep = (stepId: string) => {
    setConfirmedSteps((prev) => ({ ...prev, [stepId]: true }));
    setEditingStepId((prev) => (prev === stepId ? null : prev));
    setExpandedSteps((prev) => ({ ...prev, [stepId]: false }));
    setFeedback(null);
  };

  const unconfirmStep = (stepId: string) => {
    setConfirmedSteps((prev) => ({ ...prev, [stepId]: false }));
    setEditingStepId(stepId);
    setExpandedSteps((prev) => ({ ...prev, [stepId]: true }));
  };

  const jumpToStep = (elementId: string) => {
    setExpandedSteps((prev) => ({ ...prev, [elementId]: true }));
    setTimeout(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  };

  const youtubeInvalid =
    youtubeUrl.trim().length > 0 && !isValidDemoLinkUrl(normalizeDemoLinkInput(youtubeUrl));
  const spotifyInvalid =
    spotifyUrl.trim().length > 0 && !isValidDemoLinkUrl(normalizeDemoLinkInput(spotifyUrl));
  const ticketInvalid =
    ticketUrl.trim().length > 0 && !cleanTicketUrl(ticketUrl);

  const parsedTicketPrice = Math.round(Number(ticketPriceText.replace(/[^\d.,]/g, '').replace(',', '.')) || 0);
  const priceInvalid =
    publicEntryMode === 'paga' &&
    (!ticketPriceText.trim() || !Number.isFinite(parsedTicketPrice) || parsedTicketPrice <= 0 || parsedTicketPrice > 10000000);

  const canConfirmShow =
    title.trim().length >= 2 &&
    directLineupDescription.trim().length >= 2 &&
    !youtubeInvalid &&
    !spotifyInvalid &&
    !ticketInvalid &&
    !priceInvalid;
  const canConfirmPlace = venueName.trim().length >= 2;
  const canConfirmWhen = Boolean(date && startTime && endTime);

  const showDone = Boolean(confirmedSteps[STEP_IDS.show]) && canConfirmShow;
  const placeDone = Boolean(confirmedSteps[STEP_IDS.place]) && canConfirmPlace;
  const whenDone = Boolean(confirmedSteps[STEP_IDS.when]) && canConfirmWhen;

  const steps = [
    { id: STEP_IDS.show, step: 1, label: 'Show y artistas', completed: showDone },
    { id: STEP_IDS.place, step: 2, label: 'Lugar', completed: placeDone },
    { id: STEP_IDS.when, step: 3, label: 'Cuándo', completed: whenDone },
  ];

  const activeStepId =
    editingStepId && !steps.find((s) => s.id === editingStepId)?.completed
      ? editingStepId
      : steps.find((s) => !s.completed)?.id || null;

  const canSubmitForm = canConfirmShow && canConfirmPlace && canConfirmWhen;

  const handleSubmit = async (publishImmediately: boolean) => {
    if (isSubmitting) return;
    setFeedback(null);
    if (!canConfirmShow || !canConfirmPlace || !canConfirmWhen) {
      setFeedback({
        tone: 'error',
        text: priceInvalid
          ? 'Para eventos "Con entrada", ingresá un valor mayor a $ 0 en pesos argentinos.'
          : 'Completá los datos obligatorios (título, quién toca, lugar, fecha y enlaces válidos).',
      });
      return;
    }
    const photoCheck = venuePhoto.trim()
      ? validateEventPhotoInput(venuePhoto)
      : { valid: true, sanitized: DEFAULT_EVENT_PHOTO };
    if (!photoCheck.valid) {
      setFeedback({
        tone: 'error',
        text: photoCheck.error || 'La foto seleccionada no es válida.',
      });
      return;
    }

    const payload = {
      title: title.trim(),
      directLineupDescription: directLineupDescription.trim(),
      directEventType: directEventType.trim() || undefined,
      venueName: venueName.trim(),
      venueAddress: venueAddress.trim() || venueNeighborhood,
      venueNeighborhood,
      venuePhoto: photoCheck.sanitized || DEFAULT_EVENT_PHOTO,
      date,
      startTime,
      endTime,
      targetGenres: selectedGenres,
      publicEntryMode,
      ticketPriceARS: publicEntryMode === 'paga' ? parsedTicketPrice : 0,
      youtubeUrl: youtubeUrl.trim() || undefined,
      spotifyUrl: spotifyUrl.trim() || undefined,
      ticketUrl: ticketUrl.trim() || undefined,
      promoNote: promoNote.trim() || undefined,
    };

    if (editingEventId) {
      const res = updateAdminPromoEvent(editingEventId, payload);
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.message || 'No se pudo actualizar.' });
        return;
      }
      setFeedback({
        tone: 'ok',
        text: `${res.message || 'Evento actualizado.'} Para enviarlo a Instagram, entrá a la pestaña "Cargados" y tocá el botón rosa "@degiraoficial" del evento.`,
      });
      setSavedIgPromptEvent(res.event || null);
      resetForm();
      setPanelTab('list');
      return;
    }

    setIsSubmitting(true);
    let res: { ok: boolean; event?: EventProposal; pendingApproval?: boolean; message?: string };
    try {
      res = await createAdminPromoEvent({
        ...payload,
        contributorName: !firebaseUser ? contributorName : undefined,
        publishImmediately,
      });
    } finally {
      setIsSubmitting(false);
    }

    if (!res.ok) {
      setFeedback({ tone: 'error', text: res.message || 'No se pudo crear el evento.' });
      return;
    }

    if (res.pendingApproval) {
      setFeedback({
        tone: 'ok',
        text: res.message || '¡Gracias! Tu evento quedó pendiente de aprobación por el equipo de DeGira.',
      });
      setSavedIgPromptEvent(null);
      resetForm();
      return;
    }

    setFeedback({
      tone: 'ok',
      text: `${res.message || 'Evento creado.'} Para enviarlo a Instagram, en la pestaña "Cargados" tocá el botón rosa "@degiraoficial" en su tarjeta.`,
    });
    setSavedIgPromptEvent(res.event || null);
    resetForm();
    setPanelTab('list');
  };

  return (
    <div
      data-testid="admin-promo-panel-modal"
      className={
        inline
          ? 'w-full max-w-3xl mx-auto'
          : 'fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto'
      }
    >
      <div
        className={
          inline
            ? 'w-full bg-slate-900 border border-amber-500/35 rounded-3xl shadow-xl overflow-hidden flex flex-col'
            : 'w-full max-w-2xl bg-slate-900 border border-amber-500/35 rounded-3xl shadow-2xl overflow-hidden my-auto flex flex-col max-h-[94vh]'
        }
      >
        {/* Header (universal Volver back arrow, no X cross) */}
        <div className="px-4 py-3.5 border-b border-slate-800 bg-slate-950/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {showBackButton && (
              <ModalBackButton
                onClick={onClose}
                ariaLabel="Volver"
                testId="admin-promo-back-btn"
              />
            )}
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-white truncate font-display">
                  Comunidad · Solo Difusión
                </h2>
                <p className="text-[10px] text-cyan-200/85 truncate">
                  {firebaseUser
                    ? `Aportando como ${isAdminUser ? 'Admin' : role === 'bar' ? 'Anfitrión' : role === 'musico' ? 'Músico' : 'Público'} · ${firebaseUser.email}`
                    : 'Abierto a anfitriones, músicos y público'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="px-4 py-2.5 bg-slate-950/70 border-b border-slate-800 flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="admin-promo-tab-form"
            onClick={() => {
              setPanelTab('form');
              setFeedback(null);
              setSavedIgPromptEvent(null);
            }}
            className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors ${
              panelTab === 'form'
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
          >
            {editingEventId ? <Pencil className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{editingEventId ? 'Editando difusión' : 'Nuevo recital/fecha/evento'}</span>
          </button>
          <button
            type="button"
            data-testid="admin-promo-tab-list"
            onClick={() => {
              setPanelTab('list');
              setFeedback(null);
            }}
            className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors ${
              panelTab === 'list'
                ? 'bg-amber-400 text-slate-950 border-amber-300'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Cargados ({activePromoEvents.length})</span>
          </button>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            role={feedback.tone === 'error' ? 'alert' : 'status'}
            className={`px-4 py-2.5 text-xs font-semibold flex items-start gap-2 border-b shrink-0 ${
              feedback.tone === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-950/50 border-rose-500/30 text-rose-200'
            }`}
          >
            {feedback.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Clear post-save Instagram guide */}
        {savedIgPromptEvent && panelTab === 'list' && (
          <div
            data-testid="admin-promo-ig-next-step"
            className="px-4 py-3 bg-pink-950/40 border-b border-pink-500/35 flex flex-wrap items-center justify-between gap-2.5 shrink-0"
          >
            <div className="flex items-start gap-2 text-xs text-pink-100 min-w-0 flex-1">
              <Instagram className="w-4 h-4 text-pink-300 shrink-0 mt-0.5" />
              <p className="leading-snug">
                ¿Querés publicarlo en <strong>@degiraoficial</strong>? Buscá{' '}
                <strong className="text-white">“{savedIgPromptEvent.title}”</strong> acá abajo y tocá el botón rosa{' '}
                <strong>@degiraoficial</strong>{isAdminUser ? ' (o usá "Enviar pendientes" para enviar varios).' : '.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="admin-promo-open-saved-ig-btn"
              onClick={() => {
                setInstagramEvent(savedIgPromptEvent);
                setSavedIgPromptEvent(null);
              }}
              className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-pink-500 to-amber-400 hover:brightness-110 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
            >
              <Instagram className="w-3.5 h-3.5" />
              <span>Enviar a Instagram</span>
            </button>
          </div>
        )}

        {panelTab === 'form' ? (
          <>
            <CreationStepGuide
              steps={steps}
              activeStepId={activeStepId}
              onJumpToStep={jumpToStep}
              completedText="¡Listo para publicar en Cartelera!"
            />

            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              <div className="px-3 py-2 rounded-xl bg-cyan-950/35 border border-cyan-500/30 text-[11px] text-cyan-200">
                Aportá un recital o fecha a la Cartelera de la comunidad.
              </div>

              {!firebaseUser && (
                <div className="space-y-3">
                  <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-700/80 flex flex-wrap items-center justify-between gap-2.5">
                    <p className="text-[11px] text-slate-200 leading-snug flex-1 min-w-[200px]">
                      Podés cargar el evento <strong>sin iniciar sesión</strong>: quedará pendiente de aprobación por el equipo de DeGira. (Conectá Google solo si querés publicarlo directo o subir una foto desde tu dispositivo).
                    </p>
                    <button
                      type="button"
                      onClick={() => void connectCloudWithGoogle()}
                      className="min-h-[34px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Conectar con Google</span>
                    </button>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Tu nombre o proyecto (opcional)
                    </label>
                    <input
                      type="text"
                      data-testid="guest-contributor-name-input"
                      value={contributorName}
                      onChange={(e) => setContributorName(e.target.value)}
                      placeholder="Ej: Juan Pérez · Productora / Banda"
                      maxLength={80}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              )}

              {editingEventId && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-950/35 border border-amber-500/35 text-xs text-amber-200">
                  <span>Editando: <strong className="text-white">{title || 'Evento'}</strong></span>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setFeedback(null);
                    }}
                    className="text-[11px] font-bold underline text-amber-300 hover:text-amber-200"
                  >
                    Cancelar edición
                  </button>
                </div>
              )}

              {/* PASO 1: Show y artistas */}
              <section
                id={STEP_IDS.show}
                className={`p-3.5 rounded-2xl border space-y-3 transition-colors ${
                  showDone
                    ? 'bg-emerald-950/15 border-emerald-500/40'
                    : activeStepId === STEP_IDS.show
                    ? 'bg-amber-950/15 border-amber-400/60'
                    : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <CreationStepHeader
                  step={1}
                  title="Show y artistas"
                  hint="Título, quién toca, YouTube y Spotify"
                  tooltip="Cargá el nombre del evento, quién toca y los links opcionales de YouTube y Spotify para que el público pueda escuchar."
                  illustration={<TitleNoteIllustration />}
                  completed={showDone}
                  isNext={activeStepId === STEP_IDS.show}
                  isEditing={editingStepId === STEP_IDS.show && !showDone}
                  canConfirm={Boolean(touchedSteps[STEP_IDS.show]) && canConfirmShow}
                  onConfirm={() => confirmStep(STEP_IDS.show)}
                  onEdit={() => unconfirmStep(STEP_IDS.show)}
                  collapsible
                  expanded={Boolean(expandedSteps[STEP_IDS.show])}
                  onToggleExpand={() => toggleStep(STEP_IDS.show)}
                />

                {expandedSteps[STEP_IDS.show] && (
                <div {...stepBodyTouchHandlers(STEP_IDS.show)} className={showDone ? 'opacity-65 pointer-events-none select-none space-y-3' : 'space-y-3'}>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Título del evento *
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ej: Noche de Jazz & Soul en Vivo"
                      maxLength={160}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Quién toca *
                    </label>
                    <input
                      type="text"
                      value={directLineupDescription}
                      onChange={(e) => setDirectLineupDescription(e.target.value)}
                      placeholder="Ej: Los Pérez García · Banda Invitada: Trío Sur"
                      maxLength={400}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                        <Play className="w-3.5 h-3.5 text-rose-400" />
                        <span>Link de YouTube (opcional)</span>
                      </label>
                      <input
                        type="url"
                        value={youtubeUrl}
                        onChange={(e) => setYoutubeUrl(e.target.value)}
                        placeholder="https://youtube.com/watch?v=..."
                        maxLength={400}
                        className={`w-full px-3 py-2 rounded-xl bg-slate-950 border text-xs text-white placeholder-slate-500 focus:outline-none ${
                          youtubeInvalid
                            ? 'border-rose-500 focus:border-rose-400'
                            : 'border-slate-700 focus:border-amber-400'
                        }`}
                      />
                      {youtubeInvalid && (
                        <p className="text-[10px] text-rose-400 mt-1">Ingresá una URL válida de YouTube.</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1 flex items-center gap-1.5">
                        <Disc3 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Link de Spotify (opcional)</span>
                      </label>
                      <input
                        type="url"
                        value={spotifyUrl}
                        onChange={(e) => setSpotifyUrl(e.target.value)}
                        placeholder="https://open.spotify.com/artist/..."
                        maxLength={400}
                        className={`w-full px-3 py-2 rounded-xl bg-slate-950 border text-xs text-white placeholder-slate-500 focus:outline-none ${
                          spotifyInvalid
                            ? 'border-rose-500 focus:border-rose-400'
                            : 'border-slate-700 focus:border-amber-400'
                        }`}
                      />
                      {spotifyInvalid && (
                        <p className="text-[10px] text-rose-400 mt-1">Ingresá una URL válida de Spotify.</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        Tipo de evento (opcional)
                      </label>
                      <input
                        type="text"
                        value={directEventType}
                        onChange={(e) => setDirectEventType(e.target.value)}
                        placeholder="Ej: Recital, Ciclo, Festival"
                        maxLength={140}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        Nota informativa (opcional)
                      </label>
                      <input
                        type="text"
                        value={promoNote}
                        onChange={(e) => setPromoNote(e.target.value)}
                        placeholder="Ej: Entradas en puerta · Capacidad limitada"
                        maxLength={400}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Link directo a entradas (opcional)
                    </label>
                    <input
                      type="url"
                      value={ticketUrl}
                      onChange={(e) => setTicketUrl(e.target.value)}
                      placeholder="https://www.passline.com/eventos/..."
                      maxLength={400}
                      className={`w-full px-3 py-2 rounded-xl bg-slate-950 border text-xs text-white placeholder-slate-500 focus:outline-none ${
                        ticketInvalid
                          ? 'border-rose-500 focus:border-rose-400'
                          : 'border-slate-700 focus:border-amber-400'
                      }`}
                    />
                    {ticketInvalid && (
                      <p className="text-[10px] text-rose-400 mt-1">
                        Ingresá una URL válida de venta de entradas (sin búsquedas genéricas).
                      </p>
                    )}
                  </div>

                  <div className="space-y-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <label className="block text-[11px] font-bold text-slate-300">
                      Tipo de entrada *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'paga', label: 'Con entrada' },
                          { id: 'a_la_gorra', label: 'A la gorra' },
                          { id: 'gratuita', label: 'Gratis' },
                        ] as const
                      ).map((opt) => {
                        const active = publicEntryMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`admin-promo-entry-${opt.id}`}
                            onClick={() => {
                              setPublicEntryMode(opt.id);
                              if (opt.id !== 'paga') setTicketPriceText('');
                            }}
                            className={`min-h-[38px] px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-colors ${
                              active
                                ? opt.id === 'paga'
                                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                                  : 'bg-emerald-500 text-slate-950 border-emerald-400'
                                : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {publicEntryMode === 'paga' && (
                      <div>
                        <label className="block text-[11px] font-bold text-amber-200 mb-1">
                          Valor de la entrada (ARS) *
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            $
                          </span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={10000000}
                            step={1}
                            data-testid="admin-promo-ticket-price-input"
                            value={ticketPriceText}
                            onChange={(e) => setTicketPriceText(e.target.value)}
                            placeholder="Ej: 15000"
                            className={`w-full pl-7 pr-3 py-2 rounded-xl bg-slate-900 border text-xs text-white placeholder-slate-500 focus:outline-none tabular-nums ${
                              priceInvalid
                                ? 'border-rose-500 focus:border-rose-400'
                                : 'border-slate-700 focus:border-amber-400'
                            }`}
                          />
                        </div>
                        {priceInvalid ? (
                          <p className="text-[10px] text-rose-400 mt-1">
                            Ingresá un valor mayor a $ 0 en pesos argentinos.
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-400 mt-1">
                            Informativo en pesos argentinos (sin cobro automático desde DeGira).
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1.5">
                      Géneros (opcional)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {AVAILABLE_GENRES.map((genre) => {
                        const active = selectedGenres.includes(genre);
                        return (
                          <button
                            key={genre}
                            type="button"
                            onClick={() => toggleGenre(genre)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                              active
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            {genre}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <EventPhotoEditor
                    photoUrl={venuePhoto}
                    onChange={setVenuePhoto}
                    defaultPhotoUrl={DEFAULT_EVENT_PHOTO}
                    label="Portada del evento (opcional)"
                    helperText={
                      firebaseUser
                        ? 'Podés subir una imagen desde tu dispositivo o pegar el enlace de una foto.'
                        : 'Pegá un enlace https:// de la imagen o dejá la portada por defecto (para subir archivo conectá Google).'
                    }
                    allowUpload={Boolean(firebaseUser)}
                    testIdPrefix="admin-promo-photo"
                    accent="amber"
                  />
                </div>
                )}
              </section>

              {/* PASO 2: Lugar */}
              <section
                id={STEP_IDS.place}
                className={`p-3.5 rounded-2xl border space-y-3 transition-colors ${
                  placeDone
                    ? 'bg-emerald-950/15 border-emerald-500/40'
                    : activeStepId === STEP_IDS.place
                    ? 'bg-amber-950/15 border-amber-400/60'
                    : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <CreationStepHeader
                  step={2}
                  title="Lugar"
                  hint="Espacio, barrio y dirección"
                  tooltip="Indicá el nombre del bar, centro cultural o teatro, el barrio y la dirección para mostrar en Google Maps."
                  illustration={<LocationStageIllustration />}
                  completed={placeDone}
                  isNext={activeStepId === STEP_IDS.place}
                  isEditing={editingStepId === STEP_IDS.place && !placeDone}
                  canConfirm={Boolean(touchedSteps[STEP_IDS.place]) && canConfirmPlace}
                  onConfirm={() => confirmStep(STEP_IDS.place)}
                  onEdit={() => unconfirmStep(STEP_IDS.place)}
                  collapsible
                  expanded={Boolean(expandedSteps[STEP_IDS.place])}
                  onToggleExpand={() => toggleStep(STEP_IDS.place)}
                />

                {expandedSteps[STEP_IDS.place] && (
                <div {...stepBodyTouchHandlers(STEP_IDS.place)} className={placeDone ? 'opacity-65 pointer-events-none select-none space-y-3' : 'space-y-3'}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        Nombre del lugar *
                      </label>
                      <input
                        type="text"
                        value={venueName}
                        onChange={(e) => setVenueName(e.target.value)}
                        placeholder="Ej: Niceto Club, La Tangente..."
                        maxLength={140}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        Barrio / Ciudad *
                      </label>
                      <select
                        value={venueNeighborhood}
                        onChange={(e) => setVenueNeighborhood(e.target.value as NeighborhoodBA)}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                      >
                        {BA_NEIGHBORHOODS.map((nb) => (
                          <option key={nb} value={nb}>
                            {nb}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Dirección (para Google Maps)
                    </label>
                    <input
                      type="text"
                      value={venueAddress}
                      onChange={(e) => setVenueAddress(e.target.value)}
                      placeholder="Ej: Honduras 5317, CABA"
                      maxLength={200}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
                )}
              </section>

              {/* PASO 3: Cuándo */}
              <section
                id={STEP_IDS.when}
                className={`p-3.5 rounded-2xl border space-y-3 transition-colors ${
                  whenDone
                    ? 'bg-emerald-950/15 border-emerald-500/40'
                    : activeStepId === STEP_IDS.when
                    ? 'bg-amber-950/15 border-amber-400/60'
                    : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <CreationStepHeader
                  step={3}
                  title="Cuándo"
                  hint="Fecha y horario"
                  tooltip="Elegí la fecha y el horario de inicio y cierre del evento."
                  illustration={<CalendarClockIllustration />}
                  completed={whenDone}
                  isNext={activeStepId === STEP_IDS.when}
                  isEditing={editingStepId === STEP_IDS.when && !whenDone}
                  canConfirm={Boolean(touchedSteps[STEP_IDS.when]) && canConfirmWhen}
                  onConfirm={() => confirmStep(STEP_IDS.when)}
                  onEdit={() => unconfirmStep(STEP_IDS.when)}
                  collapsible
                  expanded={Boolean(expandedSteps[STEP_IDS.when])}
                  onToggleExpand={() => toggleStep(STEP_IDS.when)}
                />

                {expandedSteps[STEP_IDS.when] && (
                <div {...stepBodyTouchHandlers(STEP_IDS.when)} className={whenDone ? 'opacity-65 pointer-events-none select-none grid grid-cols-1 sm:grid-cols-3 gap-3' : 'grid grid-cols-1 sm:grid-cols-3 gap-3'}>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Fecha *
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Inicio *
                    </label>
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Cierre *
                    </label>
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
                )}
              </section>
            </div>

            {/* Footer CTAs */}
            <div className="px-4 py-3 border-t border-slate-800 bg-slate-950/90 flex flex-wrap items-center justify-end gap-2 shrink-0">
              {firebaseUser && !editingEventId && (
                <button
                  type="button"
                  disabled={!canSubmitForm || isSubmitting}
                  onClick={() => void handleSubmit(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Guardar borrador
                </button>
              )}
              <button
                type="button"
                data-testid="admin-promo-submit-btn"
                disabled={!canSubmitForm || isSubmitting}
                onClick={() => void handleSubmit(Boolean(firebaseUser))}
                className="min-h-[40px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Megaphone className="w-3.5 h-3.5" />
                )}
                <span>
                  {isSubmitting
                    ? 'Enviando...'
                    : editingEventId
                    ? 'Guardar cambios'
                    : firebaseUser
                    ? 'Publicar en Cartelera'
                    : 'Enviar para aprobación'}
                </span>
              </button>
            </div>
          </>
        ) : (
          /* TAB: LIST OF PROMO EVENTS */
          <div className="p-4 space-y-3 overflow-y-auto flex-1">
            {isAdminUser && publishedPromoEvents.length > 0 && (
              <div
                data-testid="admin-ig-webhook-bar"
                className="p-3.5 rounded-2xl bg-slate-950/90 border border-pink-500/30 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-pink-500/15 border border-pink-500/35 flex items-center justify-center text-pink-300 shrink-0">
                      <Instagram className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white truncate">
                        Auto-publicación · @{igStatus?.handle || 'degiraoficial'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {sentIgCount} / {publishedPromoEvents.length} enviadas
                        {pendingIgEvents.length > 0
                          ? ` · ${pendingIgEvents.length} pendientes`
                          : ' · Al día'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                      igStatus?.configured
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                    }`}
                  >
                    {igStatus?.provider === 'webhook'
                      ? 'Make / Zapier'
                      : igStatus?.configured
                      ? 'Meta directo'
                      : 'Pendiente webhook'}
                  </span>
                </div>

                {igStatus?.configured ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {isSendingBatch ? (
                        <button
                          type="button"
                          onClick={() => {
                            stopBatchRef.current = true;
                          }}
                          className="min-h-[38px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>
                            Pausar ({batchProgress.done + batchProgress.failed}/{batchProgress.total})
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="admin-ig-send-batch-btn"
                          onClick={() => void handleSendPendingBatch()}
                          disabled={pendingIgEvents.length === 0}
                          className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 hover:from-pink-400 hover:to-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            {pendingIgEvents.length > 0
                              ? `Enviar pendientes (${pendingIgEvents.length})`
                              : 'Todas enviadas'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="admin-monthly-reel-btn"
                        onClick={() => setShowMonthlyReelModal(true)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/45 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Film className="w-3.5 h-3.5 text-amber-400" />
                        <span>Reel del mes</span>
                      </button>
                      <button
                        type="button"
                        data-testid="admin-weekly-carousel-btn"
                        onClick={() => setShowWeeklyCarouselModal(true)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-cyan-500/45 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Images className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Carrusel semanal</span>
                      </button>
                      <span className="text-[10px] text-slate-400">
                        Cada nueva difusión se enviará automáticamente.
                      </span>
                    </div>
                    {isSendingBatch && batchProgress.total > 0 && (
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-pink-500 to-amber-400 transition-all duration-300"
                          style={{
                            width: `${Math.round(
                              ((batchProgress.done + batchProgress.failed) / batchProgress.total) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Cargá <strong className="text-amber-300">INSTAGRAM_WEBHOOK_URL</strong> (de Make.com o Zapier) en{' '}
                      <strong className="text-white">Settings → Secrets</strong> para enviar las {publishedPromoEvents.length} difusiones y automatizar cada publicación nueva.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="admin-monthly-reel-btn"
                        onClick={() => setShowMonthlyReelModal(true)}
                        className="min-h-[36px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Film className="w-3.5 h-3.5 text-amber-300" />
                        <span>Reel del mes</span>
                      </button>
                      <button
                        type="button"
                        data-testid="admin-weekly-carousel-btn"
                        onClick={() => setShowWeeklyCarouselModal(true)}
                        className="min-h-[36px] px-3.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Images className="w-3.5 h-3.5 text-cyan-300" />
                        <span>Carrusel semanal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowWebhookGuide((v) => !v)}
                        className="text-[11px] font-bold text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
                      >
                        <span>{showWebhookGuide ? 'Ocultar guía rápida' : 'Ver guía rápida Make / Zapier'}</span>
                        {showWebhookGuide ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    {showWebhookGuide && (
                      <ol className="text-[11px] text-slate-300 bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-1.5 list-decimal list-inside leading-relaxed">
                        <li>
                          En <strong>Make.com</strong> o <strong>Zapier</strong>, creá un flujo con disparador{' '}
                          <strong>Webhook (Custom webhook / Catch Hook)</strong> y copiá la URL <code>https://</code>.
                        </li>
                        <li>
                          Agregá el paso <strong>Instagram for Business → Create a Photo Post</strong> conectando{' '}
                          <strong>@degiraoficial</strong> y mapeá <code>imageUrl</code> (Image URL) y{' '}
                          <code>caption</code> (Caption).
                        </li>
                        <li>
                          Pegá la URL en <strong>Settings → Secrets</strong> como{' '}
                          <code>INSTAGRAM_WEBHOOK_URL</code> y encendé el escenario/Zap.
                        </li>
                      </ol>
                    )}
                  </div>
                )}
              </div>
            )}

            {isAdminUser && pendingApprovalEvents.length > 0 && (
              <div
                data-testid="admin-pending-approval-bar"
                className="p-3 rounded-2xl bg-amber-950/35 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2"
              >
                <p className="text-xs font-bold text-amber-200">
                  {pendingApprovalEvents.length}{' '}
                  {pendingApprovalEvents.length === 1
                    ? 'evento esperando aprobación'
                    : 'eventos esperando aprobación'}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowArchived(false);
                      setListFilter('pending');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      !showArchived && listFilter === 'pending'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-900 text-amber-200 border-amber-500/35 hover:bg-slate-800'
                    }`}
                  >
                    Pendientes ({pendingApprovalEvents.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowArchived(false);
                      setListFilter('all');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      !showArchived && listFilter === 'all'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                    }`}
                  >
                    Todos ({activePromoEvents.length})
                  </button>
                </div>
              </div>
            )}

            {!firebaseUser && (
              <div
                data-testid="community-guest-notice"
                className="p-3 rounded-2xl bg-slate-950/90 border border-amber-500/35 text-[11px] text-amber-100/90 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <p>
                  No iniciaste sesión en este navegador. Iniciá sesión con Google (botón <strong>Ingresar</strong>) para ver las herramientas de Instagram y los borrados o cambios sincronizados en la nube.
                </p>
              </div>
            )}

            {promoEvents.length > 0 && (
              <CommunityDateFilter
                value={dateFilter}
                onChange={setDateFilter}
                eventDates={eventDatesForCalendar}
                matchCount={displayedPromoEvents.length}
                totalCount={baseListEvents.length}
              />
            )}

            {(isAdminUser || igPublishedCount > 0) && dateFilteredEvents.length > 0 && (
              <div
                data-testid="admin-promo-ig-filter"
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="admin-promo-ig-filter-all"
                    onClick={() => setIgFilter('all')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors ${
                      igFilter === 'all'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    Todos ({dateFilteredEvents.length})
                  </button>
                  <button
                    type="button"
                    data-testid="admin-promo-ig-filter-published"
                    onClick={() => setIgFilter('published')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors inline-flex items-center gap-1 ${
                      igFilter === 'published'
                        ? 'bg-pink-500 text-slate-950 border-pink-300'
                        : 'bg-slate-950 text-pink-200 border-pink-500/35 hover:bg-pink-950/50'
                    }`}
                  >
                    <Instagram className="w-3 h-3" />
                    <span>IG enviado ({igPublishedCount})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="admin-promo-ig-filter-unpublished"
                    onClick={() => setIgFilter('unpublished')}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors ${
                      igFilter === 'unpublished'
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-950 text-cyan-200 border-cyan-500/35 hover:bg-cyan-950/50'
                    }`}
                  >
                    Sin enviar a IG ({igUnpublishedCount})
                  </button>
                </div>

                {archivedPromoCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowArchived((v) => !v)}
                    data-testid="admin-promo-toggle-archived-btn"
                    className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 underline underline-offset-2 ml-auto"
                  >
                    {showArchived
                      ? `Volver a vigentes (${activePromoEvents.length})`
                      : `Ver finalizadas (${archivedPromoCount})`}
                  </button>
                )}
              </div>
            )}

            {!(isAdminUser || igPublishedCount > 0) && archivedPromoCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  data-testid="admin-promo-toggle-archived-btn"
                  className="text-[11px] font-semibold text-slate-400 hover:text-slate-200 underline underline-offset-2"
                >
                  {showArchived
                    ? `Volver a vigentes (${activePromoEvents.length})`
                    : `Ver finalizadas (${archivedPromoCount})`}
                </button>
              </div>
            )}

            {displayedPromoEvents.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 mx-auto">
                  <Megaphone className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-slate-200">
                  {igFilter === 'published'
                    ? 'No hay eventos marcados como enviados a Instagram'
                    : igFilter === 'unpublished'
                    ? 'Todos los eventos mostrados ya están en Instagram'
                    : hasDateFilter
                    ? 'No hay eventos para la fecha seleccionada'
                    : listFilter === 'pending'
                    ? 'No hay eventos pendientes de aprobación'
                    : 'Todavía no cargaste eventos de solo difusión'}
                </p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  {igFilter !== 'all'
                    ? 'Probá cambiar el filtro de Instagram o limpiar el filtro de fechas.'
                    : hasDateFilter
                    ? 'Probá con otro día, rango o mes, o limpiá el filtro para ver toda la lista.'
                    : listFilter === 'pending'
                    ? 'Cuando alguien cargue un evento sin iniciar sesión aparecerá aquí.'
                    : 'Creá una publicación rápida con quién toca, links de YouTube y Spotify, lugar y fecha.'}
                </p>
                {igFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => setIgFilter('all')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold border border-slate-700"
                  >
                    Mostrar todos
                  </button>
                ) : hasDateFilter ? (
                  <button
                    type="button"
                    onClick={() => setDateFilter(null)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold border border-slate-700"
                  >
                    Ver todas las fechas
                  </button>
                ) : listFilter === 'pending' ? (
                  <button
                    type="button"
                    onClick={() => setListFilter('all')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700"
                  >
                    Ver todos ({promoEvents.length})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setPanelTab('form');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nuevo recital/fecha/evento</span>
                  </button>
                )}
              </div>
            ) : (
              displayedPromoEvents.map((ev) => {
                const isPublished = ev.status === 'publicada';
                const isCancelled = ev.status === 'cancelada';
                const isArchived = ev.status === 'archivado';
                const isGuestPending =
                  ev.status === 'propuesta' && ev.directCreatorId === 'guest-community';
                const statusBadge = isPublished
                  ? { label: 'Publicada', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' }
                  : isCancelled
                  ? { label: 'Cancelada', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35' }
                  : isArchived
                  ? { label: 'Finalizada', cls: 'bg-slate-800 text-slate-300 border-slate-700' }
                  : isGuestPending
                  ? { label: 'Pendiente de aprobación', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' }
                  : { label: 'Borrador', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35' };

                const canEditThis =
                  Boolean(firebaseUser) &&
                  (isAdminUser || ev.directCreatorId === firebaseUser?.uid);
                const contributorName = resolvePromoContributorName(ev);
                const contributedDate = resolvePromoContributedDateLabel(ev);

                return (
                  <div
                    key={ev.id}
                    data-testid={`admin-promo-item-${ev.id}`}
                    className={`p-3.5 rounded-2xl bg-slate-950/75 border space-y-2.5 transition-all ${
                      savedIgPromptEvent?.id === ev.id
                        ? 'border-pink-500/70 ring-2 ring-pink-400/50'
                        : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <img
                          src={resolveEventPhotoUrl(ev.venuePhoto, DEFAULT_EVENT_PHOTO)}
                          alt={ev.title}
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.src.endsWith(DEFAULT_EVENT_PHOTO)) {
                              img.src = DEFAULT_EVENT_PHOTO;
                            }
                          }}
                          className="w-14 h-14 rounded-xl object-cover object-[50%_20%] shrink-0 border border-slate-800"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-bold text-white truncate">{ev.title}</h3>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusBadge.cls}`}
                            >
                              {statusBadge.label}
                            </span>
                          </div>
                          <p className="text-[10px] text-cyan-300/90 font-semibold truncate">
                            Aportado por {contributorName}
                            {contributedDate ? ` · ${contributedDate}` : ''}
                          </p>
                          {ev.directLineupDescription && (
                            <p className="text-xs text-amber-200 flex items-center gap-1 truncate">
                              <Music2 className="w-3 h-3 text-amber-400 shrink-0" />
                              <span className="truncate">{ev.directLineupDescription}</span>
                            </p>
                          )}
                          <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {ev.venueName} · {ev.venueNeighborhood}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-400 flex items-center gap-1">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>
                              {formatDateBA(ev.date)} · {ev.startTime}–{ev.endTime} hs
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(() => {
                        const ml = resolveEventMusicLinks(ev);
                        const ticketLink = resolveEventTicketLink(ev);
                        const entryInfo = resolveEventEntryType(ev);
                        return (
                          <>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                                entryInfo.type === 'gratis'
                                  ? 'bg-emerald-950/50 border-emerald-500/35 text-emerald-200'
                                  : entryInfo.type === 'con_entrada'
                                  ? 'bg-amber-950/40 border-amber-500/35 text-amber-200'
                                  : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}
                            >
                              <Ticket className="w-3 h-3 shrink-0" />
                              <span>{entryInfo.label}</span>
                            </span>
                            {ticketLink && (
                              <a
                                href={ticketLink.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-950/50 border border-amber-500/40 text-amber-200 text-[11px] font-semibold hover:bg-amber-900/50"
                              >
                                <Ticket className="w-3 h-3 text-amber-300" />
                                <span>{ticketLink.isDirect ? 'Entradas' : ticketLink.label}</span>
                                <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                              </a>
                            )}
                            {ml.youtubeUrl && (
                              <a
                                href={ml.youtubeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/50 border border-rose-500/35 text-rose-200 text-[11px] font-semibold hover:bg-rose-900/50"
                              >
                                <Play className="w-3 h-3 fill-rose-400 text-rose-400" />
                                <span>YouTube</span>
                                <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                              </a>
                            )}
                            {ml.spotifyUrl && (
                              <a
                                href={ml.spotifyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/50 border border-emerald-500/35 text-emerald-200 text-[11px] font-semibold hover:bg-emerald-900/50"
                              >
                                <Disc3 className="w-3 h-3 text-emerald-400" />
                                <span>Spotify</span>
                                <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                              </a>
                            )}
                          </>
                        );
                      })()}
                      {(isPublished || isAdminUser) && (() => {
                        const alreadyOnIg = isEventPublishedToInstagram(ev, publishedIgIds);
                        return (
                          <button
                            type="button"
                            onClick={() => setInstagramEvent(ev)}
                            data-testid={`community-instagram-btn-${ev.id}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                              alreadyOnIg
                                ? 'bg-slate-900 border-amber-500/40 text-amber-200 hover:bg-slate-800'
                                : 'bg-pink-950/50 border-pink-500/35 text-pink-200 hover:bg-pink-900/50'
                            }`}
                          >
                            <Instagram className={`w-3 h-3 ${alreadyOnIg ? 'text-amber-300' : 'text-pink-300'}`} />
                            <span>{alreadyOnIg ? 'IG enviado' : '@degiraoficial'}</span>
                          </button>
                        );
                      })()}
                    </div>

                    {canEditThis && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => loadEventIntoForm(ev)}
                        className="min-h-[34px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Editar</span>
                      </button>

                      {isPublished ? (
                        <button
                          type="button"
                          onClick={() => {
                            const res = setAdminPromoEventStatus(ev.id, 'propuesta');
                            setFeedback({
                              tone: res.ok ? 'ok' : 'error',
                              text: res.message || '',
                            });
                          }}
                          className="min-h-[34px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <PauseCircle className="w-3 h-3" />
                          <span>Pausar</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const res = setAdminPromoEventStatus(ev.id, 'publicada');
                            setFeedback({
                              tone: res.ok ? 'ok' : 'error',
                              text: res.message || '',
                            });
                          }}
                          className="min-h-[34px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{isCancelled ? 'Volver a publicar' : 'Publicar'}</span>
                        </button>
                      )}

                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = setAdminPromoEventStatus(ev.id, 'cancelada');
                            setFeedback({
                              tone: res.ok ? 'ok' : 'error',
                              text: res.message || '',
                            });
                          }}
                          className="min-h-[34px] px-3 rounded-xl bg-rose-950/40 hover:bg-rose-950/70 border border-rose-500/35 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Ban className="w-3 h-3" />
                          <span>Cancelar</span>
                        </button>
                      )}

                      {confirmDeleteId === ev.id ? (
                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await deleteAdminPromoEvent(ev.id);
                              setConfirmDeleteId(null);
                              setFeedback({
                                tone: res.ok ? 'ok' : 'error',
                                text: res.message || '',
                              });
                            }}
                            className="min-h-[34px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                          >
                            Confirmar eliminar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[34px] px-2.5 rounded-xl bg-slate-800 text-slate-300 text-[11px] font-semibold"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ev.id)}
                          className="ml-auto min-h-[34px] px-2.5 rounded-xl bg-slate-900 hover:bg-rose-950/50 border border-slate-800 text-slate-400 hover:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1"
                          title="Eliminar publicación"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      <InstagramPublishModal
        event={
          instagramEvent
            ? eventProposals.find((ev) => ev.id === instagramEvent.id) || instagramEvent
            : null
        }
        onClose={() => {
          setInstagramEvent(null);
          setPublishedIgIds(readPublishedInstagramIds());
        }}
      />

      <MonthlyReelModal
        isOpen={showMonthlyReelModal}
        events={publishedPromoEvents}
        status={igStatus}
        isAdminUser={isAdminUser}
        getAuthIdToken={getAuthIdToken}
        onClose={() => setShowMonthlyReelModal(false)}
      />

      <WeeklyCarouselModal
        isOpen={showWeeklyCarouselModal}
        events={publishedPromoEvents}
        status={igStatus}
        isAdminUser={isAdminUser}
        isVerifiedCloudAdmin={Boolean(
          firebaseUser && firebaseUser.emailVerified === true && isAdminEmail(firebaseUser.email)
        )}
        getAuthIdToken={getAuthIdToken}
        onClose={() => setShowWeeklyCarouselModal(false)}
      />
    </div>
  );
};
