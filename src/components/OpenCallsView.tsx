import React, { useState, useEffect, useRef } from 'react';
import {
  Radio,
  Plus,
  MapPin,
  Calendar,
  CalendarPlus,
  Clock,
  DollarSign,
  Speaker,
  Users,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Music,
  Music2,
  Mic2,
  Guitar,
  Star,
  Check,
  Send,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Eye,
  AlertCircle,
  Headphones,
  Sliders,
  SlidersHorizontal,
  ExternalLink,
  Lock,
  AlertTriangle,
  Ticket,
  Link2,
  Pencil,
  Camera,
  QrCode,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { CachetMode, EventProposal, EventSlot, MusicianSlotBid } from '../types/index.ts';
import { formatARS, formatDateBA, sanitizeNumericInput } from '../utils/bookingLogic.ts';
import {
  getSlotDisplayState,
  hasOpenSlotsInProposal,
  hasMusicianAgreedOnEvent,
  isEventVisibleInConvocatorias,
  isBidVisibleToViewer,
  getEffectiveEventStatus,
  getEventLastActionInfo,
  getBidLastActionInfo,
  getBarCancellationPolicyState,
  ADMIN_URGENCY_EMAIL,
} from '../utils/slotBidding.ts';
import {
  BAR_BID_BUCKET_LABELS,
  BAR_BID_BUCKET_ORDER,
  buildOpenCallsBarCascade,
  buildOpenCallsMusicianCascade,
  classifyBarBidHierarchyBucket,
  EVENT_DISPLAY_STATE_LABELS,
  EVENT_DISPLAY_STATE_ORDER,
  getEventDisplayStateForActor,
  getPendingReviewMapForActor,
  type BarBidHierarchyBucket,
  type EventDisplayState,
  type MusicianOpenCallStatusFilter,
} from '../utils/eventHierarchy.ts';
import { CascadingDropdownBar } from './common/CascadingDropdownBar.tsx';
import { CreateEventProposalModal } from './modals/CreateEventProposalModal.tsx';
import { CreateDirectMusicianEventModal } from './modals/CreateDirectMusicianEventModal.tsx';
import { MusicianBidModal } from './modals/MusicianBidModal.tsx';
import { CreateMusicianOpportunityModal } from './modals/CreateMusicianOpportunityModal.tsx';
import { BarDoorCheckInModal } from './modals/BarDoorCheckInModal.tsx';
import { EventBorderauxModal } from './modals/EventBorderauxModal.tsx';
import { MusicianOpportunitiesSection } from './opportunities/MusicianOpportunitiesSection.tsx';
import {
  CreateEventIllustration,
  MusicianProposalsIllustration,
  CallsSearchIllustration,
  DirectEventIllustration,
} from './common/ActionIllustrations.tsx';
import { formatEconomicTermsSummary, formatEventOrBidRemuneration } from '../utils/musicianOpportunities.ts';
import {
  buildPrefilledOpportunityDraftFromDirectEvent,
  canConvertDirectEventToCall,
  countActiveReservationsForEvent,
  isDirectEventCreator,
  type OpportunityPrefillDraft,
} from '../utils/directEvents.ts';
import {
  buildDefaultEventDemoLinks,
  canActorEditEventDemoLinks,
  classifyDemoLinkPlatform,
  sanitizeEventDemoLinks,
} from '../utils/eventDemoLinks.ts';
import { EventDemoLinksEditor } from './common/EventDemoLinksEditor.tsx';
import {
  canActorEditEventPhoto,
  DEFAULT_EVENT_PHOTO,
  resolveEventPhotoUrl,
} from '../utils/eventPhoto.ts';
import { EventPhotoEditor } from './common/EventPhotoEditor.tsx';
import {
  canBarPublishEventToCartelera,
  canMusicianUseEntryMode,
} from '../domain/cuentaYOrdenRules.ts';

interface OpenCallsViewProps {
  onOpenPublishModal?: () => void;
  onOpenApplyModal?: (call: any) => void;
  onOpenReview360?: (event: EventProposal) => void;
  onViewVenue: (venueId: string) => void;
  onViewMusician: (musicianId: string) => void;
  onOpenPostShowConfirmation?: (eventId?: string) => void;
}

export const OpenCallsView: React.FC<OpenCallsViewProps> = ({
  onOpenReview360,
  onViewVenue,
  onViewMusician,
  onOpenPostShowConfirmation,
}) => {
  const {
    role,
    venues,
    ownedVenues,
    currentVenue,
    activeVenueId,
    setActiveVenueId,
    currentMusician,
    activeMusicianId,
    userDisplayName,
    eventProposals,
    slotBids,
    liveShows,
    reviews360,
    publicEventReservations,
    publishEventProposal,
    updateEventProposal,
    updateEventDemoLinks,
    updateEventPhoto,
    cancelEventProposal,
    reopenEventProposal,
    convertBarDirectEventToCall,
    sendAdminUrgency,
    respondToSlotBid,
    musicianOpportunities,
    barOpportunityProposals,
    venueFiscalProfiles,
  } = useApp();

  const [viewMode, setViewMode] = useState<'bar_calls' | 'musician_opps'>('bar_calls');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventProposal | null>(null);
  const [isCreateDirectMusicianModalOpen, setIsCreateDirectMusicianModalOpen] = useState(false);
  const [editingDirectMusicianEvent, setEditingDirectMusicianEvent] = useState<EventProposal | null>(null);
  const [isCreateOpportunityModalOpen, setIsCreateOpportunityModalOpen] = useState(false);
  const [prefillOpportunityDraft, setPrefillOpportunityDraft] = useState<OpportunityPrefillDraft | null>(null);
  const [biddingEvent, setBiddingEvent] = useState<EventProposal | null>(null);
  const [biddingSlot, setBiddingSlot] = useState<EventSlot | null>(null);
  const [doorCheckInEvent, setDoorCheckInEvent] = useState<{ id: string; title: string } | null>(null);
  const [borderauxEventId, setBorderauxEventId] = useState<string | null>(null);

  // Counter offer state inline for bar / musician
  const [counterInputId, setCounterInputId] = useState<string | null>(null);
  const [counterAmountText, setCounterAmountText] = useState<string>('75000');
  const [counterCachetType, setCounterCachetType] = useState<CachetMode>('fijo');
  const [counterMusiciansCount, setCounterMusiciansCount] = useState<number>(2);
  const [counterNote, setCounterNote] = useState<string>('');
  const [negError, setNegError] = useState<string | null>(null);

  // Inline bar cancellation & admin urgency state (no window.confirm)
  const [confirmCancelEventId, setConfirmCancelEventId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelFeedback, setCancelFeedback] = useState<string | null>(null);
  const feedbackBannerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (cancelFeedback && feedbackBannerRef.current) {
      feedbackBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [cancelFeedback]);
  const [urgencyEventId, setUrgencyEventId] = useState<string | null>(null);
  const [urgencyReason, setUrgencyReason] = useState<string>('');
  const [urgencyError, setUrgencyError] = useState<string | null>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [editingDemoEventId, setEditingDemoEventId] = useState<string | null>(null);
  const [editingDemoLinks, setEditingDemoLinks] = useState<string[]>([]);
  const [editingDemoError, setEditingDemoError] = useState<string | null>(null);
  const [editingPhotoEventId, setEditingPhotoEventId] = useState<string | null>(null);
  const [editingPhotoUrl, setEditingPhotoUrl] = useState<string>('');
  const [editingPhotoError, setEditingPhotoError] = useState<string | null>(null);

  // Expandable proposal details (Host and Musician both default to collapsed for scannable lists)
  const [expandedProposalId, setExpandedProposalId] = useState<string | null>(null);
  const [expandedBarProposalIds, setExpandedBarProposalIds] = useState<Record<string, boolean>>({});
  const [expandedMusicianProposalIds, setExpandedMusicianProposalIds] = useState<Record<string, boolean>>({});

  // Cascading status & event filters for bar & musician
  const [barStatusFilter, setBarStatusFilter] = useState<'todos' | EventDisplayState>('todos');
  const [barEventFilter, setBarEventFilter] = useState<string>('todos');
  const [musicianStatusFilter, setMusicianStatusFilter] =
    useState<MusicianOpenCallStatusFilter>('abiertas');
  const [musicianVenueFilter, setMusicianVenueFilter] = useState<string>('todos');
  const [musicianEventFilter, setMusicianEventFilter] = useState<string>('todos');
  const [showFiltersPanel, setShowFiltersPanel] = useState<boolean>(false);

  useEffect(() => {
    const id = setInterval(() => setNowTickMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setCounterInputId(null);
    setCounterNote('');
    setCounterCachetType('fijo');
    setNegError(null);
    setBiddingEvent(null);
    setBiddingSlot(null);
    setConfirmCancelEventId(null);
    setCancelReason('');
    setCancelFeedback(null);
    setUrgencyEventId(null);
    setUrgencyReason('');
    setUrgencyError(null);
    setEditingPhotoEventId(null);
    setEditingPhotoError(null);
    setEditingEvent(null);
    setEditingDirectMusicianEvent(null);
    setExpandedBarProposalIds({});
    setExpandedMusicianProposalIds({});
    setBarStatusFilter('todos');
    setBarEventFilter('todos');
    setMusicianVenueFilter('todos');
    setMusicianStatusFilter('abiertas');
    setMusicianEventFilter('todos');
    setViewMode('bar_calls');
  }, [role, currentVenue?.id, currentMusician?.id]);

  const resolvedViewerMusicianId =
    role === 'musico' ? currentMusician?.id || activeMusicianId : undefined;

  const { byEventId: pendingReviewByEventId } = getPendingReviewMapForActor({
    role,
    activeVenueId: currentVenue?.id,
    activeMusicianId: resolvedViewerMusicianId,
    eventProposals,
    liveShows,
    publicEventReservations,
    reviews360,
    nowMs: nowTickMs,
  });

  const classifyMusicianProposal = (
    p: EventProposal
  ): 'abiertas' | 'cerradas' | null => {
    if (p.isDirectEvent) {
      return null;
    }
    const eff = getEffectiveEventStatus(p, nowTickMs);
    if (eff === 'cancelada' || eff === 'archivado') {
      return null;
    }
    if (eff === 'propuesta') {
      return 'abiertas';
    }
    if (eff === 'para_publicar') {
      if (hasOpenSlotsInProposal(p, slotBids)) {
        return 'abiertas';
      }
      if (
        resolvedViewerMusicianId &&
        slotBids.some(
          (b) =>
            b.eventId === p.id &&
            b.musicianId === resolvedViewerMusicianId &&
            !b.retracted &&
            b.status !== 'rechazada' &&
            b.status !== 'aceptada'
        )
      ) {
        return 'abiertas';
      }
      return hasMusicianAgreedOnEvent(p, resolvedViewerMusicianId, slotBids)
        ? 'cerradas'
        : null;
    }
    return hasMusicianAgreedOnEvent(p, resolvedViewerMusicianId, slotBids)
      ? 'cerradas'
      : null;
  };

  const musicianCascade =
    role === 'musico'
      ? buildOpenCallsMusicianCascade({
          eventProposals,
          venues,
          pendingReviewByEventId,
          classifyProposal: classifyMusicianProposal,
          selectedVenueId: musicianVenueFilter,
          selectedStatus: musicianStatusFilter,
          selectedEventId: musicianEventFilter,
        })
      : null;

  const barLocalVenues = ownedVenues && ownedVenues.length > 0 ? ownedVenues : venues;

  const barScopedEvents =
    role === 'bar'
      ? currentVenue?.id
        ? eventProposals.filter((p) => p.venueId === currentVenue.id)
        : barLocalVenues.length === 0
        ? eventProposals.filter((p) => p.venueId === activeVenueId)
        : []
      : eventProposals;

  const barCascade =
    role === 'bar'
      ? buildOpenCallsBarCascade({
          barScopedEvents,
          pendingReviewByEventId,
          selectedStatus: barStatusFilter,
          selectedEventId: barEventFilter,
          nowMs: nowTickMs,
        })
      : null;

  // Visibilidad estricta por rol y bar activo
  const visibleProposals =
    role === 'musico' && musicianCascade
      ? musicianCascade.filteredProposals
      : role === 'bar' && barCascade
      ? barCascade.filteredProposals
      : eventProposals.filter((p) =>
          isEventVisibleInConvocatorias({
            proposal: p,
            role,
            slotBids,
            musicianId: currentMusician?.id,
          })
        );

  const venueEventCounts = new Map<string, number>();
  eventProposals.forEach((ev) => {
    venueEventCounts.set(ev.venueId, (venueEventCounts.get(ev.venueId) || 0) + 1);
  });
  const otherVenuesWithEvents = barLocalVenues.filter(
    (v) => v.id !== currentVenue?.id && (venueEventCounts.get(v.id) || 0) > 0
  );
  const otherVenuesEventsCount = otherVenuesWithEvents.reduce(
    (sum, v) => sum + (venueEventCounts.get(v.id) || 0),
    0
  );

  const toggleExpand = (id: string) => {
    if (role === 'bar') {
      setExpandedBarProposalIds((prev) => ({ ...prev, [id]: !prev[id] }));
    } else if (role === 'musico') {
      setExpandedMusicianProposalIds((prev) => ({ ...prev, [id]: !prev[id] }));
    } else {
      setExpandedProposalId((prev) => (prev === id ? null : id));
    }
  };

  const handleOpenBidding = (event: EventProposal, slot: EventSlot) => {
    setBiddingEvent(event);
    setBiddingSlot(slot);
  };

  const handleBarPublish = (eventId: string) => {
    const target = eventProposals.find((ev) => ev.id === eventId);
    if (target) {
      const resolvedEntryMode =
        target.publicEntryMode ||
        (target.cachetType === 'a_la_gorra'
          ? 'a_la_gorra'
          : Number(target.ticketPriceARS || 0) === 0
          ? 'gratuita'
          : 'paga');
      const resolvedPrice = Number(target.ticketPriceARS ?? 0);

      if (role === 'musico') {
        const musCheck = canMusicianUseEntryMode(resolvedEntryMode, resolvedPrice);
        if (!musCheck.ok) {
          setCancelFeedback(
            musCheck.reason ||
              'Los músicos solo pueden publicar eventos gratuitos o a la gorra ($ 0).'
          );
          return;
        }
      } else if (role === 'bar') {
        const barCheck = canBarPublishEventToCartelera({
          creatorRole: 'bar',
          publicEntryMode: resolvedEntryMode,
          ticketPriceARS: resolvedPrice,
          onlinePaymentEnabled: true,
          venueFiscalProfile: venueFiscalProfiles[target.venueId],
          requireVenueDetails: false,
        });
        if (!barCheck.ok) {
          setCancelFeedback(barCheck.errors[0]);
          return;
        }
      }
    }
    const publishResult = publishEventProposal(eventId);
    if (!publishResult.ok) {
      setCancelFeedback(
        publishResult.message || 'No se pudo publicar el evento en Cartelera.'
      );
      return;
    }
    setCancelFeedback(null);
  };

  const handleMoveToParaPublicar = (eventId: string) => {
    updateEventProposal(eventId, { status: 'para_publicar' });
  };

  const resolvedBarOwnerId = currentVenue?.ownerBarId || ownedVenues[0]?.ownerBarId || 'bar-1';
  const myOwnedVenueIds = new Set(ownedVenues.map((v) => v.id));
  const musicianOpportunitiesCount =
    role === 'musico'
      ? musicianOpportunities.filter((o) =>
          currentMusician ? o.musicianId === currentMusician.id : true
        ).length
      : role === 'bar'
      ? musicianOpportunities.filter((opp) => {
          if (opp.status === 'borrador') return false;
          const hasMyProp = barOpportunityProposals.some(
            (p) =>
              p.opportunityId === opp.id &&
              (p.barOwnerId === resolvedBarOwnerId || myOwnedVenueIds.has(p.venueId))
          );
          if (hasMyProp) return true;
          if (opp.visibility === 'todos_bares') return true;
          if (!opp.preferredNeighborhoods || opp.preferredNeighborhoods.length === 0) return true;
          if (ownedVenues.length === 0) return true;
          return ownedVenues.some((v) => opp.preferredNeighborhoods!.includes(v.neighborhood));
        }).length
      : 0;

  const myDirectMusicianEvents =
    role === 'musico' && resolvedViewerMusicianId
      ? eventProposals.filter(
          (p) =>
            Boolean(p.isDirectEvent) &&
            p.directCreatorRole === 'musico' &&
            p.directCreatorId === resolvedViewerMusicianId
        )
      : [];

  const barActiveFiltersCount =
    role === 'bar' && barCascade
      ? [
          barStatusFilter !== 'todos',
          barCascade.effectiveEventId !== 'todos',
        ].filter(Boolean).length
      : 0;
  const musicianActiveFiltersCount =
    role === 'musico' && musicianCascade
      ? [
          musicianVenueFilter !== 'todos',
          musicianCascade.effectiveStatus !== 'abiertas',
          musicianCascade.effectiveEventId !== 'todos',
        ].filter(Boolean).length
      : 0;
  const activeFiltersCount = role === 'bar' ? barActiveFiltersCount : musicianActiveFiltersCount;

  const barHasVenue = barLocalVenues.length > 0;
  const barSelectedVenue = currentVenue || (barLocalVenues.length === 1 ? barLocalVenues[0] : null);

  return (
    <div className="space-y-4 pb-20">
      {/* Compact Header */}
      <div className="px-0.5">
        <h1 className="text-xl sm:text-2xl font-extrabold text-white font-display leading-tight">
          {role === 'bar'
            ? 'Mis Eventos'
            : role === 'musico'
            ? 'Fechas & Oportunidades'
            : 'Cartelera'}
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          {role === 'bar'
            ? 'Creá un evento o consultá oportunidades de músicos.'
            : role === 'musico'
            ? 'Elegí una opción para gestionar tus fechas.'
            : 'Shows confirmados en Cartelera.'}
        </p>
      </div>

      {/* Compact Square Icon Buttons: ANFITRIÓN */}
      {role === 'bar' && (
        <div
          className="grid grid-cols-2 gap-3 max-w-md"
          role="group"
          aria-label="Acciones principales del anfitrión"
        >
          {/* Crear evento (la selección de local está dentro del modal) */}
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            aria-label={
              !barHasVenue
                ? 'Crear Local y Proponer Fecha'
                : `Proponer Nueva Fecha (${barSelectedVenue?.name || ''})`
            }
            className="group relative aspect-[4/3] min-h-[120px] max-h-[148px] p-3 rounded-2xl border bg-gradient-to-br from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 border-amber-300/80 text-slate-950 shadow-lg shadow-amber-500/20 ring-1 ring-inset ring-white/30 transition-all active:scale-[0.97] flex flex-col items-center justify-center text-center gap-2"
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-950/90 border border-amber-200/30 flex items-center justify-center shadow-md shrink-0">
              <CreateEventIllustration className="w-9 h-9" />
            </div>
            <span className="text-xs sm:text-[13px] font-black leading-tight text-slate-950">
              {!barHasVenue ? 'Crear local / evento' : 'Crear evento'}
            </span>
          </button>

          {/* Consultar oportunidades de músicos */}
          <button
            type="button"
            aria-pressed={viewMode === 'musician_opps'}
            data-testid="convocatorias-mode-musician-opps"
            aria-label="Oportunidades de Músicos"
            onClick={() => setViewMode(viewMode === 'musician_opps' ? 'bar_calls' : 'musician_opps')}
            className={`group relative aspect-[4/3] min-h-[120px] max-h-[148px] p-3 rounded-2xl border transition-all active:scale-[0.97] flex flex-col items-center justify-center text-center gap-2 ${
              viewMode === 'musician_opps'
                ? 'bg-gradient-to-br from-emerald-500/25 to-slate-900 border-emerald-400/70 shadow-md shadow-emerald-500/15 ring-1 ring-inset ring-emerald-400/25'
                : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-emerald-500/45'
            }`}
          >
            <span
              className={`absolute top-2.5 right-2.5 min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-mono font-bold tabular-nums flex items-center justify-center ${
                viewMode === 'musician_opps'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {musicianOpportunitiesCount}
            </span>
            <div className="w-12 h-12 rounded-2xl bg-slate-950/90 border border-slate-700/80 flex items-center justify-center shrink-0">
              <MusicianProposalsIllustration className="w-9 h-9" />
            </div>
            <span className="text-xs sm:text-[13px] font-extrabold leading-tight text-white">
              Oportunidades de músicos
            </span>
          </button>
        </div>
      )}

      {/* Compact Square Icon Buttons: MÚSICO */}
      {role === 'musico' && (
        <div
          className="grid grid-cols-2 gap-3 max-w-md"
          role="group"
          aria-label="Acciones principales del músico"
        >
          {/* Convocatorias */}
          <button
            type="button"
            aria-pressed={viewMode === 'bar_calls'}
            data-testid="convocatorias-mode-bar-calls"
            aria-label="Convocatorias de Anfitriones"
            onClick={() => setViewMode('bar_calls')}
            className={`group relative aspect-[4/3] min-h-[116px] max-h-[142px] p-3 rounded-2xl border transition-all active:scale-[0.97] flex flex-col items-center justify-center text-center gap-2 ${
              viewMode === 'bar_calls'
                ? 'bg-gradient-to-br from-amber-500/20 to-slate-900 border-amber-400/70 shadow-md shadow-amber-500/15 ring-1 ring-inset ring-amber-400/25'
                : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-amber-500/45'
            }`}
          >
            <span
              className={`absolute top-2.5 right-2.5 min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-mono font-bold tabular-nums flex items-center justify-center ${
                viewMode === 'bar_calls'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {eventProposals.length}
            </span>
            <div className="w-12 h-12 rounded-2xl bg-slate-950/90 border border-slate-700/80 flex items-center justify-center shrink-0">
              <CallsSearchIllustration className="w-9 h-9" />
            </div>
            <span className="text-xs sm:text-[13px] font-extrabold leading-tight text-white">
              Convocatorias
            </span>
          </button>

          {/* Mis oportunidades */}
          <button
            type="button"
            aria-pressed={viewMode === 'musician_opps'}
            data-testid="convocatorias-mode-musician-opps"
            aria-label="Mis Oportunidades"
            onClick={() => setViewMode('musician_opps')}
            className={`group relative aspect-[4/3] min-h-[116px] max-h-[142px] p-3 rounded-2xl border transition-all active:scale-[0.97] flex flex-col items-center justify-center text-center gap-2 ${
              viewMode === 'musician_opps'
                ? 'bg-gradient-to-br from-emerald-500/25 to-slate-900 border-emerald-400/70 shadow-md shadow-emerald-500/15 ring-1 ring-inset ring-emerald-400/25'
                : 'bg-slate-900 hover:bg-slate-800/90 border-slate-700/80 hover:border-emerald-500/45'
            }`}
          >
            <span
              className={`absolute top-2.5 right-2.5 min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-mono font-bold tabular-nums flex items-center justify-center ${
                viewMode === 'musician_opps'
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {musicianOpportunitiesCount}
            </span>
            <div className="w-12 h-12 rounded-2xl bg-slate-950/90 border border-slate-700/80 flex items-center justify-center shrink-0">
              <MusicianProposalsIllustration className="w-9 h-9" />
            </div>
            <span className="text-xs sm:text-[13px] font-extrabold leading-tight text-white">
              Mis oportunidades
            </span>
          </button>

          {/* Publicar oportunidad */}
          <button
            type="button"
            data-testid="open-create-opportunity-btn"
            onClick={() => {
              setPrefillOpportunityDraft(null);
              setIsCreateOpportunityModalOpen(true);
            }}
            className="group relative aspect-[4/3] min-h-[116px] max-h-[142px] p-3 rounded-2xl border bg-gradient-to-br from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 border-amber-300/80 text-slate-950 shadow-lg shadow-amber-500/20 ring-1 ring-inset ring-white/30 transition-all active:scale-[0.97] flex flex-col items-center justify-center text-center gap-2"
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-950/90 border border-amber-200/30 flex items-center justify-center shadow-md shrink-0">
              <CreateEventIllustration className="w-9 h-9" />
            </div>
            <span className="text-xs sm:text-[13px] font-black leading-tight text-slate-950">
              Publicar oportunidad
            </span>
          </button>

          {/* Evento directo */}
          <button
            type="button"
            data-testid="open-create-direct-musician-event-btn"
            onClick={() => setIsCreateDirectMusicianModalOpen(true)}
            className="group relative aspect-[4/3] min-h-[116px] max-h-[142px] p-3 rounded-2xl border bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/35 hover:border-emerald-400/60 transition-all active:scale-[0.97] flex flex-col items-center justify-center text-center gap-2"
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-950/90 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <DirectEventIllustration className="w-9 h-9" />
            </div>
            <span className="text-xs sm:text-[13px] font-extrabold leading-tight text-emerald-100">
              Evento directo
            </span>
          </button>
        </div>
      )}

      {/* Events / Opportunities Section Header + Inline Filters */}
      {(role === 'bar' || role === 'musico') && (
        <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
          <div className="flex items-center justify-between gap-2">
            {role === 'bar' && viewMode === 'musician_opps' ? (
              <button
                type="button"
                data-testid="convocatorias-mode-bar-calls"
                aria-label="Mis Eventos"
                onClick={() => setViewMode('bar_calls')}
                className="min-h-[38px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 transition-all active:scale-[0.97]"
              >
                <Mic2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Ver eventos creados ({barScopedEvents.length})</span>
              </button>
            ) : (
              <h2 className="text-sm font-extrabold text-white truncate flex items-center gap-1.5">
                {viewMode === 'musician_opps' ? (
                  <>
                    <Music2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Mis oportunidades ({musicianOpportunitiesCount})</span>
                  </>
                ) : (
                  <>
                    <Mic2 className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      {role === 'bar'
                        ? `Eventos creados (${barScopedEvents.length})`
                        : `Convocatorias abiertas (${eventProposals.length})`}
                    </span>
                  </>
                )}
              </h2>
            )}

            {viewMode === 'bar_calls' && (
              <button
                type="button"
                data-testid="toggle-opencalls-filters-btn"
                onClick={() => setShowFiltersPanel((prev) => !prev)}
                aria-expanded={showFiltersPanel}
                aria-label="Filtros"
                title="Mostrar u ocultar filtros"
                className={`relative min-h-[38px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.96] shrink-0 whitespace-nowrap ${
                  showFiltersPanel || activeFiltersCount > 0
                    ? 'bg-gradient-to-r from-amber-400 to-amber-500 border-amber-400 text-slate-950 font-bold shadow-sm shadow-amber-500/20'
                    : 'bg-slate-900 border-slate-700/80 hover:border-amber-500/40 hover:bg-slate-800/80 text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Filtros</span>
                {activeFiltersCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-amber-400 text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {activeFiltersCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Local Filter (Multi-venue Host) right with the Events list */}
          {role === 'bar' && viewMode === 'bar_calls' && barLocalVenues.length > 1 && (
            <div className="space-y-1">
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-amber-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  id="bar-venue-switcher"
                  data-testid="bar-venue-switcher"
                  aria-label="Local o sala activa"
                  value={currentVenue?.id || ''}
                  onChange={(e) => {
                    setActiveVenueId(e.target.value);
                    setBarStatusFilter('todos');
                    setBarEventFilter('todos');
                  }}
                  className="w-full min-h-[42px] appearance-none pl-8 pr-8 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-amber-500/50 focus:border-amber-400 text-xs font-semibold text-slate-100 outline-none truncate transition-colors"
                >
                  {barLocalVenues.map((v) => {
                    const count = venueEventCounts.get(v.id) || 0;
                    return (
                      <option key={v.id} value={v.id}>
                        {v.name} · {v.neighborhood} ({count} {count === 1 ? 'evento' : 'eventos'})
                      </option>
                    );
                  })}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
              {otherVenuesEventsCount > 0 && (
                <p
                  data-testid="other-venues-events-hint"
                  className="text-[11px] text-slate-400"
                >
                  Hay {otherVenuesEventsCount}{' '}
                  {otherVenuesEventsCount === 1 ? 'evento' : 'eventos'} en{' '}
                  {otherVenuesWithEvents.length === 1 ? 'otro local' : 'otros locales'}.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {viewMode === 'musician_opps' && (role === 'bar' || role === 'musico') ? (
        <MusicianOpportunitiesSection
          mode={role === 'musico' ? 'convocatorias_musico' : 'convocatorias_bar'}
          onViewVenue={onViewVenue}
          onViewMusician={onViewMusician}
        />
      ) : (
      <>
      {/* Bar Cascading Dropdown Filters (mounted in DOM, collapsed behind filter icon) */}
      {role === 'bar' && barCascade && (
        <div className={showFiltersPanel ? 'block' : 'hidden'}>
          <CascadingDropdownBar
            title="Filtros"
            hasActiveFilters={barStatusFilter !== 'todos' || barCascade.effectiveEventId !== 'todos'}
            onReset={() => {
              setBarStatusFilter('todos');
              setBarEventFilter('todos');
            }}
            fields={[
              {
                id: 'bar-events-status-select',
                testId: 'bar-events-status-select',
                label: 'Estado',
                value: barStatusFilter,
                onChange: (val) => {
                  setBarStatusFilter(val as 'todos' | EventDisplayState);
                  setBarEventFilter('todos');
                },
                options: barCascade.statusOptions,
              },
              {
                id: 'bar-events-event-select',
                testId: 'bar-events-event-select',
                label: 'Evento',
                value: barCascade.effectiveEventId,
                onChange: (val) => setBarEventFilter(val),
                options: barCascade.eventOptions,
              },
            ]}
          />
        </div>
      )}

      {/* Musician Cascading Dropdown Filters (mounted in DOM, collapsed behind filter icon) */}
      {role === 'musico' && musicianCascade && (
        <div className={showFiltersPanel ? 'block' : 'hidden'}>
          <CascadingDropdownBar
            title="Filtros"
            hasActiveFilters={
              musicianVenueFilter !== 'todos' ||
              musicianCascade.effectiveStatus !== 'abiertas' ||
              musicianCascade.effectiveEventId !== 'todos'
            }
            onReset={() => {
              setMusicianVenueFilter('todos');
              setMusicianStatusFilter('abiertas');
              setMusicianEventFilter('todos');
            }}
            fields={[
              {
                id: 'musician-calls-venue-select',
                testId: 'musician-calls-venue-select',
                label: 'Anfitrión',
                value: musicianVenueFilter,
                onChange: (nextVenueId) => {
                  const nextCascade = buildOpenCallsMusicianCascade({
                    eventProposals,
                    venues,
                    pendingReviewByEventId,
                    classifyProposal: classifyMusicianProposal,
                    selectedVenueId: nextVenueId,
                    selectedStatus: musicianStatusFilter,
                    selectedEventId: 'todos',
                  });
                  setMusicianVenueFilter(nextVenueId);
                  setMusicianStatusFilter(nextCascade.effectiveStatus);
                  setMusicianEventFilter('todos');
                },
                options: musicianCascade.venueOptions,
              },
              {
                id: 'musician-calls-status-select',
                testId: 'musician-calls-status-select',
                label: 'Estado',
                value: musicianCascade.effectiveStatus,
                onChange: (val) => {
                  setMusicianStatusFilter(val as MusicianOpenCallStatusFilter);
                  setMusicianEventFilter('todos');
                },
                options: musicianCascade.statusOptions,
              },
              {
                id: 'musician-calls-event-select',
                testId: 'musician-calls-event-select',
                label: 'Evento',
                value: musicianCascade.effectiveEventId,
                onChange: (val) => setMusicianEventFilter(val),
                options: musicianCascade.eventOptions,
              },
            ]}
          />
        </div>
      )}

      {cancelFeedback && (
        <div
          ref={feedbackBannerRef}
          data-testid="opencalls-publish-feedback"
          className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 font-semibold flex items-center justify-between gap-2 shadow-sm"
        >
          <span>{cancelFeedback}</span>
          <button
            type="button"
            onClick={() => setCancelFeedback(null)}
            className="text-[10px] uppercase font-bold underline ml-2 text-amber-200 hover:text-white shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Proposals & Direct Events List */}
      {(() => {
        const renderProposalCard = (proposal: EventProposal) => {
          const isExpanded =
            role === 'bar'
              ? Boolean(expandedBarProposalIds[proposal.id])
              : role === 'musico'
              ? Boolean(expandedMusicianProposalIds[proposal.id])
              : expandedProposalId === proposal.id;
            const effectiveStatus = getEffectiveEventStatus(proposal);
            const pendingReviewItem = pendingReviewByEventId.get(proposal.id);
            const isArchived = effectiveStatus === 'archivado';
            const isCancelled = effectiveStatus === 'cancelada';
            const isReadOnly = isArchived || isCancelled;
            const eventLastAction = getEventLastActionInfo(proposal, slotBids);
            const entryMode =
              proposal.publicEntryMode ||
              (proposal.cachetType === 'a_la_gorra'
                ? 'a_la_gorra'
                : Number(proposal.ticketPriceARS || 0) === 0
                ? 'gratuita'
                : 'paga');
            const ticketLabel =
              entryMode === 'a_la_gorra'
                ? 'A la gorra'
                : entryMode === 'gratuita' || Number(proposal.ticketPriceARS || 0) === 0
                ? 'Gratuita ($ 0)'
                : `Entrada ${formatARS(Number(proposal.ticketPriceARS))}`;
            const statusShortLabel =
              effectiveStatus === 'propuesta'
                ? 'Propuesta'
                : effectiveStatus === 'para_publicar'
                ? 'Lista'
                : effectiveStatus === 'publicada'
                ? 'Publicada'
                : effectiveStatus === 'agotada'
                ? 'Agotada'
                : effectiveStatus === 'archivado'
                ? 'Archivado'
                : 'Cancelada';
            const statusPillClass =
              effectiveStatus === 'publicada'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : effectiveStatus === 'para_publicar'
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                : effectiveStatus === 'agotada' || effectiveStatus === 'cancelada'
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                : effectiveStatus === 'archivado'
                ? 'bg-slate-800 text-slate-300 border-slate-700'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

            const proposalBids = slotBids.filter(
              (b) =>
                b.eventId === proposal.id &&
                isBidVisibleToViewer({
                  bid: b,
                  viewerRole: role,
                  viewerMusicianId: resolvedViewerMusicianId,
                  viewerVenueId: role === 'bar' ? currentVenue?.id : undefined,
                  parentEvent: proposal,
                })
            );
            const hasAtLeastOneSlotCovered = proposal.slots.some(
              (s) =>
                s.status === 'confirmado' ||
                (s.status !== 'libre' && s.status !== 'negociando' && Boolean(s.assignedMusicianId))
            );

            return (
              <div
                key={proposal.id}
                data-testid={`event-card-${proposal.id}`}
                className={`border rounded-2xl overflow-hidden shadow-lg transition-all space-y-0 ${
                  isReadOnly
                    ? 'bg-slate-900 border-slate-800 opacity-90'
                    : 'bg-slate-900 border-slate-800 hover:border-amber-500/40'
                }`}
              >
                {/* Compact Summary Toggle Row (collapsed by default for Host & Musician) */}
                {(role === 'bar' || role === 'musico') && (
                  <button
                    type="button"
                    data-testid={`${role === 'bar' ? 'bar' : 'musician'}-event-summary-${proposal.id}`}
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpand(proposal.id)}
                    className="w-full p-3.5 sm:px-5 sm:py-3.5 flex items-center gap-3 text-left hover:bg-slate-800/40 transition-colors"
                  >
                    <img
                      src={resolveEventPhotoUrl(proposal.venuePhoto, DEFAULT_EVENT_PHOTO)}
                      alt={proposal.venueName}
                      className="w-10 h-10 rounded-xl object-cover border border-slate-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white text-sm leading-snug truncate">
                          {proposal.title}
                        </span>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase border shrink-0 ${statusPillClass}`}
                        >
                          {statusShortLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
                        {role === 'musico' && (
                          <>
                            <span className="font-semibold text-slate-200 truncate max-w-[140px]">
                              {proposal.venueName}
                            </span>
                            <span className="text-slate-600">•</span>
                          </>
                        )}
                        <span className="font-mono font-bold text-amber-400">
                          {proposal.eventCode}
                        </span>
                        <span className="text-slate-600">•</span>
                        <span className="whitespace-nowrap">
                          {formatDateBA(proposal.date)} · {proposal.startTime} hs
                        </span>
                        <span className="text-slate-600">•</span>
                        <span
                          data-testid={`event-summary-price-${proposal.id}`}
                          className="font-bold text-emerald-300 whitespace-nowrap"
                        >
                          {ticketLabel}
                        </span>
                        {!proposal.isDirectEvent && proposalBids.length > 0 && (
                          <>
                            <span className="text-slate-600">•</span>
                            <span className="text-amber-300 font-semibold whitespace-nowrap">
                              {proposalBids.length} postul.
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="w-7 h-7 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-center text-slate-300 shrink-0">
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>
                )}

                {/* Header & Full Body (expandable for Host & Musician) */}
                {(role !== 'bar' && role !== 'musico' || isExpanded) && (
                <div className={`p-4 sm:p-5 space-y-3 ${(role === 'bar' || role === 'musico') ? 'border-t border-slate-800/80' : ''}`}>
                  <div className="flex flex-col-reverse gap-2.5">
                    <div className="flex items-start space-x-3 min-w-0 flex-1 w-full">
                      <img
                        src={resolveEventPhotoUrl(proposal.venuePhoto, DEFAULT_EVENT_PHOTO)}
                        alt={proposal.venueName}
                        data-testid={`event-card-photo-${proposal.id}`}
                        onClick={() => onViewVenue(proposal.venueId)}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-700 cursor-pointer hover:border-amber-500/50 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3
                            onClick={() => onViewVenue(proposal.venueId)}
                            className="font-bold text-white text-base font-display hover:text-amber-400 cursor-pointer break-words leading-snug"
                          >
                            {proposal.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {role === 'bar' && !isArchived && (
                              <button
                                type="button"
                                data-testid={`edit-event-btn-${proposal.id}`}
                                onClick={() => setEditingEvent(proposal)}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 transition-colors shrink-0"
                              >
                                <Pencil className="w-3 h-3 shrink-0" />
                                <span>{isCancelled ? 'Editar y reabrir' : 'Editar'}</span>
                              </button>
                            )}
                            {canActorEditEventPhoto({
                              event: proposal,
                              role,
                              venueId: currentVenue?.id,
                              musicianId: resolvedViewerMusicianId,
                              nowMs: nowTickMs,
                            }) &&
                              editingPhotoEventId !== proposal.id && (
                                <button
                                  type="button"
                                  data-testid={`edit-event-photo-btn-${proposal.id}`}
                                  onClick={() => {
                                    setEditingPhotoEventId(proposal.id);
                                    setEditingPhotoUrl(
                                      resolveEventPhotoUrl(proposal.venuePhoto, DEFAULT_EVENT_PHOTO)
                                    );
                                    setEditingPhotoError(null);
                                  }}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-400 text-[11px] font-bold inline-flex items-center gap-1 transition-colors shrink-0"
                                >
                                  <Camera className="w-3 h-3 shrink-0" />
                                  <span>Cambiar foto</span>
                                </button>
                              )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center text-xs text-slate-400 gap-x-2 gap-y-0.5 mt-0.5 min-w-0">
                          <span className="inline-flex items-center space-x-1 min-w-0">
                            <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span className="truncate">
                              {proposal.venueName} • {proposal.venueNeighborhood}
                              {proposal.venueAddress ? ` (${proposal.venueAddress})` : ''}
                            </span>
                          </span>
                          {proposal.venueAddress && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                `${proposal.venueName}, ${proposal.venueAddress}, ${proposal.venueNeighborhood}, Buenos Aires`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-400 text-[10px] font-semibold transition-colors shrink-0"
                            >
                              <ExternalLink className="w-2.5 h-2.5" />
                              <span>Ver en Google Maps</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {proposal.isDirectEvent && (
                        <span
                          data-testid={`direct-event-badge-${proposal.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black uppercase border bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                        >
                          <Ticket className="w-3 h-3" />
                          <span>Sin convocatoria • Cartelera & Ticketera</span>
                        </span>
                      )}
                      {pendingReviewItem && (
                        <>
                          <span
                            data-testid={`event-pending-review-badge-${proposal.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black uppercase border bg-amber-500/15 text-amber-300 border-amber-500/30"
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>A calificar</span>
                          </span>
                          {pendingReviewItem.availability.isAvailable && onOpenReview360 && (
                            <button
                              type="button"
                              data-testid={`open-calls-rate-event-${proposal.id}`}
                              onClick={() => onOpenReview360(proposal)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shadow-sm"
                            >
                              <Star className="w-3 h-3 fill-slate-950" />
                              <span>Calificar ahora</span>
                            </button>
                          )}
                        </>
                      )}
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-black uppercase border ${
                          effectiveStatus === 'publicada'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : effectiveStatus === 'para_publicar'
                            ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                            : effectiveStatus === 'agotada'
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            : effectiveStatus === 'cancelada'
                            ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            : effectiveStatus === 'archivado'
                            ? 'bg-slate-800 text-slate-300 border-slate-700'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {effectiveStatus === 'propuesta'
                          ? 'Propuesta de Evento'
                          : effectiveStatus === 'para_publicar'
                          ? 'Lista para Publicar'
                          : effectiveStatus === 'publicada'
                          ? 'Publicada en Cartelera'
                          : effectiveStatus === 'agotada'
                          ? 'Agotada'
                          : effectiveStatus === 'archivado'
                          ? 'Archivado • Solo lectura'
                          : role === 'bar'
                          ? 'Cancelada • Podés reabrir'
                          : 'Cancelada'}
                      </span>
                    </div>
                  </div>

                  {editingPhotoEventId === proposal.id && (
                    <div
                      data-testid={`edit-event-photo-panel-${proposal.id}`}
                      className="space-y-2.5"
                    >
                      <EventPhotoEditor
                        photoUrl={editingPhotoUrl}
                        onChange={(nextUrl) => {
                          setEditingPhotoUrl(nextUrl);
                          if (editingPhotoError) setEditingPhotoError(null);
                        }}
                        defaultPhotoUrl={DEFAULT_EVENT_PHOTO}
                        label="Cambiar foto del evento"
                        helperText="La nueva foto se mostrará en Convocatorias y en la Cartelera pública."
                        testIdPrefix={`event-edit-photo-${proposal.id}`}
                        accent="amber"
                        errorMessage={editingPhotoError}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid={`save-event-photo-btn-${proposal.id}`}
                          onClick={() => {
                            const res = updateEventPhoto(proposal.id, editingPhotoUrl);
                            if (!res.ok) {
                              setEditingPhotoError(res.message || 'No se pudo actualizar la foto.');
                              return;
                            }
                            setEditingPhotoEventId(null);
                            setEditingPhotoError(null);
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-colors"
                        >
                          Guardar foto
                        </button>
                        <button
                          type="button"
                          data-testid={`cancel-event-photo-btn-${proposal.id}`}
                          onClick={() => {
                            setEditingPhotoEventId(null);
                            setEditingPhotoError(null);
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Direct Event Details Summary */}
                  {proposal.isDirectEvent && (
                    <div
                      data-testid={`direct-event-summary-${proposal.id}`}
                      className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-emerald-300 font-bold">
                        <span>{proposal.directEventType || 'Fecha en vivo'}</span>
                        <span className="text-slate-400 font-normal">• Horario: {proposal.startTime} a {proposal.endTime} hs</span>
                      </div>
                      {proposal.directLineupDescription && (
                        <p className="text-[11px] text-slate-200">
                          <strong className="text-slate-300">Bandas / Músicos:</strong> {proposal.directLineupDescription}
                        </p>
                      )}
                      {proposal.directPaymentSummary && (
                        <p className="text-[11px] text-emerald-300">
                          <strong className="text-slate-300">Modalidad de pago y entrada:</strong> {proposal.directPaymentSummary}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Origin indicator for musician-initiated confirmed events */}
                  {proposal.originType === 'musico' && !proposal.isDirectEvent && (
                    <div
                      data-testid={`event-origin-musico-${proposal.id}`}
                      className="text-[11px] font-semibold text-cyan-300 flex flex-wrap items-center gap-2"
                    >
                      <span>Origen: Oportunidad de Músico</span>
                      {proposal.acceptedEconomicVersion ? (
                        <span className="text-slate-400 font-mono">
                          • Acuerdo v{proposal.acceptedEconomicVersion}
                        </span>
                      ) : null}
                    </div>
                  )}

                  {/* Date, Capacity, Ticket Price & Global Cachet */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs">
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold block">Fecha</span>
                      <strong className="text-white">{formatDateBA(proposal.date)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold block">Cupo Disponible</span>
                      {proposal.remainingCapacity <= 0 ? (
                        <strong className="text-rose-400 font-black">0 / {proposal.totalCapacity} pers. (Agotada)</strong>
                      ) : (
                        <strong className="text-white">
                          <span className={proposal.remainingCapacity < proposal.totalCapacity ? 'text-amber-400 font-black' : ''}>
                            {proposal.remainingCapacity}
                          </span>
                          <span className="text-slate-400 font-semibold"> / {proposal.totalCapacity} pers.</span>
                        </strong>
                      )}
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold block">Entrada (Público)</span>
                      <strong
                        data-testid={`event-card-ticket-price-${proposal.id}`}
                        className="text-cyan-300 font-extrabold"
                      >
                        {ticketLabel}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold block">Remuneración</span>
                      <strong className="text-emerald-400 font-extrabold">
                        {proposal.agreedEconomicTerms
                          ? formatEconomicTermsSummary(proposal.agreedEconomicTerms)
                          : formatEventOrBidRemuneration({
                              economicTerms: proposal.agreedEconomicTerms,
                              amountARS: proposal.baseCachetARS,
                              cachetType: proposal.cachetType,
                            })}
                      </strong>
                    </div>
                  </div>

                  {/* Last Action Audit Strip */}
                  <div
                    data-testid={`event-last-action-${proposal.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px]"
                  >
                    <span className="text-slate-300 flex items-center gap-1.5 min-w-0">
                      <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="break-words">
                        <strong className="text-white">Última actualización:</strong>{' '}
                        <span className="text-amber-300 font-semibold">{eventLastAction.actorLabel}</span> —{' '}
                        {eventLastAction.summary}
                      </span>
                    </span>
                    <span className="text-slate-400 font-mono text-[10px] shrink-0">
                      {eventLastAction.formattedTime}
                    </span>
                  </div>

                  {/* Read-Only / Reopen Banner for Archived / Cancelled Events */}
                  {isReadOnly && (
                    <div
                      data-testid={`event-readonly-banner-${proposal.id}`}
                      className={`px-3 py-2.5 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                        isCancelled && role === 'bar' && !isArchived
                          ? 'bg-amber-950/30 border-amber-500/35 text-amber-200'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isCancelled && role === 'bar' && !isArchived ? (
                          <RotateCcw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span>
                          {isArchived
                            ? 'Evento finalizado y archivado — visible en modo solo lectura para todos los perfiles.'
                            : role === 'bar'
                            ? 'Evento cancelado. Podés volverlo a Propuesta para editar sus datos o publicarlo nuevamente.'
                            : 'Evento cancelado por el anfitrión.'}
                        </span>
                      </span>
                    </div>
                  )}

                  {/* Rider Summary (hidden for musician-created direct events) */}
                  {!(proposal.isDirectEvent && proposal.directCreatorRole === 'musico') && (
                    <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-slate-300 font-bold">
                        <Speaker className="w-3.5 h-3.5 text-amber-400" />
                        <span>Equipamiento provisto por el Anfitrión:</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Escenario {proposal.rider?.stageSize || 'Estándar'} • Sonido: {proposal.rider?.soundSystem || 'PA de sala'} • Luces: {proposal.rider?.lighting || 'Iluminación básica'}
                      </p>
                    </div>
                  )}

                  {/* Event Demo Links (Spotify / YouTube) */}
                  {(() => {
                    const creatorCanEditDemos = canActorEditEventDemoLinks({
                      event: proposal,
                      role,
                      venueId: currentVenue?.id,
                      musicianId: resolvedViewerMusicianId,
                      nowMs: nowTickMs,
                    });
                    const eventDemoLinks = sanitizeEventDemoLinks(proposal.demoLinks);
                    const isEditingThisEventDemos = editingDemoEventId === proposal.id;
                    const creatorDefaultLinks =
                      role === 'musico' ? buildDefaultEventDemoLinks(currentMusician) : [];

                    if (eventDemoLinks.length === 0 && !creatorCanEditDemos) {
                      return null;
                    }

                    return (
                      <div
                        data-testid={`event-demo-links-panel-${proposal.id}`}
                        className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-bold text-white">
                            <Link2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>Demos musicales (Spotify / YouTube)</span>
                          </span>
                          {creatorCanEditDemos && !isEditingThisEventDemos && (
                            <button
                              type="button"
                              data-testid={`edit-event-demos-btn-${proposal.id}`}
                              onClick={() => {
                                setEditingDemoEventId(proposal.id);
                                setEditingDemoLinks(
                                  eventDemoLinks.length > 0 ? [...eventDemoLinks] : []
                                );
                                setEditingDemoError(null);
                              }}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>
                                {eventDemoLinks.length > 0 ? 'Editar links' : 'Agregar links'}
                              </span>
                            </button>
                          )}
                        </div>

                        {isEditingThisEventDemos ? (
                          <div className="space-y-2.5">
                            <EventDemoLinksEditor
                              links={editingDemoLinks}
                              onChange={(next) => {
                                setEditingDemoLinks(next);
                                if (editingDemoError) setEditingDemoError(null);
                              }}
                              defaultLinks={creatorDefaultLinks}
                              label="Editar links del evento"
                              helperText="Podés agregar nuevos links, modificar los actuales o eliminar los links por defecto."
                              testIdPrefix={`event-edit-demos-${proposal.id}`}
                              accent="amber"
                              errorMessage={editingDemoError}
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                data-testid={`save-event-demos-btn-${proposal.id}`}
                                onClick={() => {
                                  const res = updateEventDemoLinks(proposal.id, editingDemoLinks);
                                  if (!res.ok) {
                                    setEditingDemoError(
                                      res.message || 'No se pudieron guardar los links.'
                                    );
                                    return;
                                  }
                                  setEditingDemoEventId(null);
                                  setEditingDemoError(null);
                                }}
                                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-colors"
                              >
                                Guardar links
                              </button>
                              <button
                                type="button"
                                data-testid={`cancel-event-demos-btn-${proposal.id}`}
                                onClick={() => {
                                  setEditingDemoEventId(null);
                                  setEditingDemoError(null);
                                }}
                                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        ) : eventDemoLinks.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {eventDemoLinks.map((url, idx) => {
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
                                  data-testid={`event-demo-link-chip-${proposal.id}-${idx}`}
                                  title={url}
                                  className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${chipClass}`}
                                >
                                  <span>{label}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                              );
                            })}
                          </div>
                        ) : (
                          <p
                            data-testid={`event-demo-links-empty-${proposal.id}`}
                            className="text-[11px] text-slate-400"
                          >
                            Sin links de Spotify o YouTube cargados todavía. Podés agregarlos para que se vean en Cartelera.
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  {/* Slots List OR Non-applicable calls notice for Direct Events */}
                  {proposal.isDirectEvent ? (
                    <div
                      data-testid={`direct-event-calls-na-${proposal.id}`}
                      className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                          Convocatorias, negociaciones y propuestas
                        </span>
                        <span className="text-white font-semibold">
                          No aplica — evento publicado directamente para cartelera y venta de entradas.
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 font-bold text-[11px] shrink-0 self-start sm:self-center">
                        No aplica • {proposal.startTime} a {proposal.endTime} hs
                      </span>
                    </div>
                  ) : (
                  <div className="space-y-2">
                    <span className="text-slate-300 text-xs font-bold block">
                      Horarios y Músicos Solicitados ({proposal.slots.length}):
                    </span>

                    <div className="space-y-1.5">
                      {proposal.slots.map((slot) => {
                        const slotState = getSlotDisplayState({
                          proposal,
                          slot,
                          slotBids,
                          viewerRole: role,
                          viewerMusicianId: resolvedViewerMusicianId,
                        });

                        return (
                          <div
                            key={slot.id}
                            className={`p-3 rounded-xl bg-slate-950/70 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                              slotState.availability === 'confirmado'
                                ? 'border-emerald-500/30'
                                : slotState.availability === 'bloqueado'
                                ? 'border-amber-500/30'
                                : 'border-slate-800'
                            }`}
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-amber-400">
                                  Horario {slot.startTime} a {slot.endTime} hs
                                </span>
                                <span className="text-slate-400">
                                  ({slot.requiredMusicians} {slot.requiredMusicians === 1 ? 'músico' : 'músicos'})
                                </span>
                              </div>

                              {slotState.availability === 'confirmado' ? (
                                <div className="text-emerald-400 font-bold flex items-center gap-1 mt-0.5">
                                  <Check className="w-3.5 h-3.5 stroke-[3] shrink-0" />
                                  <span>
                                    {role === 'bar'
                                      ? `Acordado con: ${slotState.assignedMusicianName || 'Músico confirmado'} (${formatEventOrBidRemuneration({
                                          economicTerms: slot.agreedEconomicTerms || proposal.agreedEconomicTerms,
                                          amountARS: slotState.agreedCachetARS ?? proposal.baseCachetARS,
                                          cachetType: slotState.agreedCachetType ?? proposal.cachetType,
                                        })}) • Músico y anfitrión ya acordaron este horario`
                                      : slotState.isLockedByViewer
                                      ? `Acordado con: ${slotState.assignedMusicianName || 'Tu banda'} (${formatEventOrBidRemuneration({
                                          economicTerms: slot.agreedEconomicTerms || proposal.agreedEconomicTerms,
                                          amountARS: slotState.agreedCachetARS ?? proposal.baseCachetARS,
                                          cachetType: slotState.agreedCachetType ?? proposal.cachetType,
                                        })}) • Ya acordaste este horario con el anfitrión`
                                      : `Horario reservado • El anfitrión y ${slotState.assignedMusicianName || 'un músico'} ya acordaron este horario`}
                                  </span>
                                </div>
                              ) : slotState.availability === 'bloqueado' ? (
                                <div className="text-amber-300 font-semibold flex items-center gap-1.5 mt-0.5 text-[11px]">
                                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  <span>
                                    {role === 'bar'
                                      ? slotState.activeBid?.status === 'contraoferta_bar'
                                        ? `Contraoferta enviada a ${slotState.activeBid.musicianName} • Esperando respuesta del músico (ver abajo)`
                                        : slotState.activeBid?.status === 'contraoferta_musico'
                                        ? `Contraoferta de ${slotState.activeBid.musicianName} pendiente de tu revisión (ver abajo)`
                                        : `Propuesta de ${slotState.activeBid?.musicianName || 'músico'} pendiente de tu revisión (ver abajo)`
                                      : slotState.isLockedByViewer
                                      ? slotState.activeBid?.status === 'contraoferta_bar'
                                        ? 'Contraoferta del anfitrión recibida • Respondé abajo o en Mis Postulaciones'
                                        : 'Ya te postulaste • Horario bloqueado mientras se revisa tu propuesta'
                                      : 'Horario bloqueado • Propuesta de otro músico en revisión'}
                                  </span>
                                </div>
                              ) : (
                                <div className="text-slate-400 text-[11px] mt-0.5">
                                  {isArchived
                                    ? 'Horario archivado (evento finalizado • solo lectura)'
                                    : isCancelled
                                    ? 'Horario cancelado (evento cerrado)'
                                    : effectiveStatus === 'publicada' || effectiveStatus === 'agotada'
                                    ? 'Horario sin músico asignado (convocatoria cerrada en cartelera)'
                                    : role === 'bar'
                                    ? 'Horario libre • Esperando postulaciones de músicos'
                                    : slotState.wasPreviouslyRejectedForViewer
                                    ? 'Disponible para postular • Horario liberado tras propuesta anterior rechazada'
                                    : 'Disponible para postular'}
                                </div>
                              )}
                            </div>

                            {/* Musician action to bid — solo si el horario está libre y el evento activo */}
                            {slotState.canBid && !isReadOnly ? (
                              <button
                                onClick={() => handleOpenBidding(proposal, slot)}
                                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1 shadow-md shrink-0"
                              >
                                <Music className="w-3 h-3" />
                                <span>Cubrir este Horario</span>
                              </button>
                            ) : role === 'musico' && slotState.availability === 'bloqueado' && !isReadOnly ? (
                              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold text-[11px] inline-flex items-center gap-1 shrink-0">
                                <Lock className="w-3 h-3" />
                                <span>{slotState.isLockedByViewer ? 'Ya te postulaste' : 'Bloqueado'}</span>
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  )}

                  {/* Bar actions to Move to 'para_publicar', 'publicada', or inline cancel / urgency */}
                  {role === 'bar' && (() => {
                    const barCancelPolicy = getBarCancellationPolicyState({
                      event: proposal,
                      reservations: publicEventReservations,
                      nowMs: nowTickMs,
                    });

                    return (
                    <div className="pt-3 border-t border-slate-800 space-y-2.5">
                      {!isReadOnly && (
                        <div
                          data-testid={`bar-cancel-policy-${proposal.id}`}
                          className={`px-3 py-2 rounded-xl border text-[11px] flex items-start gap-2 ${
                            barCancelPolicy.canCancel
                              ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                              : 'bg-amber-950/40 border-amber-500/30 text-amber-300'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{barCancelPolicy.reason}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-400">
                          Código de referencia: <span className="font-mono text-amber-400 font-bold">{proposal.eventCode}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {effectiveStatus !== 'cancelada' && (
                            <button
                              type="button"
                              data-testid={`open-door-checkin-${proposal.id}`}
                              onClick={() =>
                                setDoorCheckInEvent({ id: proposal.id, title: proposal.title })
                              }
                              className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold transition-colors flex items-center gap-1.5"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Control de Puerta QR</span>
                            </button>
                          )}

                          <button
                            type="button"
                            data-testid={`open-borderaux-${proposal.id}`}
                            onClick={() => setBorderauxEventId(proposal.id)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors flex items-center gap-1.5"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Borderaux & Balance</span>
                          </button>

                          {isCancelled && !isArchived && (
                            <>
                              <button
                                type="button"
                                data-testid={`bar-reopen-event-${proposal.id}`}
                                onClick={() => {
                                  const res = reopenEventProposal(proposal.id);
                                  setCancelFeedback(
                                    res.message ||
                                      (res.ok
                                        ? `"${proposal.title}" volvió a Propuesta.`
                                        : 'No se pudo reabrir el evento.')
                                  );
                                }}
                                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-colors flex items-center gap-1.5"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Volver a propuesta</span>
                              </button>
                              <button
                                type="button"
                                data-testid={`bar-edit-cancelled-event-${proposal.id}`}
                                onClick={() => setEditingEvent(proposal)}
                                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 text-xs font-bold transition-colors flex items-center gap-1.5"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Editar evento</span>
                              </button>
                            </>
                          )}

                          {!isReadOnly && (
                            <>
                              <button
                                type="button"
                                data-testid={`bar-edit-event-${proposal.id}`}
                                onClick={() => setEditingEvent(proposal)}
                                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5"
                              >
                                <Pencil className="w-3.5 h-3.5 text-amber-400" />
                                <span>Editar</span>
                              </button>

                              {!proposal.isDirectEvent && effectiveStatus === 'propuesta' && hasAtLeastOneSlotCovered && (
                                <button
                                  type="button"
                                  onClick={() => handleMoveToParaPublicar(proposal.id)}
                                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shadow-sm"
                                >
                                  Pasar a Lista para Publicar
                                </button>
                              )}

                              {(effectiveStatus === 'para_publicar' ||
                                (effectiveStatus === 'propuesta' && (hasAtLeastOneSlotCovered || proposal.isDirectEvent))) && (
                                <button
                                  type="button"
                                  onClick={() => handleBarPublish(proposal.id)}
                                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md transition-all flex items-center gap-1.5"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>Publicar en Cartelera (Manual)</span>
                                </button>
                              )}

                              {effectiveStatus === 'publicada' && (
                                <button
                                  type="button"
                                  data-testid={`bar-pause-event-${proposal.id}`}
                                  onClick={() => updateEventProposal(proposal.id, { status: 'propuesta' })}
                                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-semibold transition-colors flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Volver a propuesta</span>
                                </button>
                              )}

                              {barCancelPolicy.canCancel ? (
                                <button
                                  type="button"
                                  data-testid={`bar-cancel-event-${proposal.id}`}
                                  onClick={() => {
                                    setConfirmCancelEventId(
                                      confirmCancelEventId === proposal.id ? null : proposal.id
                                    );
                                    setUrgencyEventId(null);
                                    setCancelReason('');
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-rose-300 border border-rose-500/30 text-xs font-semibold transition-colors flex items-center gap-1"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Cancelar Evento</span>
                                </button>
                              ) : barCancelPolicy.urgentOnly ? (
                                <button
                                  type="button"
                                  data-testid={`bar-urgency-btn-${proposal.id}`}
                                  onClick={() => {
                                    setUrgencyEventId(
                                      urgencyEventId === proposal.id ? null : proposal.id
                                    );
                                    setConfirmCancelEventId(null);
                                    setUrgencyReason('');
                                    setUrgencyError(null);
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold transition-colors flex items-center gap-1"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>Enviar urgencia al administrador</span>
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>

                      {!isReadOnly && barCancelPolicy.canCancel && confirmCancelEventId === proposal.id && (
                        <div
                          data-testid={`bar-cancel-confirm-panel-${proposal.id}`}
                          className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 space-y-2"
                        >
                          <p className="text-xs font-bold text-rose-300">
                            ¿Confirmás cancelar "{proposal.title}"? Pasará a modo lectura, liberará horarios y avisará a músicos y público con reserva.
                          </p>
                          <input
                            type="text"
                            placeholder="Motivo opcional para músicos y público (ej: cambio de programación)..."
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              data-testid={`bar-confirm-cancel-event-${proposal.id}`}
                              onClick={() => {
                                const res = cancelEventProposal(proposal.id, cancelReason);
                                if (res.ok) {
                                  setConfirmCancelEventId(null);
                                  setCancelReason('');
                                  setCancelFeedback(`Se canceló "${proposal.title}". El evento quedó en modo lectura y se avisó a los involucrados.`);
                                } else {
                                  setCancelFeedback(res.message || 'No se pudo cancelar el evento.');
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-xs"
                            >
                              Confirmar Cancelación
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmCancelEventId(null);
                                setCancelReason('');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs"
                            >
                              Volver
                            </button>
                          </div>
                        </div>
                      )}

                      {!isReadOnly && barCancelPolicy.urgentOnly && urgencyEventId === proposal.id && (
                        <div
                          data-testid={`bar-urgency-panel-${proposal.id}`}
                          className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 space-y-2"
                        >
                          <p className="text-xs font-bold text-amber-300">
                            Enviar solicitud urgente al administrador ({ADMIN_URGENCY_EMAIL}) para "{proposal.title}":
                          </p>
                          <input
                            type="text"
                            data-testid={`bar-urgency-input-${proposal.id}`}
                            placeholder="Describí el motivo de fuerza mayor o urgencia..."
                            value={urgencyReason}
                            onChange={(e) => setUrgencyReason(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500"
                          />
                          {urgencyError && (
                            <p className="text-[11px] text-rose-400 font-semibold">{urgencyError}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              data-testid={`bar-send-urgency-${proposal.id}`}
                              onClick={() => {
                                const res = sendAdminUrgency({
                                  eventId: proposal.id,
                                  reason: urgencyReason,
                                });
                                if (res.ok) {
                                  setUrgencyEventId(null);
                                  setUrgencyReason('');
                                  setUrgencyError(null);
                                  setCancelFeedback(res.message);
                                } else {
                                  setUrgencyError(res.message);
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs"
                            >
                              Enviar a {ADMIN_URGENCY_EMAIL}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setUrgencyEventId(null);
                                setUrgencyReason('');
                                setUrgencyError(null);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    );
                  })()}

                  {/* Direct event 5-business-day conversion to proposal/call */}
                  {proposal.isDirectEvent &&
                    !isReadOnly &&
                    isDirectEventCreator({
                      event: proposal,
                      role,
                      venueId: currentVenue?.id,
                      musicianId: resolvedViewerMusicianId,
                    }) &&
                    (() => {
                      const activeReservationsCount = countActiveReservationsForEvent(
                        proposal.id,
                        publicEventReservations
                      );
                      const conversionCheck = canConvertDirectEventToCall({
                        event: proposal,
                        activeReservationsCount,
                        actorRole: role,
                        actorVenueId: currentVenue?.id,
                        actorMusicianId: resolvedViewerMusicianId,
                        nowMs: nowTickMs,
                      });
                      return (
                        <div
                          data-testid={`direct-event-convert-panel-${proposal.id}`}
                          className="p-3 rounded-xl bg-slate-950/70 border border-amber-500/30 space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div className="space-y-0.5 text-xs">
                              <p className="font-bold text-amber-300">
                                {role === 'bar'
                                  ? '¿Necesitás convocar músicos o bandas bajo propuestas?'
                                  : '¿Necesitás convocar anfitriones bajo propuestas y negociación?'}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {conversionCheck.allowed
                                  ? `Habilitado hasta 5 días hábiles antes del evento${
                                      conversionCheck.deadlineIso
                                        ? ` (límite: ${formatDateBA(conversionCheck.deadlineIso)})`
                                        : ''
                                    } — restan ${conversionCheck.businessDaysRemaining} días hábiles.`
                                  : conversionCheck.reason}
                              </p>
                            </div>
                            {role === 'bar' ? (
                              <button
                                type="button"
                                disabled={!conversionCheck.allowed}
                                data-testid={`convert-bar-direct-to-call-${proposal.id}`}
                                onClick={() => {
                                  const res = convertBarDirectEventToCall(proposal.id);
                                  if (!res.ok) {
                                    setCancelFeedback(res.message || 'No se pudo abrir la convocatoria.');
                                  } else {
                                    setCancelFeedback(
                                      `"${proposal.title}" pasó a Convocatoria abierta para recibir propuestas de músicos.`
                                    );
                                  }
                                }}
                                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-950 font-black text-xs transition-colors shrink-0"
                              >
                                Convocar músicos (Propuestas)
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!conversionCheck.allowed}
                                data-testid={`convert-musician-direct-to-call-${proposal.id}`}
                                onClick={() => {
                                  setPrefillOpportunityDraft(
                                    buildPrefilledOpportunityDraftFromDirectEvent(
                                      proposal,
                                      currentMusician
                                    )
                                  );
                                  setIsCreateOpportunityModalOpen(true);
                                }}
                                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-950 font-black text-xs transition-colors shrink-0"
                              >
                                Convocar anfitriones (Propuestas)
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                  {/* Musician actions for their own direct events (Publish / Pause / Cancel) */}
                  {role === 'musico' &&
                    proposal.isDirectEvent &&
                    isDirectEventCreator({
                      event: proposal,
                      role,
                      venueId: currentVenue?.id,
                      musicianId: resolvedViewerMusicianId,
                    }) &&
                    (() => {
                      const musCancelPolicy = getBarCancellationPolicyState({
                        event: proposal,
                        reservations: publicEventReservations,
                        nowMs: nowTickMs,
                      });
                      return (
                        <div className="pt-3 border-t border-slate-800 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs text-slate-400">
                              Código: <span className="font-mono text-amber-400 font-bold">{proposal.eventCode}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {effectiveStatus !== 'cancelada' && (
                                <button
                                  type="button"
                                  data-testid={`open-door-checkin-${proposal.id}`}
                                  onClick={() =>
                                    setDoorCheckInEvent({ id: proposal.id, title: proposal.title })
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold transition-colors flex items-center gap-1.5"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  <span>Control de Puerta QR</span>
                                </button>
                              )}
                              {isCancelled && !isArchived && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`musician-reopen-direct-${proposal.id}`}
                                    onClick={() => {
                                      const res = reopenEventProposal(proposal.id);
                                      setCancelFeedback(
                                        res.message ||
                                          (res.ok
                                            ? `"${proposal.title}" volvió a Propuesta.`
                                            : 'No se pudo reabrir el evento.')
                                      );
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-colors flex items-center gap-1.5"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Volver a propuesta</span>
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`musician-edit-cancelled-direct-${proposal.id}`}
                                    onClick={() => setEditingDirectMusicianEvent(proposal)}
                                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 text-xs font-bold transition-colors flex items-center gap-1.5"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span>Editar y reabrir</span>
                                  </button>
                                </>
                              )}
                              {!isReadOnly && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`musician-edit-direct-${proposal.id}`}
                                    onClick={() => setEditingDirectMusicianEvent(proposal)}
                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-amber-400" />
                                    <span>Editar</span>
                                  </button>
                                  {(effectiveStatus === 'para_publicar' || effectiveStatus === 'propuesta') &&
                                    (proposal.publicEntryMode === 'paga' || Number(proposal.ticketPriceARS || 0) > 0 ? (
                                      <span
                                        data-testid={`musician-paid-blocked-${proposal.id}`}
                                        className="px-3 py-1.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-[11px] font-semibold text-cyan-300"
                                      >
                                        Solo el anfitrión puede publicar eventos pagos en Cartelera ($ &gt; 0)
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        data-testid={`musician-publish-direct-${proposal.id}`}
                                        onClick={() => handleBarPublish(proposal.id)}
                                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md transition-all flex items-center gap-1.5"
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                        <span>Publicar en Cartelera</span>
                                      </button>
                                    ))}
                                  {effectiveStatus === 'publicada' && (
                                    <button
                                      type="button"
                                      data-testid={`musician-pause-direct-${proposal.id}`}
                                      onClick={() => updateEventProposal(proposal.id, { status: 'propuesta' })}
                                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-semibold transition-colors"
                                    >
                                      Pausar en Cartelera
                                    </button>
                                  )}
                                  {musCancelPolicy.canCancel && (
                                    <button
                                      type="button"
                                      data-testid={`musician-cancel-direct-${proposal.id}`}
                                      onClick={() => {
                                        setConfirmCancelEventId(
                                          confirmCancelEventId === proposal.id ? null : proposal.id
                                        );
                                        setUrgencyEventId(null);
                                        setCancelReason('');
                                      }}
                                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-rose-300 border border-rose-500/30 text-xs font-semibold transition-colors flex items-center gap-1"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>Cancelar Evento</span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                          {!isReadOnly && musCancelPolicy.canCancel && confirmCancelEventId === proposal.id && (
                            <div
                              data-testid={`musician-cancel-confirm-panel-${proposal.id}`}
                              className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 space-y-2"
                            >
                              <p className="text-xs font-bold text-rose-300">
                                ¿Confirmás cancelar "{proposal.title}"? Pasará a modo lectura y avisará al público con reserva.
                              </p>
                              <input
                                type="text"
                                placeholder="Motivo opcional para el público..."
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  data-testid={`musician-confirm-cancel-event-${proposal.id}`}
                                  onClick={() => {
                                    const res = cancelEventProposal(proposal.id, cancelReason);
                                    if (res.ok) {
                                      setConfirmCancelEventId(null);
                                      setCancelReason('');
                                      setCancelFeedback(`Se canceló "${proposal.title}". El evento quedó en modo lectura.`);
                                    } else {
                                      setCancelFeedback(res.message || 'No se pudo cancelar el evento.');
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-xs"
                                >
                                  Confirmar Cancelación
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmCancelEventId(null);
                                    setCancelReason('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs"
                                >
                                  Volver
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                  {/* Musician actions to publish/pause confirmed musician-origin events in Cartelera */}
                  {role === 'musico' &&
                    proposal.originType === 'musico' &&
                    !proposal.isDirectEvent &&
                    !isReadOnly &&
                    hasMusicianAgreedOnEvent(proposal, resolvedViewerMusicianId, slotBids) && (
                      <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-slate-400">
                          Código: <span className="font-mono text-amber-400 font-bold">{proposal.eventCode}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {(effectiveStatus === 'para_publicar' || effectiveStatus === 'propuesta') &&
                            (proposal.publicEntryMode === 'paga' || Number(proposal.ticketPriceARS || 0) > 0 ? (
                              <span
                                data-testid={`musician-paid-blocked-${proposal.id}`}
                                className="px-3 py-1.5 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-[11px] font-semibold text-cyan-300"
                              >
                                Solo el anfitrión puede publicar eventos pagos en Cartelera ($ &gt; 0)
                              </span>
                            ) : (
                              <button
                                type="button"
                                data-testid={`musician-publish-event-${proposal.id}`}
                                onClick={() => handleBarPublish(proposal.id)}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md transition-all flex items-center gap-1.5"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Publicar en Cartelera</span>
                              </button>
                            ))}
                          {effectiveStatus === 'publicada' && (
                            <button
                              type="button"
                              data-testid={`musician-pause-event-${proposal.id}`}
                              onClick={() => updateEventProposal(proposal.id, { status: 'para_publicar' })}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 text-xs font-semibold transition-colors"
                            >
                              Pausar / Volver a Lista para Publicar
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                  {/* Toggle expand to see bids & negotiation (disabled on Direct Events) */}
                  {role !== 'bar' && role !== 'musico' && !proposal.isDirectEvent && (
                    proposalBids.length > 0 ? (
                      <div className="pt-2">
                        <button
                          type="button"
                          data-testid={`toggle-negotiations-${proposal.id}`}
                          onClick={() => toggleExpand(proposal.id)}
                          className="text-xs text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>{`Ver Negociaciones de Músicos (${proposalBids.length})`}</span>
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    ) : null
                  )}
                  {role === 'bar' && !proposal.isDirectEvent && proposalBids.length === 0 && (
                    <div className="pt-2 text-[11px] text-slate-400">
                      Sin postulaciones de músicos para este evento por ahora.
                    </div>
                  )}
                </div>
                )}

                {/* Expanded Section: Slot Bids Grouped by Status under this Event */}
                {!proposal.isDirectEvent && isExpanded && proposalBids.length > 0 && (() => {
                  const bidGroupsByBucket = new Map<BarBidHierarchyBucket, MusicianSlotBid[]>();
                  for (const bKey of BAR_BID_BUCKET_ORDER) bidGroupsByBucket.set(bKey, []);
                  for (const bid of proposalBids) {
                    const bucket = classifyBarBidHierarchyBucket({
                      bid,
                      event: proposal,
                      allEventBids: proposalBids,
                      nowMs: nowTickMs,
                    });
                    bidGroupsByBucket.get(bucket)!.push(bid);
                  }
                  const nonEmptyBidGroups = BAR_BID_BUCKET_ORDER
                    .map((bucket) => ({
                      bucket,
                      label: BAR_BID_BUCKET_LABELS[bucket],
                      bids: bidGroupsByBucket.get(bucket) || [],
                    }))
                    .filter((g) => g.bids.length > 0);

                  return (
                  <div className="p-4 sm:p-5 bg-slate-950/70 border-t border-slate-800 space-y-4">
                    <h4 className="text-xs font-bold uppercase text-slate-300">
                      Interacciones con Músicos agrupadas por estado:
                    </h4>

                    {nonEmptyBidGroups.map((group) => (
                      <div key={group.bucket} className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-amber-400 border-b border-slate-800 pb-1">
                          <span>{group.label}</span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 text-[10px]">
                            {group.bids.length}
                          </span>
                        </div>
                        <div className="space-y-3">
                      {group.bids.map((bid) => {
                        const isCounteringThis = counterInputId === bid.id;
                        const bidSlot = proposal.slots.find((s) => s.id === bid.slotId);
                        const hasAcceptedOtherInSlot = proposalBids.some(
                          (b) =>
                            b.id !== bid.id &&
                            b.slotId === bid.slotId &&
                            !b.retracted &&
                            b.status === 'aceptada'
                        );
                        const isEventClosedForNeg =
                          isReadOnly ||
                          effectiveStatus === 'publicada' ||
                          effectiveStatus === 'agotada';
                        const bidLastAction = getBidLastActionInfo(bid, proposal);

                        return (
                          <div
                            key={bid.id}
                            className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                              bid.status === 'aceptada' && !bid.retracted
                                ? 'bg-emerald-950/30 border-emerald-500/30'
                                : bid.status === 'rechazada' || bid.retracted || isReadOnly
                                ? 'bg-slate-900 border-slate-800 opacity-70'
                                : 'bg-slate-900 border-slate-800'
                            }`}
                          >
                            {/* Top Header: Musician + Slot + Count left, Cachet + Status Badge right (zero overflow on 390px) */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="font-extrabold text-sm text-white flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                  <span className="break-words">{bid.musicianName}</span>
                                  <span className="text-[11px] text-slate-400 font-normal whitespace-nowrap">
                                    ({bid.musiciansCount} {bid.musiciansCount === 1 ? 'músico' : 'músicos'} en escenario)
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {bidSlot && (
                                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold text-amber-300">
                                      <Clock className="w-3 h-3 shrink-0" />
                                      <span>Horario {bidSlot.startTime} a {bidSlot.endTime} hs</span>
                                    </div>
                                  )}
                                  {role === 'bar' && (
                                    <button
                                      type="button"
                                      onClick={() => onViewMusician(bid.musicianId)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-amber-300 transition-colors"
                                    >
                                      <Eye className="w-3 h-3 shrink-0" />
                                      <span>Ver perfil del Músico</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="text-right shrink-0 max-w-[48%]">
                                <span className="font-extrabold text-emerald-400 text-xs sm:text-sm block leading-snug">
                                  {formatEventOrBidRemuneration({
                                    economicTerms: bidSlot?.agreedEconomicTerms || proposal.agreedEconomicTerms,
                                    amountARS: bid.proposedCachetARS,
                                    cachetType: bid.cachetType,
                                  })}
                                </span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full inline-block bg-slate-800 text-slate-300 leading-tight mt-0.5">
                                  {bid.retracted
                                    ? 'Retractada'
                                    : bid.status === 'aceptada'
                                    ? isArchived
                                      ? 'Acordada • Archivada'
                                      : 'Aceptada • Acordada'
                                    : bid.status === 'rechazada'
                                    ? 'Rechazada'
                                    : isArchived
                                    ? 'Archivada (Solo lectura)'
                                    : isCancelled
                                    ? 'Cancelada'
                                    : isEventClosedForNeg
                                    ? 'Cerrada (Evento publicado)'
                                    : hasAcceptedOtherInSlot || bidSlot?.status === 'confirmado'
                                    ? 'Cerrada (Horario acordado)'
                                    : bid.status === 'contraoferta_bar'
                                    ? 'Contraoferta del Anfitrión'
                                    : bid.status === 'contraoferta_musico'
                                    ? 'Contraoferta del Músico'
                                    : 'Pendiente de Revisión'}
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800 text-[10px] text-slate-400">
                              <span className="break-words">
                                <strong className="text-slate-200">Último cambio:</strong> {bidLastAction.actorLabel} — {bidLastAction.summary}
                              </span>
                              <span className="font-mono shrink-0">{bidLastAction.formattedTime}</span>
                            </div>

                            {/* Equipment & Audio Links & Input List: Full Width below header */}
                            <div className="space-y-1">
                              <div className="text-[11px] text-slate-400 break-words">
                                Lleva: <strong className="text-slate-200">{bid.equipmentProvided}</strong>
                              </div>
                              <div className="text-[11px] text-slate-400 break-words">
                                Pide al anfitrión: <strong className="text-slate-200">{bid.equipmentNeeded}</strong>
                              </div>

                              {/* Music Streaming Links (Listen in 1 click) */}
                              {(bid.musicLinks?.spotifyUrl || bid.musicLinks?.youtubeUrl || bid.musicLinks?.bandcampUrl) && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <span className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                                    <Headphones className="w-3 h-3 text-emerald-400" />
                                    Escuchar:
                                  </span>
                                  {bid.musicLinks?.spotifyUrl && (
                                    <a
                                      href={bid.musicLinks.spotifyUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2 py-0.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded text-[10px] font-bold flex items-center gap-0.5"
                                    >
                                      <span>Spotify</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                  {bid.musicLinks?.youtubeUrl && (
                                    <a
                                      href={bid.musicLinks.youtubeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2 py-0.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 rounded text-[10px] font-bold flex items-center gap-0.5"
                                    >
                                      <span>YouTube</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                  {bid.musicLinks?.bandcampUrl && (
                                    <a
                                      href={bid.musicLinks.bandcampUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2 py-0.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 rounded text-[10px] font-bold flex items-center gap-0.5"
                                    >
                                      <span>Bandcamp</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                </div>
                              )}

                              {/* Input List Preview */}
                              {bid.inputList && bid.inputList.length > 0 && (
                                <div className="pt-1">
                                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                                    <Sliders className="w-3 h-3 text-amber-400" />
                                    <span>Input List ({bid.inputList.length} canales):</span>
                                  </div>
                                  <div className="flex flex-wrap gap-1 mt-0.5">
                                    {bid.inputList.map((ch, idx) => (
                                      <span
                                        key={idx}
                                        className="px-1.5 py-0.5 bg-slate-950 border border-slate-700 text-[9px] text-slate-300 rounded font-mono break-words"
                                      >
                                        Ch{ch.channel}: {ch.instrument} ({ch.micOrDI})
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Bid history */}
                            {Array.isArray(bid.history) && bid.history.length > 0 && (
                              <div className="space-y-1 bg-slate-950/70 p-2.5 rounded-lg border border-slate-800 text-[11px]">
                                {bid.history.map((h) => (
                                  <div key={h.id} className="text-slate-300 break-words">
                                    <strong className="text-amber-400">{h.actorName}:</strong> {h.note} ({formatEventOrBidRemuneration({
                                      economicTerms: bidSlot?.agreedEconomicTerms || proposal.agreedEconomicTerms,
                                      amountARS: h.cachetARS,
                                      cachetType: h.cachetType,
                                    })})
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Negotiation Actions for Bar */}
                            {(() => {
                              const slotForBid = proposal.slots.find((s) => s.id === bid.slotId);
                              const hasAcceptedBidInSlot = proposalBids.some(
                                (b) =>
                                  b.id !== bid.id &&
                                  b.slotId === bid.slotId &&
                                  !b.retracted &&
                                  b.status === 'aceptada'
                              );
                              const canBarNegotiate =
                                role === 'bar' &&
                                !isReadOnly &&
                                bid.status !== 'aceptada' &&
                                bid.status !== 'rechazada' &&
                                !bid.retracted &&
                                !hasAcceptedBidInSlot &&
                                slotForBid?.status !== 'confirmado' &&
                                effectiveStatus !== 'publicada' &&
                                effectiveStatus !== 'agotada';

                              if (!canBarNegotiate) return null;

                              return (
                                <div className="space-y-2 pt-1 border-t border-slate-800">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {(bid.status === 'pendiente_bar' || bid.status === 'contraoferta_musico') ? (
                                      <button
                                        onClick={() => {
                                          const res = respondToSlotBid(
                                            bid.id,
                                            'accept',
                                            bid.proposedCachetARS,
                                            'Propuesta aceptada por el anfitrión.'
                                          );
                                          if (!res.ok) {
                                            setNegError(res.message || 'No se pudo aceptar la propuesta.');
                                          } else {
                                            setNegError(null);
                                            setCounterInputId(null);
                                          }
                                        }}
                                        className="flex-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1"
                                      >
                                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                                        <span>Aceptar Propuesta</span>
                                      </button>
                                    ) : (
                                      <span className="flex-1 py-1.5 px-3 bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 font-semibold rounded-lg text-[11px] flex items-center justify-center gap-1">
                                        <Clock className="w-3.5 h-3.5" />
                                        <span>Esperando respuesta del músico</span>
                                      </span>
                                    )}

                                    {bid.status !== 'contraoferta_bar' && (
                                      <button
                                        onClick={() => {
                                          setCounterCachetType(bid.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo');
                                          setCounterAmountText(
                                            bid.proposedCachetARS > 0
                                              ? String(bid.proposedCachetARS)
                                              : String(proposal.baseCachetARS || 70000)
                                          );
                                          setCounterNote('');
                                          setNegError(null);
                                          setCounterInputId(isCounteringThis ? null : bid.id);
                                        }}
                                        className="py-1.5 px-3 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold rounded-lg text-xs"
                                      >
                                        Contraproponer
                                      </button>
                                    )}

                                    <button
                                      onClick={() => {
                                        const res = respondToSlotBid(
                                          bid.id,
                                          'reject',
                                          undefined,
                                          'Rechazada por el anfitrión.'
                                        );
                                        if (!res.ok) {
                                          setNegError(res.message || 'No se pudo rechazar la propuesta.');
                                        } else {
                                          setNegError(null);
                                          setCounterInputId(null);
                                        }
                                      }}
                                      className="py-1.5 px-2.5 bg-slate-800 hover:bg-rose-950/60 text-rose-300 border border-rose-500/30 rounded-lg text-xs"
                                    >
                                      Rechazar
                                    </button>
                                  </div>

                                  {negError && !isCounteringThis && (
                                    <p className="text-[11px] text-rose-400 font-semibold">{negError}</p>
                                  )}

                                  {isCounteringThis && (
                                    <div className="p-3 bg-slate-950/70 rounded-xl border border-amber-500/30 space-y-2 animate-in fade-in">
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setCounterCachetType('fijo')}
                                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                            counterCachetType === 'fijo'
                                              ? 'bg-amber-500 text-slate-950 border-amber-500'
                                              : 'bg-slate-900 text-slate-300 border-slate-700'
                                          }`}
                                        >
                                          Monto Fijo
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setCounterCachetType('a_la_gorra')}
                                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                            counterCachetType === 'a_la_gorra'
                                              ? 'bg-amber-500 text-slate-950 border-amber-500'
                                              : 'bg-slate-900 text-slate-300 border-slate-700'
                                          }`}
                                        >
                                          🎩 A la gorra
                                        </button>
                                      </div>

                                      {counterCachetType === 'fijo' && (
                                        <div className="flex flex-wrap items-center gap-2">
                                          <label className="text-[11px] text-slate-400">Nuevo monto caché:</label>
                                          <input
                                            type="number"
                                            inputMode="numeric"
                                            min={1}
                                            placeholder="Ej: 75000"
                                            value={counterAmountText}
                                            onChange={(e) => setCounterAmountText(sanitizeNumericInput(e.target.value))}
                                            className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-amber-300 font-bold w-32"
                                          />
                                        </div>
                                      )}

                                      <input
                                        type="text"
                                        placeholder="Nota de contrapropuesta..."
                                        value={counterNote}
                                        onChange={(e) => setCounterNote(e.target.value)}
                                        className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-100 placeholder-slate-500"
                                      />
                                      <button
                                        onClick={() => {
                                          const numericAmount =
                                            counterCachetType === 'a_la_gorra'
                                              ? 0
                                              : counterAmountText === ''
                                              ? 0
                                              : Number(counterAmountText);
                                          const res = respondToSlotBid(
                                            bid.id,
                                            'counter',
                                            numericAmount,
                                            counterNote || (counterCachetType === 'a_la_gorra' ? 'Contrapropuesta a la gorra.' : 'Contrapropuesta enviada.'),
                                            { cachetType: counterCachetType }
                                          );
                                          if (!res.ok) {
                                            setNegError(res.message || 'No se pudo enviar la contraoferta.');
                                            return;
                                          }
                                          setNegError(null);
                                          setCounterInputId(null);
                                        }}
                                        className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs"
                                      >
                                        Enviar Contraoferta al Músico
                                      </button>
                                      {negError && (
                                        <p className="text-[11px] text-rose-400 font-semibold">{negError}</p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Musician Turn Indicator & Negotiation Actions */}
                            {role === 'musico' &&
                              (bid.status === 'pendiente_bar' || bid.status === 'contraoferta_musico') &&
                              !bid.retracted &&
                              !isEventClosedForNeg && (
                                <div className="pt-1 border-t border-slate-800">
                                  <span className="w-full py-1.5 px-3 bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold rounded-lg text-[11px] flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      Esperando respuesta del anfitrión • Podés enviar recordatorio o retractarte en Mis Postulaciones
                                    </span>
                                  </span>
                                </div>
                              )}

                            {role === 'musico' &&
                              bid.status === 'contraoferta_bar' &&
                              !bid.retracted &&
                              !hasAcceptedOtherInSlot &&
                              bidSlot?.status !== 'confirmado' &&
                              !isEventClosedForNeg && (
                              <div className="space-y-2 pt-1 border-t border-slate-800">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    onClick={() => {
                                      const res = respondToSlotBid(
                                        bid.id,
                                        'accept',
                                        bid.proposedCachetARS,
                                        'Músico acepta contraoferta.'
                                      );
                                      if (!res.ok) {
                                        setNegError(res.message || 'No se pudo aceptar la contraoferta.');
                                      } else {
                                        setNegError(null);
                                        setCounterInputId(null);
                                      }
                                    }}
                                    className="flex-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1"
                                  >
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    <span>Aceptar Contraoferta del Anfitrión ({formatEventOrBidRemuneration({
                                      economicTerms: bidSlot?.agreedEconomicTerms || proposal.agreedEconomicTerms,
                                      amountARS: bid.proposedCachetARS,
                                      cachetType: bid.cachetType,
                                    })})</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setCounterCachetType(bid.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo');
                                      setCounterAmountText(
                                        bid.proposedCachetARS > 0
                                          ? String(bid.proposedCachetARS)
                                          : String(proposal.baseCachetARS || 70000)
                                      );
                                      setCounterMusiciansCount(bid.musiciansCount || 1);
                                      setCounterNote('');
                                      setNegError(null);
                                      setCounterInputId(isCounteringThis ? null : bid.id);
                                    }}
                                    className="py-1.5 px-3 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold rounded-lg text-xs"
                                  >
                                    Contraproponer
                                  </button>
                                  <button
                                    onClick={() => {
                                      const res = respondToSlotBid(
                                        bid.id,
                                        'reject',
                                        undefined,
                                        'Músico no acepta contraoferta.'
                                      );
                                      if (!res.ok) {
                                        setNegError(res.message || 'No se pudo rechazar la contraoferta.');
                                      } else {
                                        setNegError(null);
                                        setCounterInputId(null);
                                      }
                                    }}
                                    className="py-1.5 px-2.5 bg-slate-800 hover:bg-rose-950/60 text-rose-300 border border-rose-500/30 rounded-lg text-xs"
                                  >
                                    Rechazar
                                  </button>
                                </div>

                                {negError && !isCounteringThis && (
                                  <p className="text-[11px] text-rose-400 font-semibold">{negError}</p>
                                )}

                                {isCounteringThis && (
                                  <div className="p-3 bg-slate-950/70 rounded-xl border border-amber-500/30 space-y-2.5 animate-in fade-in">
                                    <div className="space-y-1">
                                      <span className="text-[11px] text-slate-400 block">Cantidad de músicos en escenario:</span>
                                      <div className="grid grid-cols-4 gap-1.5">
                                        {[1, 2, 3, 4].map((cnt) => (
                                          <button
                                            key={cnt}
                                            type="button"
                                            onClick={() => setCounterMusiciansCount(cnt)}
                                            className={`py-1 rounded-lg border text-[11px] font-bold ${
                                              counterMusiciansCount === cnt
                                                ? 'bg-amber-500 text-slate-950 border-amber-500'
                                                : 'bg-slate-900 text-slate-300 border-slate-700'
                                            }`}
                                          >
                                            {cnt} {cnt === 1 ? 'músico' : 'músicos'}
                                          </button>
                                        ))}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setCounterCachetType('fijo')}
                                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                          counterCachetType === 'fijo'
                                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                                            : 'bg-slate-900 text-slate-300 border-slate-700'
                                        }`}
                                      >
                                        Monto Fijo
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setCounterCachetType('a_la_gorra')}
                                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                          counterCachetType === 'a_la_gorra'
                                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                                            : 'bg-slate-900 text-slate-300 border-slate-700'
                                        }`}
                                      >
                                        🎩 Proponer A la gorra
                                      </button>
                                    </div>

                                    {counterCachetType === 'fijo' && (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <label className="text-[11px] text-slate-400">Nuevo monto caché:</label>
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          min={1}
                                          placeholder="Ej: 80000"
                                          value={counterAmountText}
                                          onChange={(e) => setCounterAmountText(sanitizeNumericInput(e.target.value))}
                                          className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-amber-300 font-bold w-32"
                                        />
                                      </div>
                                    )}

                                    <input
                                      type="text"
                                      placeholder="Nota de contrapropuesta para el anfitrión..."
                                      value={counterNote}
                                      onChange={(e) => setCounterNote(e.target.value)}
                                      className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-100 placeholder-slate-500"
                                    />
                                    <button
                                      onClick={() => {
                                        const numericAmount =
                                          counterCachetType === 'a_la_gorra'
                                            ? 0
                                            : counterAmountText === ''
                                            ? 0
                                            : Number(counterAmountText);
                                        const res = respondToSlotBid(
                                          bid.id,
                                          'counter',
                                          numericAmount,
                                          counterNote || (counterCachetType === 'a_la_gorra' ? 'Contrapropuesta a la gorra enviada por el músico.' : 'Contrapropuesta enviada por el músico.'),
                                          { cachetType: counterCachetType, musiciansCount: counterMusiciansCount }
                                        );
                                        if (!res.ok) {
                                          setNegError(res.message || 'No se pudo enviar la contraoferta.');
                                          return;
                                        }
                                        setNegError(null);
                                        setCounterInputId(null);
                                      }}
                                      className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs"
                                    >
                                      Enviar Contraoferta al Anfitrión
                                    </button>
                                    {negError && (
                                      <p className="text-[11px] text-rose-400 font-semibold">{negError}</p>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                        </div>
                      </div>
                    ))}
                  </div>
                  );
                })()}
              </div>
            );
          };

          const renderProposalsContent = () => {
            if (visibleProposals.length === 0) {
              return (
                <div className="text-center py-8 sm:py-10 bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-2.5">
                  <p className="text-slate-100 text-sm font-semibold">
                    {role === 'bar' && barLocalVenues.length === 0 && barScopedEvents.length === 0
                      ? 'Sin locales ni fechas todavía.'
                      : 'Sin propuestas en este estado.'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {role === 'musico'
                      ? musicianCascade?.effectiveStatus === 'abiertas'
                        ? 'No hay convocatorias abiertas ahora.'
                        : musicianCascade?.effectiveStatus === 'a_calificar'
                        ? 'Acá aparecen los shows con calificación pendiente.'
                        : 'Sin eventos publicados en los que hayas acordado.'
                      : barScopedEvents.length > 0 && barStatusFilter !== 'todos'
                      ? `${barScopedEvents.length} ${barScopedEvents.length === 1 ? 'evento' : 'eventos'} en otros estados.`
                      : 'Usá «Crear evento» arriba para abrir tu primera fecha.'}
                  </p>
                  {role === 'bar' && barScopedEvents.length > 0 && barStatusFilter !== 'todos' && (
                    <button
                      type="button"
                      onClick={() => {
                        setBarStatusFilter('todos');
                        setBarEventFilter('todos');
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-colors"
                    >
                      Ver todas ({barScopedEvents.length})
                    </button>
                  )}
                </div>
              );
            }

            if (role === 'bar' && barStatusFilter === 'todos') {
              const byState = new Map<EventDisplayState, EventProposal[]>();
              for (const st of EVENT_DISPLAY_STATE_ORDER) byState.set(st, []);
              for (const ev of visibleProposals) {
                const st = getEventDisplayStateForActor(ev, pendingReviewByEventId, nowTickMs);
                byState.get(st)!.push(ev);
              }
              const stateSections = EVENT_DISPLAY_STATE_ORDER
                .map((state) => ({
                  state,
                  label: EVENT_DISPLAY_STATE_LABELS[state],
                  events: byState.get(state) || [],
                }))
                .filter((s) => s.events.length > 0);

              return stateSections.map((sec) => (
                <section
                  key={sec.state}
                  data-testid={`bar-events-group-${sec.state}`}
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                      Estado: {sec.label}
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-200">
                      {sec.events.length} {sec.events.length === 1 ? 'evento' : 'eventos'}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {sec.events.map(renderProposalCard)}
                  </div>
                </section>
              ));
            }

            if (role === 'musico') {
              const byVenue = new Map<
                string,
                { venueId: string; venueName: string; venueNeighborhood: string; events: EventProposal[] }
              >();
              for (const ev of visibleProposals) {
                const matched = venues.find((v) => v.id === ev.venueId);
                const existing = byVenue.get(ev.venueId);
                if (existing) {
                  existing.events.push(ev);
                } else {
                  byVenue.set(ev.venueId, {
                    venueId: ev.venueId,
                    venueName: matched?.name || ev.venueName,
                    venueNeighborhood: matched?.neighborhood || ev.venueNeighborhood,
                    events: [ev],
                  });
                }
              }
              const venueSections = Array.from(byVenue.values());
              return venueSections.map((vSec) => {
                const byState = new Map<EventDisplayState, EventProposal[]>();
                for (const st of EVENT_DISPLAY_STATE_ORDER) byState.set(st, []);
                for (const ev of vSec.events) {
                  const st = getEventDisplayStateForActor(ev, pendingReviewByEventId, nowTickMs);
                  byState.get(st)!.push(ev);
                }
                const stateSections = EVENT_DISPLAY_STATE_ORDER
                  .map((state) => ({
                    state,
                    label: EVENT_DISPLAY_STATE_LABELS[state],
                    events: byState.get(state) || [],
                  }))
                  .filter((s) => s.events.length > 0);

                return (
                  <section
                    key={vSec.venueId}
                    data-testid={`musician-calls-venue-group-${vSec.venueId}`}
                    className="space-y-3"
                  >
                    <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800">
                      <div className="flex items-center gap-2 min-w-0">
                        <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-xs font-black text-white truncate">
                          {vSec.venueName}
                        </span>
                        <span className="text-[11px] text-slate-400 hidden sm:inline">
                          • {vSec.venueNeighborhood}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-amber-400 shrink-0">
                        {vSec.events.length} {vSec.events.length === 1 ? 'evento' : 'eventos'}
                      </span>
                    </div>
                    <div className="space-y-3 pl-0 sm:pl-2">
                      {stateSections.map((stSec) => (
                        <div key={stSec.state} className="space-y-2.5">
                          <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-slate-950/70 border border-slate-800">
                            <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                              {stSec.label}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              {stSec.events.length}
                            </span>
                          </div>
                          <div className="space-y-3">
                            {stSec.events.map(renderProposalCard)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              });
            }

            return visibleProposals.map(renderProposalCard);
          };

          return (
            <div className="space-y-6">
              {role === 'musico' && myDirectMusicianEvents.length > 0 && (
                <section
                  data-testid="musician-direct-events-section"
                  className="space-y-3"
                >
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-950/30 border border-emerald-500/30">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <Ticket className="w-4 h-4" />
                      <span>Mis Eventos Directos (Cartelera & Ticketera)</span>
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-950 border border-emerald-500/30 text-emerald-300">
                      {myDirectMusicianEvents.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {myDirectMusicianEvents.map(renderProposalCard)}
                  </div>
                </section>
              )}

              <div className="space-y-4">
                {renderProposalsContent()}
              </div>
            </div>
          );
        })()}
      </>
      )}

      {/* Modals */}
      <CreateEventProposalModal
        isOpen={isCreateModalOpen || Boolean(editingEvent)}
        editingEvent={editingEvent}
        onSaved={(message) => setCancelFeedback(message)}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingEvent(null);
        }}
      />

      <CreateDirectMusicianEventModal
        isOpen={isCreateDirectMusicianModalOpen || Boolean(editingDirectMusicianEvent)}
        editingEvent={editingDirectMusicianEvent}
        onSaved={(msg) => setCancelFeedback(msg)}
        onClose={() => {
          setIsCreateDirectMusicianModalOpen(false);
          setEditingDirectMusicianEvent(null);
        }}
        onCreated={() => setViewMode('bar_calls')}
      />

      <CreateMusicianOpportunityModal
        isOpen={isCreateOpportunityModalOpen}
        onClose={() => {
          setIsCreateOpportunityModalOpen(false);
          setPrefillOpportunityDraft(null);
        }}
        onCreated={() => {
          setPrefillOpportunityDraft(null);
          setViewMode('musician_opps');
        }}
        onViewMusician={onViewMusician}
        initialDraft={prefillOpportunityDraft}
      />

      <MusicianBidModal
        isOpen={!!biddingEvent && !!biddingSlot}
        onClose={() => {
          setBiddingEvent(null);
          setBiddingSlot(null);
        }}
        event={biddingEvent}
        slot={biddingSlot}
      />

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
      />
    </div>
  );
};
