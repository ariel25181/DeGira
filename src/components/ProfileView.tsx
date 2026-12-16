import React, { useState, useEffect } from 'react';
import {
  Star,
  MapPin,
  Music,
  Wine,
  ShieldCheck,
  CheckCircle,
  Speaker,
  UtensilsCrossed,
  DollarSign,
  RotateCcw,
  Users,
  Instagram,
  Disc3,
  Calendar,
  Camera,
  Ticket,
  CreditCard,
  QrCode,
  Check,
  Clock,
  Trash2,
  ExternalLink,
  ChevronRight,
  ArrowRight,
  UserCheck,
  LogOut,
  Upload,
  AlertCircle,
  Copy,
  Download,
  Headphones,
  Sliders,
  Gift,
  Bell,
  Lock,
  X,
  FileText,
  Building2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatARS, formatCachet, formatDateBA } from '../utils/bookingLogic.ts';
import { getPendingReviewsForRole } from '../utils/reviewEligibility.ts';
import { getEffectiveEventStatus, getEventLastActionInfo } from '../utils/slotBidding.ts';
import {
  EVENT_DISPLAY_STATE_LABELS,
  EVENT_DISPLAY_STATE_ORDER,
  buildBarProfileEventsCascade,
  buildMusicianInteractionsCascade,
  buildSpectatorReservationsCascade,
  computeEventBorderaux,
  getEventAgreedCachetTotal,
  getPendingReviewMapForActor,
  getSpectatorCarteleraEvents,
  groupBarBidsByEventAndStatus,
  groupEventsByDisplayState,
  groupMusicianInteractionsByVenueEventAndStatus,
  groupSpectatorReservationsByEventAndStatus,
  isLegacyCallArchived,
  type BarBidsFilterState,
  type EventDisplayState,
  type LegacyAppWithCallMeta,
  type MusicianBidFilterState,
  type SpectatorResFilterState,
} from '../utils/eventHierarchy.ts';
import {
  computeExtendedBorderaux,
  formatEconomicTermsSummary,
  formatEventOrBidRemuneration,
} from '../utils/musicianOpportunities.ts';
import {
  buildDefaultEventDemoLinks,
  classifyDemoLinkPlatform,
} from '../utils/eventDemoLinks.ts';
import { CascadingDropdownBar } from './common/CascadingDropdownBar.tsx';
import { MercadoPagoPaymentPanel } from './common/MercadoPagoPaymentPanel.tsx';
import { AirbnbVenueOnboardingFields } from './common/AirbnbVenueOnboardingFields.tsx';
import { MusicianTrustPayoutFields } from './common/MusicianTrustPayoutFields.tsx';
import { canPayReservationWithMercadoPago } from '../utils/mercadoPago.ts';
import { DEFAULT_CANCELLATION_POLICY } from '../config/platformConfig.ts';
import {
  AIRBNB_POLICY_DETAILS,
  calculateAirbnbTicketRefund,
  computeCuentaYOrdenSettlement,
  createLightweightMusicianRegistration,
  createLightweightVenueRegistration,
  getEventStartDateTimeMs,
  getMusicianProfileLockState,
  getVenueProfileLockState,
  validateBarManualInvoice,
  validateMusicianTrustProfile,
  validateVenueAirbnbOnboarding,
  type AirbnbCancellationTier,
  type BarInvoiceType,
  type MusicianTrustProfile,
  type VenueFiscalProfile,
} from '../domain/cuentaYOrdenRules.ts';
import {
  DEFAULT_BAR_PHOTO,
  DEFAULT_MUSICIAN_PHOTO,
  resolveEventPhotoUrl,
} from '../utils/eventPhoto.ts';
import { TEST_ACCOUNTS } from '../data/testAccounts.ts';
import { MusicGenre, NeighborhoodBA, PublicEventReservation, MusicianInputChannel, MusicianMusicLinks, EventProposal } from '../types/index.ts';
import { UploadReceiptModal } from './modals/UploadReceiptModal.tsx';
import { BarDoorCheckInModal } from './modals/BarDoorCheckInModal.tsx';

interface ProfileViewProps {
  viewingTarget?: { type: 'musician' | 'venue'; id: string } | null;
  onClearTarget?: () => void;
  onOpenReviewModal?: (params: any) => void;
  onOpenReview360?: (event: EventProposal) => void;
  onSelectTab?: (tab: string) => void;
  onSignOut?: () => void;
  onOpenPostShowConfirmation?: (eventId?: string) => void;
  requestedSpectatorTab?: {
    tab: 'reservas' | 'pendientes_calificar' | 'preferencias';
    nonce: number;
  } | null;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  viewingTarget,
  onClearTarget,
  onOpenReviewModal,
  onOpenReview360,
  onSelectTab,
  onSignOut,
  onOpenPostShowConfirmation,
  requestedSpectatorTab,
}) => {
  const {
    role,
    setRole,
    venues,
    ownedVenues,
    musicians,
    publicUsers,
    activePublicUserId,
    setActivePublicUserId,
    currentPublicUser,
    currentMusician,
    currentVenue,
    activeMusicianId,
    activeVenueId,
    userDisplayName,
    setUserDisplayName,
    reservations,
    publicEventReservations,
    eventProposals,
    openCalls,
    slotBids,
    liveShows,
    confirmReservationPayment,
    confirmMercadoPagoReservationPayment,
    getAuthIdToken,
    rejectReservationPayment,
    liquidateMusicianCachet,
    cancelPublicEventReservation,
    updatePublicUserProfile,
    spectatorBenefits,
    updateMusicianMusicLinks,
    venueFiscalProfiles,
    musicianTrustProfiles,
    saveVenueFiscalProfile,
    saveMusicianTrustProfile,
    registerBarManualInvoice,
    reviews360,
    setActiveMusicianId,
    setActiveVenueId,
    resetAllData,
  } = useApp();

  // Spectator tabs (strictly isolated: Reservas, Por Calificar, Mis Datos)
  const [spectatorTab, setSpectatorTab] = useState<'reservas' | 'pendientes_calificar' | 'preferencias'>('reservas');
  const [spectatorEventStateFilter, setSpectatorEventStateFilter] = useState<'todos' | EventDisplayState>('todos');
  const [spectatorEventKeyFilter, setSpectatorEventKeyFilter] = useState<string>('todos');
  const [spectatorResFilter, setSpectatorResFilter] = useState<SpectatorResFilterState>('todas');
  const [visibleQrResId, setVisibleQrResId] = useState<string | null>(null);
  const [customNameInput, setCustomNameInput] = useState<string>(userDisplayName);
  const [customEmailInput, setCustomEmailInput] = useState<string>(currentPublicUser?.email || 'publico1@degira.com.ar');
  const [customPhoneInput, setCustomPhoneInput] = useState<string>(currentPublicUser?.phone || '+54 11 5566-7788');
  const [userDataSavedFeedback, setUserDataSavedFeedback] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [confirmCancelResId, setConfirmCancelResId] = useState<string | null>(null);

  // Upload receipt & Mercado Pago checkout modal state
  const [selectedResForUpload, setSelectedResForUpload] = useState<PublicEventReservation | null>(null);
  const [selectedResForMercadoPago, setSelectedResForMercadoPago] = useState<PublicEventReservation | null>(null);
  const [showDoorCheckInModal, setShowDoorCheckInModal] = useState(false);

  // Reject receipt prompt
  const [rejectingResId, setRejectingResId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');

  // Musician / Venue tabs
  const [activeTab, setActiveTab] = useState<
    | 'reviews'
    | 'backline'
    | 'musica_publica'
    | 'eventos_estados'
    | 'eventos_interacciones'
    | 'comprobantes'
    | 'borderaux'
    | 'cuenta_orden'
    | 'links_musica'
    | 'datos_confianza'
  >('reviews');
  const [barProfileEventFilter, setBarProfileEventFilter] = useState<'todos' | EventDisplayState>('todos');
  const [barProfileEventIdFilter, setBarProfileEventIdFilter] = useState<string>('todos');
  const [barProfileBidStatusFilter, setBarProfileBidStatusFilter] = useState<BarBidsFilterState>('todas');
  const [musicianProfileVenueFilter, setMusicianProfileVenueFilter] = useState<string>('todos');
  const [musicianProfileEventStateFilter, setMusicianProfileEventStateFilter] = useState<'todos' | EventDisplayState>('todos');
  const [musicianProfileEventIdFilter, setMusicianProfileEventIdFilter] = useState<string>('todos');
  const [musicianProfileStatusFilter, setMusicianProfileStatusFilter] = useState<MusicianBidFilterState>('todas');
  const [paymentConfirmBanner, setPaymentConfirmBanner] = useState<string | null>(null);

  // Manual Bar invoice form state in Borderaux
  const [openInvoiceEventId, setOpenInvoiceEventId] = useState<string | null>(null);
  const [invoiceType, setInvoiceType] = useState<BarInvoiceType>('B');
  const [invoicePuntoVenta, setInvoicePuntoVenta] = useState<string>('0001');
  const [invoiceNumber, setInvoiceNumber] = useState<string>('');
  const [invoiceIssuedDate, setInvoiceIssuedDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [invoiceAmountText, setInvoiceAmountText] = useState<string>('');
  const [invoiceNotes, setInvoiceNotes] = useState<string>('');
  const [invoiceFeedback, setInvoiceFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Editable Airbnb Venue Fiscal Profile & Musician Trust Profile
  const [venueFiscalDraft, setVenueFiscalDraft] = useState<Partial<VenueFiscalProfile>>({});
  const [venueFiscalFeedback, setVenueFiscalFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [musicianTrustDraft, setMusicianTrustDraft] = useState<Partial<MusicianTrustProfile>>({});
  const [musicianTrustFeedback, setMusicianTrustFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Selected genres & hoods for spectator
  const [selectedGenres, setSelectedGenres] = useState<MusicGenre[]>(
    currentPublicUser?.favoriteGenres || ['Jazz', 'Blues & Soul']
  );
  const [selectedHoods, setSelectedHoods] = useState<NeighborhoodBA[]>(
    currentPublicUser?.preferredNeighborhoods || ['Palermo Soho', 'Palermo Hollywood']
  );
  const [prefsSaved, setPrefsSaved] = useState<boolean>(false);

  // Musician music links & input list state
  const [musicianLinks, setMusicianLinks] = useState<MusicianMusicLinks>(
    currentMusician?.musicLinks || { spotifyUrl: '', youtubeUrl: '', bandcampUrl: '' }
  );
  const [musicianInputList, setMusicianInputList] = useState<MusicianInputChannel[]>(
    currentMusician?.defaultInputList || []
  );
  const [musicianSavedSuccess, setMusicianSavedSuccess] = useState(false);

  useEffect(() => {
    if (currentMusician) {
      setMusicianLinks(currentMusician.musicLinks || { spotifyUrl: '', youtubeUrl: '', bandcampUrl: '' });
      setMusicianInputList(currentMusician.defaultInputList || []);
      const existingTrust = musicianTrustProfiles[currentMusician.id];
      const fallbackMusPhoto = resolveEventPhotoUrl(
        existingTrust?.photoUrl || currentMusician.photos?.[0] || currentMusician.avatarUrl,
        DEFAULT_MUSICIAN_PHOTO
      );
      setMusicianTrustDraft(
        existingTrust
          ? {
              ...existingTrust,
              photoUrl: fallbackMusPhoto,
            }
          : {
              musicianId: currentMusician.id,
              ownerUserId: currentMusician.id,
              responsibleFullName: currentMusician.stageName,
              photoUrl: fallbackMusPhoto,
              streamingOrSocialUrl: currentMusician.musicLinks?.spotifyUrl || currentMusician.instagramHandle || '',
              technicalRiderSummary: currentMusician.technicalRider || '',
              payoutAccountType: 'mercadopago',
            }
      );
    }
  }, [currentMusician, musicianTrustProfiles]);

  useEffect(() => {
    setMusicianTrustFeedback(null);
  }, [currentMusician?.id]);

  useEffect(() => {
    if (currentVenue) {
      const existingFiscal = venueFiscalProfiles[currentVenue.id];
      const fallbackVenuePhoto = resolveEventPhotoUrl(
        existingFiscal?.photoUrl || currentVenue.coverPhoto || currentVenue.photos?.[0],
        DEFAULT_BAR_PHOTO
      );
      setVenueFiscalDraft(
        existingFiscal
          ? {
              ...existingFiscal,
              photoUrl: fallbackVenuePhoto,
              houseRules: existingFiscal.houseRules ?? currentVenue.hospitality ?? '',
            }
          : {
              venueId: currentVenue.id,
              ownerUserId: currentVenue.ownerBarId || currentVenue.id,
              photoUrl: fallbackVenuePhoto,
              defaultCancellationPolicy: currentVenue.cancellationPolicy || DEFAULT_CANCELLATION_POLICY,
              payoutAccountType: 'mercadopago',
              payoutCbuOrAlias: currentVenue.venueCbuAlias || '',
              address: currentVenue.address,
              neighborhood: currentVenue.neighborhood,
              capacity: currentVenue.capacity,
              photoCount: Math.max(1, currentVenue.photos?.length || 1),
              houseRules: currentVenue.hospitality || '',
            }
      );
    }
  }, [currentVenue, venueFiscalProfiles]);

  useEffect(() => {
    setVenueFiscalFeedback(null);
  }, [currentVenue?.id]);

  // Guard activeTab when switching between bar/musico or viewing another profile
  useEffect(() => {
    const viewingAsVenue = viewingTarget ? viewingTarget.type === 'venue' : role === 'bar';
    if (viewingTarget) {
      const isPublicViewingMusician = role === 'espectador' && viewingTarget.type === 'musician';
      if (isPublicViewingMusician) {
        if (activeTab !== 'reviews' && activeTab !== 'musica_publica') {
          setActiveTab('reviews');
        }
        return;
      }
      if (activeTab !== 'reviews' && activeTab !== 'backline') {
        setActiveTab('reviews');
      }
      return;
    }
    if (
      viewingAsVenue &&
      (activeTab === 'links_musica' ||
        activeTab === 'datos_confianza' ||
        activeTab === 'eventos_interacciones' ||
        activeTab === 'musica_publica')
    ) {
      setActiveTab('reviews');
    } else if (
      !viewingAsVenue &&
      (activeTab === 'comprobantes' ||
        activeTab === 'borderaux' ||
        activeTab === 'cuenta_orden' ||
        activeTab === 'eventos_estados' ||
        activeTab === 'musica_publica')
    ) {
      setActiveTab('reviews');
    }
  }, [role, viewingTarget, activeTab]);

  useEffect(() => {
    setBarProfileEventFilter('todos');
    setBarProfileEventIdFilter('todos');
    setBarProfileBidStatusFilter('todas');
    setMusicianProfileVenueFilter('todos');
    setMusicianProfileEventStateFilter('todos');
    setMusicianProfileEventIdFilter('todos');
    setMusicianProfileStatusFilter('todas');
    setSpectatorEventStateFilter('todos');
    setSpectatorEventKeyFilter('todos');
    setSpectatorResFilter('todas');
  }, [role, activeVenueId, activeMusicianId, activePublicUserId]);

  useEffect(() => {
    if (requestedSpectatorTab) {
      setSpectatorTab(requestedSpectatorTab.tab);
      setSpectatorEventStateFilter('todos');
      setSpectatorEventKeyFilter('todos');
      setSpectatorResFilter('todas');
    }
  }, [requestedSpectatorTab]);

  // Current time state for 8-min countdown ticker
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    }
  };

  const downloadOfflineTicket = (res: PublicEventReservation) => {
    const canvas = document.createElement('canvas');
    canvas.width = 650;
    canvas.height = 850;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 650, 850);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 650, 850);

    // Border & card
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, 610, 810);

    // Header banner
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(20, 20, 610, 110);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('DeGira • Pase Oficial de Acceso', 50, 75);
    ctx.font = '15px sans-serif';
    ctx.fillText('Circuito de Música en Vivo & Bares de Buenos Aires', 50, 105);

    // Body content
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(res.eventTitle, 50, 180);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText('Lugar / Bar:', 50, 225);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${res.venueName} — ${res.venueAddress}`, 50, 255);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText('Fecha y Horario:', 50, 300);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`${res.eventDate} • ${res.eventStartTime} a ${res.eventEndTime} hs`, 50, 325);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText('Titular de la Entrada:', 50, 370);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`${res.userName} (${res.partySize} ${res.partySize === 1 ? 'persona' : 'personas'})`, 50, 395);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText('Código Oficial de Reserva:', 50, 440);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(res.eventCode, 50, 470);

    // QR Code Image
    const qrImg = new Image();
    qrImg.crossOrigin = 'anonymous';
    qrImg.onload = () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(205, 505, 240, 240);
      ctx.drawImage(qrImg, 220, 520, 210, 210);

      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓ PASE AUTORIZADO - VÁLIDO PARA INGRESO DIRECTO', 325, 785);
      ctx.textAlign = 'left';

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `degira-pase-${res.eventCode}.png`;
      a.click();
    };
    qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=210x210&data=${encodeURIComponent(
      res.qrTicketCode || `DeGira:Reserva:${res.eventCode}:${res.partySize}p`
    )}`;
  };

  // 1. PUBLIC GENERAL (ESPECTADOR) PROFILE VIEW
  if (!viewingTarget && role === 'espectador') {
    const allGenres: MusicGenre[] = [
      'Jazz',
      'Rock',
      'Acústico',
      'Tango & Fusión',
      'Indie',
      'Bossa & MPB',
      'Blues & Soul',
      'Funk & Groove',
    ];

    const allHoods: NeighborhoodBA[] = [
      'Palermo Soho',
      'Palermo Hollywood',
      'San Telmo',
      'Colegiales',
      'Villa Crespo',
      'Almagro',
      'Belgrano',
    ];

    const toggleGenre = (genre: MusicGenre) => {
      setSelectedGenres((prev) =>
        prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
      );
      setPrefsSaved(false);
    };

    const toggleHood = (hood: NeighborhoodBA) => {
      setSelectedHoods((prev) =>
        prev.includes(hood) ? prev.filter((h) => h !== hood) : [...prev, hood]
      );
      setPrefsSaved(false);
    };

    const handleSavePreferences = () => {
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2500);
    };

    const handleUpdateName = (e: React.FormEvent) => {
      e.preventDefault();
      if (customNameInput.trim()) {
        updatePublicUserProfile({ name: customNameInput.trim() });
        setPrefsSaved(true);
        setTimeout(() => setPrefsSaved(false), 2500);
      }
    };

    return (
      <div className="space-y-5 pb-24 animate-in fade-in duration-200">
        {/* Spectator User Profile Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={currentPublicUser?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'}
                alt={userDisplayName}
                className="w-14 h-14 rounded-full object-cover border border-slate-700 shadow-sm shrink-0"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-extrabold text-white truncate font-display">
                    {userDisplayName}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                    Público General
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {currentPublicUser?.email || 'publico1@degira.com.ar'}
                </p>
                <div className="flex items-center gap-2 mt-1 text-[11px]">
                  <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Cuenta Verificada (24hs)
                  </span>
                </div>
              </div>
            </div>

            {onSignOut && (
              <button
                onClick={onSignOut}
                title="Cerrar sesión"
                className="min-h-[40px] px-3.5 py-1.5 rounded-full bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-rose-400 text-xs font-bold flex items-center gap-1.5 transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cerrar sesión</span>
              </button>
            )}
          </div>

          {/* Sub Navigation Tabs */}
          <div className="grid grid-cols-3 p-1 bg-slate-950 rounded-2xl border border-slate-800 text-xs font-bold gap-1">
            <button
              onClick={() => setSpectatorTab('reservas')}
              className={`min-h-[40px] py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                spectatorTab === 'reservas'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Ticket className={`w-3.5 h-3.5 shrink-0 ${spectatorTab === 'reservas' ? 'text-slate-950' : 'text-amber-400'}`} />
              <span className="truncate">Mis Reservas ({publicEventReservations.length + reservations.length})</span>
            </button>

            <button
              onClick={() => setSpectatorTab('pendientes_calificar')}
              className={`min-h-[40px] py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                spectatorTab === 'pendientes_calificar'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Star className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Por Calificar</span>
            </button>

            <button
              onClick={() => setSpectatorTab('preferencias')}
              className={`min-h-[40px] py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                spectatorTab === 'preferencias'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Music className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Mis Datos</span>
            </button>
          </div>
        </div>

        {/* TAB 1: EVENTOS RESERVADOS (AGRUPADOS POR EVENTO -> ESTADO DE RESERVA + A CALIFICAR) */}
        {spectatorTab === 'reservas' && (() => {
          const spectatorPendingMap = getPendingReviewMapForActor({
            role: 'espectador',
            activePublicUserId,
            eventProposals,
            liveShows,
            publicEventReservations,
            reviews360,
            spectatorReservations: reservations,
            nowMs: currentTime,
          });
          const allReservationEventGroups = groupSpectatorReservationsByEventAndStatus({
            publicEventReservations,
            legacyReservations: reservations,
            eventProposals,
            pendingReviewByEventId: spectatorPendingMap.byEventId,
            nowMs: currentTime,
          });

          const totalReservationsCount = publicEventReservations.length + reservations.length;
          const spectatorCascade = buildSpectatorReservationsCascade({
            allEventGroups: allReservationEventGroups,
            selectedEventState: spectatorEventStateFilter,
            selectedEventKey: spectatorEventKeyFilter,
            selectedResStatus: spectatorResFilter,
          });
          const filteredReservationEventGroups = spectatorCascade.filteredEventGroups;

          return (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Ticket className="w-4 h-4 text-amber-400" />
                  <span>Historial de Reservas por Evento y Estado</span>
                </h3>
                {onSelectTab && (
                  <button
                    onClick={() => onSelectTab('cartelera')}
                    className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1"
                  >
                    <span>Explorar más shows</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              {totalReservationsCount === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-3xl">
                    🎫
                  </div>
                  <h4 className="text-base font-bold text-white">
                    Todavía no tenés eventos reservados
                  </h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Entrá a la Cartelera de Buenos Aires para reservar tu lugar. Al reservar tenés 8 minutos para realizar el pago al código del bar y subir el comprobante.
                  </p>
                  {onSelectTab && (
                    <button
                      onClick={() => onSelectTab('cartelera')}
                      className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-2 shadow-lg transition-all"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>Ver Cartelera de Eventos</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Spectator Cascading Dropdown Filter (Estado del Evento -> Evento -> Estado de Reserva) */}
                  <CascadingDropdownBar
                    title="Filtrar mis reservas (Estado del Evento → Evento → Estado)"
                    hasActiveFilters={
                      spectatorCascade.effectiveEventState !== 'todos' ||
                      spectatorCascade.effectiveEventKey !== 'todos' ||
                      spectatorResFilter !== 'todas'
                    }
                    onReset={() => {
                      setSpectatorEventStateFilter('todos');
                      setSpectatorEventKeyFilter('todos');
                      setSpectatorResFilter('todas');
                    }}
                    fields={[
                      {
                        id: 'spectator-res-event-state-select',
                        testId: 'spectator-res-event-state-select',
                        label: '1. Estado del Evento',
                        value: spectatorCascade.effectiveEventState,
                        onChange: (val) => {
                          setSpectatorEventStateFilter(val as 'todos' | EventDisplayState);
                          setSpectatorEventKeyFilter('todos');
                        },
                        options: spectatorCascade.eventStateOptions,
                      },
                      {
                        id: 'spectator-res-event-select',
                        testId: 'spectator-res-event-select',
                        label: '2. Evento',
                        value: spectatorCascade.effectiveEventKey,
                        onChange: (val) => setSpectatorEventKeyFilter(val),
                        options: spectatorCascade.eventOptions,
                      },
                      {
                        id: 'spectator-res-status-select',
                        testId: 'spectator-res-status-select',
                        label: '3. Estado de Reserva',
                        value: spectatorResFilter,
                        onChange: (val) => setSpectatorResFilter(val as SpectatorResFilterState),
                        options: spectatorCascade.resStatusOptions,
                      },
                    ]}
                  />

                  {filteredReservationEventGroups.length === 0 ? (
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
                      No tenés reservas en este estado. Probá con otro filtro.
                    </div>
                  ) : (
                    filteredReservationEventGroups.map((evGroup) => (
                      <section
                        key={evGroup.eventKey}
                        data-testid={`spectator-res-event-group-${evGroup.eventKey}`}
                        className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-5 space-y-4 shadow-lg"
                      >
                        {/* Parent Event Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-base font-extrabold text-white font-display">
                                {evGroup.eventTitle}
                              </h4>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                                  evGroup.eventDisplayState === 'a_calificar'
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                    : evGroup.eventDisplayState === 'publicada'
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                    : evGroup.eventDisplayState === 'cancelada'
                                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                    : 'bg-slate-800 text-slate-300 border-slate-700'
                                }`}
                              >
                                {EVENT_DISPLAY_STATE_LABELS[evGroup.eventDisplayState]}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {evGroup.venueName} ({evGroup.venueNeighborhood}) • {formatDateBA(evGroup.eventDate)}
                              {evGroup.eventStartTime
                                ? ` • ${evGroup.eventStartTime}${evGroup.eventEndTime ? ` a ${evGroup.eventEndTime}` : ''}${
                                    (evGroup.eventEndTime || evGroup.eventStartTime).toLowerCase().includes('hs') ? '' : ' hs'
                                  }`
                                : ''}
                            </p>
                          </div>

                          {evGroup.pendingReviewItem && (
                            <div className="flex items-center gap-2 self-start sm:self-auto">
                              {evGroup.pendingReviewItem.availability.isAvailable ? (
                                <button
                                  type="button"
                                  data-testid={`spectator-rate-event-${evGroup.eventId}`}
                                  onClick={() => {
                                    if (evGroup.event && onOpenReview360) {
                                      onOpenReview360(evGroup.event);
                                    } else if (evGroup.pendingReviewItem?.reviewModalParams && onOpenReviewModal) {
                                      onOpenReviewModal(evGroup.pendingReviewItem.reviewModalParams);
                                    } else {
                                      setSpectatorTab('pendientes_calificar');
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1"
                                >
                                  <Star className="w-3.5 h-3.5 fill-slate-950" />
                                  <span>Calificar ahora</span>
                                </button>
                              ) : (
                                <span className="px-2.5 py-1 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold inline-flex items-center gap-1">
                                  <Lock className="w-3 h-3" />
                                  <span>Habilita 2hs post-show ({evGroup.pendingReviewItem.availability.unlockTimeText})</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Status Subgroups inside this Event */}
                        <div className="space-y-3">
                          {evGroup.statusGroups.map((sg) => (
                            <div
                              key={sg.bucket}
                              data-testid={`spectator-res-status-${evGroup.eventKey}-${sg.bucket}`}
                              className="space-y-2.5"
                            >
                              <div className="flex items-center justify-between text-[11px] font-bold text-amber-400 px-1">
                                <span>{sg.label}</span>
                                <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300 text-[10px]">
                                  {sg.publicReservations.length + sg.legacyReservations.length}
                                </span>
                              </div>

                              {/* Public Event Reservations in this Status */}
                                {sg.publicReservations.map((res) => {
                                const msRemaining = Math.max(0, res.expiresAt - currentTime);
                                const min = Math.floor(msRemaining / 60000);
                                const sec = Math.floor((msRemaining % 60000) / 1000);
                                const isExpired =
                                  res.status === 'expirada' ||
                                  (res.status === 'pendiente_pago' && msRemaining === 0);
                                const parentEvent = eventProposals.find((e) => e.id === res.eventId);
                                const resPolicy: AirbnbCancellationTier =
                                  parentEvent?.cancellationPolicy ||
                                  venueFiscalProfiles[res.venueId]?.defaultCancellationPolicy ||
                                  DEFAULT_CANCELLATION_POLICY;
                                const eventStartMs = getEventStartDateTimeMs(res.eventDate, res.eventStartTime);
                                const eventStartIso = Number.isFinite(eventStartMs)
                                  ? new Date(eventStartMs).toISOString()
                                  : res.createdAt;
                                const refundPreview =
                                  res.totalARS > 0
                                    ? calculateAirbnbTicketRefund({
                                        policy: resPolicy,
                                        ticketTotalARS: res.totalARS,
                                        eventStartIso,
                                        cancelledAtIso: new Date(currentTime).toISOString(),
                                        purchasedAtIso: res.mpPaidAt || res.createdAt,
                                        cancelledBy: 'buyer',
                                      })
                                    : null;

                                return (
                                  <div
                                    key={res.id}
                                    className={`bg-slate-950/70 border rounded-2xl p-4 space-y-3 ${
                                      res.status === 'confirmada'
                                        ? 'border-emerald-500/30'
                                        : res.status === 'comprobante_subido'
                                        ? 'border-cyan-500/30'
                                        : isExpired || res.status === 'cancelada'
                                        ? 'border-slate-800 opacity-75'
                                        : 'border-amber-500/30'
                                    }`}
                                  >
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                                      <div>
                                        <span className="text-xs font-bold text-amber-400 uppercase tracking-wide">
                                          {res.eventTitle}
                                        </span>
                                        <h5 className="text-sm font-extrabold text-white mt-0.5">
                                          {res.venueName}
                                        </h5>
                                      </div>

                                      <div>
                                        {res.status === 'confirmada' && (
                                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                                            <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
                                            <span>
                                              {res.paymentMethod === 'mercadopago'
                                                ? 'Pagado con Mercado Pago'
                                                : 'Pago Confirmado por el Bar'}
                                            </span>
                                          </div>
                                        )}

                                        {res.status === 'comprobante_subido' && (
                                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-bold">
                                            <Clock className="w-3.5 h-3.5 text-cyan-400" />
                                            <span>Comprobante en Revisión por el Bar</span>
                                          </div>
                                        )}

                                        {res.status === 'pendiente_pago' && !isExpired && (
                                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                                            <span>
                                              Quedan {min}:{sec < 10 ? `0${sec}` : sec} para pagar
                                            </span>
                                          </div>
                                        )}

                                        {isExpired && (
                                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold">
                                            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                                            <span>Reserva Expirada (Cupo liberado)</span>
                                          </div>
                                        )}

                                        {res.status === 'cancelada' && !isExpired && (
                                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold">
                                            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                                            <span>
                                              {sg.bucket === 'rechazada' ? 'Comprobante Rechazado' : 'Reserva Cancelada'}
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {res.rejectionReason && (
                                      <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-[11px] text-rose-300">
                                        Motivo: {res.rejectionReason}
                                      </div>
                                    )}

                                    <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                                      <div className="space-y-0.5">
                                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                                          Código que le da el bar para pagar:
                                        </span>
                                        <span className="font-mono text-base font-black text-amber-400 tracking-wider">
                                          {res.eventCode}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyCode(res.eventCode)}
                                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-[11px] flex items-center gap-1 transition-colors"
                                      >
                                        <Copy className="w-3 h-3" />
                                        <span>{copiedCode === res.eventCode ? 'Copiado' : 'Copiar'}</span>
                                      </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
                                      <div className="flex items-center gap-2">
                                        <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                                        <span>
                                          <strong className="text-white">{res.venueName}</strong> — {res.venueAddress} ({res.venueNeighborhood})
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
                                        <span>
                                          {formatDateBA(res.eventDate)} • {res.eventStartTime} a {res.eventEndTime} hs
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Users className="w-4 h-4 text-amber-400 shrink-0" />
                                        <span>Lugares: {res.partySize} personas</span>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <DollarSign className="w-4 h-4 text-amber-400 shrink-0" />
                                        <span>
                                          Monto Total:{' '}
                                          <strong className="text-white">{res.totalARS === 0 ? 'Gratis ($ 0)' : formatARS(res.totalARS)}</strong>
                                        </span>
                                      </div>
                                    </div>

                                    {res.totalARS > 0 && (
                                      <div
                                        data-testid={`res-policy-${res.id}`}
                                        className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2"
                                      >
                                        <span>
                                          <strong className="text-cyan-300">
                                            {AIRBNB_POLICY_DETAILS[resPolicy].shortLabel}
                                          </strong>
                                          {res.status === 'confirmada' && refundPreview
                                            ? ` · Si cancelás ahora: ${refundPreview.refundPercent}% (${formatARS(refundPreview.refundAmountARS)})`
                                            : ''}
                                        </span>
                                        {res.status === 'cancelada' && (
                                          <span
                                            data-testid={`res-refund-badge-${res.id}`}
                                            className={`font-bold ${
                                              res.refundStatus && res.refundStatus !== 'none'
                                                ? 'text-emerald-400'
                                                : 'text-slate-400'
                                            }`}
                                          >
                                            {res.refundStatus && res.refundStatus !== 'none'
                                              ? `Reembolso MP: ${formatARS(res.refundAmountARS || 0)}${
                                                  res.refundId ? ` (#${res.refundId})` : ''
                                                }`
                                              : 'Sin reembolso aplicable según política'}
                                          </span>
                                        )}
                                      </div>
                                    )}

                                    <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                                      <div>
                                        {res.status === 'confirmada' && (
                                          <span className="text-emerald-400 font-semibold text-[11px] flex items-center gap-1">
                                            <CheckCircle className="w-3.5 h-3.5" />
                                            <span>Entrada y QR enviados a tu correo ({res.userEmail})</span>
                                          </span>
                                        )}
                                        {res.status === 'comprobante_subido' && (
                                          <span className="text-cyan-300 text-[11px]">
                                            El bar recibió tu alerta y está revisando la acreditación.
                                          </span>
                                        )}
                                        {res.status === 'pendiente_pago' && !isExpired && (
                                          <span className="text-amber-300 text-[11px]">
                                            {res.totalARS > 0
                                              ? 'Completá el pago online con tarjeta en Mercado Pago antes de que venza el cupo.'
                                              : 'Confirmá antes de que venza tu cupo.'}
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex flex-wrap items-center justify-end gap-2 ml-auto w-full sm:w-auto">
                                        {res.status === 'pendiente_pago' && !isExpired && (
                                          <>
                                            {confirmCancelResId === res.id ? (
                                              <div className="flex flex-wrap items-center gap-1.5 bg-rose-950/40 border border-rose-500/30 rounded-xl px-2.5 py-1.5">
                                                <span className="text-[11px] text-rose-300 font-semibold">
                                                  ¿Liberar cupo?
                                                </span>
                                                <button
                                                  type="button"
                                                  data-testid={`confirm-cancel-res-${res.id}`}
                                                  onClick={() => {
                                                    cancelPublicEventReservation(res.id);
                                                    setConfirmCancelResId(null);
                                                  }}
                                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px]"
                                                >
                                                  Confirmar
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setConfirmCancelResId(null)}
                                                  className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px]"
                                                >
                                                  Volver
                                                </button>
                                              </div>
                                            ) : (
                                              <button
                                                type="button"
                                                data-testid={`cancel-res-${res.id}`}
                                                onClick={() => setConfirmCancelResId(res.id)}
                                                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-950/50 text-rose-400 border border-slate-700 hover:border-rose-500/40 text-xs font-semibold flex items-center gap-1 transition-all"
                                                title="Dejar caer la reserva de inmediato"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                <span>Cancelar Reserva</span>
                                              </button>
                                            )}
                                            {res.totalARS === 0 && (
                                              <button
                                                onClick={() => setSelectedResForUpload(res)}
                                                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md"
                                              >
                                                <Upload className="w-3.5 h-3.5" />
                                                <span>Subir Comprobante</span>
                                              </button>
                                            )}
                                            {canPayReservationWithMercadoPago(res, currentTime) && (
                                              <button
                                                type="button"
                                                data-testid={`pay-mp-res-${res.id}`}
                                                onClick={() => setSelectedResForMercadoPago(res)}
                                                className="px-3.5 py-2 rounded-xl bg-[#009EE3] hover:bg-[#0082BC] text-white font-black text-xs flex items-center gap-1.5 shadow-md transition-colors"
                                              >
                                                <CreditCard className="w-3.5 h-3.5" />
                                                <span>Pagar con Mercado Pago</span>
                                              </button>
                                            )}
                                          </>
                                        )}

                                        {res.status === 'confirmada' && (
                                          <>
                                            {confirmCancelResId === res.id ? (
                                              <div className="flex flex-wrap items-center gap-1.5 bg-rose-950/40 border border-rose-500/30 rounded-xl px-2.5 py-1.5">
                                                <span className="text-[11px] text-rose-300 font-semibold">
                                                  {refundPreview
                                                    ? `Reembolso ${refundPreview.refundPercent}% (${formatARS(refundPreview.refundAmountARS)})`
                                                    : '¿Cancelar entrada?'}
                                                </span>
                                                <button
                                                  type="button"
                                                  data-testid={`confirm-cancel-res-${res.id}`}
                                                  onClick={() => {
                                                    cancelPublicEventReservation(res.id);
                                                    setConfirmCancelResId(null);
                                                  }}
                                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px]"
                                                >
                                                  Confirmar Cancelación
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => setConfirmCancelResId(null)}
                                                  className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px]"
                                                >
                                                  Volver
                                                </button>
                                              </div>
                                            ) : (
                                              <button
                                                type="button"
                                                data-testid={`cancel-res-${res.id}`}
                                                onClick={() => setConfirmCancelResId(res.id)}
                                                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-950/50 text-rose-400 border border-slate-700 hover:border-rose-500/40 text-xs font-semibold flex items-center gap-1 transition-all"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                <span>Cancelar Entrada</span>
                                              </button>
                                            )}
                                            <button
                                              onClick={() => downloadOfflineTicket(res)}
                                              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5 transition border border-slate-700"
                                              title="Descargar imagen del pase oficial para mostrar en el bar sin señal"
                                            >
                                              <Download className="w-3.5 h-3.5 text-amber-400" />
                                              <span>Pase Offline</span>
                                            </button>
                                            <button
                                              onClick={() => setVisibleQrResId(visibleQrResId === res.id ? null : res.id)}
                                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md"
                                            >
                                              <QrCode className="w-3.5 h-3.5" />
                                              <span>{visibleQrResId === res.id ? 'Ocultar QR' : 'Ver QR de Acceso'}</span>
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>

                                    {visibleQrResId === res.id && res.status === 'confirmada' && (
                                      <div className="p-4 bg-slate-900 rounded-2xl border border-emerald-500/30 text-center space-y-3 animate-in fade-in duration-200">
                                        <div className="w-40 h-40 mx-auto bg-white p-2.5 rounded-2xl shadow-lg">
                                          <img
                                            src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                                              res.qrTicketCode || `DeGira:Reserva:${res.eventCode}:${res.partySize}p`
                                            )}`}
                                            alt="Código QR de Acceso al Bar"
                                            className="w-full h-full object-contain"
                                          />
                                        </div>
                                        <div className="space-y-1">
                                          <p className="text-xs font-black text-emerald-400">
                                            Pase de Entrada Verificado • {res.venueName}
                                          </p>
                                          <p className="text-[11px] text-slate-400">
                                            Mostrá este código QR en el ingreso para {res.partySize} personas.
                                          </p>
                                          <button
                                            onClick={() => downloadOfflineTicket(res)}
                                            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold rounded-lg border border-amber-500/30 transition"
                                          >
                                            <Download className="w-3.5 h-3.5" />
                                            <span>Guardar Pase en mi Celular (Uso Offline)</span>
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}

                              {/* Legacy Direct Mercado Pago Reservations in this Status */}
                              {sg.legacyReservations.map((res) => (
                                <div
                                  key={res.id}
                                  className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-lg"
                                >
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-amber-400 uppercase tracking-wide">
                                          {res.showTitle || res.musicianName}
                                        </span>
                                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-300">
                                          Cód: {res.reservationCode}
                                        </span>
                                      </div>
                                      <h5 className="text-base font-extrabold text-white mt-0.5">
                                        {res.musicianName}
                                      </h5>
                                    </div>

                                    <div>
                                      {res.paymentStatus === 'pagado_mp' ? (
                                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                                          <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[3]" />
                                          <span>Pagado con Mercado Pago</span>
                                        </div>
                                      ) : (
                                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold">
                                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                                          <span>Pago Pendiente</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300">
                                    <div className="flex items-center gap-2">
                                      <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                                      <span>
                                        <strong className="text-white">{res.venueName}</strong> — {res.venueAddress} ({res.venueNeighborhood})
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
                                      <span>
                                        {formatDateBA(res.showDate)} • {res.showTime}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Users className="w-4 h-4 text-amber-400 shrink-0" />
                                      <span>Mesa para {res.partySize} personas</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <DollarSign className="w-4 h-4 text-amber-400 shrink-0" />
                                      <span>Total abonado: <strong className="text-white">{formatARS(res.totalARS)}</strong></span>
                                    </div>
                                  </div>

                                  <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                                    {res.mpPaymentId && (
                                      <span className="text-[11px] text-slate-400 font-mono flex items-center gap-1">
                                        <CreditCard className="w-3 h-3 text-[#009EE3]" />
                                        <span>Comprobante MP: <strong className="text-slate-200">{res.mpPaymentId}</strong></span>
                                      </span>
                                    )}

                                    <div className="flex items-center gap-2 ml-auto">
                                      <button
                                        onClick={() => setVisibleQrResId(visibleQrResId === res.id ? null : res.id)}
                                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                                      >
                                        <QrCode className="w-3.5 h-3.5 text-amber-400" />
                                        <span>{visibleQrResId === res.id ? 'Ocultar Pase' : 'Ver Pase QR'}</span>
                                      </button>
                                    </div>
                                  </div>

                                  {visibleQrResId === res.id && (
                                    <div className="p-4 bg-slate-900 rounded-xl border border-amber-500/30 text-center space-y-2 animate-in fade-in duration-200">
                                      <div className="w-36 h-36 mx-auto bg-white p-2 rounded-xl shadow-md">
                                        <img
                                          src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(
                                            `DeGira:Reserva:${res.reservationCode}:Titular:${res.userName}:Show:${res.musicianName}:Bar:${res.venueName}`
                                          )}`}
                                          alt="Código QR de la reserva"
                                          className="w-full h-full object-contain"
                                        />
                                      </div>
                                      <p className="text-xs font-bold text-white">
                                        Pase de Acceso para la puerta de {res.venueName}
                                      </p>
                                      <p className="text-[11px] text-slate-400">
                                        Presentá este código QR o indicá el código <strong className="text-amber-300">{res.reservationCode}</strong> al llegar.
                                      </p>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      </section>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB PENDIENTES DE CALIFICAR (RESEÑAS DEL PÚBLICO ESTRICTAMENTE 2 HORAS DESPUÉS DE FINALIZADO EL EVENTO) */}
        {spectatorTab === 'pendientes_calificar' && (() => {
          const pendingSummary = getPendingReviewsForRole({
            role: 'espectador',
            activePublicUserId,
            eventProposals,
            liveShows,
            publicEventReservations,
            reviews360,
            spectatorReservations: reservations,
          });
          const pendingItems = pendingSummary.allEndedPending;

          return (
            <div className="space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-2 shadow-xl">
                <div className="flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
                  <h3 className="text-base font-bold text-white font-display">
                    Eventos y Bares Pendientes de Calificar
                  </h3>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Las calificaciones 360° solo están disponibles <strong className="text-amber-400">2 horas después de finalizado</strong> cada evento. Calificá la experiencia en el bar y la actuación de los músicos para desbloquear cupones de descuento.
                </p>
              </div>

              {pendingItems.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-2">
                  <div className="text-3xl">⭐</div>
                  <h4 className="text-sm font-bold text-white">No tenés eventos pendientes de calificación</h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Cuando finalice un evento con tu entrada confirmada y hayan pasado 2 horas desde el cierre, aparecerá aquí para calificar al bar y a los músicos.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingItems.map((item) => {
                    const isUnlocked = item.availability.isAvailable;

                    return (
                      <div
                        key={item.id}
                        className={`bg-slate-900 border rounded-2xl p-4 sm:p-5 space-y-3 shadow-md ${
                          isUnlocked ? 'border-amber-500/40' : 'border-slate-800 opacity-90'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 ${
                                isUnlocked ? 'text-emerald-400' : 'text-cyan-300'
                              }`}
                            >
                              {!isUnlocked && <Lock className="w-3 h-3" />}
                              {isUnlocked
                                ? 'Show finalizado (+2 hs) • Listo para reseña'
                                : item.availability.waitLabel}
                            </span>
                            <h4 className="text-base font-bold text-white mt-0.5">{item.title}</h4>
                            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                              <MapPin className="w-3.5 h-3.5 text-amber-400" />
                              <span>
                                {item.venueName} • {item.venueNeighborhood} ({formatDateBA(item.date)} • {item.startTime} a {item.endTime} hs)
                              </span>
                            </div>
                            {item.musicianNames.length > 0 && (
                              <div className="text-[11px] text-slate-300 mt-1">
                                Artistas: <strong className="text-white">{item.musicianNames.join(', ')}</strong>
                              </div>
                            )}
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${
                              isUnlocked
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                            }`}
                          >
                            {isUnlocked ? 'Pendiente' : 'En espera (2hs)'}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">
                            {isUnlocked
                              ? `A calificar: ${item.targetSummary}`
                              : `Habilita 2 hs tras el cierre (${item.availability.unlockTimeText})`}
                          </span>

                          {isUnlocked ? (
                            <button
                              onClick={() => {
                                if (item.eventProposal && onOpenReview360) {
                                  onOpenReview360(item.eventProposal);
                                } else if (onOpenReviewModal) {
                                  onOpenReviewModal(
                                    item.reviewModalParams || {
                                      targetType: 'venue',
                                      targetId: item.venueId,
                                      targetName: item.venueName,
                                      showDate: item.date,
                                      showVenueName: item.venueName,
                                      showIdToComplete: item.eventId,
                                      showStartTime: item.startTime,
                                      showEndTime: item.endTime,
                                    }
                                  );
                                }
                              }}
                              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md"
                            >
                              <Star className="w-3.5 h-3.5 fill-slate-950" />
                              <span>Calificar Bar & Músicos</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="px-4 py-2 rounded-xl bg-slate-800 text-slate-500 border border-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-not-allowed"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>{item.availability.waitLabel}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB 2: MIS PREFERENCIAS & DATOS PERSONALES */}
        {spectatorTab === 'preferencias' && (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-5 shadow-xl">
            <div>
              <h3 className="text-base font-bold text-white">
                Mi Perfil y Preferencias Porteñas
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Validá tus datos personales de contacto, activá notificaciones push y personalizá tus barrios y géneros favoritos.
              </p>
            </div>

            {/* DATOS PERSONALES DEL ESPECTADOR (VALIDAR O CAMBIAR DATOS) */}
            <div className="p-4 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 block">
                👤 Mis Datos Personales (Validar o Cambiar)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Nombre completo:</label>
                  <input
                    type="text"
                    value={customNameInput}
                    onChange={(e) => setCustomNameInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Correo electrónico:</label>
                  <input
                    type="email"
                    value={customEmailInput}
                    onChange={(e) => setCustomEmailInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Teléfono / WhatsApp:</label>
                  <input
                    type="tel"
                    value={customPhoneInput}
                    onChange={(e) => setCustomPhoneInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    updatePublicUserProfile({
                      name: customNameInput.trim() || userDisplayName,
                      email: customEmailInput.trim(),
                      phone: customPhoneInput.trim(),
                    });
                    setUserDataSavedFeedback(true);
                    setTimeout(() => setUserDataSavedFeedback(false), 2500);
                  }}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow transition"
                >
                  Guardar Datos de Contacto
                </button>
                {userDataSavedFeedback && (
                  <span className="text-xs font-bold text-emerald-400 animate-in fade-in">
                    ✓ Datos personales validados y guardados
                  </span>
                )}
              </div>
            </div>

            {/* NOTIFICACIONES PUSH PWA */}
            <div className="p-4 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold text-white">
                    Notificaciones Push en Tiempo Real (Service Worker PWA)
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Activas
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Recibí alertas instantáneas en tu navegador sobre confirmaciones de reserva, recordatorios 1 hora post-show para calificar, y novedades de bares y músicos.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    const { sendPushNotification } = await import('../lib/push.ts');
                    sendPushNotification({
                      title: '🔔 Notificación de Prueba DeGira',
                      body: 'Las notificaciones push en tiempo real están sincronizadas con tu Service Worker.',
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold border border-amber-500/30 transition flex items-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Probar Notificación Push</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 block">
                Géneros Musicales Favoritos
              </span>
              <div className="flex flex-wrap gap-2">
                {allGenres.map((g) => {
                  const isSelected = selectedGenres.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleGenre(g)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                        isSelected
                          ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold shadow-sm'
                          : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {isSelected ? `✓ ${g}` : g}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-800">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 block">
                Barrios Porteños de Interés (CABA)
              </span>
              <div className="flex flex-wrap gap-2">
                {allHoods.map((h) => {
                  const isSelected = selectedHoods.includes(h);
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => toggleHood(h)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                        isSelected
                          ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-bold shadow-md'
                          : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {isSelected ? `✓ ${h}` : h}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={handleSavePreferences}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg transition-all"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Guardar Preferencias</span>
              </button>
              {prefsSaved && (
                <span className="text-xs font-bold text-emerald-400 animate-in fade-in">
                  ¡Preferencias actualizadas con éxito!
                </span>
              )}
            </div>
          </div>
        )}




        {/* Modal para subir comprobante */}
        <UploadReceiptModal
          isOpen={!!selectedResForUpload}
          onClose={() => setSelectedResForUpload(null)}
          reservation={selectedResForUpload}
        />

        {/* Modal de Pago Online con Mercado Pago */}
        {selectedResForMercadoPago && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Pagar entrada con Mercado Pago"
              data-testid="mp-profile-checkout-modal"
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto"
            >
              <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate">
                    Pagar Entrada con Mercado Pago
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    {selectedResForMercadoPago.eventTitle} • {selectedResForMercadoPago.venueName}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Cerrar modal de Mercado Pago"
                  onClick={() => setSelectedResForMercadoPago(null)}
                  className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 sm:p-5 max-h-[80vh] overflow-y-auto">
                <MercadoPagoPaymentPanel
                  reservation={selectedResForMercadoPago}
                  eventTitle={selectedResForMercadoPago.eventTitle}
                  unitPriceARS={
                    Math.max(
                      1,
                      Math.round(
                        selectedResForMercadoPago.totalARS /
                          Math.max(1, selectedResForMercadoPago.partySize)
                      )
                    )
                  }
                  getAuthIdToken={getAuthIdToken}
                  onPaymentApproved={(mpResult) => {
                    confirmMercadoPagoReservationPayment({
                      reservationId: selectedResForMercadoPago.id,
                      paymentId: mpResult.paymentId,
                      status: mpResult.status,
                      statusDetail: mpResult.statusDetail,
                      paidAt: mpResult.paidAt,
                    });
                    setVisibleQrResId(selectedResForMercadoPago.id);
                    setSelectedResForMercadoPago(null);
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. VENUE OR MUSICIAN PROFILE VIEW
  let isVenue = false;
  let venueProfile = currentVenue;
  let musicianProfile = currentMusician;

  if (viewingTarget) {
    if (viewingTarget.type === 'venue') {
      isVenue = true;
      venueProfile = venues.find((v) => v.id === viewingTarget.id) || currentVenue;
    } else {
      isVenue = false;
      musicianProfile = musicians.find((m) => m.id === viewingTarget.id) || currentMusician;
    }
  } else {
    isVenue = role === 'bar';
  }

  const barOwnedVenues = ownedVenues && ownedVenues.length > 0 ? ownedVenues : venues;
  const ownedVenueIds = new Set(barOwnedVenues.map((v) => v.id));

  if (isVenue && !viewingTarget && !venueProfile) {
    return (
      <div className="space-y-5 pb-24 animate-in fade-in duration-200">
        <div
          data-testid="bar-empty-venue-state"
          className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-xl"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
            <Wine className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h1 className="text-xl font-extrabold text-white font-display">
              Todavía no tenés locales registrados
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Empezá en blanco: creá tu primer local o bar junto con tu primera propuesta de fecha desde Mis Eventos.
            </p>
          </div>
          {onSelectTab && (
            <button
              type="button"
              onClick={() => onSelectTab('convocatorias')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-lg transition-all"
            >
              <span>Ir a Mis Eventos para crear mi primer local</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const musicianDirectEventIds = new Set(
    !isVenue && !viewingTarget && currentMusician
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
  const hasMusicianDirectEvents = !isVenue && !viewingTarget && musicianDirectEventIds.size > 0;

  // Pending & recently confirmed payment receipts scoped to the bar's owned venues or musician's direct events
  const pendingReceipts = publicEventReservations.filter(
    (r) =>
      r.status === 'comprobante_subido' &&
      (isVenue ? !r.venueId || ownedVenueIds.has(r.venueId) : musicianDirectEventIds.has(r.eventId))
  );
  const confirmedReceipts = publicEventReservations.filter(
    (r) =>
      r.status === 'confirmada' &&
      (isVenue ? !r.venueId || ownedVenueIds.has(r.venueId) : musicianDirectEventIds.has(r.eventId))
  );
  const showComprobantesTab =
    !viewingTarget &&
    (isVenue || hasMusicianDirectEvents || pendingReceipts.length > 0 || confirmedReceipts.length > 0);

  return (
    <div className="space-y-5 pb-24 animate-in fade-in duration-200">
      {viewingTarget && onClearTarget && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            data-testid={role === 'espectador' ? 'profile-back-cartelera-btn' : 'profile-back-btn'}
            onClick={() => {
              onClearTarget();
              if (role === 'espectador' && onSelectTab) {
                onSelectTab('cartelera');
              }
            }}
            className="text-xs text-amber-400 hover:text-amber-300 flex items-center space-x-1 font-semibold"
          >
            <span>
              {role === 'espectador'
                ? '← Volver a Cartelera'
                : `← Volver a mi perfil (${isVenue ? 'Bar' : 'Músico'})`}
            </span>
          </button>
          {role === 'espectador' && (
            <button
              type="button"
              data-testid="profile-back-btn"
              onClick={onClearTarget}
              className="text-xs text-slate-400 hover:text-white font-semibold"
            >
              Ir a mi perfil (Público General)
            </button>
          )}
        </div>
      )}

      {/* Main Profile Header Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="relative h-44 sm:h-52 w-full bg-slate-950">
          <img
            data-testid="profile-header-cover"
            referrerPolicy="no-referrer"
            src={
              isVenue
                ? resolveEventPhotoUrl(venueProfile?.coverPhoto || venueProfile?.photos?.[0], DEFAULT_BAR_PHOTO)
                : resolveEventPhotoUrl(
                    musicianProfile?.photos?.[0] || musicianProfile?.avatarUrl,
                    DEFAULT_MUSICIAN_PHOTO
                  )
            }
            alt={isVenue ? venueProfile?.name : musicianProfile?.stageName}
            onError={(e) => {
              const target = e.currentTarget;
              if (target.dataset.fallbackApplied) return;
              target.dataset.fallbackApplied = '1';
              target.src = isVenue ? DEFAULT_BAR_PHOTO : DEFAULT_MUSICIAN_PHOTO;
            }}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />

          <div className="absolute top-4 left-4">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-950/85 backdrop-blur-md border border-slate-700 text-amber-300 shadow-sm">
              {isVenue ? `🍸 ${venueProfile?.type}` : `🎸 ${musicianProfile?.format}`}
            </span>
          </div>

          <div className="absolute top-4 right-4 flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-950/85 backdrop-blur-md border border-emerald-500/30 text-emerald-300 shadow-sm">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Perfil Verificado</span>
          </div>

          {!viewingTarget && (
            <button
              type="button"
              data-testid="profile-header-change-photo-btn"
              onClick={() => {
                setActiveTab(isVenue ? 'cuenta_orden' : 'datos_confianza');
                setTimeout(() => {
                  const targetBtn = document.querySelector<HTMLElement>(
                    isVenue
                      ? '[data-testid="profile-bar-airbnb-photo-upload-btn"]'
                      : '[data-testid="profile-musician-trust-photo-upload-btn"]'
                  );
                  targetBtn?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 60);
              }}
              className="absolute bottom-3 right-3 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-950/85 hover:bg-slate-900 backdrop-blur-md border border-slate-700 text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <span>Cambiar foto</span>
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          {!viewingTarget && isVenue && barOwnedVenues.length > 1 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <label
                htmlFor="profile-venue-switcher"
                className="text-[11px] font-bold text-slate-200 shrink-0"
              >
                Local / Sala seleccionada:
              </label>
              <select
                id="profile-venue-switcher"
                data-testid="profile-venue-switcher"
                value={venueProfile?.id || barOwnedVenues[0]?.id || ''}
                onChange={(e) => setActiveVenueId(e.target.value)}
                className="w-full sm:w-auto flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100 focus:border-amber-500 outline-none"
              >
                {barOwnedVenues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.neighborhood})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-white font-display tracking-tight">
                {isVenue ? venueProfile?.name : musicianProfile?.stageName}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 mt-1">
                <span className="inline-flex items-center space-x-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    {isVenue
                      ? `${venueProfile?.address}, ${venueProfile?.neighborhood}`
                      : `Buenos Aires (${musicianProfile?.genres.join(', ')})`}
                  </span>
                </span>
                {isVenue && venueProfile?.address && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${venueProfile.name}, ${venueProfile.address}, ${venueProfile.neighborhood}, Buenos Aires`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3 h-3 text-amber-400" />
                    <span>Ver en Google Maps</span>
                  </a>
                )}
              </div>
            </div>

            <div className="flex items-center space-x-3 bg-slate-950/70 p-2.5 rounded-2xl border border-slate-800 self-start sm:self-auto">
              <div className="text-center px-2 border-r border-slate-800">
                <div className="text-xl font-black text-amber-400 flex items-center justify-center tabular-nums">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400 mr-1" />
                  <span>
                    {(isVenue ? venueProfile?.rating : musicianProfile?.rating)?.toFixed(2)}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Reputación</div>
              </div>
              <div className="text-xs text-slate-400">
                <strong className="text-white tabular-nums">
                  {isVenue ? venueProfile?.reviewCount : musicianProfile?.reviewCount}
                </strong>{' '}
                reseñas bilaterales
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {isVenue ? venueProfile?.bio : musicianProfile?.bio}
          </p>

          {!isVenue && musicianProfile && (() => {
            const publicMusicLinks = buildDefaultEventDemoLinks(musicianProfile);
            return (
              <div className="space-y-2.5" data-testid="public-musician-header-music">
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-950/70 border border-slate-800 text-slate-200 font-medium">
                    <Instagram className="w-3.5 h-3.5 mr-1.5 text-rose-400" />
                    {musicianProfile.instagramHandle}
                  </span>
                  {musicianProfile.spotifyDemoTitle && (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-medium">
                      <Disc3 className="w-3.5 h-3.5 mr-1.5" />
                      {musicianProfile.spotifyDemoTitle}
                    </span>
                  )}
                </div>

                {publicMusicLinks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-400 inline-flex items-center gap-1 mr-1">
                      <Headphones className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Escuchar música:</span>
                    </span>
                    {publicMusicLinks.map((url, idx) => {
                      const { platform, label } = classifyDemoLinkPlatform(url);
                      const chipClass =
                        platform === 'spotify'
                          ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
                          : platform === 'youtube'
                          ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/30 text-rose-300'
                          : platform === 'bandcamp'
                          ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/30 text-cyan-300'
                          : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30 text-amber-300';
                      return (
                        <a
                          key={`${url}-${idx}`}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`profile-musician-music-link-${idx}`}
                          className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-colors ${chipClass}`}
                        >
                          <span>{label}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {isVenue && !viewingTarget && (
            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span className="font-semibold text-slate-400">Alias Transferencias Bar:</span>
                <span className="font-mono bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 text-amber-300 font-bold">
                  {venueProfile?.venueCbuAlias || 'Definilo al crear tu local'}
                </span>
              </div>
              <button
                onClick={() => setShowDoorCheckInModal(true)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-colors flex items-center gap-1.5"
              >
                <span>🚪 Control de Puerta & Check-in QR</span>
              </button>
            </div>
          )}

          {hasMusicianDirectEvents && (
            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                Gestionás eventos directos publicados en Cartelera y Ticketera.
              </div>
              <button
                type="button"
                data-testid="musician-door-checkin-btn"
                onClick={() => setShowDoorCheckInModal(true)}
                className="min-h-[40px] px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-colors flex items-center gap-1.5"
              >
                <span>🚪 Control de Puerta & Check-in QR</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tabs Menu */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3 text-xs font-bold">
        <button
          onClick={() => setActiveTab('reviews')}
          className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'reviews'
              ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
              : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
          }`}
        >
          Reseñas & Calificaciones ({isVenue ? venueProfile?.reviews.length : musicianProfile?.reviews.length})
        </button>

        {role === 'espectador' && viewingTarget?.type === 'musician' && !isVenue ? (
          <button
            type="button"
            data-testid="profile-musician-public-music-tab"
            onClick={() => setActiveTab('musica_publica')}
            className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'musica_publica'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            Música & Próximos Shows
          </button>
        ) : (
          <button
            onClick={() => setActiveTab('backline')}
            className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'backline'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            {isVenue ? 'Backline & Sala' : 'Rider Técnico'}
          </button>
        )}

        {isVenue && !viewingTarget && (
          <button
            type="button"
            data-testid="profile-bar-events-tab"
            onClick={() => setActiveTab('eventos_estados')}
            className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'eventos_estados'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            Mis Eventos & Estados
          </button>
        )}

        {showComprobantesTab && (
          <button
            data-testid="profile-comprobantes-tab"
            onClick={() => setActiveTab('comprobantes')}
            className={`relative min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              activeTab === 'comprobantes'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            <span>Confirmar Pagos ({pendingReceipts.length})</span>
            {pendingReceipts.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  activeTab === 'comprobantes'
                    ? 'bg-slate-950 text-amber-400'
                    : 'bg-amber-500 text-slate-950'
                }`}
              >
                {pendingReceipts.length}
              </span>
            )}
          </button>
        )}

        {isVenue && !viewingTarget && (
          <button
            onClick={() => setActiveTab('borderaux')}
            className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'borderaux'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            Borderaux & Balance
          </button>
        )}

        {isVenue && !viewingTarget && (
          <button
            type="button"
            data-testid="profile-bar-airbnb-tab"
            onClick={() => setActiveTab('cuenta_orden')}
            className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'cuenta_orden'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            Mi Alta & Cobro
          </button>
        )}

        {!isVenue && !viewingTarget && (
          <button
            type="button"
            data-testid="profile-musician-events-tab"
            onClick={() => setActiveTab('eventos_interacciones')}
            className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'eventos_interacciones'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            Mis Eventos & Bares
          </button>
        )}

        {!isVenue && !viewingTarget && (
          <button
            onClick={() => setActiveTab('links_musica')}
            className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'links_musica'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            Mis Enlaces & Input List
          </button>
        )}

        {!isVenue && !viewingTarget && (
          <button
            type="button"
            data-testid="profile-musician-trust-tab"
            onClick={() => setActiveTab('datos_confianza')}
            className={`min-h-[38px] px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'datos_confianza'
                ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
            }`}
          >
            Mi Alta & Cobro
          </button>
        )}
      </div>

      {/* TAB: MIS EVENTOS & ESTADOS (BAR) */}
      {activeTab === 'eventos_estados' && isVenue && !viewingTarget && (() => {
        const activeBarVenueId = venueProfile?.id || currentVenue?.id;
        const barPendingMap = getPendingReviewMapForActor({
          role: 'bar',
          activeVenueId: activeBarVenueId,
          eventProposals,
          liveShows,
          publicEventReservations,
          reviews360,
          nowMs: currentTime,
        });
        const barEvents = eventProposals.filter(
          (p) => !activeBarVenueId || p.venueId === activeBarVenueId
        );
        const allStateGroups = groupEventsByDisplayState({
          events: barEvents,
          pendingReviewByEventId: barPendingMap.byEventId,
          nowMs: currentTime,
        });
        const barProfileCascade = buildBarProfileEventsCascade({
          allStateGroups,
          slotBids,
          eventProposals,
          pendingReviewByEventId: barPendingMap.byEventId,
          selectedEventState: barProfileEventFilter,
          selectedEventId: barProfileEventIdFilter,
          selectedBidStatus: barProfileBidStatusFilter,
          nowMs: currentTime,
        });
        const visibleGroups = barProfileCascade.filteredStateGroups;

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-400">
                Eventos de <strong className="text-white">{venueProfile?.name || 'tu local'}</strong> agrupados por estado (incluyendo A calificar), con las interacciones de músicos agrupadas debajo de cada evento:
              </p>
              {onSelectTab && (
                <button
                  type="button"
                  onClick={() => onSelectTab('convocatorias')}
                  className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1"
                >
                  <span>Gestionar en Convocatorias</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>

            <CascadingDropdownBar
              title={`Filtrar eventos de ${venueProfile?.name || 'tu local'} (Estado → Evento → Interacciones)`}
              hasActiveFilters={
                barProfileEventFilter !== 'todos' ||
                barProfileCascade.effectiveEventId !== 'todos' ||
                barProfileBidStatusFilter !== 'todas'
              }
              onReset={() => {
                setBarProfileEventFilter('todos');
                setBarProfileEventIdFilter('todos');
                setBarProfileBidStatusFilter('todas');
              }}
              fields={[
                {
                  id: 'profile-bar-event-state-select',
                  testId: 'profile-bar-event-state-select',
                  label: '1. Estado del Evento',
                  value: barProfileEventFilter,
                  onChange: (val) => {
                    setBarProfileEventFilter(val as 'todos' | EventDisplayState);
                    setBarProfileEventIdFilter('todos');
                  },
                  options: barProfileCascade.eventStateOptions,
                },
                {
                  id: 'profile-bar-event-select',
                  testId: 'profile-bar-event-select',
                  label: '2. Evento',
                  value: barProfileCascade.effectiveEventId,
                  onChange: (val) => setBarProfileEventIdFilter(val),
                  options: barProfileCascade.eventOptions,
                },
                {
                  id: 'profile-bar-bid-status-select',
                  testId: 'profile-bar-bid-status-select',
                  label: '3. Estado de Interacción',
                  value: barProfileBidStatusFilter,
                  onChange: (val) => setBarProfileBidStatusFilter(val as BarBidsFilterState),
                  options: barProfileCascade.bidStatusOptions,
                },
              ]}
            />

            {visibleGroups.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
                No tenés eventos en este filtro para {venueProfile?.name || 'este local'}.
              </div>
            ) : (
              visibleGroups.map((stateGroup) => (
                <section
                  key={stateGroup.state}
                  data-testid={`profile-bar-state-group-${stateGroup.state}`}
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-400">
                      {stateGroup.label}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[10px] font-bold text-slate-300">
                      {stateGroup.events.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {stateGroup.events.map(({ event: ev, hierarchy: evHierarchy, pendingItem }) => {
                      return (
                        <div
                          key={ev.id}
                          data-testid={`profile-bar-event-${ev.id}`}
                          className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 shadow-md"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-sm sm:text-base font-extrabold text-white">
                                  {ev.title}
                                </h4>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-950 text-amber-400 border border-slate-700">
                                  {EVENT_DISPLAY_STATE_LABELS[stateGroup.state]}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {formatDateBA(ev.date)} • {ev.startTime} a {ev.endTime} hs • Entrada:{' '}
                                <strong className="text-white">
                                  {(ev.ticketPriceARS ?? 8000) === 0 ? 'Gratis ($ 0)' : formatARS(ev.ticketPriceARS ?? 8000)}
                                </strong>{' '}
                                • {ev.agreedEconomicTerms?.remunerationMode === 'porcentaje_entradas' ? 'Remuneración:' : 'Cachet base:'}{' '}
                                <strong className="text-amber-400">
                                  {formatEventOrBidRemuneration({
                                    economicTerms: ev.agreedEconomicTerms,
                                    amountARS: ev.baseCachetARS,
                                    cachetType: ev.cachetType,
                                  })}
                                </strong>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {pendingItem && (
                                pendingItem.availability.isAvailable && onOpenReview360 ? (
                                  <button
                                    type="button"
                                    data-testid={`profile-bar-rate-event-${ev.id}`}
                                    onClick={() => onOpenReview360(ev)}
                                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1"
                                  >
                                    <Star className="w-3.5 h-3.5 fill-slate-950" />
                                    <span>Calificar ahora</span>
                                  </button>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold inline-flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    <span>Habilita 2hs post-show ({pendingItem.availability.unlockTimeText})</span>
                                  </span>
                                )
                              )}
                              {onSelectTab && (
                                <button
                                  type="button"
                                  onClick={() => onSelectTab('convocatorias')}
                                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[11px]"
                                >
                                  Ver en Mis Eventos
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Musician interactions grouped by status under this Event */}
                          {ev.isDirectEvent ? (
                            <p className="text-[11px] text-emerald-400 font-semibold">
                              Convocatorias, negociaciones y propuestas: No aplica (evento directo en cartelera y ticketera).
                            </p>
                          ) : !evHierarchy || evHierarchy.statusGroups.length === 0 ? (
                            <p className="text-[11px] text-slate-400">
                              Sin postulaciones o interacciones de músicos registradas para este evento.
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {evHierarchy.statusGroups.map((sg) => (
                                <div
                                  key={sg.bucket}
                                  data-testid={`profile-bar-event-${ev.id}-bid-status-${sg.bucket}`}
                                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2"
                                >
                                  <div className="flex items-center justify-between text-[11px] font-bold text-amber-400">
                                    <span>{sg.label}</span>
                                    <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-300 text-[10px]">
                                      {sg.bids.length}
                                    </span>
                                  </div>
                                  <div className="space-y-1.5">
                                    {sg.bids.map((bid) => {
                                      const matchedSlot = ev.slots.find((s) => s.id === bid.slotId);
                                      const slotLabel = matchedSlot
                                        ? `${matchedSlot.startTime} a ${matchedSlot.endTime} hs`
                                        : bid.slotId;
                                      return (
                                        <div
                                          key={bid.id}
                                          className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 rounded-lg bg-slate-900 border border-slate-800"
                                        >
                                          <div>
                                            <span className="font-bold text-white">{bid.musicianName}</span>
                                            <span className="text-slate-400"> • Slot {slotLabel}</span>
                                          </div>
                                          <span className="font-bold text-amber-400">
                                            {formatEventOrBidRemuneration({
                                              economicTerms: matchedSlot?.agreedEconomicTerms || ev.agreedEconomicTerms,
                                              amountARS: bid.proposedCachetARS,
                                              cachetType: bid.cachetType,
                                            })}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        );
      })()}

      {/* TAB: MIS EVENTOS & BARES (MÚSICO: POR LOCAL -> ESTADO EVENTO -> EVENTO -> INTERACCIONES POR ESTADO) */}
      {activeTab === 'eventos_interacciones' && !isVenue && !viewingTarget && (() => {
        const myMusicianId = musicianProfile?.id || activeMusicianId;
        const musicianPendingMap = getPendingReviewMapForActor({
          role: 'musico',
          activeMusicianId: myMusicianId,
          eventProposals,
          liveShows,
          publicEventReservations,
          reviews360,
          nowMs: currentTime,
        });
        const myBids = slotBids.filter((b) => !myMusicianId || b.musicianId === myMusicianId);
        const myLegacyApps: LegacyAppWithCallMeta[] = openCalls.flatMap((call) =>
          call.applications
            .filter((app) => !myMusicianId || app.musicianId === myMusicianId)
            .map((app) => ({
              ...app,
              callId: call.id,
              callVenueId: call.venueId,
              callVenue: call.venueName,
              callDate: call.date,
              callNeighborhood: call.venueNeighborhood,
              callShowTime: call.showTime,
              callStatus: call.status,
            }))
        );

        const allVenueGroups = groupMusicianInteractionsByVenueEventAndStatus({
          musicianId: myMusicianId,
          slotBids: myBids,
          legacyApplications: myLegacyApps,
          eventProposals,
          venues,
          pendingReviewByEventId: musicianPendingMap.byEventId,
          statusFilter: 'todas',
          venueFilter: 'todos',
          nowMs: currentTime,
        });

        const musicianProfileCascade = buildMusicianInteractionsCascade({
          allVenueGroups,
          selectedVenueId: musicianProfileVenueFilter,
          selectedEventState: musicianProfileEventStateFilter,
          selectedEventId: musicianProfileEventIdFilter,
          selectedBidStatus: musicianProfileStatusFilter,
          testIdPrefix: 'profile-musician',
          nowMs: currentTime,
        });
        const filteredVenueGroups = musicianProfileCascade.filteredVenueGroups;

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-400">
                Tus interacciones con cada local, ordenadas por <strong className="text-slate-200">Local → Estado del Evento (incl. A calificar) → Evento → Estado de Propuesta</strong>:
              </p>
              {onSelectTab && (
                <button
                  type="button"
                  onClick={() => onSelectTab('acuerdos')}
                  className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1"
                >
                  <span>Responder en Mis Postulaciones</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>

            <CascadingDropdownBar
              title="Filtrar mis eventos y bares (Local → Estado del Evento → Evento → Propuesta)"
              hasActiveFilters={
                musicianProfileVenueFilter !== 'todos' ||
                musicianProfileCascade.effectiveEventState !== 'todos' ||
                musicianProfileCascade.effectiveEventId !== 'todos' ||
                musicianProfileStatusFilter !== 'todas'
              }
              onReset={() => {
                setMusicianProfileVenueFilter('todos');
                setMusicianProfileEventStateFilter('todos');
                setMusicianProfileEventIdFilter('todos');
                setMusicianProfileStatusFilter('todas');
              }}
              fields={[
                {
                  id: 'profile-musician-venue-select',
                  testId: 'profile-musician-venue-select',
                  label: '1. Local / Bar',
                  value: musicianProfileVenueFilter,
                  onChange: (val) => {
                    setMusicianProfileVenueFilter(val);
                    setMusicianProfileEventStateFilter('todos');
                    setMusicianProfileEventIdFilter('todos');
                  },
                  options: musicianProfileCascade.venueOptions,
                },
                {
                  id: 'profile-musician-event-state-select',
                  testId: 'profile-musician-event-state-select',
                  label: '2. Estado del Evento',
                  value: musicianProfileCascade.effectiveEventState,
                  onChange: (val) => {
                    setMusicianProfileEventStateFilter(val as 'todos' | EventDisplayState);
                    setMusicianProfileEventIdFilter('todos');
                  },
                  options: musicianProfileCascade.eventStateOptions,
                },
                {
                  id: 'profile-musician-event-select',
                  testId: 'profile-musician-event-select',
                  label: '3. Evento',
                  value: musicianProfileCascade.effectiveEventId,
                  onChange: (val) => setMusicianProfileEventIdFilter(val),
                  options: musicianProfileCascade.eventOptions,
                },
                {
                  id: 'profile-musician-status-select',
                  testId: 'profile-musician-status-select',
                  label: '4. Estado de Propuesta',
                  value: musicianProfileStatusFilter,
                  onChange: (val) => setMusicianProfileStatusFilter(val as MusicianBidFilterState),
                  options: musicianProfileCascade.bidStatusOptions,
                },
              ]}
            />

            {filteredVenueGroups.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
                No tenés interacciones con bares en este filtro.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredVenueGroups.map((vg) => (
                  <section
                    key={vg.venueId}
                    data-testid={`profile-musician-venue-group-${vg.venueId}`}
                    className="bg-slate-900 border border-slate-800 rounded-3xl p-4 space-y-4"
                  >
                    {/* Level 1: Local / Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                      <div>
                        <h3 className="text-base font-extrabold text-amber-400 font-display">
                          {vg.venueName}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {vg.venueNeighborhood} • {vg.eventsCount} {vg.eventsCount === 1 ? 'evento' : 'eventos'} • {vg.totalInteractions}{' '}
                          {vg.totalInteractions === 1 ? 'interacción' : 'interacciones'}
                        </p>
                      </div>
                      {vg.pendingReviewCount > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold">
                          ⭐ {vg.pendingReviewCount} a calificar
                        </span>
                      )}
                    </div>

                    {/* Level 2: Event Status */}
                    <div className="space-y-3">
                      {vg.eventsByState.map((stateSec) => (
                        <div
                          key={stateSec.state}
                          data-testid={`profile-musician-venue-${vg.venueId}-state-${stateSec.state}`}
                          className="space-y-2.5"
                        >
                          <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-300 px-1">
                            <span>{stateSec.label}</span>
                            <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300 text-[10px]">
                              {stateSec.events.length}
                            </span>
                          </div>

                          {/* Level 3: Event */}
                          {stateSec.events.map((evItem) => (
                            <div
                              key={evItem.eventId}
                              data-testid={`profile-musician-event-group-${evItem.eventId}`}
                              className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-3"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
                                <div>
                                  <h4 className="text-sm font-bold text-white">
                                    {evItem.event?.title ||
                                      (evItem.legacyApplications[0]?.callDate
                                        ? `Convocatoria ${formatDateBA(evItem.legacyApplications[0].callDate)}`
                                        : 'Show / Convocatoria')}
                                  </h4>
                                  <p className="text-[11px] text-slate-400">
                                    {evItem.event
                                      ? `${formatDateBA(evItem.event.date)} • ${evItem.event.startTime} a ${evItem.event.endTime} hs`
                                      : evItem.legacyApplications[0]
                                      ? `${vg.venueName} • ${
                                          isLegacyCallArchived(evItem.legacyApplications[0], currentTime)
                                            ? 'Convocatoria archivada'
                                            : 'Convocatoria abierta'
                                        }`
                                      : ''}
                                  </p>
                                </div>

                                {evItem.pendingReviewItem && (
                                  evItem.pendingReviewItem.availability.isAvailable &&
                                  evItem.event &&
                                  onOpenReview360 ? (
                                    <button
                                      type="button"
                                      data-testid={`profile-musician-rate-event-${evItem.eventId}`}
                                      onClick={() => onOpenReview360(evItem.event!)}
                                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1 self-start sm:self-auto"
                                    >
                                      <Star className="w-3.5 h-3.5 fill-slate-950" />
                                      <span>Calificar ahora</span>
                                    </button>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold inline-flex items-center gap-1 self-start sm:self-auto">
                                      <Lock className="w-3 h-3" />
                                      <span>Habilita 2hs post-show ({evItem.pendingReviewItem.availability.unlockTimeText})</span>
                                    </span>
                                  )
                                )}
                              </div>

                              {/* Level 4: Bar Interactions grouped by status */}
                              {evItem.statusGroups.map((sg) => (
                                <div
                                  key={sg.bucket}
                                  data-testid={`profile-musician-event-${evItem.eventId}-bid-status-${sg.bucket}`}
                                  className="space-y-1.5"
                                >
                                  <div className="flex items-center justify-between text-[11px] font-bold text-amber-400 px-1">
                                    <span>{sg.label}</span>
                                    <span className="text-[10px] text-slate-400">{sg.bids.length}</span>
                                  </div>
                                  {sg.bids.map((bid) => {
                                    const matchedSlot = evItem.event?.slots.find((s) => s.id === bid.slotId);
                                    const slotLabel = matchedSlot
                                      ? `${matchedSlot.startTime} a ${matchedSlot.endTime} hs`
                                      : bid.slotId;
                                    return (
                                      <div
                                        key={bid.id}
                                        className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                                      >
                                        <div>
                                          <span className="font-bold text-white">Slot {slotLabel}</span>
                                          <span className="text-slate-400">
                                            {' '}• {bid.musiciansCount} músicos
                                          </span>
                                        </div>
                                        <span className="font-bold text-amber-400">
                                          {formatEventOrBidRemuneration({
                                            economicTerms: matchedSlot?.agreedEconomicTerms || evItem.event?.agreedEconomicTerms,
                                            amountARS: bid.proposedCachetARS,
                                            cachetType: bid.cachetType,
                                          })}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              ))}

                              {evItem.legacyApplications.map((app) => {
                                const isLegacyArch = isLegacyCallArchived(app, currentTime);
                                return (
                                  <div
                                    key={app.id}
                                    className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <span className="text-slate-300">Postulación Convocatoria</span>
                                    <span
                                      className={`font-bold ${
                                        isLegacyArch ? 'text-slate-500' : 'text-amber-400'
                                      }`}
                                    >
                                      {isLegacyArch ? 'Vencida • Archivada' : app.status}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB: COMPROBANTES DE CLIENTES A CONFIRMAR POR EL BAR O MÚSICO DIRECTO */}
      {activeTab === 'comprobantes' && showComprobantesTab && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Comprobantes de Pago Subidos por el Público ({pendingReceipts.length})
            </h3>
            <span className="text-xs text-amber-400 font-semibold">
              Al confirmar, se descuenta el cupo de sala y se emite el QR por email
            </span>
          </div>

          {paymentConfirmBanner && (
            <div className="p-3.5 bg-emerald-950/30 border border-emerald-500/30 rounded-2xl text-xs text-emerald-300 font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{paymentConfirmBanner}</span>
              </div>
              <button
                onClick={() => setPaymentConfirmBanner(null)}
                className="text-[11px] underline text-emerald-300 font-bold shrink-0"
              >
                Cerrar
              </button>
            </div>
          )}

          {pendingReceipts.length === 0 ? (
            <div className="p-8 bg-slate-900 border border-slate-800 rounded-3xl text-center space-y-2">
              <CheckCircle className="w-10 h-10 text-emerald-400 mx-auto" />
              <h4 className="text-base font-bold text-white">
                No hay pagos pendientes de confirmación
              </h4>
              <p className="text-xs text-slate-400">
                Cuando el público suba un comprobante con el código de tu evento, aparecerá aquí para verificar y aprobar.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingReceipts.map((res) => {
                const targetEvent = eventProposals.find((ev) => ev.id === res.eventId);
                const projectedRemaining = targetEvent
                  ? Math.max(0, targetEvent.remainingCapacity - res.partySize)
                  : null;

                return (
                  <div
                    key={res.id}
                    className="p-4 sm:p-5 bg-slate-900 border border-amber-500/30 rounded-2xl space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
                      <div>
                        <h4 className="text-base font-bold text-white">{res.eventTitle}</h4>
                        <p className="text-xs text-slate-400">
                          Cliente: <strong className="text-slate-200">{res.userName}</strong> ({res.userEmail}) • <strong className="text-amber-400">{res.partySize} {res.partySize === 1 ? 'persona' : 'personas'}</strong>
                        </p>
                        {targetEvent && (
                          <p className="text-[11px] text-slate-300 mt-1">
                            Cupo actual: <strong className="text-emerald-400">{targetEvent.remainingCapacity}</strong> / {targetEvent.totalCapacity} lugares
                            {projectedRemaining !== null && (
                              <span className="text-slate-400">
                                {' '}→ Luego de confirmar: <strong className={projectedRemaining === 0 ? 'text-rose-400' : 'text-amber-400'}>{projectedRemaining}</strong> / {targetEvent.totalCapacity}
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block uppercase font-semibold">Código del Evento</span>
                        <span className="font-mono text-sm font-black text-amber-400">{res.eventCode}</span>
                      </div>
                    </div>

                    {res.receiptImage && (
                      <div className="p-2 bg-slate-950/70 rounded-xl border border-slate-800 flex flex-col sm:flex-row items-center gap-3">
                        <img
                          src={res.receiptImage}
                          alt="Comprobante subido"
                          className="w-36 h-36 object-contain rounded-lg border border-slate-800 bg-slate-950"
                        />
                        <div className="text-xs space-y-1.5 flex-1 min-w-0">
                          <div className="font-bold text-white">Lectura Automática Gemini OCR:</div>
                          <p className="text-[11px] text-slate-300 bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                            {res.receiptOcrNotes || 'Comprobante verificado con código correspondiente.'}
                          </p>
                          <div className="text-amber-400 font-bold">
                            Monto a acreditar: {formatARS(res.totalARS)}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-end gap-2">
                      {rejectingResId === res.id ? (
                        <div className="w-full bg-slate-950 p-3 rounded-xl border border-rose-500/30 space-y-2 animate-in fade-in">
                          <label className="text-[11px] font-bold text-rose-300 block">
                            Motivo del rechazo de transferencia:
                          </label>
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Ej: Comprobante ilegible, alias erróneo o importe incompleto"
                            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-rose-500"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => {
                                setRejectingResId(null);
                                setRejectReason('');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                            >
                              Cancelar
                            </button>
                            <button
                              onClick={() => {
                                rejectReservationPayment(
                                  res.id,
                                  rejectReason.trim() || 'Comprobante no coincide con la transferencia esperada'
                                );
                                setRejectingResId(null);
                                setRejectReason('');
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
                            >
                              Confirmar Rechazo
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              setRejectingResId(res.id);
                              setRejectReason('');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold transition-all"
                          >
                            Rechazar Comprobante
                          </button>
                          <button
                            onClick={() => {
                              confirmReservationPayment(res.id);
                              if (targetEvent) {
                                const nextRemaining = Math.max(0, targetEvent.remainingCapacity - res.partySize);
                                setPaymentConfirmBanner(
                                  `Pago confirmado de ${res.userName} (-${res.partySize} ${res.partySize === 1 ? 'lugar' : 'lugares'}). Cupo actualizado en "${res.eventTitle}": quedan ${nextRemaining} de ${targetEvent.totalCapacity} lugares.`
                                );
                              } else {
                                setPaymentConfirmBanner(
                                  `Pago confirmado de ${res.userName} (${res.partySize} ${res.partySize === 1 ? 'lugar' : 'lugares'}). Pase QR emitido.`
                                );
                              }
                            }}
                            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md transition-all flex items-center gap-1.5"
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>Confirmar Pago & Enviar Entrada QR</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {confirmedReceipts.length > 0 && (
            <div className="pt-2 space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Pagos Confirmados Recientemente ({confirmedReceipts.length})
              </h4>
              <div className="space-y-2">
                {confirmedReceipts.slice(0, 5).map((res) => {
                  const ev = eventProposals.find((p) => p.id === res.eventId);
                  return (
                    <div
                      key={res.id}
                      className="p-3 bg-slate-900 border border-emerald-500/30 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-white">{res.userName}</span>
                        <span className="text-slate-400"> • {res.eventTitle} ({res.partySize} pers.)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {ev && (
                          <span className="text-[11px] text-amber-400 font-semibold">
                            Cupo restante: {ev.remainingCapacity}/{ev.totalCapacity}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold text-[10px]">
                          Confirmada
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: REVIEWS & BREAKDOWN */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Desglose de Calificaciones Bilaterales Verificadas
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {isVenue && venueProfile ? (
                <>
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block text-[11px]">Sonido & Acústica</span>
                    <strong className="text-base text-amber-400 font-extrabold">
                      ⭐ {venueProfile.ratingBreakdown.soundQuality.toFixed(1)}
                    </strong>
                  </div>
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block text-[11px]">Puntualidad de Pago</span>
                    <strong className="text-base text-amber-400 font-extrabold">
                      ⭐ {venueProfile.ratingBreakdown.paymentReliability.toFixed(1)}
                    </strong>
                  </div>
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block text-[11px]">Hospitalidad & Trato</span>
                    <strong className="text-base text-amber-400 font-extrabold">
                      ⭐ {venueProfile.ratingBreakdown.hospitality.toFixed(1)}
                    </strong>
                  </div>
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block text-[11px]">Respeto al Músico</span>
                    <strong className="text-base text-amber-400 font-extrabold">
                      ⭐ {venueProfile.ratingBreakdown.respect.toFixed(1)}
                    </strong>
                  </div>
                </>
              ) : musicianProfile ? (
                <>
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block text-[11px]">Puntualidad Prueba</span>
                    <strong className="text-base text-amber-400 font-extrabold">
                      ⭐ {musicianProfile.ratingBreakdown.punctuality.toFixed(1)}
                    </strong>
                  </div>
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block text-[11px]">Sonido en Vivo</span>
                    <strong className="text-base text-amber-400 font-extrabold">
                      ⭐ {musicianProfile.ratingBreakdown.liveSound.toFixed(1)}
                    </strong>
                  </div>
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block text-[11px]">Convocatoria Público</span>
                    <strong className="text-base text-amber-400 font-extrabold">
                      ⭐ {musicianProfile.ratingBreakdown.crowdDrawing.toFixed(1)}
                    </strong>
                  </div>
                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block text-[11px]">Profesionalismo</span>
                    <strong className="text-base text-amber-400 font-extrabold">
                      ⭐ {musicianProfile.ratingBreakdown.professionalism.toFixed(1)}
                    </strong>
                  </div>
                </>
              ) : null}
            </div>
          </div>

          {/* Reviews List */}
          <div className="space-y-3">
            {(isVenue ? venueProfile?.reviews : musicianProfile?.reviews)?.map((rev) => (
              <div
                key={rev.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <img
                      src={rev.authorAvatar}
                      alt={rev.authorName}
                      className="w-8 h-8 rounded-full object-cover"
                    />
                    <div>
                      <div className="text-xs font-bold text-white">{rev.authorName}</div>
                      <div className="text-[10px] text-slate-400">
                        Show en {rev.showVenueName} • {formatDateBA(rev.showDate)}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-black text-amber-400">
                    {'⭐'.repeat(rev.rating)}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{rev.comment}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {rev.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2B: MÚSICA & PRÓXIMOS SHOWS (PERFIL PÚBLICO DEL MÚSICO PARA ESPECTADORES) */}
      {activeTab === 'musica_publica' && !isVenue && musicianProfile && (() => {
        const artistLinks = buildDefaultEventDemoLinks(musicianProfile);
        const upcomingShows = getSpectatorCarteleraEvents(eventProposals).filter(
          (ev) =>
            ev.directCreatorId === musicianProfile.id ||
            ev.slots.some(
              (s) =>
                s.assignedMusicianId === musicianProfile.id ||
                s.assignedMusicianName?.trim().toLowerCase() === musicianProfile.stageName.trim().toLowerCase()
            )
        );

        return (
          <div className="space-y-4" data-testid="public-musician-music-shows-tab">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Headphones className="w-4 h-4 text-emerald-400" />
                <span>Música, Demos y Plataformas de {musicianProfile.stageName}</span>
              </h3>

              {musicianProfile.spotifyDemoTitle && (
                <div className="p-3.5 bg-slate-950/70 rounded-xl border border-emerald-500/30 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-emerald-400 block">
                      Tema / Demo destacado
                    </span>
                    <strong className="text-sm text-white">{musicianProfile.spotifyDemoTitle}</strong>
                  </div>
                  <Disc3 className="w-5 h-5 text-emerald-400 shrink-0" />
                </div>
              )}

              {artistLinks.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {artistLinks.map((url, idx) => {
                    const { label } = classifyDemoLinkPlatform(url);
                    return (
                      <a
                        key={`${url}-${idx}`}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-xs font-bold text-slate-200 transition-colors"
                      >
                        <div className="min-w-0">
                          <span className="text-emerald-400 block">{label}</span>
                          <span className="text-[10px] text-slate-400 font-mono truncate block">
                            {url.replace(/^https?:\/\//i, '')}
                          </span>
                        </div>
                        <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                      </a>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Este artista todavía no publicó links de música en Spotify o YouTube.
                </p>
              )}
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-amber-400" />
                <span>Próximas Fechas en Cartelera ({upcomingShows.length})</span>
              </h3>

              {upcomingShows.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No hay fechas publicadas en cartelera para este artista por el momento.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {upcomingShows.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-bold text-white">{ev.title}</div>
                        <div className="text-slate-400">
                          {ev.venueName} ({ev.venueNeighborhood}) • {formatDateBA(ev.date)} • {ev.startTime} a {ev.endTime} hs
                        </div>
                      </div>
                      {onSelectTab && onClearTarget && (
                        <button
                          type="button"
                          onClick={() => {
                            onClearTarget();
                            onSelectTab('cartelera');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] shrink-0"
                        >
                          Ver en Cartelera
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* TAB 2: BACKLINE & TECHNICAL RIDER */}
      {activeTab === 'backline' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          {isVenue && venueProfile ? (
            <>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Speaker className="w-4 h-4 text-amber-400" />
                <span>Equipamiento y Backline Provisto por {venueProfile.name}</span>
              </h3>
              <ul className="space-y-2 text-xs text-slate-300">
                {venueProfile.backline.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-1">
                <strong className="text-slate-200">Acústica de Sala:</strong>
                <p>{venueProfile.acousticCharacteristics}</p>
              </div>
              <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-1">
                <strong className="text-slate-200">Hospitalidad Músicos:</strong>
                <p>{venueProfile.hospitality}</p>
              </div>
            </>
          ) : musicianProfile ? (
            <>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Music className="w-4 h-4 text-amber-400" />
                <span>Rider Técnico y Cachet de Referencia</span>
              </h3>
              <div className="p-3.5 bg-slate-950/70 rounded-xl border border-slate-800 text-xs text-slate-300 space-y-2">
                <span className="text-[11px] font-bold text-amber-400 block">
                  Requerimientos Técnicos para el Bar:
                </span>
                <p className="leading-relaxed">{musicianProfile.technicalRider}</p>
              </div>
              <div className="flex items-center justify-between p-3.5 bg-slate-950/70 rounded-xl border border-slate-800 text-xs">
                <span className="text-slate-400">Cachet sugerido / base:</span>
                <strong className="text-base text-amber-400 font-extrabold">
                  {formatARS(musicianProfile.minCachetDefault)}
                </strong>
              </div>
            </>
          ) : null}
        </div>
      )}


      {/* TAB 4: BORDERAUX & BALANCE EN VIVO (BAR) */}
      {activeTab === 'borderaux' && isVenue && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-emerald-400" />
                  <span>Borderaux del Evento & Liquidación de Sala</span>
                </h3>
                <p className="text-xs text-slate-400">
                  Total recaudado por entradas vs. cachet pactado al músico = Margen neto de sala
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 self-start sm:self-auto">
                Borderaux en Vivo 100% Transparente
              </span>
            </div>

            {(() => {
              const targetVenueId = venueProfile?.id || currentVenue?.id || '';
              const venueEvents = eventProposals.filter((p) =>
                (viewingTarget ? p.venueId === targetVenueId : ownedVenueIds.has(p.venueId)) &&
                p.status !== 'cancelada'
              );
              const borderauxSummaries = venueEvents.map((p) =>
                computeExtendedBorderaux(p, publicEventReservations)
              );
              const totalGross = borderauxSummaries.reduce((acc, b) => acc + b.grossRevenueARS, 0);
              const totalNetRecaudado = borderauxSummaries.reduce((acc, b) => acc + b.netRevenueARS, 0);
              const totalMusicianPay = borderauxSummaries.reduce(
                (acc, b) => acc + b.totalMusicianRemunerationARS,
                0
              );
              const totalNet = totalNetRecaudado - totalMusicianPay;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-[11px] text-slate-400 block font-medium">
                      Recaudación Neta Entradas
                    </span>
                    <strong className="text-lg text-emerald-400 font-extrabold tabular-nums">
                      {formatARS(totalNetRecaudado)}
                    </strong>
                    {totalGross !== totalNetRecaudado && (
                      <span className="block text-[10px] text-slate-400 tabular-nums mt-0.5">
                        Bruto: {formatARS(totalGross)}
                      </span>
                    )}
                  </div>
                  <div className="p-3.5 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-[11px] text-slate-400 block font-medium">
                      Remuneración Pactada a Músicos
                    </span>
                    <strong className="text-lg text-amber-400 font-extrabold tabular-nums">
                      {formatARS(totalMusicianPay)}
                    </strong>
                  </div>
                  <div className="p-3.5 bg-slate-950/70 rounded-xl border border-slate-800">
                    <span className="text-[11px] text-slate-400 block font-medium">
                      Margen Neto de Sala
                    </span>
                    <strong
                      className={`text-lg font-extrabold tabular-nums ${
                        totalNet >= 0 ? 'text-cyan-400' : 'text-rose-400'
                      }`}
                    >
                      {formatARS(totalNet)}
                    </strong>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* List of events */}
          <div className="space-y-3">
            {eventProposals
              .filter((p) =>
                viewingTarget
                  ? p.venueId === (venueProfile?.id || 'venue-1')
                  : ownedVenueIds.has(p.venueId)
              )
              .map((p) => {
                const effectiveStatus = getEffectiveEventStatus(p);
                const isArchived = effectiveStatus === 'archivado';
                const isCancelled = effectiveStatus === 'cancelada';
                const lastActionInfo = getEventLastActionInfo(p, slotBids);
                const extBorderaux = computeExtendedBorderaux(p, publicEventReservations);
                const cachetInfo = getEventAgreedCachetTotal(p);
                const attendees = extBorderaux.attendees;
                const ticketPrice = extBorderaux.ticketPriceARS;
                const grossRevenue = extBorderaux.grossRevenueARS;
                const netRevenue = extBorderaux.netRevenueARS;
                const netMargin = extBorderaux.barNetMarginARS;
                const cachetDisplayLabel = p.agreedEconomicTerms
                  ? formatEconomicTermsSummary(p.agreedEconomicTerms)
                  : cachetInfo.modeLabel === 'a_la_gorra'
                  ? '🎩 A la gorra'
                  : cachetInfo.modeLabel === 'mixto'
                  ? `${formatARS(cachetInfo.totalFixedARS)} + 🎩 Gorra`
                  : formatCachet(cachetInfo.totalFixedARS, 'fijo');
                const musicianNames =
                  p.slots.map((s) => s.assignedMusicianName).filter(Boolean).join(', ') ||
                  'Artista Convocado';

                const assignedMusicianId = p.slots.find((s) => s.assignedMusicianId)?.assignedMusicianId;
                const musTrust = assignedMusicianId ? musicianTrustProfiles[assignedMusicianId] : undefined;
                const barFiscal = venueFiscalProfiles[p.venueId];
                const isPaidEventForCustody =
                  p.publicEntryMode === 'paga' || ticketPrice > 0 || grossRevenue > 0;
                const cyoSettlement = computeCuentaYOrdenSettlement({
                  grossCollectedARS: grossRevenue,
                  refundsARS: p.refundsARS || 0,
                  musicianFeeFixedARS:
                    p.agreedEconomicTerms?.remunerationMode === 'porcentaje_entradas'
                      ? 0
                      : p.agreedEconomicTerms?.fixedCachetARS ?? cachetInfo.totalFixedARS,
                  musicianSharePercent:
                    p.agreedEconomicTerms?.remunerationMode === 'porcentaje_entradas' ||
                    p.agreedEconomicTerms?.remunerationMode === 'mixto'
                      ? p.agreedEconomicTerms.percentageConfig?.percentage || 0
                      : 0,
                  commissionPercent: p.platformFeePercent,
                  postShowConfirmation: p.postShowConfirmation,
                  musicianName: musicianNames,
                  musicianPayout: musTrust
                    ? {
                        cbuOrAlias: musTrust.payoutCbuOrAlias,
                        holderName: musTrust.payoutHolderName,
                        cuil: musTrust.payoutCuil,
                      }
                    : undefined,
                  barName: p.venueName,
                  barPayout: barFiscal
                    ? {
                        cbuOrAlias: barFiscal.payoutCbuOrAlias,
                        holderName: barFiscal.payoutHolderName,
                        cuit: barFiscal.cuit,
                      }
                    : undefined,
                });
                const canLiquidateFinal =
                  extBorderaux.canLiquidate && (!isPaidEventForCustody || cyoSettlement.canSettle);

                return (
                  <div
                    key={p.id}
                    data-testid={`borderaux-event-${p.id}`}
                    className={`p-4 sm:p-5 bg-slate-900 border rounded-2xl space-y-3.5 ${
                      isCancelled
                        ? 'border-rose-500/30 opacity-75'
                        : isArchived
                        ? 'border-slate-800'
                        : 'border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-base font-bold text-white">{p.title}</h4>
                          <span className="text-[11px] font-semibold text-amber-400 tabular-nums">
                            • {formatDateBA(p.date)}
                          </span>
                          {(isArchived || isCancelled) && (
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                isCancelled ? 'text-rose-400' : 'text-slate-400'
                              }`}
                            >
                              • {isCancelled ? 'Cancelado' : 'Archivado'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Músico asignado: <strong className="text-slate-200">{musicianNames}</strong>
                          <span className="text-slate-500"> • </span>
                          <span
                            data-testid={`borderaux-origin-${p.id}`}
                            className={
                              extBorderaux.originType === 'musico'
                                ? 'text-cyan-400 font-semibold'
                                : 'text-slate-300 font-semibold'
                            }
                          >
                            {extBorderaux.originType === 'musico'
                              ? `Origen: Músico (Oportunidad${
                                  extBorderaux.acceptedEconomicVersion
                                    ? ` • v${extBorderaux.acceptedEconomicVersion}`
                                    : ''
                                })`
                              : 'Origen: Evento de Bar'}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Último cambio: <span className="text-slate-300 font-semibold">{lastActionInfo.formattedTime}</span> • {lastActionInfo.summary}
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <span className="text-[10px] text-slate-400 block uppercase font-medium">
                          Precio Entrada
                        </span>
                        <span className="text-sm font-black text-amber-400 tabular-nums">
                          {ticketPrice === 0 ? 'Gratis ($ 0)' : `${formatARS(ticketPrice)} / pers`}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                      <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Cupo Disponible</span>
                        <strong
                          className={`font-bold tabular-nums ${
                            p.remainingCapacity === 0 ? 'text-rose-400' : 'text-amber-400'
                          }`}
                        >
                          {p.remainingCapacity} / {p.totalCapacity} pers.
                        </strong>
                      </div>
                      <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Público Confirmado</span>
                        <strong className="text-white font-bold tabular-nums">
                          {attendees} personas
                        </strong>
                      </div>
                      <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Recaudación Bruta / Neta</span>
                        <strong className="text-emerald-400 font-bold tabular-nums">
                          {formatARS(grossRevenue)}
                        </strong>
                        {(extBorderaux.discountsARS > 0 || extBorderaux.platformFeesARS > 0) && (
                          <span className="block text-[10px] text-slate-400 tabular-nums">
                            Neto: {formatARS(netRevenue)}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Remuneración Músico</span>
                        <strong className="text-amber-400 font-bold tabular-nums">
                          {extBorderaux.percentageRate === null && !p.agreedEconomicTerms
                            ? cachetDisplayLabel
                            : formatARS(extBorderaux.totalMusicianRemunerationARS)}
                        </strong>
                        {(extBorderaux.percentageRate !== null || p.agreedEconomicTerms) && (
                          <span className="block text-[10px] text-slate-400">
                            {cachetDisplayLabel}
                            {extBorderaux.percentageRate !== null &&
                            extBorderaux.percentageCalculationBaseLabel
                              ? ` (${extBorderaux.percentageRate}% para el músico sobre ${extBorderaux.percentageCalculationBaseLabel} = ${formatARS(
                                  extBorderaux.percentageAmountARS
                                )})`
                              : ''}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 bg-slate-950/70 rounded-lg border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Margen Neto Bar</span>
                        <strong
                          className={`font-bold tabular-nums ${
                            netMargin >= 0 ? 'text-cyan-400' : 'text-rose-400'
                          }`}
                        >
                          {formatARS(netMargin)}
                        </strong>
                      </div>
                    </div>

                    {/* Bloque Cuenta y Orden + Lock +1 h Post-Show + Transferencias + Facturas del Bar */}
                    {isPaidEventForCustody && !isCancelled && (
                      <div
                        data-testid={`borderaux-cuenta-orden-${p.id}`}
                        className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-amber-400 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5" />
                            <span>Intermediación Cuenta y Orden • Custodia Mercado Pago</span>
                          </span>
                          <span className="text-[11px] text-slate-400 font-semibold">
                            Comisión DeGira: {cyoSettlement.commissionPercent}%
                          </span>
                        </div>

                        {!cyoSettlement.canSettle ? (
                          <div
                            data-testid={`borderaux-postshow-lock-${p.id}`}
                            className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="flex items-start gap-2 text-rose-300 text-[11px] leading-relaxed">
                              <Lock className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                              <span>{cyoSettlement.lockReason}</span>
                            </div>
                            {onOpenPostShowConfirmation && (
                              <button
                                type="button"
                                data-testid={`borderaux-open-postshow-${p.id}`}
                                onClick={() => onOpenPostShowConfirmation(p.id)}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shrink-0"
                              >
                                Confirmar show (+1 h)
                              </button>
                            )}
                          </div>
                        ) : (
                          <div
                            data-testid={`borderaux-settlement-unlocked-${p.id}`}
                            className="space-y-3"
                          >
                            <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-300 space-y-1">
                              <div className="font-bold flex items-center gap-1.5">
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                                <span>
                                  Show confirmado ({p.postShowConfirmation?.outcome === 'completed_ok' ? 'Finalizado OK' : 'Con observaciones'})
                                </span>
                              </div>
                              <p className="text-slate-300">
                                Detalle del bar: "{p.postShowConfirmation?.description}"
                              </p>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                                <span className="text-slate-400 block">Custodia MP Neta</span>
                                <strong className="text-white tabular-nums">
                                  {formatARS(cyoSettlement.netCustodyARS)}
                                </strong>
                              </div>
                              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                                <span className="text-slate-400 block">
                                  Comisión DeGira ({cyoSettlement.commissionPercent}%)
                                </span>
                                <strong className="text-amber-400 tabular-nums">
                                  - {formatARS(cyoSettlement.commissionARS)}
                                </strong>
                              </div>
                              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                                <span className="text-slate-400 block">Neto a Transferir</span>
                                <strong className="text-emerald-400 tabular-nums">
                                  {formatARS(cyoSettlement.netAfterCommissionARS)}
                                </strong>
                              </div>
                              <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
                                <span className="text-slate-400 block">Reembolsos Airbnb</span>
                                <strong className="text-rose-400 tabular-nums">
                                  {formatARS(cyoSettlement.refundsARS)}
                                </strong>
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <span className="text-[11px] font-bold text-slate-300 block">
                                Cuentas y Montos a Transferir:
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {cyoSettlement.transferInstructions.map((instr) => (
                                  <div
                                    key={`${p.id}-${instr.recipientRole}`}
                                    data-testid={`transfer-instr-${p.id}-${instr.recipientRole}`}
                                    className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-0.5 text-[11px]"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-white">
                                        {instr.recipientRole === 'musico' ? '🎸 Músico' : '🍸 Bar vendedor'}: {instr.recipientName}
                                      </span>
                                      <strong className="text-emerald-400 tabular-nums">
                                        {formatARS(instr.amountARS)}
                                      </strong>
                                    </div>
                                    <div className="text-slate-400 font-mono truncate">
                                      CBU/Alias: {instr.cbuOrAlias}
                                    </div>
                                    <div className="text-slate-400 truncate">
                                      Titular: {instr.holderName}
                                      {instr.taxId ? ` · CUIT/CUIL: ${instr.taxId}` : ''}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Facturas Manuales del Bar */}
                            <div className="pt-2 border-t border-slate-800 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Facturas del Bar por Venta de Entradas ({p.barInvoices?.length || 0})</span>
                                </span>
                                <button
                                  type="button"
                                  data-testid={`open-invoice-form-${p.id}`}
                                  onClick={() => {
                                    if (openInvoiceEventId === p.id) {
                                      setOpenInvoiceEventId(null);
                                    } else {
                                      setOpenInvoiceEventId(p.id);
                                      setInvoicePuntoVenta(barFiscal?.puntoVenta || '0001');
                                      setInvoiceAmountText(
                                        String(cyoSettlement.grossCollectedARS || grossRevenue || '')
                                      );
                                      setInvoiceFeedback(null);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-[11px] font-bold"
                                >
                                  {openInvoiceEventId === p.id ? 'Cerrar carga' : '+ Cargar Factura del Bar'}
                                </button>
                              </div>

                              {openInvoiceEventId === p.id && (
                                <div
                                  data-testid={`invoice-form-${p.id}`}
                                  className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
                                >
                                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Tipo</label>
                                      <select
                                        data-testid={`invoice-type-${p.id}`}
                                        value={invoiceType}
                                        onChange={(e) => setInvoiceType(e.target.value as BarInvoiceType)}
                                        className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                                      >
                                        <option value="A">Factura A</option>
                                        <option value="B">Factura B</option>
                                        <option value="C">Factura C</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Punto Venta</label>
                                      <input
                                        type="text"
                                        data-testid={`invoice-pv-${p.id}`}
                                        value={invoicePuntoVenta}
                                        onChange={(e) => setInvoicePuntoVenta(e.target.value)}
                                        placeholder="0001"
                                        className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 font-mono focus:border-amber-500 outline-none"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Número</label>
                                      <input
                                        type="text"
                                        data-testid={`invoice-num-${p.id}`}
                                        value={invoiceNumber}
                                        onChange={(e) => setInvoiceNumber(e.target.value)}
                                        placeholder="00000123"
                                        className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 font-mono focus:border-amber-500 outline-none"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Fecha</label>
                                      <input
                                        type="date"
                                        data-testid={`invoice-date-${p.id}`}
                                        value={invoiceIssuedDate}
                                        onChange={(e) => setInvoiceIssuedDate(e.target.value)}
                                        className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:border-amber-500 outline-none"
                                      />
                                    </div>
                                    <div>
                                      <label className="text-[10px] text-slate-400 block mb-0.5">Importe ($ ARS)</label>
                                      <input
                                        type="number"
                                        data-testid={`invoice-amount-${p.id}`}
                                        value={invoiceAmountText}
                                        onChange={(e) => setInvoiceAmountText(e.target.value)}
                                        className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 font-mono focus:border-amber-500 outline-none"
                                      />
                                    </div>
                                  </div>
                                  <div className="flex flex-col sm:flex-row gap-2">
                                    <input
                                      type="text"
                                      data-testid={`invoice-notes-${p.id}`}
                                      value={invoiceNotes}
                                      onChange={(e) => setInvoiceNotes(e.target.value)}
                                      placeholder="Observaciones fiscales opcionales (ej: Lote de entradas MP)"
                                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-500 outline-none"
                                    />
                                    <button
                                      type="button"
                                      data-testid={`submit-invoice-${p.id}`}
                                      onClick={() => {
                                        const res = registerBarManualInvoice(p.id, {
                                          invoiceType,
                                          puntoVenta: invoicePuntoVenta,
                                          invoiceNumber,
                                          issuedDate: invoiceIssuedDate,
                                          amountARS: Number(invoiceAmountText),
                                          notes: invoiceNotes,
                                        });
                                        if (res.ok) {
                                          setInvoiceFeedback({
                                            ok: true,
                                            msg: `Factura ${res.invoice?.invoiceType} ${res.invoice?.puntoVenta}-${res.invoice?.invoiceNumber} registrada.`,
                                          });
                                          setInvoiceNumber('');
                                          setInvoiceNotes('');
                                        } else {
                                          setInvoiceFeedback({
                                            ok: false,
                                            msg: res.message || 'No se pudo registrar la factura.',
                                          });
                                        }
                                      }}
                                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shrink-0"
                                    >
                                      Guardar Factura
                                    </button>
                                  </div>
                                  {invoiceFeedback && (
                                    <p
                                      className={`text-[11px] font-semibold ${
                                        invoiceFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
                                      }`}
                                    >
                                      {invoiceFeedback.msg}
                                    </p>
                                  )}
                                </div>
                              )}

                              {p.barInvoices && p.barInvoices.length > 0 && (
                                <div className="space-y-1">
                                  {p.barInvoices.map((inv) => (
                                    <div
                                      key={inv.id}
                                      data-testid={`bar-invoice-row-${inv.id}`}
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                                    >
                                      <span className="font-mono text-white font-bold">
                                        Factura {inv.invoiceType} {inv.puntoVenta}-{inv.invoiceNumber}
                                      </span>
                                      <span className="text-slate-400">
                                        {formatDateBA(inv.issuedDate)}
                                        {inv.notes ? ` · ${inv.notes}` : ''}
                                      </span>
                                      <strong className="text-emerald-400 tabular-nums">
                                        {formatARS(inv.amountARS)}
                                      </strong>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-800">
                      <div className="text-xs text-slate-400">
                        {isCancelled ? (
                          <span className="inline-flex items-center gap-1.5 text-rose-400 font-semibold">
                            <Lock className="w-4 h-4" />
                            <span>Evento cancelado — sin liquidación</span>
                          </span>
                        ) : p.cachetPaid ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                            <CheckCircle className="w-4 h-4" />
                            <span>Cachet liquidado el {formatDateBA(p.cachetPaidAt || new Date().toISOString())}</span>
                          </span>
                        ) : !canLiquidateFinal ? (
                          <span
                            data-testid={`borderaux-liquidation-blocked-${p.id}`}
                            className="inline-flex items-center gap-1.5 text-rose-400 font-semibold"
                          >
                            <Lock className="w-4 h-4 shrink-0" />
                            <span>
                              {!extBorderaux.canLiquidate
                                ? extBorderaux.liquidationBlockReason ||
                                  'Liquidación bloqueada hasta confirmar reglas económicas.'
                                : cyoSettlement.lockReason}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-400 font-semibold">
                            <Clock className="w-4 h-4" />
                            <span>Liquidación pendiente de pago al músico</span>
                          </span>
                        )}
                      </div>

                      {!isCancelled && !p.cachetPaid && (
                        <button
                          type="button"
                          disabled={!canLiquidateFinal}
                          data-testid={`liquidate-cachet-btn-${p.id}`}
                          onClick={() => liquidateMusicianCachet(p.id)}
                          className={`min-h-[44px] px-4 py-2 rounded-xl font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5 self-start sm:self-auto ${
                            canLiquidateFinal
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-60'
                          }`}
                        >
                          <DollarSign className="w-4 h-4 stroke-[3]" />
                          <span className="tabular-nums">
                            Liquidar al Músico ({formatARS(extBorderaux.totalMusicianRemunerationARS)})
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB: MI ALTA & COBRO (BAR) */}
      {activeTab === 'cuenta_orden' && isVenue && !viewingTarget && currentVenue && (() => {
        const savedFiscal = venueFiscalProfiles[currentVenue.id];
        const barLocks = getVenueProfileLockState(savedFiscal);
        const isTestBar = TEST_ACCOUNTS.some(
          (acc) => acc.role === 'bar' && acc.entityId === currentVenue.id
        );
        const registrationLabel = isTestBar
          ? barLocks.complianceLocked
            ? 'Cuenta de prueba · Alta completa'
            : 'Cuenta de prueba · Alta liviana'
          : barLocks.mandateLocked && barLocks.complianceLocked
          ? 'Alta completa registrada'
          : barLocks.mandateLocked
          ? 'Alta liviana registrada'
          : 'Alta incompleta';

        return (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div
                data-testid="profile-bar-registration-summary"
                className="p-3.5 rounded-xl bg-slate-950/85 border border-slate-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <FileText className="w-4 h-4 text-amber-400" />
                    <span>Resumen de tu alta</span>
                  </div>
                  <span className="text-[11px] font-semibold text-amber-300">
                    {registrationLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] border-t border-slate-800/80 pt-2">
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <span className="text-slate-400">Declaración de anfitrión:</span>
                    {barLocks.mandateLocked ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                        <Lock className="w-3 h-3" /> Firmada · bloqueada
                      </span>
                    ) : (
                      <span className="font-semibold text-amber-300">Pendiente</span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <span className="text-slate-400">DDJJ de normativa:</span>
                    {barLocks.complianceLocked ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                        <Lock className="w-3 h-3" /> Firmada · bloqueada
                      </span>
                    ) : (
                      <span className="font-semibold text-amber-300">Pendiente (opcional)</span>
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {barLocks.complianceLocked
                    ? 'Podés editar tu foto, teléfono, cuenta de cobro, reglas de la casa y política de cancelación. El titular responsable, DNI, declaración de anfitrión y la DDJJ de normativa están bloqueados.'
                    : barLocks.mandateLocked
                    ? 'Podés editar tu foto, teléfono, cuenta de cobro, reglas, política de cancelación y completar Normativa y Seguridad. El titular responsable, DNI y la declaración de anfitrión están bloqueados.'
                    : 'Completá y guardá tu alta. Una vez aceptadas, la declaración de anfitrión y la DDJJ de normativa quedarán bloqueadas para edición.'}
                </p>
              </div>

              <AirbnbVenueOnboardingFields
                value={venueFiscalDraft}
                onChange={(next) => {
                  setVenueFiscalDraft(next);
                  setVenueFiscalFeedback(null);
                }}
                includeVenueDetails
                testIdPrefix="profile-bar-airbnb"
                locked={{
                  mandate: barLocks.mandateLocked,
                  compliance: barLocks.complianceLocked,
                }}
                showLockNotice
              />
              {venueFiscalFeedback && (
                <div
                  data-testid="profile-bar-airbnb-feedback"
                  className={`p-3 rounded-xl border text-xs font-semibold ${
                    venueFiscalFeedback.ok
                      ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {venueFiscalFeedback.msg}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid="profile-bar-airbnb-save"
                  onClick={() => {
                    const validation = validateVenueAirbnbOnboarding(venueFiscalDraft, {
                      requireVenueDetails: false,
                    });
                    if (!validation.ok) {
                      setVenueFiscalFeedback({ ok: false, msg: validation.errors[0] });
                      return;
                    }
                    const nowIso = new Date().toISOString();
                    const justSignedCompliance =
                      Boolean(venueFiscalDraft.complianceDeclarationAccepted) &&
                      !barLocks.complianceLocked;
                    saveVenueFiscalProfile(
                      createLightweightVenueRegistration({
                        ...venueFiscalDraft,
                        venueId: currentVenue.id,
                        ownerUserId: currentVenue.ownerBarId || currentVenue.id,
                        fallbackName: currentVenue.name,
                        photoUrl: resolveEventPhotoUrl(
                          venueFiscalDraft.photoUrl || currentVenue.coverPhoto,
                          DEFAULT_BAR_PHOTO
                        ),
                        address: String(venueFiscalDraft.address || currentVenue.address).trim(),
                        neighborhood: String(venueFiscalDraft.neighborhood || currentVenue.neighborhood).trim(),
                        capacity: Number(venueFiscalDraft.capacity || currentVenue.capacity || 80),
                        photoCount: Math.max(1, Number(venueFiscalDraft.photoCount || 1)),
                        houseRules: String(venueFiscalDraft.houseRules || '').trim(),
                        nowIso,
                        existing: savedFiscal,
                      })
                    );
                    setVenueFiscalFeedback({
                      ok: true,
                      msg: justSignedCompliance
                        ? 'Cambios guardados. La declaración jurada de normativa y sus datos asociados quedaron firmados y bloqueados.'
                        : 'Cambios del alta guardados correctamente.',
                    });
                  }}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Guardar cambios del alta</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB: MI ALTA & COBRO (MÚSICO) */}
      {activeTab === 'datos_confianza' && !isVenue && !viewingTarget && currentMusician && (() => {
        const savedTrust = musicianTrustProfiles[currentMusician.id];
        const musLocks = getMusicianProfileLockState(savedTrust);
        const isTestMusician = TEST_ACCOUNTS.some(
          (acc) => acc.role === 'musico' && acc.entityId === currentMusician.id
        );
        const registrationLabel = isTestMusician
          ? musLocks.trustLocked
            ? 'Cuenta de prueba · Alta liviana'
            : 'Cuenta de prueba · Alta incompleta'
          : musLocks.trustLocked
          ? 'Alta liviana registrada'
          : 'Alta incompleta';

        return (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div
                data-testid="profile-musician-registration-summary"
                className="p-3.5 rounded-xl bg-slate-950/85 border border-slate-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Resumen de tu alta</span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-300">
                    {registrationLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] border-t border-slate-800/80 pt-2">
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <span className="text-slate-400">Declaración de confianza:</span>
                    {musLocks.trustLocked ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                        <Lock className="w-3 h-3" /> Firmada · bloqueada
                      </span>
                    ) : (
                      <span className="font-semibold text-amber-300">Pendiente</span>
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {musLocks.trustLocked
                    ? 'Podés editar tu foto, teléfono, links, rider, cuenta de cobro y zona base. El responsable, DNI y la declaración de confianza están bloqueados.'
                    : 'Completá y guardá tu alta. Una vez aceptada, la declaración de confianza y tus datos de identidad quedarán bloqueados.'}
                </p>
              </div>

              <MusicianTrustPayoutFields
                value={musicianTrustDraft}
                onChange={(next) => {
                  setMusicianTrustDraft(next);
                  setMusicianTrustFeedback(null);
                }}
                testIdPrefix="profile-musician-trust"
                locked={{ trust: musLocks.trustLocked }}
                showLockNotice
              />
              {musicianTrustFeedback && (
                <div
                  data-testid="profile-musician-trust-feedback"
                  className={`p-3 rounded-xl border text-xs font-semibold ${
                    musicianTrustFeedback.ok
                      ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {musicianTrustFeedback.msg}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid="profile-musician-trust-save"
                  onClick={() => {
                    const validation = validateMusicianTrustProfile(musicianTrustDraft);
                    if (!validation.ok) {
                      setMusicianTrustFeedback({ ok: false, msg: validation.errors[0] });
                      return;
                    }
                    const justSignedTrust =
                      Boolean(musicianTrustDraft.trustAccepted) && !musLocks.trustLocked;
                    saveMusicianTrustProfile(
                      createLightweightMusicianRegistration({
                        ...musicianTrustDraft,
                        musicianId: currentMusician.id,
                        ownerUserId: currentMusician.id,
                        fallbackName: currentMusician.stageName,
                        photoUrl: resolveEventPhotoUrl(
                          musicianTrustDraft.photoUrl ||
                            currentMusician.photos?.[0] ||
                            currentMusician.avatarUrl,
                          DEFAULT_MUSICIAN_PHOTO
                        ),
                        existing: savedTrust,
                      })
                    );
                    setMusicianTrustFeedback({
                      ok: true,
                      msg: justSignedTrust
                        ? 'Cambios guardados. Tu declaración de confianza y datos de identidad quedaron bloqueados.'
                        : 'Cambios del alta y cuenta de cobro guardados correctamente.',
                    });
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Guardar cambios del alta</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 5: MIS ENLACES DE ESCUCHA RÁPIDA & INPUT LIST (MÚSICO) */}
      {activeTab === 'links_musica' && !isVenue && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Headphones className="w-5 h-5 text-amber-400" />
                <span>Enlaces de Escucha Rápida & Rider del Músico</span>
              </h3>
              <p className="text-xs text-slate-400">
                Compartí tu música directamente vía Spotify, YouTube o Bandcamp (sin archivos de video pesados) y configurá tu lista de canales (Input List).
              </p>
            </div>

            {musicianSavedSuccess && (
              <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>¡Perfil musical y rider guardados exitosamente! Ya se aplicaron a tus postulaciones.</span>
              </div>
            )}

            {/* Streaming Links */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Enlaces a Plataformas de Música
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1.5">
                    <Disc3 className="w-3.5 h-3.5" />
                    <span>Link Spotify (Artista / Track)</span>
                  </label>
                  <input
                    type="url"
                    value={musicianLinks.spotifyUrl || ''}
                    onChange={(e) => setMusicianLinks({ ...musicianLinks, spotifyUrl: e.target.value })}
                    placeholder="https://open.spotify.com/artist/..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-rose-400 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5" />
                    <span>Link YouTube (Video / Canal)</span>
                  </label>
                  <input
                    type="url"
                    value={musicianLinks.youtubeUrl || ''}
                    onChange={(e) => setMusicianLinks({ ...musicianLinks, youtubeUrl: e.target.value })}
                    placeholder="https://youtube.com/watch?v=..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-cyan-400 flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5" />
                    <span>Link Bandcamp / Soundcloud</span>
                  </label>
                  <input
                    type="url"
                    value={musicianLinks.bandcampUrl || ''}
                    onChange={(e) => setMusicianLinks({ ...musicianLinks, bandcampUrl: e.target.value })}
                    placeholder="https://tu-banda.bandcamp.com"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* Input List / Stage Plot */}
            <div className="space-y-3 pt-3 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 text-amber-400" />
                    <span>Input List & Canales de Escenario (Rider de Sonido)</span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Especificá canales para que el sonidista del bar arme la consola antes de la prueba.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextCh = musicianInputList.length + 1;
                    setMusicianInputList([
                      ...musicianInputList,
                      { channel: nextCh, instrument: '', micOrDI: 'Micrófono', notes: '' },
                    ]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-bold text-xs transition-colors"
                >
                  ＋ Agregar Canal
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-950 text-slate-400 font-bold uppercase text-[10px] border-b border-slate-800">
                    <tr>
                      <th className="p-2.5 w-14 text-center">Ch</th>
                      <th className="p-2.5">Instrumento / Voz</th>
                      <th className="p-2.5 w-48">Conexión (Mic / DI)</th>
                      <th className="p-2.5">Notas / Efectos</th>
                      <th className="p-2.5 w-12 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900">
                    {musicianInputList.map((ch, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/40">
                        <td className="p-2.5 text-center font-bold text-amber-400">
                          {ch.channel}
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={ch.instrument}
                            onChange={(e) => {
                              const updated = [...musicianInputList];
                              updated[idx].instrument = e.target.value;
                              setMusicianInputList(updated);
                            }}
                            placeholder="Ej: Voz Principal"
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                          />
                        </td>
                        <td className="p-2.5">
                          <select
                            value={ch.micOrDI}
                            onChange={(e) => {
                              const updated = [...musicianInputList];
                              updated[idx].micOrDI = e.target.value as MusicianInputChannel['micOrDI'];
                              setMusicianInputList(updated);
                            }}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                          >
                            <option value="Micrófono">Micrófono</option>
                            <option value="Caja Directa (DI)">Caja Directa (DI)</option>
                            <option value="Línea Estéreo">Línea Estéreo</option>
                            <option value="Propio">Propio</option>
                          </select>
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={ch.notes || ''}
                            onChange={(e) => {
                              const updated = [...musicianInputList];
                              updated[idx].notes = e.target.value;
                              setMusicianInputList(updated);
                            }}
                            placeholder="Ej: Reverb suave / Monitor piso"
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                          />
                        </td>
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = musicianInputList
                                .filter((_, i) => i !== idx)
                                .map((item, i) => ({ ...item, channel: i + 1 }));
                              setMusicianInputList(updated);
                            }}
                            className="text-slate-400 hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (currentMusician) {
                      updateMusicianMusicLinks(currentMusician.id, musicianLinks, musicianInputList);
                      setMusicianSavedSuccess(true);
                      setTimeout(() => setMusicianSavedSuccess(false), 3000);
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Guardar Enlaces & Rider de Canales</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cerrar sesión */}
      {onSignOut && !viewingTarget && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 flex items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
              <LogOut className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-white truncate">
                Sesión iniciada como {userDisplayName}
              </h4>
              <p className="text-[11px] text-slate-400 truncate">
                Cerrá tu sesión actual de forma segura.
              </p>
            </div>
          </div>
          <button
            onClick={onSignOut}
            className="px-3.5 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 text-rose-300 hover:text-rose-200 font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      )}

      {/* Modal de Control de Puerta y Check-in QR */}
      <BarDoorCheckInModal
        isOpen={showDoorCheckInModal}
        onClose={() => setShowDoorCheckInModal(false)}
      />
    </div>
  );
};
