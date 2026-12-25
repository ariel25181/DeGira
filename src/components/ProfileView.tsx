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
  ChevronDown,
  ChevronUp,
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
  Plus,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatARS, formatDateBA } from '../utils/bookingLogic.ts';
import { getPendingReviewsForRole } from '../utils/reviewEligibility.ts';
import {
  EVENT_DISPLAY_STATE_LABELS,
  EVENT_DISPLAY_STATE_ORDER,
  buildBarProfileEventsCascade,
  buildMusicianInteractionsCascade,
  buildSpectatorReservationsCascade,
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
import { formatEventOrBidRemuneration } from '../utils/musicianOpportunities.ts';
import {
  buildDefaultEventDemoLinks,
  classifyDemoLinkPlatform,
} from '../utils/eventDemoLinks.ts';
import { CascadingDropdownBar } from './common/CascadingDropdownBar.tsx';
import { MercadoPagoPaymentPanel } from './common/MercadoPagoPaymentPanel.tsx';
import { AirbnbVenueOnboardingFields } from './common/AirbnbVenueOnboardingFields.tsx';
import { MusicianTrustPayoutFields } from './common/MusicianTrustPayoutFields.tsx';
import { CreationStepHeader } from './common/CreationStepHeader.tsx';
import { CreationStepGuide } from './common/CreationStepGuide.tsx';
import { ModalBackButton } from './common/ModalBackButton.tsx';
import {
  UserPassIllustration,
  VinylHeartIllustration,
  LocationStageIllustration,
  VenueStageIllustration,
  MusicianProfileIllustration,
} from './common/ActionIllustrations.tsx';
import { canPayReservationWithMercadoPago } from '../utils/mercadoPago.ts';
import { DEFAULT_CANCELLATION_POLICY } from '../config/platformConfig.ts';
import {
  AIRBNB_POLICY_DETAILS,
  calculateAirbnbTicketRefund,
  createLightweightMusicianRegistration,
  createLightweightVenueRegistration,
  getEventStartDateTimeMs,
  getMusicianProfileLockState,
  getVenueProfileLockState,
  validateMusicianTrustProfile,
  validateVenueAirbnbOnboarding,
  type AirbnbCancellationTier,
  type MusicianTrustProfile,
  type VenueFiscalProfile,
} from '../domain/cuentaYOrdenRules.ts';
import {
  DEFAULT_BAR_PHOTO,
  DEFAULT_MUSICIAN_PHOTO,
  resolveEventPhotoUrl,
} from '../utils/eventPhoto.ts';
import {
  buildUnifiedReputationSummary,
  formatReputationCount,
  formatReputationScore,
} from '../utils/reputationDisplay.ts';
import { TEST_ACCOUNTS } from '../data/testAccounts.ts';
import { MusicGenre, NeighborhoodBA, PublicEventReservation, MusicianInputChannel, MusicianMusicLinks, EventProposal } from '../types/index.ts';
import { UploadReceiptModal } from './modals/UploadReceiptModal.tsx';
import { BarDoorCheckInModal } from './modals/BarDoorCheckInModal.tsx';
import { EventBorderauxModal } from './modals/EventBorderauxModal.tsx';
import { ReputationReviewsModal } from './modals/ReputationReviewsModal.tsx';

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
    cancelPublicEventReservation,
    updatePublicUserProfile,
    spectatorBenefits,
    updateMusicianMusicLinks,
    updateVenueDetails,
    venueFiscalProfiles,
    musicianTrustProfiles,
    saveVenueFiscalProfile,
    saveMusicianTrustProfile,
    reviews360,
    setActiveMusicianId,
    setActiveVenueId,
    resetAllData,
  } = useApp();

  // Spectator tabs (strictly isolated: Reservas, Por Calificar, Mis Datos — persisted)
  const [spectatorTab, setSpectatorTab] = useState<'reservas' | 'pendientes_calificar' | 'preferencias'>(() => {
    try {
      const saved = localStorage.getItem('degira:profile_spectator_tab');
      if (saved === 'reservas' || saved === 'pendientes_calificar' || saved === 'preferencias') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'reservas';
  });
  useEffect(() => {
    try {
      localStorage.setItem('degira:profile_spectator_tab', spectatorTab);
    } catch {
      // ignore storage errors
    }
  }, [spectatorTab]);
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
  const [expandedSpectatorResIds, setExpandedSpectatorResIds] = useState<Record<string, boolean>>({});
  const [expandedMusicianProfileEventIds, setExpandedMusicianProfileEventIds] = useState<Record<string, boolean>>({});
  const [activeSpectatorStepId, setActiveSpectatorStepId] = useState<string | null>(null);
  const [confirmedSpectatorSteps, setConfirmedSpectatorSteps] = useState<Record<string, boolean>>({});
  const [editingSpectatorStepId, setEditingSpectatorStepId] = useState<string | null>(null);
  const [touchedSpectatorSteps, setTouchedSpectatorSteps] = useState<Record<string, boolean>>({});

  // Upload receipt & Mercado Pago checkout modal state
  const [selectedResForUpload, setSelectedResForUpload] = useState<PublicEventReservation | null>(null);
  const [selectedResForMercadoPago, setSelectedResForMercadoPago] = useState<PublicEventReservation | null>(null);
  const [doorCheckInEvent, setDoorCheckInEvent] = useState<{ id: string; title: string } | null>(null);
  const [borderauxEventId, setBorderauxEventId] = useState<string | null>(null);
  const [reputationModal, setReputationModal] = useState<{
    open: boolean;
    categoryKey: string | null;
  }>({ open: false, categoryKey: null });

  // Reject receipt prompt
  const [rejectingResId, setRejectingResId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');

  // Musician / Venue tabs (persisted per role)
  const [activeTab, setActiveTab] = useState<
    | 'reviews'
    | 'backline'
    | 'musica_publica'
    | 'eventos_estados'
    | 'eventos_interacciones'
    | 'comprobantes'
    | 'cuenta_orden'
    | 'links_musica'
    | 'datos_confianza'
  >(() => {
    try {
      const saved = localStorage.getItem(`degira:profile_inner_tab:${role}`);
      const validTabs = [
        'reviews',
        'backline',
        'musica_publica',
        'eventos_estados',
        'eventos_interacciones',
        'comprobantes',
        'cuenta_orden',
        'links_musica',
        'datos_confianza',
      ];
      if (saved && validTabs.includes(saved)) {
        return saved as
          | 'reviews'
          | 'backline'
          | 'musica_publica'
          | 'eventos_estados'
          | 'eventos_interacciones'
          | 'comprobantes'
          | 'cuenta_orden'
          | 'links_musica'
          | 'datos_confianza';
      }
    } catch {
      // ignore storage errors
    }
    return 'reviews';
  });
  useEffect(() => {
    try {
      localStorage.setItem(`degira:profile_inner_tab:${role}`, activeTab);
    } catch {
      // ignore storage errors
    }
  }, [role, activeTab]);
  const [barProfileEventFilter, setBarProfileEventFilter] = useState<'todos' | EventDisplayState>('todos');
  const [barProfileEventIdFilter, setBarProfileEventIdFilter] = useState<string>('todos');
  const [barProfileBidStatusFilter, setBarProfileBidStatusFilter] = useState<BarBidsFilterState>('todas');
  const [musicianProfileVenueFilter, setMusicianProfileVenueFilter] = useState<string>('todos');
  const [musicianProfileEventStateFilter, setMusicianProfileEventStateFilter] = useState<'todos' | EventDisplayState>('todos');
  const [musicianProfileEventIdFilter, setMusicianProfileEventIdFilter] = useState<string>('todos');
  const [musicianProfileStatusFilter, setMusicianProfileStatusFilter] = useState<MusicianBidFilterState>('todas');
  const [paymentConfirmBanner, setPaymentConfirmBanner] = useState<string | null>(null);

  // Editable Backline & Sala (Bar)
  const [backlineDraft, setBacklineDraft] = useState<string[]>([]);
  const [newBacklineItem, setNewBacklineItem] = useState<string>('');
  const [acousticsDraft, setAcousticsDraft] = useState<string>('');
  const [hospitalityDraft, setHospitalityDraft] = useState<string>('');
  const [backlineSavedFeedback, setBacklineSavedFeedback] = useState<boolean>(false);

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

  const TEST_PAYOUT_BANK_DEFAULTS: Record<
    string,
    { payoutBankName: string; payoutBankAccountType: 'caja_ahorro'; payoutCbuOrAlias: string }
  > = {
    'venue-1': {
      payoutBankName: 'Banco Santander',
      payoutBankAccountType: 'caja_ahorro',
      payoutCbuOrAlias: 'bar.test1.banco',
    },
    'venue-2': {
      payoutBankName: 'Banco Galicia',
      payoutBankAccountType: 'caja_ahorro',
      payoutCbuOrAlias: 'bar.test2.banco',
    },
    'mus-1': {
      payoutBankName: 'Banco Santander',
      payoutBankAccountType: 'caja_ahorro',
      payoutCbuOrAlias: 'musico1.banco',
    },
    'mus-2': {
      payoutBankName: 'Banco Santander',
      payoutBankAccountType: 'caja_ahorro',
      payoutCbuOrAlias: 'musico2.banco',
    },
  };

  const TEST_PAYOUT_MP_DEFAULTS: Record<string, string> = {
    'venue-1': 'bar.test1.mp',
    'venue-2': 'bar.test2.mp',
    'mus-1': 'musico1.mp',
    'mus-2': 'musico2.mp',
  };

  const applyTestPayoutSwitchDefaults = <T extends { payoutAccountType?: 'mercadopago' | 'banco'; payoutBankName?: string; payoutBankAccountType?: 'caja_ahorro' | 'cuenta_corriente'; payoutCbuOrAlias?: string }>(
    entityId: string,
    prev: T,
    next: T,
    fallbackEntityId?: string
  ): T => {
    const bankDef =
      TEST_PAYOUT_BANK_DEFAULTS[entityId] ||
      (fallbackEntityId ? TEST_PAYOUT_BANK_DEFAULTS[fallbackEntityId] : undefined);
    const mpDef =
      TEST_PAYOUT_MP_DEFAULTS[entityId] ||
      (fallbackEntityId ? TEST_PAYOUT_MP_DEFAULTS[fallbackEntityId] : undefined);
    if (!bankDef || !mpDef) return next;
    const prevType = prev.payoutAccountType || 'mercadopago';
    const nextType = next.payoutAccountType || 'mercadopago';
    if (nextType === 'banco' && prevType !== 'banco') {
      const currentAlias = String(next.payoutCbuOrAlias || '').trim();
      return {
        ...next,
        payoutBankName: next.payoutBankName || bankDef.payoutBankName,
        payoutBankAccountType: next.payoutBankAccountType || bankDef.payoutBankAccountType,
        payoutCbuOrAlias:
          !currentAlias || currentAlias.toLowerCase().endsWith('.mp')
            ? bankDef.payoutCbuOrAlias
            : currentAlias,
      };
    }
    if (nextType === 'mercadopago' && prevType === 'banco') {
      const currentAlias = String(next.payoutCbuOrAlias || '').trim();
      return {
        ...next,
        payoutCbuOrAlias:
          !currentAlias || currentAlias.toLowerCase().endsWith('.banco')
            ? mpDef
            : currentAlias,
      };
    }
    return next;
  };

  useEffect(() => {
    if (currentPublicUser) {
      setCustomNameInput(currentPublicUser.name || userDisplayName);
      setCustomEmailInput(currentPublicUser.email || 'publico1@degira.com.ar');
      setCustomPhoneInput(
        currentPublicUser.phone ||
          (currentPublicUser.id === 'user-pub-2' ? '+54 9 11 5566-8899' : '+54 9 11 5566-7788')
      );
      if (currentPublicUser.favoriteGenres?.length) {
        setSelectedGenres(currentPublicUser.favoriteGenres);
      }
      if (currentPublicUser.preferredNeighborhoods?.length) {
        setSelectedHoods(currentPublicUser.preferredNeighborhoods);
      }
    }
  }, [currentPublicUser?.id, currentPublicUser?.email, currentPublicUser?.phone, userDisplayName]);

  useEffect(() => {
    if (currentMusician) {
      setMusicianLinks(currentMusician.musicLinks || { spotifyUrl: '', youtubeUrl: '', bandcampUrl: '' });
      setMusicianInputList(currentMusician.defaultInputList || []);
      const existingTrust = musicianTrustProfiles[currentMusician.id];
      const bankDef = TEST_PAYOUT_BANK_DEFAULTS[currentMusician.id];
      const fallbackMusPhoto = resolveEventPhotoUrl(
        existingTrust?.photoUrl || currentMusician.photos?.[0] || currentMusician.avatarUrl,
        DEFAULT_MUSICIAN_PHOTO
      );
      setMusicianTrustDraft(
        existingTrust
          ? {
              ...existingTrust,
              photoUrl: fallbackMusPhoto,
              streamingOrSocialUrl:
                existingTrust.streamingOrSocialUrl ||
                currentMusician.musicLinks?.spotifyUrl ||
                currentMusician.instagramHandle ||
                '',
              technicalRiderSummary:
                existingTrust.technicalRiderSummary || currentMusician.technicalRider || '',
              payoutCuil:
                existingTrust.payoutCuil ||
                (currentMusician.id === 'mus-1'
                  ? '20-33444555-3'
                  : currentMusician.id === 'mus-2'
                  ? '20-34555666-7'
                  : ''),
              fiscalCondition:
                existingTrust.fiscalCondition ||
                (currentMusician.id === 'mus-1' || currentMusician.id === 'mus-2'
                  ? 'monotributo'
                  : undefined),
              ...(existingTrust.payoutAccountType === 'banco' && bankDef
                ? {
                    payoutBankName: existingTrust.payoutBankName || bankDef.payoutBankName,
                    payoutBankAccountType:
                      existingTrust.payoutBankAccountType || bankDef.payoutBankAccountType,
                  }
                : {}),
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
      const bankDef =
        TEST_PAYOUT_BANK_DEFAULTS[currentVenue.id] ||
        (currentVenue.ownerBarId ? TEST_PAYOUT_BANK_DEFAULTS[currentVenue.ownerBarId] : undefined) ||
        TEST_PAYOUT_BANK_DEFAULTS['venue-1'];
      const fallbackVenuePhoto = resolveEventPhotoUrl(
        existingFiscal?.photoUrl || currentVenue.coverPhoto || currentVenue.photos?.[0],
        DEFAULT_BAR_PHOTO
      );
      setVenueFiscalDraft(
        existingFiscal
          ? {
              ...existingFiscal,
              photoUrl: fallbackVenuePhoto,
              houseRules: existingFiscal.houseRules || currentVenue.hospitality || '',
              address: existingFiscal.address || currentVenue.address,
              neighborhood: existingFiscal.neighborhood || currentVenue.neighborhood,
              capacity: existingFiscal.capacity || currentVenue.capacity,
              payoutCbuOrAlias: existingFiscal.payoutCbuOrAlias || currentVenue.venueCbuAlias || '',
              ...(existingFiscal.payoutAccountType === 'banco' && bankDef
                ? {
                    payoutBankName: existingFiscal.payoutBankName || bankDef.payoutBankName,
                    payoutBankAccountType:
                      existingFiscal.payoutBankAccountType || bankDef.payoutBankAccountType,
                  }
                : {}),
              defaultCancellationPolicy:
                existingFiscal.defaultCancellationPolicy ||
                currentVenue.cancellationPolicy ||
                DEFAULT_CANCELLATION_POLICY,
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
    setBacklineSavedFeedback(false);
  }, [currentVenue?.id]);

  useEffect(() => {
    if (currentVenue) {
      setBacklineDraft(Array.isArray(currentVenue.backline) ? [...currentVenue.backline] : []);
      setAcousticsDraft(currentVenue.acousticCharacteristics || '');
      setHospitalityDraft(currentVenue.hospitality || '');
      setNewBacklineItem('');
    }
  }, [currentVenue?.id, currentVenue?.backline, currentVenue?.acousticCharacteristics, currentVenue?.hospitality]);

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
    ctx.fillText('Circuito de Música en Vivo & Anfitriones de Buenos Aires', 50, 105);

    // Body content
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(res.eventTitle, 50, 180);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px sans-serif';
    ctx.fillText('Anfitrión / Espacio:', 50, 225);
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
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4 sm:space-y-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={currentPublicUser?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'}
              alt={userDisplayName}
              className="w-14 h-14 rounded-full object-cover border border-slate-700 shadow-sm shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold text-white break-words leading-tight font-display">
                  {userDisplayName}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0">
                  Público General
                </span>
              </div>
              <p className="text-xs text-slate-400 break-all mt-0.5">
                {currentPublicUser?.email || 'publico1@degira.com.ar'}
              </p>
              <div className="flex items-center gap-2 mt-1 text-[11px]">
                <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Cuenta Verificada (24hs)</span>
                </span>
              </div>
            </div>
          </div>

          {/* Sub Navigation Tabs */}
          {(() => {
            const spectatorReservationsTotal = publicEventReservations.length + reservations.length;
            return (
              <div className="grid grid-cols-3 p-1 bg-slate-950 rounded-2xl border border-slate-800 text-[11px] sm:text-xs font-bold gap-1">
                <button
                  type="button"
                  onClick={() => setSpectatorTab('reservas')}
                  className={`min-h-[48px] sm:min-h-[40px] py-2 px-1 sm:px-2.5 rounded-xl transition-all flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 leading-tight text-center ${
                    spectatorTab === 'reservas'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <Ticket className={`w-3.5 h-3.5 shrink-0 ${spectatorTab === 'reservas' ? 'text-slate-950' : 'text-amber-400'}`} />
                    {spectatorReservationsTotal > 0 && (
                      <span
                        className={`sm:hidden px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none tabular-nums ${
                          spectatorTab === 'reservas'
                            ? 'bg-slate-950/20 text-slate-950'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {spectatorReservationsTotal}
                      </span>
                    )}
                  </span>
                  <span className="whitespace-nowrap">Mis Reservas</span>
                  {spectatorReservationsTotal > 0 && (
                    <span
                      className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none tabular-nums shrink-0 ${
                        spectatorTab === 'reservas'
                          ? 'bg-slate-950/20 text-slate-950'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {spectatorReservationsTotal}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSpectatorTab('pendientes_calificar')}
                  className={`min-h-[48px] sm:min-h-[40px] py-2 px-1 sm:px-2.5 rounded-xl transition-all flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 leading-tight text-center ${
                    spectatorTab === 'pendientes_calificar'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Star className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Por Calificar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSpectatorTab('preferencias')}
                  className={`min-h-[48px] sm:min-h-[40px] py-2 px-1 sm:px-2.5 rounded-xl transition-all flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 leading-tight text-center ${
                    spectatorTab === 'preferencias'
                      ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Music className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap">Mis Datos</span>
                </button>
              </div>
            );
          })()}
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
              <div className="flex items-center">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Ticket className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Historial de Reservas por Evento y Estado</span>
                </h3>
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
                    Entrá a la Cartelera de Buenos Aires para reservar tu lugar. Al reservar tenés 8 minutos para realizar el pago al código del anfitrión y subir el comprobante.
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

                                const isResExpanded = Boolean(expandedSpectatorResIds[res.id]);
                                const createdTimeLabel = (() => {
                                  const dt = new Date(res.createdAt);
                                  if (Number.isNaN(dt.getTime())) return '';
                                  return dt.toLocaleDateString('es-AR', {
                                    day: '2-digit',
                                    month: '2-digit',
                                  });
                                })();
                                const statusLabel =
                                  res.status === 'confirmada'
                                    ? 'Confirmada'
                                    : res.status === 'comprobante_subido'
                                    ? 'En revisión'
                                    : res.status === 'pendiente_pago' && !isExpired
                                    ? `Pendiente (${min}:${sec < 10 ? `0${sec}` : sec})`
                                    : isExpired
                                    ? 'Expirada'
                                    : sg.bucket === 'rechazada'
                                    ? 'Rechazada'
                                    : 'Cancelada';
                                const statusBadgeCls =
                                  res.status === 'confirmada'
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                    : res.status === 'comprobante_subido'
                                    ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                                    : res.status === 'pendiente_pago' && !isExpired
                                    ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                    : 'bg-rose-500/15 border-rose-500/30 text-rose-300';

                                return (
                                  <div
                                    key={res.id}
                                    data-testid={`spectator-res-card-${res.id}`}
                                    className={`bg-slate-950/70 border rounded-2xl overflow-hidden ${
                                      res.status === 'confirmada'
                                        ? 'border-emerald-500/30'
                                        : res.status === 'comprobante_subido'
                                        ? 'border-cyan-500/30'
                                        : isExpired || res.status === 'cancelada'
                                        ? 'border-slate-800 opacity-85'
                                        : 'border-amber-500/30'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      data-testid={`spectator-res-summary-${res.id}`}
                                      aria-expanded={isResExpanded}
                                      onClick={() =>
                                        setExpandedSpectatorResIds((prev) => ({
                                          ...prev,
                                          [res.id]: !prev[res.id],
                                        }))
                                      }
                                      className="w-full p-3.5 sm:px-4 flex items-center gap-3 text-left hover:bg-slate-900/60 transition-colors"
                                    >
                                      <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-sm font-extrabold text-white truncate">
                                            {res.eventTitle}
                                          </span>
                                          <span
                                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-black uppercase shrink-0 ${statusBadgeCls}`}
                                          >
                                            {statusLabel}
                                          </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
                                          <span className="whitespace-nowrap">
                                            {formatDateBA(res.eventDate)} · {res.eventStartTime} hs
                                          </span>
                                          <span className="text-slate-600">•</span>
                                          <span className="whitespace-nowrap">{res.partySize} pers.</span>
                                          <span className="text-slate-600">•</span>
                                          <span className="font-bold text-white whitespace-nowrap">
                                            {res.totalARS === 0 ? 'Gratis' : formatARS(res.totalARS)}
                                          </span>
                                          <span className="text-slate-600">•</span>
                                          <span className="font-mono font-bold text-amber-400 whitespace-nowrap">
                                            {res.eventCode}
                                          </span>
                                          {createdTimeLabel && (
                                            <>
                                              <span className="text-slate-600">•</span>
                                              <span className="text-slate-400 font-mono text-[10px] whitespace-nowrap">
                                                {createdTimeLabel}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                      <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 shrink-0">
                                        {isResExpanded ? (
                                          <ChevronUp className="w-4 h-4" />
                                        ) : (
                                          <ChevronDown className="w-4 h-4" />
                                        )}
                                      </span>
                                    </button>

                                    {isResExpanded && (
                                    <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-3">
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
                                                : 'Pago Confirmado por el Anfitrión'}
                                            </span>
                                          </div>
                                        )}

                                        {res.status === 'comprobante_subido' && (
                                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-bold">
                                            <Clock className="w-3.5 h-3.5 text-cyan-400" />
                                            <span>Comprobante en Revisión por el Anfitrión</span>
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
                                          Código que le da el anfitrión para pagar:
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
                                            El anfitrión recibió tu alerta y está revisando la acreditación.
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
                                              title="Descargar imagen del pase oficial para mostrar en el ingreso sin señal"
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
                                            alt="Código QR de Acceso"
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
                                    )}
                                  </div>
                                );
                              })}

                              {/* Legacy Direct Mercado Pago Reservations in this Status */}
                              {sg.legacyReservations.map((res) => {
                                const isLegacyExpanded = Boolean(expandedSpectatorResIds[res.id]);
                                const legacyDateLabel = (() => {
                                  const dt = new Date(res.createdAt);
                                  if (Number.isNaN(dt.getTime())) return '';
                                  return dt.toLocaleDateString('es-AR', {
                                    day: '2-digit',
                                    month: '2-digit',
                                  });
                                })();
                                return (
                                <div
                                  key={res.id}
                                  data-testid={`spectator-legacy-res-card-${res.id}`}
                                  className="bg-slate-950/70 border border-slate-800 rounded-2xl overflow-hidden shadow-lg"
                                >
                                  <button
                                    type="button"
                                    data-testid={`spectator-legacy-res-summary-${res.id}`}
                                    aria-expanded={isLegacyExpanded}
                                    onClick={() =>
                                      setExpandedSpectatorResIds((prev) => ({
                                        ...prev,
                                        [res.id]: !prev[res.id],
                                      }))
                                    }
                                    className="w-full p-3.5 sm:px-4 flex items-center gap-3 text-left hover:bg-slate-900/60 transition-colors"
                                  >
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-sm font-extrabold text-white truncate">
                                          {res.showTitle || res.musicianName}
                                        </span>
                                        <span
                                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-black uppercase shrink-0 ${
                                            res.paymentStatus === 'pagado_mp'
                                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                              : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                          }`}
                                        >
                                          {res.paymentStatus === 'pagado_mp' ? 'Confirmada' : 'Pendiente'}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
                                        <span className="whitespace-nowrap">
                                          {formatDateBA(res.showDate)} · {res.showTime}
                                        </span>
                                        <span className="text-slate-600">•</span>
                                        <span className="whitespace-nowrap">{res.partySize} pers.</span>
                                        <span className="text-slate-600">•</span>
                                        <span className="font-bold text-white whitespace-nowrap">
                                          {formatARS(res.totalARS)}
                                        </span>
                                        <span className="text-slate-600">•</span>
                                        <span className="font-mono font-bold text-amber-400 whitespace-nowrap">
                                          {res.reservationCode}
                                        </span>
                                        {legacyDateLabel && (
                                          <>
                                            <span className="text-slate-600">•</span>
                                            <span className="text-slate-400 font-mono text-[10px] whitespace-nowrap">
                                              {legacyDateLabel}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                    <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 shrink-0">
                                      {isLegacyExpanded ? (
                                        <ChevronUp className="w-4 h-4" />
                                      ) : (
                                        <ChevronDown className="w-4 h-4" />
                                      )}
                                    </span>
                                  </button>

                                  {isLegacyExpanded && (
                                  <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-3">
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
                                  )}
                                </div>
                                );
                              })}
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
                    Eventos y Anfitriones Pendientes de Calificar
                  </h3>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Las calificaciones 360° solo están disponibles <strong className="text-amber-400">2 horas después de finalizado</strong> cada evento. Calificá la experiencia con el anfitrión y la actuación de los músicos para desbloquear cupones de descuento.
                </p>
              </div>

              {pendingItems.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-2">
                  <div className="text-3xl">⭐</div>
                  <h4 className="text-sm font-bold text-white">No tenés eventos pendientes de calificación</h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Cuando finalice un evento con tu entrada confirmada y hayan pasado 2 horas desde el cierre, aparecerá aquí para calificar al anfitrión y a los músicos.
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
                              <span>Calificar Anfitrión & Músicos</span>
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
        {spectatorTab === 'preferencias' && (() => {
          const contactValid = Boolean(
            customNameInput.trim() && customEmailInput.trim() && customPhoneInput.trim()
          );
          const genresValid = selectedGenres.length > 0;
          const hoodsValid = selectedHoods.length > 0;
          const contactDone = Boolean(confirmedSpectatorSteps['spec-step-datos'] && contactValid);
          const genresDone = Boolean(confirmedSpectatorSteps['spec-step-generos'] && genresValid);
          const hoodsDone = Boolean(confirmedSpectatorSteps['spec-step-barrios'] && hoodsValid);
          const spectatorSteps = [
            { id: 'spec-step-datos', step: 1, label: 'Tus datos', completed: contactDone },
            { id: 'spec-step-generos', step: 2, label: 'Géneros', completed: genresDone },
            { id: 'spec-step-barrios', step: 3, label: 'Barrios', completed: hoodsDone },
          ];
          const nextSpectatorStepId =
            (editingSpectatorStepId &&
              spectatorSteps.find((s) => s.id === editingSpectatorStepId && !s.completed)?.id) ||
            spectatorSteps.find((s) => !s.completed)?.id;
          const expandedStepId = activeSpectatorStepId;
          const toggleSpectatorStep = (id: string) => {
            setActiveSpectatorStepId((prev) => (prev === id ? null : id));
          };
          const jumpToSpectatorStep = (id: string) => {
            setActiveSpectatorStepId(id);
            setTimeout(() => {
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 40);
          };
          const confirmSpectatorStep = (id: string) => {
            if (id === 'spec-step-datos') {
              updatePublicUserProfile({
                name: customNameInput.trim() || userDisplayName,
                email: customEmailInput.trim(),
                phone: customPhoneInput.trim(),
              });
              setUserDataSavedFeedback(true);
              setTimeout(() => setUserDataSavedFeedback(false), 2500);
            }
            const nextConfirmed = { ...confirmedSpectatorSteps, [id]: true };
            setConfirmedSpectatorSteps(nextConfirmed);
            setEditingSpectatorStepId((prev) => (prev === id ? null : prev));
            setActiveSpectatorStepId((prev) => (prev === id ? null : prev));
          };
          const markSpectatorTouched = (id: string) => {
            setTouchedSpectatorSteps((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
          };
          const spectatorTouchHandlers = (id: string) => ({
            onInputCapture: () => markSpectatorTouched(id),
            onChangeCapture: () => markSpectatorTouched(id),
            onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
              if ((e.target as HTMLElement).closest('button, input, select, textarea')) {
                markSpectatorTouched(id);
              }
            },
          });
          const editSpectatorStep = (id: string) => {
            setConfirmedSpectatorSteps((prev) => ({ ...prev, [id]: false }));
            setEditingSpectatorStepId(id);
            setActiveSpectatorStepId(id);
            setTimeout(() => {
              document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 40);
          };
          const stepCardClass = (done: boolean, isHighlighted: boolean) =>
            `scroll-mt-4 rounded-2xl border overflow-hidden transition-colors ${
              isHighlighted
                ? 'bg-amber-500/[0.05] border-amber-400/75 ring-1 ring-inset ring-amber-400/25'
                : done
                ? 'bg-slate-950/70 border-emerald-500/35'
                : 'bg-slate-950/70 border-slate-800'
            }`;

          return (
          <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
            <div className="p-4 sm:p-5 flex items-center gap-3 border-b border-slate-800">
              <div className="w-10 h-10 rounded-xl bg-slate-950/90 border border-sky-400/35 flex items-center justify-center shrink-0 shadow-sm">
                <UserPassIllustration className="w-7 h-7" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-white leading-tight">
                  Mi Perfil y Preferencias Porteñas
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Seguí los pasos para tener tus alertas y recomendaciones listas.
                </p>
              </div>
            </div>

            <CreationStepGuide
              steps={spectatorSteps}
              onJumpToStep={jumpToSpectatorStep}
              activeStepId={editingSpectatorStepId}
              completedText="¡Perfil completo y listo!"
            />

            <div className="p-4 sm:p-5 space-y-3">
              {/* PASO 1: DATOS PERSONALES DEL ESPECTADOR */}
              <div
                id="spec-step-datos"
                className={stepCardClass(contactDone, nextSpectatorStepId === 'spec-step-datos')}
              >
                <div
                  role="button"
                  tabIndex={0}
                  data-testid="accordion-spec-step-datos"
                  aria-expanded={expandedStepId === 'spec-step-datos'}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    toggleSpectatorStep('spec-step-datos');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSpectatorStep('spec-step-datos');
                    }
                  }}
                  className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-slate-900/40 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <CreationStepHeader
                      step={1}
                      title="Tus datos de contacto"
                      tooltip="Usamos estos datos para enviarte tus pases QR y avisos."
                      illustration={<UserPassIllustration className="w-7 h-7" />}
                      hint={
                        expandedStepId === 'spec-step-datos'
                          ? 'Nombre, correo y WhatsApp'
                          : customNameInput.trim() || 'Completar datos'
                      }
                      completed={contactDone}
                      isNext={nextSpectatorStepId === 'spec-step-datos'}
                      isEditing={editingSpectatorStepId === 'spec-step-datos' && !contactDone}
                      canConfirm={Boolean(touchedSpectatorSteps['spec-step-datos']) && contactValid}
                      onConfirm={() => confirmSpectatorStep('spec-step-datos')}
                      onEdit={() => editSpectatorStep('spec-step-datos')}
                    />
                  </div>
                  <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 shrink-0">
                    {expandedStepId === 'spec-step-datos' ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </span>
                </div>
                {expandedStepId === 'spec-step-datos' && (
                <div {...spectatorTouchHandlers('spec-step-datos')} className={`px-4 pb-4 space-y-3 border-t border-slate-800/70 pt-3 ${contactDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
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

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!touchedSpectatorSteps['spec-step-datos'] || !contactValid}
                      onClick={() => confirmSpectatorStep('spec-step-datos')}
                      className={`px-4 py-2 font-bold text-xs rounded-xl shadow transition ${
                        touchedSpectatorSteps['spec-step-datos'] && contactValid
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      Confirmar Datos de Contacto
                    </button>
                    {userDataSavedFeedback && (
                      <span className="text-xs font-bold text-emerald-400 animate-in fade-in">
                        ✓ Datos personales validados y guardados
                      </span>
                    )}
                  </div>
                </div>
                )}
              </div>

              {/* PASO 2: GÉNEROS MUSICALES FAVORITOS */}
              <div
                id="spec-step-generos"
                className={stepCardClass(genresDone, nextSpectatorStepId === 'spec-step-generos')}
              >
                <div
                  role="button"
                  tabIndex={0}
                  data-testid="accordion-spec-step-generos"
                  aria-expanded={expandedStepId === 'spec-step-generos'}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    toggleSpectatorStep('spec-step-generos');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSpectatorStep('spec-step-generos');
                    }
                  }}
                  className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-slate-900/40 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <CreationStepHeader
                      step={2}
                      title="Géneros musicales favoritos"
                      tooltip="Elegí la música que te gusta para mostrarte mejores shows."
                      illustration={<VinylHeartIllustration className="w-7 h-7" />}
                      hint={`${selectedGenres.length} seleccionado${selectedGenres.length === 1 ? '' : 's'}`}
                      completed={genresDone}
                      isNext={nextSpectatorStepId === 'spec-step-generos'}
                      isEditing={editingSpectatorStepId === 'spec-step-generos' && !genresDone}
                      canConfirm={Boolean(touchedSpectatorSteps['spec-step-generos']) && genresValid}
                      onConfirm={() => confirmSpectatorStep('spec-step-generos')}
                      onEdit={() => editSpectatorStep('spec-step-generos')}
                    />
                  </div>
                  <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 shrink-0">
                    {expandedStepId === 'spec-step-generos' ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </span>
                </div>
                {expandedStepId === 'spec-step-generos' && (
                <div {...spectatorTouchHandlers('spec-step-generos')} className={`px-4 pb-4 border-t border-slate-800/70 pt-3 flex flex-wrap gap-2 ${genresDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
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
                )}
              </div>

              {/* PASO 3: BARRIOS PORTEÑOS DE INTERÉS */}
              <div
                id="spec-step-barrios"
                className={stepCardClass(hoodsDone, nextSpectatorStepId === 'spec-step-barrios')}
              >
                <div
                  role="button"
                  tabIndex={0}
                  data-testid="accordion-spec-step-barrios"
                  aria-expanded={expandedStepId === 'spec-step-barrios'}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    toggleSpectatorStep('spec-step-barrios');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleSpectatorStep('spec-step-barrios');
                    }
                  }}
                  className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-slate-900/40 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <CreationStepHeader
                      step={3}
                      title="Barrios de interés"
                      tooltip="Seleccioná tus zonas favoritas de Buenos Aires."
                      illustration={<LocationStageIllustration className="w-7 h-7" />}
                      hint={`${selectedHoods.length} seleccionado${selectedHoods.length === 1 ? '' : 's'}`}
                      completed={hoodsDone}
                      isNext={nextSpectatorStepId === 'spec-step-barrios'}
                      isEditing={editingSpectatorStepId === 'spec-step-barrios' && !hoodsDone}
                      canConfirm={Boolean(touchedSpectatorSteps['spec-step-barrios']) && hoodsValid}
                      onConfirm={() => confirmSpectatorStep('spec-step-barrios')}
                      onEdit={() => editSpectatorStep('spec-step-barrios')}
                    />
                  </div>
                  <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 shrink-0">
                    {expandedStepId === 'spec-step-barrios' ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </span>
                </div>
                {expandedStepId === 'spec-step-barrios' && (
                <div {...spectatorTouchHandlers('spec-step-barrios')} className={`px-4 pb-4 border-t border-slate-800/70 pt-3 flex flex-wrap gap-2 ${hoodsDone ? 'opacity-70 pointer-events-none select-none' : ''}`}>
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
                )}
              </div>

              {/* NOTIFICACIONES PUSH PWA */}
              <div className="p-4 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="text-xs font-bold text-white truncate">
                      Notificaciones Push en Tiempo Real
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                    Activas
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Recibí alertas instantáneas sobre confirmaciones de reserva, recordatorios post-show y novedades.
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

              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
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
          </div>
          );
        })()}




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
              <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center gap-3">
                <ModalBackButton
                  onClick={() => setSelectedResForMercadoPago(null)}
                  ariaLabel="Volver"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-white truncate">
                    Pagar Entrada con Mercado Pago
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    {selectedResForMercadoPago.eventTitle} • {selectedResForMercadoPago.venueName}
                  </p>
                </div>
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
              Empezá en blanco: creá tu primer espacio junto con tu primera propuesta de fecha desde Mis Eventos.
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

  const reputationSummary = buildUnifiedReputationSummary({
    targetType: isVenue ? 'venue' : 'musician',
    targetId: isVenue ? venueProfile?.id : musicianProfile?.id,
    legacyReviews: isVenue ? venueProfile?.reviews : musicianProfile?.reviews,
    reviews360,
  });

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
                : `← Volver a mi perfil (${isVenue ? 'Anfitrión' : 'Músico'})`}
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

            <button
              type="button"
              data-testid="profile-reputation-btn"
              onClick={() => setReputationModal({ open: true, categoryKey: null })}
              className="flex items-center space-x-3 bg-slate-950/70 hover:bg-slate-900 p-2.5 rounded-2xl border border-slate-800 hover:border-amber-500/40 self-start sm:self-auto text-left transition-colors"
            >
              <div className="text-center px-2 border-r border-slate-800">
                <div className="text-xl font-black text-amber-400 flex items-center justify-center tabular-nums">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400 mr-1" />
                  <span>
                    {formatReputationScore(reputationSummary.average, reputationSummary.count, 2)}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Reputación</div>
              </div>
              <div className="text-xs text-slate-400">
                {reputationSummary.count > 0 ? (
                  <>
                    <strong className="text-white tabular-nums">{reputationSummary.count}</strong>{' '}
                    {reputationSummary.count === 1 ? 'reseña bilateral' : 'reseñas bilaterales'}
                  </>
                ) : (
                  <span className="text-slate-300 font-medium">
                    {formatReputationCount(0, 'bilateral')}
                  </span>
                )}
                <span className="block text-[10px] text-amber-400/90 font-semibold mt-0.5">
                  Ver detalle
                </span>
              </div>
            </button>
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
            <div className="pt-3 border-t border-slate-800 flex items-center justify-end">
              <span className="text-[11px] text-slate-400">
                Control de puerta QR y borderaux disponibles dentro de cada evento.
              </span>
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
          Reseñas & Calificaciones ({reputationSummary.count})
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
            Mis Eventos & Anfitriones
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
          (p) => !p.isPromoOnly && (!activeBarVenueId || p.venueId === activeBarVenueId)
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
                              {stateGroup.state !== 'cancelada' && (
                                <button
                                  type="button"
                                  data-testid={`profile-bar-door-${ev.id}`}
                                  onClick={() => setDoorCheckInEvent({ id: ev.id, title: ev.title })}
                                  className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-bold text-[11px] inline-flex items-center gap-1"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  <span>Puerta QR</span>
                                </button>
                              )}
                              <button
                                type="button"
                                data-testid={`profile-bar-borderaux-${ev.id}`}
                                onClick={() => setBorderauxEventId(ev.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-bold text-[11px] inline-flex items-center gap-1"
                              >
                                <DollarSign className="w-3.5 h-3.5" />
                                <span>Borderaux & Balance</span>
                              </button>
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
              title="Filtrar mis eventos y anfitriones (Local → Estado del Evento → Evento → Propuesta)"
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
                  label: '1. Anfitrión / Espacio',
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
                No tenés interacciones con anfitriones en este filtro.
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

                          {/* Level 3: Event (collapsed by default) */}
                          {stateSec.events.map((evItem) => {
                            const evKey = `${vg.venueId}:${evItem.eventId}`;
                            const isEvExpanded = Boolean(expandedMusicianProfileEventIds[evKey]);
                            const evTitle =
                              evItem.event?.title ||
                              (evItem.legacyApplications[0]?.callDate
                                ? `Convocatoria ${formatDateBA(evItem.legacyApplications[0].callDate)}`
                                : 'Show / Convocatoria');
                            const evDateLabel = evItem.event
                              ? `${formatDateBA(evItem.event.date)} · ${evItem.event.startTime} hs`
                              : evItem.legacyApplications[0]
                              ? isLegacyCallArchived(evItem.legacyApplications[0], currentTime)
                                ? 'Archivada'
                                : 'Abierta'
                              : '';
                            const interactionsCount =
                              evItem.statusGroups.reduce((sum, sg) => sum + sg.bids.length, 0) +
                              evItem.legacyApplications.length;
                            return (
                            <div
                              key={evItem.eventId}
                              data-testid={`profile-musician-event-group-${evItem.eventId}`}
                              className="bg-slate-950/70 border border-slate-800 rounded-2xl overflow-hidden"
                            >
                              <button
                                type="button"
                                data-testid={`profile-musician-event-summary-${evItem.eventId}`}
                                aria-expanded={isEvExpanded}
                                onClick={() =>
                                  setExpandedMusicianProfileEventIds((prev) => ({
                                    ...prev,
                                    [evKey]: !prev[evKey],
                                  }))
                                }
                                className="w-full p-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-900/50 transition-colors"
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <h4 className="text-sm font-bold text-white truncate">
                                      {evTitle}
                                    </h4>
                                    {evItem.pendingReviewItem && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold shrink-0">
                                        A calificar
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                                    {evDateLabel && (
                                      <span className="whitespace-nowrap">{evDateLabel}</span>
                                    )}
                                    <span className="text-slate-600">•</span>
                                    <span className="text-slate-300 font-semibold whitespace-nowrap">
                                      {interactionsCount} {interactionsCount === 1 ? 'interacción' : 'interacciones'}
                                    </span>
                                    {evItem.event?.eventCode && (
                                      <>
                                        <span className="text-slate-600">•</span>
                                        <span className="font-mono font-bold text-amber-400 whitespace-nowrap">
                                          {evItem.event.eventCode}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 shrink-0">
                                  {isEvExpanded ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
                                </span>
                              </button>

                              {isEvExpanded && (
                              <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-800 space-y-3">
                              {evItem.pendingReviewItem && (
                                <div className="flex items-center justify-end">
                                  {evItem.pendingReviewItem.availability.isAvailable &&
                                  evItem.event &&
                                  onOpenReview360 ? (
                                    <button
                                      type="button"
                                      data-testid={`profile-musician-rate-event-${evItem.eventId}`}
                                      onClick={() => onOpenReview360(evItem.event!)}
                                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1"
                                    >
                                      <Star className="w-3.5 h-3.5 fill-slate-950" />
                                      <span>Calificar ahora</span>
                                    </button>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 text-[10px] font-bold inline-flex items-center gap-1">
                                      <Lock className="w-3 h-3" />
                                      <span>Habilita 2hs post-show ({evItem.pendingReviewItem.availability.unlockTimeText})</span>
                                    </span>
                                  )}
                                </div>
                              )}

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
                              )}
                            </div>
                            );
                          })}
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
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Desglose de Calificaciones Bilaterales Verificadas
              </h3>
              <button
                type="button"
                onClick={() => setReputationModal({ open: true, categoryKey: null })}
                className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 transition-colors"
              >
                Ver todas ({reputationSummary.count})
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              {reputationSummary.categories.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  data-testid={`profile-rating-cat-${cat.key}`}
                  onClick={() => setReputationModal({ open: true, categoryKey: cat.key })}
                  className="p-3 bg-slate-950/70 hover:bg-slate-800/80 rounded-xl border border-slate-800 hover:border-amber-500/40 text-left transition-colors"
                >
                  <span className="text-slate-400 block text-[11px] leading-snug">{cat.label}</span>
                  <div className="flex items-baseline justify-between gap-1 mt-1">
                    <strong className="text-base text-amber-400 font-extrabold inline-flex items-center gap-1 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      <span>{formatReputationScore(cat.average, cat.count, 1)}</span>
                    </strong>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {cat.count > 0 ? `(${cat.count})` : 'Sin datos'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Reviews List */}
          <div className="space-y-3">
            {reputationSummary.count === 0 ? (
              <div
                data-testid="profile-reviews-empty"
                className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-1.5"
              >
                <p className="text-sm font-semibold text-slate-200">Sin reseñas aún</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Cuando finalicen shows confirmados y se envíen calificaciones, vas a ver aquí cada puntaje y comentario.
                </p>
              </div>
            ) : (
              reputationSummary.reviews.map((rev) => {
                const initial = (rev.authorName || 'U').trim().charAt(0).toUpperCase();
                return (
                  <div
                    key={rev.id}
                    className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        {rev.authorAvatar ? (
                          <img
                            src={rev.authorAvatar}
                            alt={rev.authorName}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white flex flex-wrap items-center gap-1.5">
                            <span>{rev.authorName}</span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                              {rev.authorRoleLabel}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {rev.eventTitle}
                            {rev.date ? ` • ${formatDateBA(rev.date)}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-black text-amber-400 inline-flex items-center gap-1 tabular-nums shrink-0">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{rev.rating.toFixed(1)}</span>
                      </span>
                    </div>
                    {rev.comment && (
                      <p className="text-xs text-slate-300 leading-relaxed">{rev.comment}</p>
                    )}
                    {rev.tags.length > 0 && (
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
                    )}
                  </div>
                );
              })
            )}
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
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          {isVenue && venueProfile ? (
            !viewingTarget && currentVenue ? (
              <div className="space-y-4" data-testid="profile-bar-backline-editor">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Speaker className="w-4 h-4 text-amber-400" />
                    <span>Backline y Equipamiento de {currentVenue.name}</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Detallá el equipamiento real que ofrece tu sala para que las bandas sepan qué traer.
                  </p>
                </div>

                {/* Items list */}
                <div className="space-y-2">
                  {backlineDraft.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-400">
                      Todavía no cargaste equipamiento. Agregá consola, micrófonos, amplificadores o backline disponible.
                    </div>
                  ) : (
                    backlineDraft.map((item, idx) => (
                      <div
                        key={`backline-item-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-200"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span className="break-words">{item}</span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Quitar ${item}`}
                          onClick={() => {
                            setBacklineDraft((prev) => prev.filter((_, i) => i !== idx));
                            setBacklineSavedFeedback(false);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      data-testid="backline-new-item-input"
                      value={newBacklineItem}
                      onChange={(e) => setNewBacklineItem(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = newBacklineItem.trim();
                          if (!trimmed) return;
                          setBacklineDraft((prev) => [...prev, trimmed]);
                          setNewBacklineItem('');
                          setBacklineSavedFeedback(false);
                        }
                      }}
                      placeholder="Ej: Consola 16 canales, 2 monitores de piso, amplificador de bajo..."
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      data-testid="backline-add-item-btn"
                      onClick={() => {
                        const trimmed = newBacklineItem.trim();
                        if (!trimmed) return;
                        setBacklineDraft((prev) => [...prev, trimmed]);
                        setNewBacklineItem('');
                        setBacklineSavedFeedback(false);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-bold text-xs flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Agregar</span>
                    </button>
                  </div>
                </div>

                {/* Acústica */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="venue-acoustics-input"
                    className="text-xs font-bold text-slate-200 block"
                  >
                    Acústica de Sala
                  </label>
                  <textarea
                    id="venue-acoustics-input"
                    data-testid="backline-acoustics-input"
                    rows={2}
                    value={acousticsDraft}
                    onChange={(e) => {
                      setAcousticsDraft(e.target.value);
                      setBacklineSavedFeedback(false);
                    }}
                    placeholder="Ej: Sala cerrada con tratamiento acústico, medidas del escenario, límite de dB..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 resize-y"
                  />
                </div>

                {/* Hospitalidad */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="venue-hospitality-input"
                    className="text-xs font-bold text-slate-200 block"
                  >
                    Hospitalidad Músicos
                  </label>
                  <textarea
                    id="venue-hospitality-input"
                    data-testid="backline-hospitality-input"
                    rows={2}
                    value={hospitalityDraft}
                    onChange={(e) => {
                      setHospitalityDraft(e.target.value);
                      setBacklineSavedFeedback(false);
                    }}
                    placeholder="Ej: Consumiciones de cortesía, camarín, guardado de instrumentos, horario de carga..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 resize-y"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2">
                  <div>
                    {backlineSavedFeedback && (
                      <span
                        data-testid="backline-saved-feedback"
                        className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Backline y datos de sala guardados.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid="backline-save-btn"
                    onClick={() => {
                      const pendingItem = newBacklineItem.trim();
                      const nextList = pendingItem ? [...backlineDraft, pendingItem] : backlineDraft;
                      if (pendingItem) {
                        setBacklineDraft(nextList);
                        setNewBacklineItem('');
                      }
                      updateVenueDetails(currentVenue.id, {
                        backline: nextList,
                        acousticCharacteristics: acousticsDraft,
                        hospitality: hospitalityDraft,
                      });
                      setBacklineSavedFeedback(true);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Guardar Backline & Sala</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Speaker className="w-4 h-4 text-amber-400" />
                  <span>Equipamiento y Backline Provisto por {venueProfile.name}</span>
                </h3>
                {venueProfile.backline && venueProfile.backline.length > 0 ? (
                  <ul className="space-y-2 text-xs text-slate-300">
                    {venueProfile.backline.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400 p-3 bg-slate-950/70 rounded-xl border border-slate-800">
                    Este local todavía no detalló su equipamiento de backline.
                  </p>
                )}
                <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-1">
                  <strong className="text-slate-200">Acústica de Sala:</strong>
                  <p>{venueProfile.acousticCharacteristics || 'Sin especificar.'}</p>
                </div>
                <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-1">
                  <strong className="text-slate-200">Hospitalidad Músicos:</strong>
                  <p>{venueProfile.hospitality || 'Sin especificar.'}</p>
                </div>
              </>
            )
          ) : musicianProfile ? (
            <>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Music className="w-4 h-4 text-amber-400" />
                <span>Rider Técnico</span>
              </h3>
              <div className="p-3.5 bg-slate-950/70 rounded-xl border border-slate-800 text-xs text-slate-300 space-y-2">
                <span className="text-[11px] font-bold text-amber-400 block">
                  Requerimientos Técnicos para el Anfitrión:
                </span>
                <p className="leading-relaxed">
                  {musicianProfile.technicalRider || 'Sin requerimientos técnicos cargados aún.'}
                </p>
              </div>
            </>
          ) : null}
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
          ? 'Cuenta de prueba'
          : barLocks.mandateLocked
          ? 'Alta registrada'
          : 'Alta incompleta';

        return (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div
                data-testid="profile-bar-registration-summary"
                className="p-3.5 rounded-xl bg-slate-950/85 border border-slate-800 flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-xl bg-slate-900 border border-amber-400/35 flex items-center justify-center shrink-0">
                  <VenueStageIllustration className="w-7 h-7" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-white inline-flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-amber-400" />
                      <span>{registrationLabel}</span>
                    </span>
                    <span className="text-slate-600">•</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                      <span className="text-slate-400">Declaración de anfitrión:</span>
                      {barLocks.mandateLocked ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                          <Lock className="w-3 h-3" /> Firmada · bloqueada
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-300">Pendiente</span>
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {barLocks.mandateLocked
                      ? 'Podés editar tu foto, teléfono, cuenta de cobro, reglas, política de cancelación y datos del espacio. Titular responsable, DNI y declaración de anfitrión quedan bloqueados.'
                      : 'Completá y guardá tu alta. Al aceptar, la declaración de anfitrión, titular y DNI quedarán bloqueados.'}
                  </p>
                </div>
              </div>

              <AirbnbVenueOnboardingFields
                value={venueFiscalDraft}
                onChange={(next) => {
                  const enriched = applyTestPayoutSwitchDefaults(
                    currentVenue.id,
                    venueFiscalDraft,
                    next,
                    currentVenue.ownerBarId || 'venue-1'
                  );
                  setVenueFiscalDraft(enriched);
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
                      msg: 'Cambios del alta guardados correctamente.',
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
          ? 'Cuenta de prueba'
          : musLocks.trustLocked
          ? 'Alta registrada'
          : 'Alta incompleta';

        return (
          <div className="space-y-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div
                data-testid="profile-musician-registration-summary"
                className="p-3.5 rounded-xl bg-slate-950/85 border border-slate-800 flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-xl bg-slate-900 border border-emerald-400/35 flex items-center justify-center shrink-0">
                  <MusicianProfileIllustration className="w-7 h-7" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-white inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span>{registrationLabel}</span>
                    </span>
                    <span className="text-slate-600">•</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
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
                      ? 'Podés editar tu foto, teléfono, links, rider, cuenta de cobro y zona base. El responsable, DNI y la declaración de confianza quedan bloqueados.'
                      : 'Completá y guardá tu alta. Al aceptar, la declaración de confianza y tus datos de identidad quedarán bloqueados.'}
                  </p>
                </div>
              </div>

              <MusicianTrustPayoutFields
                value={musicianTrustDraft}
                onChange={(next) => {
                  const enriched = applyTestPayoutSwitchDefaults(
                    currentMusician.id,
                    musicianTrustDraft,
                    next
                  );
                  setMusicianTrustDraft(enriched);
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Input List & Canales de Escenario</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Especificá canales para que el sonidista del espacio arme la consola antes de la prueba.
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
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-bold text-xs transition-colors whitespace-nowrap shrink-0"
                >
                  + Agregar Canal
                </button>
              </div>

              {/* Mobile stacked cards */}
              <div className="sm:hidden space-y-2.5" data-testid="input-list-mobile">
                {musicianInputList.map((ch, idx) => (
                  <div
                    key={`mobile-ch-${idx}`}
                    className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-amber-400">Canal {ch.channel}</span>
                      <button
                        type="button"
                        aria-label={`Eliminar canal ${ch.channel}`}
                        onClick={() => {
                          const updated = musicianInputList
                            .filter((_, i) => i !== idx)
                            .map((item, i) => ({ ...item, channel: i + 1 }));
                          setMusicianInputList(updated);
                        }}
                        className="p-1 text-slate-400 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">
                        Instrumento / Voz
                      </label>
                      <input
                        type="text"
                        value={ch.instrument}
                        onChange={(e) => {
                          const updated = [...musicianInputList];
                          updated[idx].instrument = e.target.value;
                          setMusicianInputList(updated);
                        }}
                        placeholder="Ej: Voz Principal"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">
                        Conexión (Mic / DI)
                      </label>
                      <select
                        value={ch.micOrDI}
                        onChange={(e) => {
                          const updated = [...musicianInputList];
                          updated[idx].micOrDI = e.target.value as MusicianInputChannel['micOrDI'];
                          setMusicianInputList(updated);
                        }}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                      >
                        <option value="Micrófono">Micrófono</option>
                        <option value="Caja Directa (DI)">Caja Directa (DI)</option>
                        <option value="Línea Estéreo">Línea Estéreo</option>
                        <option value="Propio">Propio</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">
                        Notas / Efectos
                      </label>
                      <input
                        type="text"
                        value={ch.notes || ''}
                        onChange={(e) => {
                          const updated = [...musicianInputList];
                          updated[idx].notes = e.target.value;
                          setMusicianInputList(updated);
                        }}
                        placeholder="Ej: Reverb suave / Monitor piso"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop / tablet table */}
              <div className="hidden sm:block overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full min-w-[640px] text-xs text-left">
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
                            aria-label={`Eliminar canal ${ch.channel}`}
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

      {/* Modales por evento y de reputación */}
      <BarDoorCheckInModal
        isOpen={Boolean(doorCheckInEvent)}
        onClose={() => setDoorCheckInEvent(null)}
        eventId={doorCheckInEvent?.id}
        eventTitle={doorCheckInEvent?.title}
      />

      <EventBorderauxModal
        isOpen={Boolean(borderauxEventId)}
        onClose={() => setBorderauxEventId(null)}
        event={
          borderauxEventId
            ? eventProposals.find((ev) => ev.id === borderauxEventId) || null
            : null
        }
        onOpenPostShowConfirmation={onOpenPostShowConfirmation}
        readOnly={Boolean(viewingTarget)}
      />

      <ReputationReviewsModal
        isOpen={reputationModal.open}
        onClose={() => setReputationModal((prev) => ({ ...prev, open: false }))}
        targetName={
          (isVenue ? venueProfile?.name : musicianProfile?.stageName) ||
          userDisplayName ||
          'Perfil'
        }
        targetType={isVenue ? 'venue' : 'musician'}
        summary={reputationSummary}
        initialCategoryKey={reputationModal.categoryKey}
      />
    </div>
  );
};
