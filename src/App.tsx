import React, { useState, useEffect, useRef } from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { Header } from './components/Header.tsx';
import { BottomNav } from './components/BottomNav.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { OpenCallsView } from './components/OpenCallsView.tsx';
import { MusicianAvailabilityView } from './components/MusicianAvailabilityView.tsx';
import { AgreementsAndReviewsView } from './components/AgreementsAndReviewsView.tsx';
import { ProfileView } from './components/ProfileView.tsx';

// Modals
import { ApplyModal } from './components/modals/ApplyModal.tsx';
import { PublishOpenCallModal } from './components/modals/PublishOpenCallModal.tsx';
import { PublishAvailabilityModal } from './components/modals/PublishAvailabilityModal.tsx';
import { DirectOfferModal } from './components/modals/DirectOfferModal.tsx';
import { ShowDetailModal } from './components/modals/ShowDetailModal.tsx';
import { ReviewModal } from './components/modals/ReviewModal.tsx';
import { Review360Modal } from './components/modals/Review360Modal.tsx';
import { PendingReviewsReminderModal } from './components/modals/PendingReviewsReminderModal.tsx';
import { PostShowConfirmationModal } from './components/modals/PostShowConfirmationModal.tsx';
import { NotificationsDrawer } from './components/modals/NotificationsDrawer.tsx';
import { ShareModal } from './components/modals/ShareModal.tsx';
import { FeedbackModal } from './components/modals/FeedbackModal.tsx';
import { GitHubPushModal } from './components/modals/GitHubPushModal.tsx';
import { AdminPromoPanelModal } from './components/modals/AdminPromoPanelModal.tsx';
import { SignOutConfirmModal } from './components/modals/SignOutConfirmModal.tsx';
import { SessionResumeModal } from './components/modals/SessionResumeModal.tsx';
import { PWAInstallBanner, PWAInstallGuideModal } from './components/PWAInstallBanner.tsx';
import { PWAUpdateBanner } from './components/PWAUpdateBanner.tsx';
import { SessionProvider, useSession } from './context/SessionContext.tsx';

import { VenueOpenCall, MusicianAvailability, LiveShowConfirmed, UserRole, EventProposal } from './types/index.ts';
import { Wifi, Battery, Signal, Sparkles, LayoutGrid, HelpCircle, RefreshCw, Share2, Star, Clock, Cloud, CloudOff, Loader2, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { OnboardingFlow } from './components/flow/OnboardingFlow.tsx';
import { RoleIconMenuModal, ROLE_ACTIVITIES } from './components/flow/RoleActivityNav.tsx';
import {
  getActiveSession,
  isSessionConfirmedInCurrentTab,
  markSessionConfirmedInCurrentTab,
  shouldPromptSessionResume,
  type StoredSession,
} from './lib/degiraSession.ts';
import { getPendingReviewsForRole, PendingReviewItem } from './utils/reviewEligibility.ts';
import { isEventEligibleForPostShowConfirmation } from './domain/cuentaYOrdenRules.ts';
import { captureAppScreenshotSync } from './utils/captureScreenshot.ts';
import { parseMercadoPagoReturnParams, type MercadoPagoReturnParams } from './utils/mercadoPago.ts';

function MainApp() {
  const {
    role,
    setRole,
    activeMusicianId,
    activeVenueId,
    activePublicUserId,
    currentMusician,
    currentVenue,
    userDisplayName,
    setUserDisplayName,
    logout,
    eventProposals,
    liveShows,
    publicEventReservations,
    confirmMercadoPagoReservationPayment,
    submitPostShowConfirmation,
    reservations,
    reviews360,
    loginTriggerCount,
    firebaseUser,
    isAdminUser,
    cloudSyncStatus,
    cloudSyncError,
    connectCloudWithGoogle,
    retryCloudSync,
    disconnectCloud,
  } = useApp();
  const { signOut } = useSession();

  // Navigation tab (persisted per role so the chosen screen is always remembered)
  const getAllowedTabs = (r: string) =>
    r === 'espectador'
      ? ['cartelera', 'perfil']
      : r === 'musico'
      ? ['convocatorias', 'acuerdos', 'perfil']
      : ['convocatorias', 'perfil'];
  const getDefaultTab = (r: string) => (r === 'espectador' ? 'cartelera' : 'convocatorias');
  const getSavedTab = (r: string) => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(`degira:active_tab:${r}`) : null;
      if (saved && getAllowedTabs(r).includes(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return getDefaultTab(r);
  };

  const initialSessionEntry = React.useMemo<{
    pendingResume: StoredSession | null;
    openOnboarding: boolean;
    isGuest: boolean;
  }>(() => {
    try {
      let skipAutoPrompt = false;
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1') {
          return { pendingResume: null, openOnboarding: false, isGuest: false };
        }
        const parsedMp = parseMercadoPagoReturnParams(window.location.search);
        if (parsedMp.reservationId) {
          const rawRes = localStorage.getItem('suena_ba_v3_publicEventReservations');
          if (rawRes && rawRes.includes(parsedMp.reservationId)) {
            skipAutoPrompt = true;
            return { pendingResume: null, openOnboarding: false, isGuest: false };
          }
        }
      }
      const activeSession = getActiveSession();
      if (!activeSession) {
        return { pendingResume: null, openOnboarding: false, isGuest: true };
      }
      if (
        shouldPromptSessionResume({
          session: activeSession,
          skipAutoPrompt,
          isConfirmedInTab: isSessionConfirmedInCurrentTab(activeSession),
        })
      ) {
        return { pendingResume: activeSession, openOnboarding: false, isGuest: false };
      }
      return { pendingResume: null, openOnboarding: false, isGuest: false };
    } catch {
      return { pendingResume: null, openOnboarding: false, isGuest: true };
    }
  }, []);

  // Sin sesión activa: ingresar directo a la Cartelera de difusión. El login / registro se abre a pedido.
  const [isGuestMode, setIsGuestMode] = useState<boolean>(initialSessionEntry.isGuest);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(initialSessionEntry.openOnboarding);
  const [pendingResumeSession, setPendingResumeSession] = useState<StoredSession | null>(
    initialSessionEntry.pendingResume
  );
  const isEntryBlocked = isGuestMode || isOnboardingOpen || Boolean(pendingResumeSession);

  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return initialSessionEntry.isGuest;
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
      const parsedMp = parseMercadoPagoReturnParams(window.location.search);
      if (parsedMp.mpReturn || parsedMp.reservationId || parsedMp.paymentId) return false;
      return initialSessionEntry.isGuest;
    } catch {
      return initialSessionEntry.isGuest;
    }
  });
  const [adminPanelOpenedFromOtherScreen, setAdminPanelOpenedFromOtherScreen] = useState(false);

  const [activeTab, setActiveTab] = useState<string>(() =>
    initialSessionEntry.isGuest ? 'cartelera' : getSavedTab(role)
  );

  // Ensure guests always land directly on the public cartelera tab
  useEffect(() => {
    if (isGuestMode) {
      if (role !== 'espectador') {
        setRole('espectador');
      }
      if (activeTab !== 'cartelera') {
        setActiveTab('cartelera');
      }
    }
  }, [isGuestMode, role, activeTab, setRole]);

  // Restore saved tab when role changes
  useEffect(() => {
    if (isGuestMode) return;
    const allowed = getAllowedTabs(role);
    if (!allowed.includes(activeTab)) {
      setActiveTab(getSavedTab(role));
    }
  }, [role, isGuestMode]);

  // Persist current screen selection per role
  useEffect(() => {
    if (isGuestMode) return;
    if (!getAllowedTabs(role).includes(activeTab)) return;
    try {
      localStorage.setItem(`degira:active_tab:${role}`, activeTab);
    } catch {
      // ignore storage errors
    }
  }, [role, activeTab, isGuestMode]);

  const [pendingMpReturn] = useState<MercadoPagoReturnParams | null>(() => {
    try {
      if (typeof window === 'undefined') return null;
      const parsed = parseMercadoPagoReturnParams(window.location.search);
      if (!parsed.mpReturn && !parsed.reservationId && !parsed.paymentId) return null;
      return parsed;
    } catch {
      return null;
    }
  });
  const [isTourOnly, setIsTourOnly] = useState<boolean>(false);
  const [verifiedMpApproval, setVerifiedMpApproval] = useState<{
    reservationId: string;
    paymentId: string;
    status: string;
    statusDetail?: string;
    paidAt?: string;
  } | null>(null);
  const [mpReturnBanner, setMpReturnBanner] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const mpReturnHandledRef = useRef<boolean>(false);

  useEffect(() => {
    if (!pendingMpReturn || mpReturnHandledRef.current) return;
    mpReturnHandledRef.current = true;

    if (typeof window !== 'undefined' && typeof window.history?.replaceState === 'function') {
      const cleanUrl = `${window.location.pathname}${window.location.hash || ''}`;
      window.history.replaceState({}, document.title, cleanUrl);
    }

    if (!pendingMpReturn.reservationId) {
      if (pendingMpReturn.mpReturn === 'failure') {
        setMpReturnBanner({
          tone: 'error',
          text: 'El pago en Mercado Pago no se completó. Tu reserva sigue pendiente mientras esté dentro del plazo.',
        });
      } else if (pendingMpReturn.mpReturn === 'pending') {
        setMpReturnBanner({
          tone: 'info',
          text: 'Tu pago con Mercado Pago está pendiente de acreditación. Podés verificarlo en Mis Reservas.',
        });
      }
      return;
    }

    setIsOnboardingOpen(false);
    setIsAdminPanelOpen(false);
    setAdminPanelOpenedFromOtherScreen(false);
    setRole('espectador');
    setViewingTarget(null);
    setSpectatorTabRequest({ tab: 'reservas', nonce: Date.now() });
    setActiveTab('perfil');

    let cancelled = false;
    const query = pendingMpReturn.paymentId
      ? `?paymentId=${encodeURIComponent(pendingMpReturn.paymentId)}`
      : '';
    fetch(`/api/mercadopago/payment-status/${encodeURIComponent(pendingMpReturn.reservationId)}${query}`)
      .then((res) => (res.ok ? res.json().catch(() => null) : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.found && data?.status === 'approved' && data?.paymentId) {
          setVerifiedMpApproval({
            reservationId: pendingMpReturn.reservationId!,
            paymentId: String(data.paymentId),
            status: String(data.status),
            statusDetail: typeof data.statusDetail === 'string' ? data.statusDetail : undefined,
            paidAt: typeof data.paidAt === 'string' ? data.paidAt : undefined,
          });
          setMpReturnBanner({
            tone: 'success',
            text: `¡Pago aprobado con Mercado Pago! Emitimos tu Pase QR (Comprobante MP #${data.paymentId}).`,
          });
          return;
        }
        if (data?.found && (data?.status === 'pending' || data?.status === 'in_process')) {
          setMpReturnBanner({
            tone: 'info',
            text: 'Tu pago con Mercado Pago está siendo procesado. Podés verificar el estado en Mis Reservas.',
          });
          return;
        }
        if (
          (data?.found && (data?.status === 'rejected' || data?.status === 'cancelled')) ||
          pendingMpReturn.mpReturn === 'failure'
        ) {
          setMpReturnBanner({
            tone: 'error',
            text: 'El pago en Mercado Pago no se completó. Tu reserva sigue pendiente mientras esté dentro del plazo.',
          });
          return;
        }
        if (pendingMpReturn.mpReturn === 'pending') {
          setMpReturnBanner({
            tone: 'info',
            text: 'Tu pago con Mercado Pago quedó pendiente de acreditación. Revisá el estado en Mis Reservas.',
          });
          return;
        }
        setMpReturnBanner({
          tone: 'info',
          text: 'Estamos verificando tu pago en Mercado Pago. Usá "Verificar estado" en Mis Reservas si recién pagaste.',
        });
      })
      .catch(() => {
        if (cancelled) return;
        setMpReturnBanner({
          tone: 'info',
          text: 'Volviste de Mercado Pago. Tocá "Verificar estado" en Mis Reservas para confirmar tu Pase QR.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [pendingMpReturn, setRole]);

  useEffect(() => {
    if (!verifiedMpApproval) return;
    const match = publicEventReservations.find((r) => r.id === verifiedMpApproval.reservationId);
    if (!match) return;
    const confirmed = confirmMercadoPagoReservationPayment(verifiedMpApproval);
    setVerifiedMpApproval(null);
    if (confirmed) {
      setMpReturnBanner({
        tone: 'success',
        text: `¡Pago aprobado con Mercado Pago! Emitimos tu Pase QR (Comprobante MP #${verifiedMpApproval.paymentId}).`,
      });
    }
  }, [verifiedMpApproval, publicEventReservations, confirmMercadoPagoReservationPayment]);

  // Icon menu modal state
  const [isIconMenuOpen, setIsIconMenuOpen] = useState<boolean>(false);

  // Share, Feedback and PWA Install modal states
  const [isShareOpen, setIsShareOpen] = useState<boolean>(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState<boolean>(false);
  const [feedbackScreenshot, setFeedbackScreenshot] = useState<string | undefined>(undefined);
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState<boolean>(false);
  const [isSignOutConfirmOpen, setIsSignOutConfirmOpen] = useState<boolean>(false);

  const handleOpenFeedback = () => {
    setFeedbackScreenshot(captureAppScreenshotSync());
    setIsFeedbackOpen(true);
  };
  const [isGithubPushOpen, setIsGithubPushOpen] = useState<boolean>(false);
  const [githubPushStatus, setGithubPushStatus] = useState<{
    enabled: boolean;
    hasEnvToken: boolean;
    repo: string;
    branch: string;
  }>({
    enabled: false,
    hasEnvToken: false,
    repo: 'ariel25181/DeGira',
    branch: 'main',
  });

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        if (typeof window === 'undefined' || typeof fetch !== 'function') return;
        const res = await fetch('/api/dev/github-push/status');
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) return;
        const data = await res.json();
        if (active && data?.enabled === true) {
          setGithubPushStatus({
            enabled: true,
            hasEnvToken: Boolean(data.hasEnvToken),
            repo: typeof data.repo === 'string' ? data.repo : 'ariel25181/DeGira',
            branch: typeof data.branch === 'string' ? data.branch : 'main',
          });
        }
      } catch {
        // Static production builds (e.g. GitHub Pages) have no dev API endpoint
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  // Mobile frame simulator toggle
  const [isMobileFrame, setIsMobileFrame] = useState<boolean>(false);

  // Modals state
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [selectedCallForApply, setSelectedCallForApply] = useState<VenueOpenCall | null>(null);

  const [isPublishCallModalOpen, setIsPublishCallModalOpen] = useState(false);
  const [isPublishAvailModalOpen, setIsPublishAvailModalOpen] = useState(false);

  const [isDirectOfferModalOpen, setIsDirectOfferModalOpen] = useState(false);
  const [selectedAvailForOffer, setSelectedAvailForOffer] = useState<MusicianAvailability | null>(null);

  const [isShowDetailModalOpen, setIsShowDetailModalOpen] = useState(false);
  const [selectedShow, setSelectedShow] = useState<LiveShowConfirmed | null>(null);

  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewModalParams, setReviewModalParams] = useState<{
    targetType: 'musician' | 'venue';
    targetId: string;
    targetName: string;
    showDate: string;
    showVenueName: string;
    showIdToComplete?: string;
    showStartTime?: string;
    showEndTime?: string;
  }>({
    targetType: 'venue',
    targetId: '',
    targetName: '',
    showDate: '',
    showVenueName: '',
  });

  // Review 360 Post-Event State (habilitado estrictamente 2hs post-evento)
  const [isReview360Open, setIsReview360Open] = useState(false);
  const [review360Event, setReview360Event] = useState<EventProposal | null>(null);

  const pendingReviewsSummary = getPendingReviewsForRole({
    role,
    activeVenueId,
    activeMusicianId,
    activePublicUserId,
    eventProposals,
    liveShows,
    publicEventReservations,
    reviews360,
    spectatorReservations: reservations,
  });

  const primaryAvailableReview = pendingReviewsSummary.availableNow[0] || null;
  const primaryWaitingReview = pendingReviewsSummary.waitingWindow[0] || null;

  // Confirmación obligatoria +1 h post-show para Bares (bloquea liquidación hasta confirmar)
  const [postShowTick, setPostShowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setPostShowTick(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const pendingPostShowEvents = React.useMemo(() => {
    if (role !== 'bar') return [];
    return eventProposals.filter((ev) => {
      if (ev.isPromoOnly) return false;
      if (currentVenue && ev.venueId !== currentVenue.id) return false;
      return isEventEligibleForPostShowConfirmation({
        date: ev.date,
        startTime: ev.startTime,
        endTime: ev.endTime,
        status: ev.status,
        publicEntryMode: ev.publicEntryMode,
        ticketPriceARS: ev.ticketPriceARS,
        postShowConfirmation: ev.postShowConfirmation,
        isPromoOnly: ev.isPromoOnly,
        nowMs: postShowTick,
      });
    });
  }, [role, eventProposals, currentVenue, postShowTick]);

  const [isPostShowModalOpen, setIsPostShowModalOpen] = useState(false);
  const [postShowSelectedEventId, setPostShowSelectedEventId] = useState<string | null>(null);
  const [pendingPostShowCheck, setPendingPostShowCheck] = useState<boolean>(() => !isEntryBlocked);

  // Recordatorio automático en pantalla al loguearse con calificaciones pendientes detalladas
  const [isPendingReviewsReminderOpen, setIsPendingReviewsReminderOpen] = useState(false);
  const [pendingLoginReminderCheck, setPendingLoginReminderCheck] = useState<boolean>(() => !isEntryBlocked);

  useEffect(() => {
    if (!isEntryBlocked && loginTriggerCount > 0) {
      setPendingLoginReminderCheck(true);
      setPendingPostShowCheck(true);
    }
  }, [loginTriggerCount, isEntryBlocked]);

  useEffect(() => {
    if (!isEntryBlocked && role === 'bar' && pendingPostShowEvents.length > 0 && pendingPostShowCheck) {
      setPendingPostShowCheck(false);
      setPostShowSelectedEventId(pendingPostShowEvents[0].id);
      setIsPostShowModalOpen(true);
    }
  }, [isEntryBlocked, role, pendingPostShowEvents, pendingPostShowCheck]);

  useEffect(() => {
    if (!isEntryBlocked && pendingLoginReminderCheck) {
      setPendingLoginReminderCheck(false);
      if (pendingReviewsSummary.allEndedPending.length > 0 && pendingPostShowEvents.length === 0) {
        setIsPendingReviewsReminderOpen(true);
      }
    }
  }, [isEntryBlocked, pendingLoginReminderCheck, pendingReviewsSummary.allEndedPending.length, pendingPostShowEvents.length]);

  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // Specific profile viewing target (when clicking from catalog/calls)
  const [viewingTarget, setViewingTarget] = useState<{
    type: 'musician' | 'venue';
    id: string;
  } | null>(null);
  const [spectatorTabRequest, setSpectatorTabRequest] = useState<{
    tab: 'reservas' | 'pendientes_calificar' | 'preferencias';
    nonce: number;
  } | null>(null);

  const handleNavigateToReservations = () => {
    setViewingTarget(null);
    setSpectatorTabRequest({ tab: 'reservas', nonce: Date.now() });
    setActiveTab('perfil');
  };

  const handleOpenApplyModal = (call: VenueOpenCall) => {
    setSelectedCallForApply(call);
    setIsApplyModalOpen(true);
  };

  const handleOpenDirectOfferModal = (avail: MusicianAvailability) => {
    setSelectedAvailForOffer(avail);
    setIsDirectOfferModalOpen(true);
  };

  const handleSelectShow = (show: LiveShowConfirmed) => {
    setSelectedShow(show);
    setIsShowDetailModalOpen(true);
  };

  const handleOpenReviewModal = (params: typeof reviewModalParams) => {
    setIsIconMenuOpen(false);
    setReviewModalParams(params);
    setIsReviewModalOpen(true);
  };

  const handleOpenReview360 = (event: EventProposal) => {
    setIsIconMenuOpen(false);
    setReview360Event(event);
    setIsReview360Open(true);
  };

  const handleRatePendingItem = (item: PendingReviewItem) => {
    if (!item.availability.isAvailable) return;
    setIsPendingReviewsReminderOpen(false);
    setIsIconMenuOpen(false);
    if (item.eventProposal) {
      setIsReviewModalOpen(false);
      setReview360Event(item.eventProposal);
      setIsReview360Open(true);
    } else if (item.reviewModalParams) {
      setIsReview360Open(false);
      setReviewModalParams(item.reviewModalParams);
      setIsReviewModalOpen(true);
    }
  };

  const remainingForReview360 = review360Event
    ? pendingReviewsSummary.availableNow.filter((item) => item.eventId !== review360Event.id)
    : pendingReviewsSummary.availableNow;

  const remainingForReviewModal = reviewModalParams.showIdToComplete
    ? pendingReviewsSummary.availableNow.filter((item) => item.eventId !== reviewModalParams.showIdToComplete)
    : pendingReviewsSummary.availableNow;

  const handleOpenAllPendingFromReview = () => {
    setIsReview360Open(false);
    setIsReviewModalOpen(false);
    setIsPendingReviewsReminderOpen(true);
  };

  const handleViewVenueProfile = (venueId: string) => {
    setViewingTarget({ type: 'venue', id: venueId });
    setActiveTab('perfil');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleViewMusicianProfile = (musicianId: string) => {
    setViewingTarget({ type: 'musician', id: musicianId });
    setActiveTab('perfil');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleClearViewingTarget = () => {
    setViewingTarget(null);
  };

  const handleOpenAuth = () => {
    setIsTourOnly(false);
    setIsOnboardingOpen(true);
  };

  const handleOnboardingComplete = (chosenRole: UserRole) => {
    const wasTourOnly = isTourOnly;
    setRole(chosenRole);
    setIsGuestMode(false);
    setIsOnboardingOpen(false);
    setIsAdminPanelOpen(false);
    setAdminPanelOpenedFromOtherScreen(false);
    setIsTourOnly(false);
    const defaultTab = chosenRole === 'espectador' ? 'cartelera' : 'convocatorias';
    setActiveTab(defaultTab);
    // Open the icon menu after the tour so the user sees the role options!
    setIsIconMenuOpen(true);
    if (!wasTourOnly) {
      setPendingLoginReminderCheck(true);
      setPendingPostShowCheck(true);
    }
  };

  const handleRestartTour = () => {
    setIsTourOnly(true);
    setIsOnboardingOpen(true);
  };

  const requestSignOut = () => {
    setIsSignOutConfirmOpen(true);
  };

  const handleContinueResumeSession = () => {
    if (!pendingResumeSession) return;
    markSessionConfirmedInCurrentTab(pendingResumeSession);
    setIsGuestMode(false);
    setIsAdminPanelOpen(false);
    setAdminPanelOpenedFromOtherScreen(false);
    setRole(pendingResumeSession.role);
    if (pendingResumeSession.userName) {
      setUserDisplayName(pendingResumeSession.userName);
    }
    setPendingResumeSession(null);
    setPendingLoginReminderCheck(true);
    setPendingPostShowCheck(true);
  };

  const handleConfirmSignOut = async (options?: { openAuth?: boolean }) => {
    setIsSignOutConfirmOpen(false);
    setPendingResumeSession(null);
    setIsPendingReviewsReminderOpen(false);
    try {
      await signOut();
    } catch {}
    logout();
    setRole('espectador');
    setActiveTab('cartelera');
    setViewingTarget(null);
    setIsGuestMode(true);
    setAdminPanelOpenedFromOtherScreen(false);
    setIsAdminPanelOpen(!options?.openAuth);
    setIsTourOnly(false);
    setIsOnboardingOpen(Boolean(options?.openAuth));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-start items-center p-0 md:p-4 selection:bg-amber-500/30 selection:text-amber-200 font-sans">
      {/* Device frame container or responsive desktop/mobile container */}
      <div
        className={`w-full transition-all duration-300 flex flex-col min-h-screen bg-slate-950 ${
          isMobileFrame
            ? 'max-w-[420px] rounded-[44px] border-[10px] border-slate-800 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.8)] overflow-hidden my-auto'
            : 'max-w-6xl md:border md:border-slate-800/80 md:rounded-3xl md:my-2 md:shadow-2xl'
        }`}
      >
        {/* Simulated Mobile Status Bar (Visible in frame mode) */}
        {isMobileFrame && (
          <div className="px-6 pt-3 pb-1 flex items-center justify-between text-xs text-slate-400 bg-slate-950 z-50 select-none">
            <span className="font-semibold text-slate-100">21:42</span>
            {/* Dynamic Island / Speaker notch */}
            <div className="w-24 h-4 bg-black border border-slate-800 rounded-full" />
            <div className="flex items-center space-x-1.5">
              <Signal className="w-3.5 h-3.5" />
              <Wifi className="w-3.5 h-3.5" />
              <Battery className="w-4 h-4 text-emerald-400" />
            </div>
          </div>
        )}

        {/* Global Sticky Header with Role Pill & Tools */}
        <Header
          isMobileFrame={isMobileFrame}
          setIsMobileFrame={setIsMobileFrame}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          onSelectTab={(tab) => {
            setIsAdminPanelOpen(false);
            setAdminPanelOpenedFromOtherScreen(false);
            if (isGuestMode) {
              setActiveTab('cartelera');
              setViewingTarget(null);
              return;
            }
            setActiveTab(tab);
            if (tab !== 'perfil') {
              setViewingTarget(null);
            }
          }}
          onOpenIconMenu={() => setIsIconMenuOpen(true)}
          onRestartTour={handleRestartTour}
          onOpenShare={() => setIsShareOpen(true)}
          onOpenFeedback={handleOpenFeedback}
          onOpenInstall={() => setIsInstallGuideOpen(true)}
          onSignOut={requestSignOut}
          onOpenGithubPush={githubPushStatus.enabled ? () => setIsGithubPushOpen(true) : undefined}
          isAdminUser={isAdminUser}
          isAdminPanelOpen={isAdminPanelOpen}
          onOpenAdminPanel={() => {
            if (!isAdminPanelOpen) {
              setAdminPanelOpenedFromOtherScreen(true);
            }
            setIsAdminPanelOpen(true);
          }}
          isGuest={isGuestMode}
          onOpenAuth={handleOpenAuth}
        />

        {/* PWA Update Available Banner */}
        <PWAUpdateBanner />

        {/* PWA In-App Install Prompt Banner */}
        <PWAInstallBanner onOpenGuide={() => setIsInstallGuideOpen(true)} />

        {/* Slim Cloud Sync Strip (hidden for guests browsing Cartelera de difusión) */}
        {!isGuestMode && (
        <div
          data-testid="cloud-sync-bar"
          className={`border-b px-3 sm:px-6 py-1 flex items-center justify-between gap-2 text-[11px] ${
            cloudSyncStatus === 'connected' && firebaseUser
              ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
              : cloudSyncStatus === 'error'
              ? 'bg-rose-950/30 border-rose-500/30 text-rose-200'
              : 'bg-slate-900/80 border-slate-800 text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {cloudSyncStatus === 'checking' || cloudSyncStatus === 'syncing' ? (
              <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />
            ) : cloudSyncStatus === 'connected' && firebaseUser ? (
              <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <CloudOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
            <span className="truncate font-medium">
              {cloudSyncStatus === 'checking'
                ? 'Verificando sesión…'
                : cloudSyncStatus === 'syncing'
                ? 'Sincronizando datos…'
                : cloudSyncStatus === 'connected' && firebaseUser
                ? `Nube sincronizada · ${firebaseUser.email || 'Google'}`
                : cloudSyncStatus === 'error' && cloudSyncError
                ? cloudSyncError
                : 'Modo local · Conectá Google para sincronizar entre celulares'}
            </span>
          </div>

          <div className="shrink-0 flex items-center gap-1.5">
            {cloudSyncStatus === 'checking' ? null : firebaseUser ? (
              <>
                {cloudSyncStatus === 'error' && (
                  <button
                    type="button"
                    data-testid="cloud-sync-retry-btn"
                    onClick={() => void retryCloudSync()}
                    className="px-2.5 py-0.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] transition-colors whitespace-nowrap shrink-0"
                  >
                    Reintentar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void disconnectCloud()}
                  className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-200 font-semibold text-[10px] transition-colors whitespace-nowrap shrink-0"
                >
                  Desconectar
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void connectCloudWithGoogle()}
                disabled={cloudSyncStatus === 'syncing'}
                className="px-3 py-1 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[10px] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 shadow-xs"
              >
                Conectar Nube (Google)
              </button>
            )}
          </div>
        </div>
        )}

        {/* Post-Event 360 Rating Banner (+2 hs post-show) */}
        {!isGuestMode && primaryAvailableReview ? (
          <div className="bg-amber-950/35 border-b border-amber-500/30 px-4 sm:px-6 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
              <span className="text-amber-100 truncate text-xs">
                Show finalizado (+2 hs): <strong className="font-semibold text-white">{primaryAvailableReview.title}</strong> · ¡Dejá tu calificación 360°!
              </span>
            </div>
            <button
              onClick={() => handleRatePendingItem(primaryAvailableReview)}
              className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 transition-colors whitespace-nowrap"
            >
              Calificar
            </button>
          </div>
        ) : !isGuestMode && primaryWaitingReview ? (
          <div className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-slate-300 truncate text-xs">
                Show finalizado: <strong className="text-white">{primaryWaitingReview.title}</strong> · {primaryWaitingReview.availability.waitLabel}
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-semibold text-[11px] shrink-0 whitespace-nowrap">
              Espera 2 hs
            </span>
          </div>
        ) : null}

        {/* Banner persistente de Confirmación +1 h Post-Show para Bar */}
        {role === 'bar' && pendingPostShowEvents.length > 0 && (
          <div
            data-testid="post-show-confirmation-banner"
            className="bg-amber-950/40 border-b border-amber-500/30 px-4 sm:px-6 py-2 flex items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-amber-100 truncate text-xs">
                Liquidación retenida (+1 h post-show): <strong className="text-white">{pendingPostShowEvents[0].title}</strong> pendiente de confirmación.
              </span>
            </div>
            <button
              type="button"
              data-testid="open-post-show-banner-btn"
              onClick={() => {
                setPostShowSelectedEventId(pendingPostShowEvents[0].id);
                setIsPostShowModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 transition-colors whitespace-nowrap"
            >
              Confirmar show
            </button>
          </div>
        )}

        {mpReturnBanner && (
          <div
            data-testid="mp-return-status-banner"
            role={mpReturnBanner.tone === 'error' ? 'alert' : 'status'}
            className={`border-b px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2 text-xs ${
              mpReturnBanner.tone === 'success'
                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                : mpReturnBanner.tone === 'error'
                ? 'bg-rose-950/40 border-rose-500/30 text-rose-200'
                : 'bg-cyan-950/40 border-cyan-500/30 text-cyan-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {mpReturnBanner.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle
                  className={`w-4 h-4 shrink-0 ${
                    mpReturnBanner.tone === 'error' ? 'text-rose-400' : 'text-cyan-400'
                  }`}
                />
              )}
              <span className="text-xs leading-snug font-medium">{mpReturnBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setMpReturnBanner(null)}
              aria-label="Cerrar aviso de Mercado Pago"
              className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Tab Content View */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 overflow-y-auto bg-slate-950">
          {isAdminPanelOpen ? (
            <AdminPromoPanelModal
              isOpen
              inline
              showBackButton={adminPanelOpenedFromOtherScreen}
              onClose={() => {
                setIsAdminPanelOpen(false);
                setAdminPanelOpenedFromOtherScreen(false);
              }}
            />
          ) : (
            <>
              {activeTab === 'cartelera' && (
                <CatalogView
                  onSelectShow={handleSelectShow}
                  onViewVenue={handleViewVenueProfile}
                  onViewMusician={handleViewMusicianProfile}
                  onGoToReservations={handleNavigateToReservations}
                  isGuest={isGuestMode}
                  onOpenAuth={handleOpenAuth}
                />
              )}

              {activeTab === 'convocatorias' && (
                <OpenCallsView
                  onOpenPublishModal={() => setIsPublishCallModalOpen(true)}
                  onOpenApplyModal={handleOpenApplyModal}
                  onOpenReview360={handleOpenReview360}
                  onViewVenue={handleViewVenueProfile}
                  onViewMusician={handleViewMusicianProfile}
                  onOpenPostShowConfirmation={(eventId?: string) => {
                    setPostShowSelectedEventId(eventId || pendingPostShowEvents[0]?.id || null);
                    setIsPostShowModalOpen(true);
                  }}
                />
              )}

              {activeTab === 'disponibilidad' && (
                <MusicianAvailabilityView
                  onOpenPublishModal={() => setIsPublishAvailModalOpen(true)}
                  onOpenDirectOfferModal={handleOpenDirectOfferModal}
                  onViewMusician={handleViewMusicianProfile}
                  onViewVenue={handleViewVenueProfile}
                />
              )}

              {activeTab === 'acuerdos' && (
                <AgreementsAndReviewsView
                  onOpenReviewModal={handleOpenReviewModal}
                  onOpenReview360={handleOpenReview360}
                  onViewVenue={handleViewVenueProfile}
                  onViewMusician={handleViewMusicianProfile}
                />
              )}

              {activeTab === 'perfil' && (
                <ProfileView
                  viewingTarget={viewingTarget}
                  onClearTarget={handleClearViewingTarget}
                  onOpenReviewModal={handleOpenReviewModal}
                  onOpenReview360={handleOpenReview360}
                  onSelectTab={(tab) => {
                    setIsAdminPanelOpen(false);
                    setAdminPanelOpenedFromOtherScreen(false);
                    setActiveTab(tab);
                  }}
                  onSignOut={requestSignOut}
                  requestedSpectatorTab={spectatorTabRequest}
                  onOpenPostShowConfirmation={(eventId?: string) => {
                    setPostShowSelectedEventId(eventId || pendingPostShowEvents[0]?.id || null);
                    setIsPostShowModalOpen(true);
                  }}
                />
              )}
            </>
          )}
        </main>

        {/* Fixed Mobile Bottom Navigation */}
        <BottomNav
          activeTab={isAdminPanelOpen ? '' : activeTab}
          isGuest={isGuestMode}
          onOpenAuth={handleOpenAuth}
          onSelectTab={(tab) => {
            setIsAdminPanelOpen(false);
            setAdminPanelOpenedFromOtherScreen(false);
            if (isGuestMode) {
              setActiveTab('cartelera');
              setViewingTarget(null);
              return;
            }
            setActiveTab(tab);
            if (tab !== 'perfil') {
              setViewingTarget(null);
            }
          }}
        />
      </div>

      {/* Modals */}
      <ApplyModal
        isOpen={isApplyModalOpen}
        onClose={() => setIsApplyModalOpen(false)}
        openCall={selectedCallForApply}
      />

      <PublishOpenCallModal
        isOpen={isPublishCallModalOpen}
        onClose={() => setIsPublishCallModalOpen(false)}
      />

      <PublishAvailabilityModal
        isOpen={isPublishAvailModalOpen}
        onClose={() => setIsPublishAvailModalOpen(false)}
      />

      <DirectOfferModal
        isOpen={isDirectOfferModalOpen}
        onClose={() => setIsDirectOfferModalOpen(false)}
        availability={selectedAvailForOffer}
      />

      <ShowDetailModal
        isOpen={isShowDetailModalOpen}
        onClose={() => setIsShowDetailModalOpen(false)}
        show={selectedShow}
        onViewVenueProfile={handleViewVenueProfile}
        onViewMusicianProfile={handleViewMusicianProfile}
        onNavigateToProfile={() => {
          setIsShowDetailModalOpen(false);
          handleNavigateToReservations();
        }}
      />

      <ReviewModal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        targetType={reviewModalParams.targetType}
        targetId={reviewModalParams.targetId}
        targetName={reviewModalParams.targetName}
        showDate={reviewModalParams.showDate}
        showVenueName={reviewModalParams.showVenueName}
        showIdToComplete={reviewModalParams.showIdToComplete}
        showStartTime={reviewModalParams.showStartTime}
        showEndTime={reviewModalParams.showEndTime}
        remainingPendingCount={remainingForReviewModal.length}
        nextPendingItem={remainingForReviewModal[0] || null}
        onContinueNext={handleRatePendingItem}
        onOpenAllPending={handleOpenAllPendingFromReview}
      />

      <Review360Modal
        isOpen={isReview360Open}
        onClose={() => setIsReview360Open(false)}
        event={review360Event}
        remainingPendingCount={remainingForReview360.length}
        nextPendingItem={remainingForReview360[0] || null}
        onContinueNext={handleRatePendingItem}
        onOpenAllPending={handleOpenAllPendingFromReview}
      />

      <PendingReviewsReminderModal
        isOpen={!isOnboardingOpen && !isPostShowModalOpen && isPendingReviewsReminderOpen}
        onClose={() => setIsPendingReviewsReminderOpen(false)}
        role={role}
        userDisplayName={userDisplayName}
        availableNow={pendingReviewsSummary.availableNow}
        waitingWindow={pendingReviewsSummary.waitingWindow}
        onRateItem={handleRatePendingItem}
        onGoToPendingTab={() => {
          setIsIconMenuOpen(false);
          setActiveTab(role === 'musico' ? 'acuerdos' : role === 'bar' ? 'convocatorias' : 'perfil');
        }}
      />

      <PostShowConfirmationModal
        isOpen={!isOnboardingOpen && role === 'bar' && isPostShowModalOpen && pendingPostShowEvents.length > 0}
        onClose={() => setIsPostShowModalOpen(false)}
        events={pendingPostShowEvents}
        publicEventReservations={publicEventReservations}
        selectedEventId={postShowSelectedEventId}
        onSubmitConfirmation={submitPostShowConfirmation}
      />

      <NotificationsDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        onNavigateToTab={setActiveTab}
      />

      {/* Role Icon Menu Modal (Dashboard of options for the role) */}
      <RoleIconMenuModal
        isOpen={isIconMenuOpen}
        onClose={() => setIsIconMenuOpen(false)}
        role={role}
        activeTab={activeTab}
        onSelectTab={(tabId) => {
          setIsAdminPanelOpen(false);
          setAdminPanelOpenedFromOtherScreen(false);
          setActiveTab(tabId);
          setViewingTarget(null);
        }}
        onRestartTour={handleRestartTour}
        onOpenShare={() => setIsShareOpen(true)}
        onOpenFeedback={handleOpenFeedback}
        onOpenGithubPush={githubPushStatus.enabled ? () => setIsGithubPushOpen(true) : undefined}
        onSignOut={requestSignOut}
      />

      <SignOutConfirmModal
        isOpen={isSignOutConfirmOpen}
        userDisplayName={userDisplayName}
        onCancel={() => setIsSignOutConfirmOpen(false)}
        onConfirm={handleConfirmSignOut}
      />

      <SessionResumeModal
        session={pendingResumeSession}
        onContinue={handleContinueResumeSession}
        onSwitchAccount={() => handleConfirmSignOut({ openAuth: true })}
      />

      {/* Full Onboarding Flow: 1. Role Selection -> 2. Auth Gate -> 3. Guided Tour -> 4. Icon Menu */}
      {isOnboardingOpen && (
        <OnboardingFlow
          onComplete={handleOnboardingComplete}
          initialRole={role}
          startAtTour={isTourOnly}
          onOpenShare={() => setIsShareOpen(true)}
          onOpenFeedback={handleOpenFeedback}
          onOpenInstall={() => setIsInstallGuideOpen(true)}
          onClose={() => setIsOnboardingOpen(false)}
          onOpenGithubPush={githubPushStatus.enabled ? () => setIsGithubPushOpen(true) : undefined}
          onOpenAdminPanel={() => {
            setAdminPanelOpenedFromOtherScreen(true);
            setIsOnboardingOpen(false);
            setIsAdminPanelOpen(true);
          }}
        />
      )}

      {/* Share App Modal */}
      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
      />

      {/* Feedback & Bug Reporting Modal (Wrench tool) */}
      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
        currentRole={role}
        currentTab={activeTab}
        initialScreenshot={feedbackScreenshot}
        onRetakeScreenshot={captureAppScreenshotSync}
      />

      {/* AI Studio Dev GitHub Push Modal */}
      <GitHubPushModal
        isOpen={isGithubPushOpen}
        onClose={() => setIsGithubPushOpen(false)}
        hasEnvToken={githubPushStatus.hasEnvToken}
        repoName={githubPushStatus.repo}
        branch={githubPushStatus.branch}
      />

      {/* PWA Install Guide Modal (above OnboardingFlow) */}
      <PWAInstallGuideModal
        isOpen={isInstallGuideOpen}
        onClose={() => setIsInstallGuideOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <SessionProvider>
          <MainApp />
        </SessionProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
