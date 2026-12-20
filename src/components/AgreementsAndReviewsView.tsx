import React, { useState, useEffect } from 'react';
import {
  Handshake,
  Star,
  CheckCircle,
  Calendar,
  CalendarCheck,
  Clock,
  MapPin,
  MessageSquare,
  Mic2,
  Send,
  ShieldCheck,
  Bell,
  RotateCcw,
  AlertTriangle,
  Check,
  Headphones,
  ExternalLink,
  Sliders,
  SlidersHorizontal,
  Users,
  Lock,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatARS, formatDateBA, offsetIsoDate, sanitizeNumericInput } from '../utils/bookingLogic.ts';
import { getPendingReviewsForRole } from '../utils/reviewEligibility.ts';
import {
  detectMusicianDateClashes,
  isActiveSlotBid,
  isEventArchived,
  getEffectiveEventStatus,
  getBidLastActionInfo,
  getMusicianCancellationPolicyState,
  ADMIN_URGENCY_EMAIL,
} from '../utils/slotBidding.ts';
import {
  EVENT_DISPLAY_STATE_LABELS,
  buildBarBidsCascade,
  buildMusicianInteractionsCascade,
  getPendingReviewMapForActor,
  groupBarBidsByEventAndStatus,
  groupMusicianInteractionsByVenueEventAndStatus,
  isLegacyCallArchived,
  type BarBidsFilterState,
  type EventDisplayState,
  type MusicianBidFilterState,
} from '../utils/eventHierarchy.ts';
import { CascadingDropdownBar } from './common/CascadingDropdownBar.tsx';
import { MusicianOpportunitiesSection } from './opportunities/MusicianOpportunitiesSection.tsx';
import { formatEventOrBidRemuneration } from '../utils/musicianOpportunities.ts';
import type { CachetMode, EventProposal } from '../types/index.ts';

interface AgreementsAndReviewsViewProps {
  onOpenReviewModal: (params: {
    targetType: 'musician' | 'venue';
    targetId: string;
    targetName: string;
    showDate: string;
    showVenueName: string;
    showIdToComplete?: string;
    showStartTime?: string;
    showEndTime?: string;
  }) => void;
  onOpenReview360?: (event: EventProposal) => void;
  onViewVenue: (venueId: string) => void;
  onViewMusician: (musicianId: string) => void;
}

type AgreementsSubTab =
  | 'bar_bids'
  | 'pending_reviews'
  | 'upcoming'
  | 'applications'
  | 'opportunity_proposals';

export const AgreementsAndReviewsView: React.FC<AgreementsAndReviewsViewProps> = ({
  onOpenReviewModal,
  onOpenReview360,
  onViewVenue,
  onViewMusician,
}) => {
  const {
    role,
    venues,
    ownedVenues,
    currentMusician,
    currentVenue,
    activeMusicianId,
    activeVenueId,
    liveShows,
    openCalls,
    eventProposals,
    publicEventReservations,
    reviews360,
    slotBids,
    musicianOpportunities,
    barOpportunityProposals,
    sendMusicianProposalReminder,
    retractMusicianSlotBid,
    sendAdminUrgency,
    respondToSlotBid,
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<AgreementsSubTab>(() =>
    role === 'bar' ? 'bar_bids' : 'pending_reviews'
  );
  const [retractionFeedback, setRetractionFeedback] = useState<{
    id: string;
    msg: string;
    success: boolean;
  } | null>(null);
  const [counterInputId, setCounterInputId] = useState<string | null>(null);
  const [counterAmountText, setCounterAmountText] = useState<string>('80000');
  const [counterCachetType, setCounterCachetType] = useState<CachetMode>('fijo');
  const [counterMusiciansCount, setCounterMusiciansCount] = useState<number>(2);
  const [counterNote, setCounterNote] = useState<string>('');
  const [confirmRetractBidId, setConfirmRetractBidId] = useState<string | null>(null);
  const [urgencyBidId, setUrgencyBidId] = useState<string | null>(null);
  const [urgencyReason, setUrgencyReason] = useState<string>('');
  const [urgencyError, setUrgencyError] = useState<string | null>(null);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [negError, setNegError] = useState<string | null>(null);
  const [barBidEventStateFilter, setBarBidEventStateFilter] = useState<'todos' | EventDisplayState>('todos');
  const [barBidEventIdFilter, setBarBidEventIdFilter] = useState<string>('todos');
  const [barBidFilter, setBarBidFilter] = useState<BarBidsFilterState>('todas');
  const [musicianVenueFilter, setMusicianVenueFilter] = useState<string>('todos');
  const [musicianEventStateFilter, setMusicianEventStateFilter] = useState<'todos' | EventDisplayState>('todos');
  const [musicianEventIdFilter, setMusicianEventIdFilter] = useState<string>('todos');
  const [musicianAppFilter, setMusicianAppFilter] = useState<MusicianBidFilterState>('todas');
  const [showBarBidFilters, setShowBarBidFilters] = useState<boolean>(false);
  const [showMusicianBidFilters, setShowMusicianBidFilters] = useState<boolean>(false);

  useEffect(() => {
    const id = setInterval(() => setNowTickMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  // Keep sub-tabs strictly scoped to the active role (bar vs musico) & clear ephemeral inputs on switch
  useEffect(() => {
    setActiveSubTab(role === 'bar' ? 'bar_bids' : 'pending_reviews');
  }, [role]);

  useEffect(() => {
    setCounterInputId(null);
    setCounterNote('');
    setCounterCachetType('fijo');
    setRetractionFeedback(null);
    setConfirmRetractBidId(null);
    setUrgencyBidId(null);
    setUrgencyReason('');
    setUrgencyError(null);
    setNegError(null);
    setBarBidEventStateFilter('todos');
    setBarBidEventIdFilter('todos');
    setBarBidFilter('todas');
    setMusicianAppFilter('todas');
    setMusicianVenueFilter('todos');
    setMusicianEventStateFilter('todos');
    setMusicianEventIdFilter('todos');
  }, [role, activeVenueId, activeMusicianId]);

  const isBar = role === 'bar';

  // Pending ended shows & events needing review (strict 2-hour post-event lock)
  const pendingSummary = getPendingReviewsForRole({
    role,
    activeVenueId,
    activeMusicianId,
    eventProposals,
    liveShows,
    publicEventReservations,
    reviews360,
  });
  const pendingReviewItems = pendingSummary.allEndedPending;
  const availableReviewsCount = pendingSummary.availableNow.length;

  // Upcoming confirmed shows scoped strictly to active Bar or Musician
  const upcomingShows = liveShows.filter((show) => {
    if (show.isCompleted) return false;
    if (isBar && currentVenue && show.venueId !== currentVenue.id) return false;
    if (!isBar && currentMusician && show.musicianId !== currentMusician.id) return false;
    const matchingEv = eventProposals.find(
      (ev) =>
        ev.venueId === show.venueId &&
        ev.date === show.date &&
        ev.slots.some((s) => s.assignedMusicianId === show.musicianId)
    );
    if (matchingEv) {
      const eff = getEffectiveEventStatus(matchingEv);
      if (eff === 'archivado' || eff === 'cancelada') return false;
    }
    return true;
  });

  // Bar-only: incoming slot bids scoped strictly to active Bar's event proposals
  const activeBarId = currentVenue?.id || (venues.length === 0 ? activeVenueId : undefined);
  const incomingBarBids = slotBids.filter((bid) => {
    if (bid.retracted) return false;
    if (!activeBarId) return false;
    const ev = eventProposals.find((e) => e.id === bid.eventId);
    if (!ev) return false;
    return ev.venueId === activeBarId;
  });
  const isBarBidActionable = (bid: typeof incomingBarBids[number]) => {
    if (bid.retracted) return false;
    if (bid.status !== 'pendiente_bar' && bid.status !== 'contraoferta_musico') return false;
    const ev = eventProposals.find((e) => e.id === bid.eventId);
    if (!ev || isEventArchived(ev) || ev.status === 'cancelada') return false;
    if (ev.status !== 'propuesta' && ev.status !== 'para_publicar') return false;
    const slot = ev.slots.find((s) => s.id === bid.slotId);
    if (slot?.status === 'confirmado') return false;
    const hasAcceptedInSlot = incomingBarBids.some(
      (other) =>
        other.id !== bid.id &&
        other.eventId === bid.eventId &&
        other.slotId === bid.slotId &&
        !other.retracted &&
        other.status === 'aceptada'
    );
    return !hasAcceptedInSlot;
  };
  const pendingBarBidsCount = incomingBarBids.filter(isBarBidActionable).length;

  const getBarBidBucket = (
    bid: typeof incomingBarBids[number]
  ): 'pendientes' | 'acordadas' | 'rechazadas' | 'archivadas' => {
    const ev = eventProposals.find((e) => e.id === bid.eventId);
    if (ev && (isEventArchived(ev) || ev.status === 'cancelada')) {
      return 'archivadas';
    }
    if (bid.status === 'aceptada') return 'acordadas';
    const hasAcceptedOther = incomingBarBids.some(
      (other) =>
        other.id !== bid.id &&
        other.eventId === bid.eventId &&
        other.slotId === bid.slotId &&
        !other.retracted &&
        other.status === 'aceptada'
    );
    const slot = ev?.slots.find((s) => s.id === bid.slotId);
    const isEvPublished = ev?.status === 'publicada' || ev?.status === 'agotada';
    if (
      bid.status === 'rechazada' ||
      hasAcceptedOther ||
      slot?.status === 'confirmado' ||
      isEvPublished
    ) {
      return 'rechazadas';
    }
    return 'pendientes';
  };

  const { byEventId: pendingReviewByEventId } = getPendingReviewMapForActor({
    role,
    activeVenueId,
    activeMusicianId,
    eventProposals,
    liveShows,
    publicEventReservations,
    reviews360,
    nowMs: nowTickMs,
  });

  const allBarEventHierarchies = isBar
    ? groupBarBidsByEventAndStatus({
        bids: incomingBarBids,
        allBarBids: incomingBarBids,
        eventProposals,
        pendingReviewByEventId,
        nowMs: nowTickMs,
      })
    : [];

  const barBidsCascade = isBar
    ? buildBarBidsCascade({
        allEventHierarchies: allBarEventHierarchies,
        selectedEventState: barBidEventStateFilter,
        selectedEventId: barBidEventIdFilter,
        selectedBidStatus: barBidFilter,
      })
    : null;

  const barEventHierarchies = barBidsCascade ? barBidsCascade.filteredHierarchies : [];

  // Bar-only: legacy open-call applications scoped strictly to active Bar
  const incomingOpenCallApps = openCalls
    .filter((call) => Boolean(activeBarId) && call.venueId === activeBarId)
    .flatMap((call) =>
      call.applications.map((app) => ({
        ...app,
        callVenue: call.venueName,
        callDate: call.date,
        callNeighborhood: call.venueNeighborhood,
      }))
    );

  // Musician-only: bids & applications sent to bars
  const mySlotBids = slotBids.filter((b) => b.musicianId === currentMusician?.id);
  const pendingMusicianCounterCount = mySlotBids.filter((b) => {
    if (b.retracted || b.status !== 'contraoferta_bar') return false;
    const ev = eventProposals.find((e) => e.id === b.eventId);
    if (!ev || isEventArchived(ev) || ev.status === 'cancelada') return false;
    if (ev.status !== 'propuesta' && ev.status !== 'para_publicar') return false;
    const slot = ev.slots.find((s) => s.id === b.slotId);
    return slot?.status !== 'confirmado';
  }).length;

  const getMusicianBidBucket = (
    bid: typeof mySlotBids[number]
  ): 'pendientes' | 'contraoferta' | 'acordadas' | 'cerradas_archivadas' => {
    const ev = eventProposals.find((e) => e.id === bid.eventId);
    const isArchOrCancelled = Boolean(ev && (isEventArchived(ev) || ev.status === 'cancelada'));
    if (isArchOrCancelled) return 'cerradas_archivadas';
    if (!bid.retracted && bid.status === 'aceptada') return 'acordadas';
    const isEvPublished = ev?.status === 'publicada' || ev?.status === 'agotada';
    if (bid.retracted || bid.status === 'rechazada' || isEvPublished) {
      return 'cerradas_archivadas';
    }
    if (bid.status === 'contraoferta_bar') return 'contraoferta';
    return 'pendientes';
  };

  const myApplications = openCalls.flatMap((call) =>
    call.applications
      .filter((app) => app.musicianId === currentMusician?.id)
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

  const musicianAllVenueGroups = !isBar
    ? groupMusicianInteractionsByVenueEventAndStatus({
        musicianId: currentMusician?.id,
        slotBids: mySlotBids,
        legacyApplications: myApplications,
        eventProposals,
        venues,
        pendingReviewByEventId,
        statusFilter: 'todas',
        venueFilter: 'todos',
        nowMs: nowTickMs,
      })
    : [];

  const musicianCascade = !isBar
    ? buildMusicianInteractionsCascade({
        allVenueGroups: musicianAllVenueGroups,
        selectedVenueId: musicianVenueFilter,
        selectedEventState: musicianEventStateFilter,
        selectedEventId: musicianEventIdFilter,
        selectedBidStatus: musicianAppFilter,
        testIdPrefix: 'musician',
        nowMs: nowTickMs,
      })
    : null;

  const musicianFilteredVenueGroups = musicianCascade ? musicianCascade.filteredVenueGroups : [];

  const resolvedBarOwnerId = currentVenue?.ownerBarId || ownedVenues[0]?.ownerBarId || 'bar-1';
  const myOwnedVenueIds = new Set(ownedVenues.map((v) => v.id));
  const actionableOppsCount = isBar
    ? barOpportunityProposals.filter((p) => {
        if (p.barOwnerId !== resolvedBarOwnerId && !myOwnedVenueIds.has(p.venueId)) return false;
        const opp = musicianOpportunities.find((o) => o.id === p.opportunityId);
        if (!opp || opp.status === 'confirmada') return false;
        if (p.status === 'contraoferta_musico') return true;
        return (
          p.status === 'aceptada_parcial' &&
          p.acceptedByMusicianVersion === p.currentVersion &&
          p.acceptedByBarVersion !== p.currentVersion
        );
      }).length
    : barOpportunityProposals.filter((p) => {
        const opp = musicianOpportunities.find((o) => o.id === p.opportunityId);
        if (!opp) return false;
        if (currentMusician && opp.musicianId !== currentMusician.id) return false;
        if (opp.status === 'confirmada') return false;
        if (p.status === 'enviada' || p.status === 'contraoferta_bar') return true;
        return (
          p.status === 'aceptada_parcial' &&
          p.acceptedByBarVersion === p.currentVersion &&
          p.acceptedByMusicianVersion !== p.currentVersion
        );
      }).length;

  const barBidActiveFiltersCount = barBidsCascade
    ? [
        barBidEventStateFilter !== 'todos',
        barBidsCascade.effectiveEventId !== 'todos',
        barBidFilter !== 'todas',
      ].filter(Boolean).length
    : 0;
  const musicianBidActiveFiltersCount = musicianCascade
    ? [
        musicianVenueFilter !== 'todos',
        musicianCascade.effectiveEventState !== 'todos',
        musicianCascade.effectiveEventId !== 'todos',
        musicianAppFilter !== 'todas',
      ].filter(Boolean).length
    : 0;

  return (
    <div className="space-y-3.5 pb-24">
      {/* Compact Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-4">
        <h1 className="text-lg sm:text-xl font-extrabold text-white font-display leading-tight">
          {isBar ? 'Postulaciones' : 'Propuestas y Acuerdos'}
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          {isBar
            ? 'Revisá propuestas, acordá caché y calificá.'
            : 'Seguí tus fechas, contraofertas y calificaciones.'}
        </p>
      </div>

      {/* Role-strict single-row icon sub-tabs */}
      {isBar ? (
        <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs overflow-x-auto no-scrollbar flex-nowrap">
          <button
            type="button"
            aria-label="Postulaciones Recibidas"
            onClick={() => setActiveSubTab('bar_bids')}
            className={`min-h-[40px] py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
              activeSubTab === 'bar_bids'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Mic2 className={`w-3.5 h-3.5 shrink-0 ${activeSubTab === 'bar_bids' ? 'text-slate-950' : 'text-amber-400'}`} />
            <span>Recibidas</span>
            {pendingBarBidsCount > 0 && (
              <span
                data-testid="pending-bar-bids-badge"
                className={`px-1.5 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                  activeSubTab === 'bar_bids' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
                }`}
              >
                {pendingBarBidsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('upcoming')}
            className={`min-h-[40px] py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
              activeSubTab === 'upcoming'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Confirmadas</span>
            <span className={`text-[11px] font-mono tabular-nums ${activeSubTab === 'upcoming' ? 'text-slate-950/75' : 'text-slate-500'}`}>
              {upcomingShows.length}
            </span>
          </button>

          <button
            type="button"
            aria-label="Por Calificar"
            onClick={() => setActiveSubTab('pending_reviews')}
            className={`min-h-[40px] py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
              activeSubTab === 'pending_reviews'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Star className="w-3.5 h-3.5 shrink-0" />
            <span>Calificar</span>
            {pendingReviewItems.length > 0 && (
              <span
                className={`px-1.5 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                  activeSubTab === 'pending_reviews' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
                }`}
              >
                {availableReviewsCount || pendingReviewItems.length}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="agreements-tab-opportunities"
            onClick={() => setActiveSubTab('opportunity_proposals')}
            className={`min-h-[40px] py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
              activeSubTab === 'opportunity_proposals'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Handshake className="w-3.5 h-3.5 shrink-0" />
            <span>Oportunidades</span>
            {actionableOppsCount > 0 && (
              <span
                data-testid="agreements-opportunities-badge"
                className={`px-1.5 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                  activeSubTab === 'opportunity_proposals' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
                }`}
              >
                {actionableOppsCount}
              </span>
            )}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs overflow-x-auto no-scrollbar flex-nowrap">
          <button
            type="button"
            aria-label="Por Calificar"
            onClick={() => setActiveSubTab('pending_reviews')}
            className={`min-h-[40px] py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
              activeSubTab === 'pending_reviews'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Star className={`w-3.5 h-3.5 shrink-0 ${activeSubTab === 'pending_reviews' ? 'text-slate-950' : 'text-amber-400'}`} />
            <span>Calificar</span>
            {pendingReviewItems.length > 0 && (
              <span
                className={`px-1.5 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                  activeSubTab === 'pending_reviews' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
                }`}
              >
                {availableReviewsCount || pendingReviewItems.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('upcoming')}
            className={`min-h-[40px] py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
              activeSubTab === 'upcoming'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Confirmadas</span>
            <span className={`text-[11px] font-mono tabular-nums ${activeSubTab === 'upcoming' ? 'text-slate-950/75' : 'text-slate-500'}`}>
              {upcomingShows.length}
            </span>
          </button>

          <button
            type="button"
            aria-label="Mis Postulaciones"
            onClick={() => setActiveSubTab('applications')}
            className={`min-h-[40px] py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
              activeSubTab === 'applications'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>Postulaciones</span>
            {pendingMusicianCounterCount > 0 && (
              <span
                data-testid="pending-musician-counter-badge"
                className={`px-1.5 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                  activeSubTab === 'applications' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
                }`}
              >
                {pendingMusicianCounterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="agreements-tab-opportunities"
            onClick={() => setActiveSubTab('opportunity_proposals')}
            className={`min-h-[40px] py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
              activeSubTab === 'opportunity_proposals'
                ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 shadow-sm shadow-amber-500/20 ring-1 ring-inset ring-white/25'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Handshake className="w-3.5 h-3.5 shrink-0" />
            <span>Oportunidades</span>
            {actionableOppsCount > 0 && (
              <span
                data-testid="agreements-opportunities-badge"
                className={`px-1.5 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                  activeSubTab === 'opportunity_proposals' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500 text-slate-950'
                }`}
              >
                {actionableOppsCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* BAR SUBTAB: Postulaciones Recibidas de Músicos */}
      {isBar && activeSubTab === 'bar_bids' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400 truncate">
              {currentVenue?.name || 'Tu Espacio'}
            </span>
            {barBidsCascade && (
              <button
                type="button"
                data-testid="toggle-bar-bids-filters-btn"
                onClick={() => setShowBarBidFilters((prev) => !prev)}
                aria-expanded={showBarBidFilters}
                aria-label="Filtros"
                className={`min-h-[40px] min-w-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 whitespace-nowrap ${
                  showBarBidFilters || barBidActiveFiltersCount > 0
                    ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-900 border-slate-800 hover:border-amber-500/40 text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Filtros</span>
                {barBidActiveFiltersCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-amber-400 text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {barBidActiveFiltersCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Bar Cascading Dropdown Filter (mounted in DOM, collapsed behind filter icon) */}
          {barBidsCascade && (
            <div className={showBarBidFilters ? 'block' : 'hidden'}>
              <CascadingDropdownBar
                title="Filtros"
                hasActiveFilters={
                  barBidEventStateFilter !== 'todos' ||
                  barBidsCascade.effectiveEventId !== 'todos' ||
                  barBidFilter !== 'todas'
                }
                onReset={() => {
                  setBarBidEventStateFilter('todos');
                  setBarBidEventIdFilter('todos');
                  setBarBidFilter('todas');
                }}
                fields={[
                  {
                    id: 'bar-bids-event-state-select',
                    testId: 'bar-bids-event-state-select',
                    label: 'Estado evento',
                    value: barBidEventStateFilter,
                    onChange: (val) => {
                      setBarBidEventStateFilter(val as 'todos' | EventDisplayState);
                      setBarBidEventIdFilter('todos');
                    },
                    options: barBidsCascade.eventStateOptions,
                  },
                  {
                    id: 'bar-bids-event-select',
                    testId: 'bar-bids-event-select',
                    label: 'Evento',
                    value: barBidsCascade.effectiveEventId,
                    onChange: (val) => setBarBidEventIdFilter(val),
                    options: barBidsCascade.eventOptions,
                  },
                  {
                    id: 'bar-bids-status-select',
                    testId: 'bar-bids-status-select',
                    label: 'Estado',
                    value: barBidFilter,
                    onChange: (val) => setBarBidFilter(val as BarBidsFilterState),
                    options: barBidsCascade.bidStatusOptions,
                  },
                ]}
              />
            </div>
          )}

          {barEventHierarchies.length === 0 && (barBidFilter !== 'todas' || barBidEventStateFilter !== 'todos' || barBidEventIdFilter !== 'todos' || incomingOpenCallApps.length === 0) ? (
            <div className="text-center py-8 sm:py-10 bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-2">
              <Users className="w-7 h-7 text-amber-400 mx-auto" />
              <p className="text-white text-sm font-semibold">
                {incomingBarBids.length === 0
                  ? 'Sin postulaciones todavía.'
                  : 'Sin postulaciones en este estado.'}
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                {incomingBarBids.length === 0
                  ? 'Creá una fecha en Mis Eventos para recibir propuestas.'
                  : 'Probá otro filtro arriba.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {barEventHierarchies.map((evGroup) => (
                <section
                  key={evGroup.eventId}
                  data-testid={`bar-bids-event-group-${evGroup.eventId}`}
                  className="bg-slate-900 border border-slate-800 rounded-3xl p-4 space-y-3"
                >
                  {/* Event Hierarchy Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-extrabold text-white font-display">
                          {evGroup.event?.title || 'Evento del Anfitrión'}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            evGroup.eventDisplayState === 'a_calificar'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : evGroup.eventDisplayState === 'publicada'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : evGroup.eventDisplayState === 'para_publicar'
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : evGroup.eventDisplayState === 'cancelada'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : 'bg-slate-800 text-slate-300 border-slate-700'
                          }`}
                        >
                          {EVENT_DISPLAY_STATE_LABELS[evGroup.eventDisplayState]}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {evGroup.event?.venueName} • {formatDateBA(evGroup.event?.date || '')} • {evGroup.totalBids}{' '}
                        {evGroup.totalBids === 1 ? 'interacción' : 'interacciones'}
                      </p>
                    </div>
                    {evGroup.pendingReviewItem && evGroup.event && onOpenReview360 && (
                      <button
                        type="button"
                        onClick={() => onOpenReview360(evGroup.event!)}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs inline-flex items-center gap-1 self-start sm:self-auto"
                      >
                        <Star className="w-3.5 h-3.5 fill-slate-950" />
                        <span>Calificar ahora</span>
                      </button>
                    )}
                  </div>

                  {/* Bid Status Subgroups inside Parent Event */}
                  <div className="space-y-3">
                    {evGroup.statusGroups.map((sg) => (
                      <div key={sg.bucket} className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-amber-400 px-1">
                          <span>{sg.label}</span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300 text-[10px]">
                            {sg.bids.length}
                          </span>
                        </div>
                        <div className="space-y-3">
              {sg.bids.map((bid) => {
                const event = evGroup.event;
                const slot = event?.slots.find((s) => s.id === bid.slotId);
                const isCounteringThis = counterInputId === bid.id;
                const bidLastAction = getBidLastActionInfo(bid, event);
                const hasAcceptedOtherInSlot = incomingBarBids.some(
                  (b) =>
                    b.id !== bid.id &&
                    b.eventId === bid.eventId &&
                    b.slotId === bid.slotId &&
                    !b.retracted &&
                    b.status === 'aceptada'
                );
                const isArchivedEv = Boolean(event && isEventArchived(event));
                const isCancelledEv = event?.status === 'cancelada';
                const isEventClosedForNeg =
                  isArchivedEv ||
                  isCancelledEv ||
                  event?.status === 'publicada' ||
                  event?.status === 'agotada';

                return (
                  <div
                    key={bid.id}
                    className={`p-4 sm:p-5 rounded-2xl border text-xs space-y-3 shadow-md ${
                      bid.status === 'aceptada' && !isArchivedEv && !isCancelledEv
                        ? 'bg-emerald-950/30 border-emerald-500/30'
                        : bid.status === 'rechazada' || isEventClosedForNeg || hasAcceptedOtherInSlot
                        ? 'bg-slate-950/70 border-slate-800 opacity-80'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wide">
                          {event?.title || 'Evento del Anfitrión'} • {event?.venueName}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <h4 className="font-extrabold text-sm text-white">
                            {bid.musicianName}
                          </h4>
                          <span className="text-[11px] text-slate-400">
                            ({bid.musiciansCount} {bid.musiciansCount === 1 ? 'músico' : 'músicos'} en escenario)
                          </span>
                          <button
                            onClick={() => onViewMusician(bid.musicianId)}
                            className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold underline"
                          >
                            Ver perfil del Músico
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                          <span>Fecha: <strong className="text-slate-100">{formatDateBA(event?.date || '')}</strong></span>
                          {slot && (
                            <span>• Horario: <strong className="text-amber-400">{slot.startTime} a {slot.endTime} hs</strong></span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 max-w-[48%]">
                        <span className="font-extrabold text-emerald-400 text-xs sm:text-sm block leading-snug">
                          {formatEventOrBidRemuneration({
                            economicTerms: event?.agreedEconomicTerms,
                            amountARS: bid.proposedCachetARS,
                            cachetType: bid.cachetType,
                          })}
                        </span>
                        <span
                          className={`mt-1 px-2.5 py-0.5 rounded-full font-bold text-[10px] inline-block uppercase border ${
                            bid.status === 'aceptada' && !isArchivedEv && !isCancelledEv
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : isArchivedEv
                              ? 'bg-slate-800 text-slate-300 border-slate-700'
                              : isCancelledEv || bid.status === 'rechazada' || isEventClosedForNeg || hasAcceptedOtherInSlot || slot?.status === 'confirmado'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : bid.status === 'contraoferta_bar'
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : bid.status === 'contraoferta_musico'
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {bid.status === 'aceptada'
                            ? isArchivedEv
                              ? 'Acordada • Archivada'
                              : isCancelledEv
                              ? 'Cancelada'
                              : 'Aceptada • Acordada'
                            : isArchivedEv
                            ? 'Archivada • Solo lectura'
                            : isCancelledEv
                            ? 'Evento Cancelado'
                            : bid.status === 'rechazada'
                            ? 'Rechazada'
                            : isEventClosedForNeg
                            ? 'Cerrada (Evento publicado)'
                            : hasAcceptedOtherInSlot || slot?.status === 'confirmado'
                            ? 'Cerrada (Horario acordado)'
                            : bid.status === 'contraoferta_bar'
                            ? 'Esperando al Músico'
                            : bid.status === 'contraoferta_musico'
                            ? 'Contraoferta del Músico'
                            : 'Pendiente de Revisión'}
                        </span>
                      </div>
                    </div>

                    <div
                      data-testid={`bar-bid-last-action-${bid.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-300"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="break-words">
                          <strong className="text-white">Último cambio:</strong>{' '}
                          <span className="text-amber-300 font-semibold">{bidLastAction.actorLabel}</span> — {bidLastAction.summary}
                        </span>
                      </span>
                      <span className="text-slate-400 font-mono text-[10px] shrink-0">
                        {bidLastAction.formattedTime}
                      </span>
                    </div>

                    <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800 space-y-1 text-[11px]">
                      <div className="text-slate-400">
                        Equipamiento del músico: <strong className="text-slate-200">{bid.equipmentProvided}</strong>
                      </div>
                      <div className="text-slate-400">
                        Requerimiento para la sala: <strong className="text-slate-200">{bid.equipmentNeeded}</strong>
                      </div>
                    </div>

                    {(bid.musicLinks?.spotifyUrl || bid.musicLinks?.youtubeUrl || bid.musicLinks?.bandcampUrl) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
                          <Headphones className="w-3 h-3 text-emerald-400" />
                          Escuchar demo:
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

                    {bid.inputList && bid.inputList.length > 0 && (
                      <div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Sliders className="w-3 h-3 text-amber-400" />
                          <span>Input List ({bid.inputList.length} canales):</span>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {bid.inputList.map((ch, idx) => (
                            <span
                              key={idx}
                              className="px-1.5 py-0.5 bg-slate-900 border border-slate-700 text-[10px] text-slate-300 rounded font-mono"
                            >
                              Ch{ch.channel}: {ch.instrument} ({ch.micOrDI})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {bid.history && bid.history.length > 0 && (
                      <div className="space-y-1 bg-slate-900 p-2.5 rounded-lg border border-slate-800 text-[11px]">
                        {bid.history.map((h) => (
                          <div key={h.id} className="text-slate-300 break-words">
                            <strong className="text-amber-400">{h.actorName}:</strong> {h.note} ({formatEventOrBidRemuneration({
                              economicTerms: event?.agreedEconomicTerms,
                              amountARS: h.cachetARS,
                              cachetType: h.cachetType,
                            })})
                          </div>
                        ))}
                      </div>
                    )}

                    {(() => {
                      const slotForBid = event?.slots.find((s) => s.id === bid.slotId);
                      const hasAcceptedBidInSlot = incomingBarBids.some(
                        (b) =>
                          b.id !== bid.id &&
                          b.eventId === bid.eventId &&
                          b.slotId === bid.slotId &&
                          !b.retracted &&
                          b.status === 'aceptada'
                      );
                      const canBarNegotiate =
                        !isArchivedEv &&
                        !isCancelledEv &&
                        bid.status !== 'aceptada' &&
                        bid.status !== 'rechazada' &&
                        !bid.retracted &&
                        !hasAcceptedBidInSlot &&
                        slotForBid?.status !== 'confirmado' &&
                        event?.status !== 'publicada' &&
                        event?.status !== 'agotada' &&
                        event?.status !== 'cancelada';

                      if (!canBarNegotiate) return null;

                      return (
                        <div className="space-y-2 pt-2 border-t border-slate-800">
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
                                className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                                <span>Aceptar Propuesta</span>
                              </button>
                            ) : (
                              <span className="flex-1 py-2 px-3 bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 font-semibold rounded-lg text-[11px] flex items-center justify-center gap-1">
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
                                      : String(event?.baseCachetARS || 70000)
                                  );
                                  setCounterNote('');
                                  setNegError(null);
                                  setCounterInputId(isCounteringThis ? null : bid.id);
                                }}
                                className="py-2 px-3 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-semibold rounded-lg text-xs"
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
                              className="py-2 px-3 bg-slate-800 hover:bg-rose-950/60 border border-rose-500/30 text-rose-300 font-semibold rounded-lg text-xs"
                            >
                              Rechazar
                            </button>
                          </div>

                          {negError && !isCounteringThis && (
                            <p className="text-[11px] text-rose-400 font-semibold">{negError}</p>
                          )}

                          {isCounteringThis && (
                            <div className="p-3 bg-slate-900 rounded-xl border border-amber-500/30 space-y-2 animate-in fade-in">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setCounterCachetType('fijo')}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                    counterCachetType === 'fijo'
                                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                                      : 'bg-slate-950 text-slate-300 border-slate-700'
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
                                      : 'bg-slate-950 text-slate-300 border-slate-700'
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
                                    placeholder="Ej: 80000"
                                    value={counterAmountText}
                                    onChange={(e) => setCounterAmountText(sanitizeNumericInput(e.target.value))}
                                    className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-amber-300 font-bold w-32"
                                  />
                                </div>
                              )}

                              <input
                                type="text"
                                placeholder="Nota de contrapropuesta para el músico..."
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
                                    counterNote || (counterCachetType === 'a_la_gorra' ? 'Contrapropuesta a la gorra enviada por el anfitrión.' : 'Contrapropuesta enviada por el anfitrión.'),
                                    { cachetType: counterCachetType }
                                  );
                                  if (!res.ok) {
                                    setNegError(res.message || 'No se pudo enviar la contraoferta.');
                                    return;
                                  }
                                  setNegError(null);
                                  setCounterInputId(null);
                                }}
                                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs"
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
                  </div>
                );
              })}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}

              {incomingOpenCallApps.map((app) => (
                <div
                  key={app.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-bold text-white text-sm">{app.musicianName}</div>
                      <div className="text-slate-400">
                        Para {app.callVenue} • Fecha: {formatDateBA(app.callDate)} ({app.callNeighborhood})
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                        app.status === 'aceptada'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : app.status === 'rechazada'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {app.status === 'aceptada'
                        ? 'Aceptada & Confirmada'
                        : app.status === 'rechazada'
                        ? 'Rechazada'
                        : 'Pendiente de Revisión'}
                    </span>
                  </div>

                  <div className="p-2.5 bg-slate-950/70 rounded-xl border border-slate-800 text-slate-300 italic">
                    "{app.note}"
                  </div>

                  <div className="flex justify-between items-center text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                    <span>Caché solicitado: <strong className="text-emerald-400">{formatARS(app.proposedCachetARS)}</strong></span>
                    <button
                      onClick={() => onViewMusician(app.musicianId)}
                      className="text-amber-400 hover:text-amber-300 font-semibold underline"
                    >
                      Ver perfil del Músico
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SubTab: Calificaciones Pendientes Post-Show (habilitadas 2hs tras finalizar) */}
      {activeSubTab === 'pending_reviews' && (
        <div className="space-y-4">
          <div className="bg-amber-950/40 border border-amber-500/30 rounded-2xl p-4 flex items-start space-x-3 text-xs text-amber-300 leading-relaxed">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-300 mb-0.5">
                Sistema de Reputación Bilateral Cerrado (Ventana 2 hs post-show)
              </p>
              <p className="text-slate-300">
                Solo quienes hayan acordado y finalizado un evento en DeGira pueden calificarse mutuamente, y las calificaciones se habilitan estrictamente <strong className="text-amber-300">2 horas después</strong> de finalizado el show.
              </p>
            </div>
          </div>

          {pendingReviewItems.length === 0 ? (
            <div className="text-center py-12 bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-2">
              <CheckCircle className="w-8 h-8 text-emerald-400 mx-auto mb-1" />
              <p className="text-white font-bold">¡Estás al día con todas las calificaciones!</p>
              <p className="text-xs text-slate-400">
                Cuando finalice tu próximo show y pasen 2 horas desde el cierre, aparecerá aquí para que puedas darle feedback a la contraparte.
              </p>
            </div>
          ) : (
            pendingReviewItems.map((item) => {
              const isUnlocked = item.availability.isAvailable;
              const targetIsVenue = role === 'musico';
              const targetName = targetIsVenue
                ? item.venueName
                : item.musicianNames.join(', ') || 'Músicos';

              return (
                <div
                  key={item.id}
                  className={`bg-slate-900 border-2 rounded-2xl p-5 shadow-lg space-y-4 relative overflow-hidden ${
                    isUnlocked ? 'border-amber-500/40' : 'border-slate-800 opacity-95'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div
                        className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          isUnlocked
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                        }`}
                      >
                        {!isUnlocked && <Lock className="w-3 h-3 mr-0.5" />}
                        <span>
                          {isUnlocked
                            ? '⭐ Show Finalizado (+2 hs) • Calificación Pendiente'
                            : item.availability.waitLabel}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-white font-display">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {formatDateBA(item.date)} • {item.startTime} a {item.endTime} hs • {item.venueName}
                      </p>
                    </div>

                    {item.venuePhoto && (
                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-slate-700">
                        <img
                          src={item.venuePhoto}
                          alt={item.venueName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs space-y-1 text-slate-300">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Anfitrión:</span>
                      <span className="font-semibold text-white text-right">
                        {item.venueName} ({item.venueNeighborhood})
                      </span>
                    </div>
                    {item.musicianNames.length > 0 && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Banda / Músico:</span>
                        <span className="font-semibold text-white text-right">
                          {item.musicianNames.join(', ')}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">A calificar:</span>
                      <span className="font-semibold text-amber-400 text-right">
                        {item.targetSummary}
                      </span>
                    </div>
                  </div>

                  <div className="pt-1 flex items-center gap-2">
                    {isUnlocked ? (
                      <button
                        onClick={() => {
                          if (item.eventProposal && onOpenReview360) {
                            onOpenReview360(item.eventProposal);
                          } else {
                            onOpenReviewModal(
                              item.reviewModalParams || {
                                targetType: targetIsVenue ? 'venue' : 'musician',
                                targetId: targetIsVenue
                                  ? item.venueId
                                  : item.musicianIds[0] || 'mus-1',
                                targetName,
                                showDate: item.date,
                                showVenueName: item.venueName,
                                showIdToComplete: item.eventId,
                                showStartTime: item.startTime,
                                showEndTime: item.endTime,
                              }
                            );
                          }
                        }}
                        className="flex-1 py-3 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs shadow-md transition-all flex items-center justify-center space-x-2"
                      >
                        <Star className="w-4 h-4 fill-slate-950" />
                        <span>Calificar a {targetName}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="flex-1 py-3 px-4 bg-slate-800 text-slate-400 border border-slate-700 font-bold rounded-xl text-xs flex items-center justify-center space-x-2 cursor-not-allowed"
                      >
                        <Lock className="w-4 h-4" />
                        <span>Se habilita 2 hs tras finalizar ({item.availability.unlockTimeText})</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SubTab: Próximas Fechas Confirmadas */}
      {activeSubTab === 'upcoming' && (
        <div className="space-y-4">
          {upcomingShows.length === 0 ? (
            <div className="text-center py-12 bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-2">
              <p className="text-slate-300 font-medium">No tenés fechas próximas acordadas.</p>
              <p className="text-xs text-slate-400">
                {isBar
                  ? 'Aceptá una postulación en "Postulaciones Recibidas" o publicá una nueva fecha en "Mis Eventos".'
                  : 'Revisá las convocatorias abiertas de anfitriones o publicá tu disponibilidad.'}
              </p>
            </div>
          ) : (
            upcomingShows.map((show) => (
              <div
                key={show.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-md space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center space-x-3">
                    <img
                      src={show.venuePhoto}
                      alt={show.venueName}
                      className="w-12 h-12 rounded-xl object-cover border border-slate-700"
                    />
                    <div>
                      <h3 className="font-bold text-white text-base font-display">
                        {show.musicianName} en {show.venueName}
                      </h3>
                      <div className="text-xs text-slate-400 flex items-center space-x-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-400" />
                        <span>{show.venueAddress}, {show.venueNeighborhood}</span>
                      </div>
                    </div>
                  </div>

                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Confirmado en Cartelera
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-950/70 rounded-xl border border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Fecha del Show</span>
                    <span className="font-bold text-white">{formatDateBA(show.date)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Horario</span>
                    <span className="font-bold text-amber-400">{show.time}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                  <span>Géneros: {show.musicianGenres.join(', ')}</span>
                  {isBar ? (
                    <button
                      onClick={() => onViewMusician(show.musicianId)}
                      className="text-amber-400 hover:text-amber-300 font-semibold underline"
                    >
                      Ver perfil del Músico
                    </button>
                  ) : (
                    <button
                      onClick={() => onViewVenue(show.venueId)}
                      className="text-amber-400 hover:text-amber-300 font-semibold underline"
                    >
                      Ver info del Anfitrión
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MUSICIAN-ONLY SUBTAB: Propuestas y Postulaciones Enviadas a Bares (Por Local -> Evento -> Estado) */}
      {!isBar && activeSubTab === 'applications' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400 truncate">
              Seguimiento por anfitrión y estado
            </span>
            {musicianCascade && (
              <button
                type="button"
                data-testid="toggle-musician-bids-filters-btn"
                onClick={() => setShowMusicianBidFilters((prev) => !prev)}
                aria-expanded={showMusicianBidFilters}
                aria-label="Filtros"
                className={`min-h-[40px] min-w-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 whitespace-nowrap ${
                  showMusicianBidFilters || musicianBidActiveFiltersCount > 0
                    ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-900 border-slate-800 hover:border-amber-500/40 text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Filtros</span>
                {musicianBidActiveFiltersCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-slate-950 text-amber-400 text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {musicianBidActiveFiltersCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Musician Cascading Dropdown Filter (mounted in DOM, collapsed behind filter icon) */}
          {musicianCascade && (
            <div className={showMusicianBidFilters ? 'block' : 'hidden'}>
              <CascadingDropdownBar
                title="Filtros"
                hasActiveFilters={
                  musicianVenueFilter !== 'todos' ||
                  musicianCascade.effectiveEventState !== 'todos' ||
                  musicianCascade.effectiveEventId !== 'todos' ||
                  musicianAppFilter !== 'todas'
                }
                onReset={() => {
                  setMusicianVenueFilter('todos');
                  setMusicianEventStateFilter('todos');
                  setMusicianEventIdFilter('todos');
                  setMusicianAppFilter('todas');
                }}
                fields={[
                  {
                    id: 'musician-venue-select',
                    testId: 'musician-venue-select',
                    label: 'Anfitrión',
                    value: musicianVenueFilter,
                    onChange: (val) => {
                      setMusicianVenueFilter(val);
                      setMusicianEventStateFilter('todos');
                      setMusicianEventIdFilter('todos');
                    },
                    options: musicianCascade.venueOptions,
                  },
                  {
                    id: 'musician-event-state-select',
                    testId: 'musician-event-state-select',
                    label: 'Estado evento',
                    value: musicianCascade.effectiveEventState,
                    onChange: (val) => {
                      setMusicianEventStateFilter(val as 'todos' | EventDisplayState);
                      setMusicianEventIdFilter('todos');
                    },
                    options: musicianCascade.eventStateOptions,
                  },
                  {
                    id: 'musician-event-select',
                    testId: 'musician-event-select',
                    label: 'Evento',
                    value: musicianCascade.effectiveEventId,
                    onChange: (val) => setMusicianEventIdFilter(val),
                    options: musicianCascade.eventOptions,
                  },
                  {
                    id: 'musician-status-select',
                    testId: 'musician-status-select',
                    label: 'Propuesta',
                    value: musicianAppFilter,
                    onChange: (val) => setMusicianAppFilter(val as MusicianBidFilterState),
                    options: musicianCascade.bidStatusOptions,
                  },
                ]}
              />
            </div>
          )}

          {/* Feedback toast for retraction */}
          {retractionFeedback && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between animate-in fade-in ${
                retractionFeedback.success
                  ? 'bg-emerald-950/30 border border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-950/40 border border-rose-500/30 text-rose-300'
              }`}
            >
              <span>{retractionFeedback.msg}</span>
              <button
                onClick={() => setRetractionFeedback(null)}
                className="text-[10px] uppercase font-bold underline ml-2"
              >
                Cerrar
              </button>
            </div>
          )}

          {musicianFilteredVenueGroups.length === 0 ? (
            <div className="text-center py-12 bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-2">
              <p className="text-slate-300 font-medium">
                {mySlotBids.length === 0 && myApplications.length === 0
                  ? 'No enviaste propuestas todavía.'
                  : 'No tenés interacciones con anfitriones en este filtro.'}
              </p>
              <p className="text-xs text-slate-400">
                {mySlotBids.length === 0 && myApplications.length === 0
                  ? 'Mirá la pestaña de "Convocatorias" y postulate a los horarios de show que te interesen.'
                  : 'Probá seleccionando otro filtro o local arriba para revisar tus interacciones.'}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {musicianFilteredVenueGroups.map((venueGroup) => (
                <section
                  key={venueGroup.venueId}
                  data-testid={`musician-venue-group-${venueGroup.venueId}`}
                  className="bg-slate-900/70 border border-slate-800 rounded-3xl p-4 space-y-4"
                >
                  {/* Local Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                          {venueGroup.venueName}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {venueGroup.venueNeighborhood} • {venueGroup.eventsCount}{' '}
                          {venueGroup.eventsCount === 1 ? 'evento' : 'eventos'} • {venueGroup.totalInteractions}{' '}
                          {venueGroup.totalInteractions === 1 ? 'interacción' : 'interacciones'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {venueGroup.pendingReviewCount > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          {venueGroup.pendingReviewCount} A calificar
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onViewVenue(venueGroup.venueId)}
                        className="text-[11px] text-amber-400 hover:text-amber-300 font-bold underline"
                      >
                        Ver Local
                      </button>
                    </div>
                  </div>

                  {/* Events Grouped by State inside this Local */}
                  {venueGroup.eventsByState.map((stateGroup) => (
                    <div
                      key={stateGroup.state}
                      data-testid={`musician-venue-${venueGroup.venueId}-state-${stateGroup.state}`}
                      className="space-y-3"
                    >
                      <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-amber-400 px-1">
                        <span>Estado de Evento: {stateGroup.label}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-slate-300 text-[10px]">
                          {stateGroup.events.length}
                        </span>
                      </div>

                      {stateGroup.events.map((evGroup) => (
                        <div
                          key={evGroup.eventId}
                          data-testid={`musician-event-group-${evGroup.eventId}`}
                          className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
                            <div>
                              <h4 className="text-sm font-extrabold text-white font-display">
                                {evGroup.event?.title || 'Convocatoria del Anfitrión'}
                              </h4>
                              <p className="text-[11px] text-slate-400">
                                {evGroup.event?.date
                                  ? formatDateBA(evGroup.event.date)
                                  : evGroup.legacyApplications[0]?.callDate
                                  ? formatDateBA(evGroup.legacyApplications[0].callDate)
                                  : ''}
                                {evGroup.event?.eventCode ? ` • ${evGroup.event.eventCode}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {evGroup.pendingReviewItem && evGroup.event && onOpenReview360 && (
                                <button
                                  type="button"
                                  data-testid={`musician-rate-event-${evGroup.eventId}`}
                                  onClick={() => onOpenReview360(evGroup.event!)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] inline-flex items-center gap-1"
                                >
                                  <Star className="w-3 h-3 fill-slate-950" />
                                  <span>Calificar ahora</span>
                                </button>
                              )}
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-950 border border-slate-700 text-amber-400">
                                {EVENT_DISPLAY_STATE_LABELS[evGroup.eventDisplayState]}
                              </span>
                            </div>
                          </div>

                          {evGroup.statusGroups.length === 0 &&
                            evGroup.legacyApplications.length === 0 &&
                            evGroup.confirmedSlotsCountForMusician > 0 && (
                              <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-300 font-semibold">
                                Tenés {evGroup.confirmedSlotsCountForMusician}{' '}
                                {evGroup.confirmedSlotsCountForMusician === 1 ? 'horario acordado' : 'horarios acordados'} con {venueGroup.venueName} para este evento.
                              </div>
                            )}

                          {evGroup.statusGroups.map((sg) => (
                            <div key={sg.bucket} className="space-y-2">
                              <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 px-1">
                                <span>{sg.label}</span>
                                <span className="text-[10px] text-slate-400">{sg.bids.length}</span>
                              </div>
                              <div className="space-y-3">
              {sg.bids.map((bid) => {
                const event = evGroup.event;
                const slot = event?.slots.find((s) => s.id === bid.slotId);
                const eventStartTime = slot?.startTime || event?.startTime || '21:00';
                const eventDateStr = event?.date || offsetIsoDate(0);
                const isArchivedEv = Boolean(event && isEventArchived(event, nowTickMs));
                const isCancelledEv = event?.status === 'cancelada';
                const eventAllowsAction =
                  !event || (!isArchivedEv && (event.status === 'propuesta' || event.status === 'para_publicar'));
                const isClosedByPublish =
                  !bid.retracted &&
                  bid.status !== 'aceptada' &&
                  bid.status !== 'rechazada' &&
                  !eventAllowsAction;
                const isReadOnlyEv = isArchivedEv || isCancelledEv;
                const musCancelPolicy = event
                  ? getMusicianCancellationPolicyState({
                      bid,
                      event,
                      nowMs: nowTickMs,
                    })
                  : null;
                const canRetract = Boolean(musCancelPolicy?.canCancel && !isClosedByPublish);
                const bidLastAction = getBidLastActionInfo(bid, event);

                // Check overlapping time clash with another active bid or confirmed show of this musician
                const hasClash =
                  isActiveSlotBid(bid) &&
                  !isClosedByPublish &&
                  !isReadOnlyEv &&
                  Boolean(event) &&
                  Boolean(slot) &&
                  detectMusicianDateClashes({
                    musicianId: bid.musicianId,
                    targetEvent: event!,
                    targetSlot: slot!,
                    slotBids,
                    eventProposals,
                    liveShows,
                  }).length > 0;

                return (
                  <div
                    key={bid.id}
                    className={`bg-slate-900 border rounded-2xl p-4 sm:p-5 space-y-3 shadow-md ${
                      bid.status === 'aceptada' && !isReadOnlyEv
                        ? 'border-emerald-500/40'
                        : bid.retracted || isClosedByPublish || isReadOnlyEv
                        ? 'border-slate-800 opacity-75'
                        : hasClash
                        ? 'border-amber-500/40'
                        : 'border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-white text-sm font-display">
                            {event?.title || 'Propuesta de Evento Musical'}
                          </h4>
                          {hasClash && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 border border-amber-500/30 text-amber-300">
                              <AlertTriangle className="w-3 h-3 text-amber-400" />
                              <span>Clash detectado en fecha</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center space-x-1.5 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>
                            {event?.venueName} • {event?.venueNeighborhood}
                          </span>
                        </div>
                      </div>

                      {/* Status badge */}
                      <div>
                        <span
                          className={`px-2.5 py-1 rounded-full font-bold text-[10px] inline-block uppercase border ${
                            bid.status === 'aceptada' && !isReadOnlyEv
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : isArchivedEv
                              ? 'bg-slate-800 text-slate-300 border-slate-700'
                              : bid.retracted
                              ? 'bg-slate-800 text-slate-400 border-slate-700'
                              : isCancelledEv || isClosedByPublish || bid.status === 'rechazada'
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : bid.status === 'contraoferta_bar'
                              ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {bid.retracted
                            ? 'Retractada por vos'
                            : bid.status === 'aceptada'
                            ? isArchivedEv
                              ? 'Acordada • Archivada'
                              : isCancelledEv
                              ? 'Evento Cancelado'
                              : 'Aceptada • Horario Acordado'
                            : isArchivedEv
                            ? 'Archivada • Solo lectura'
                            : isCancelledEv
                            ? 'Evento Cancelado'
                            : isClosedByPublish
                            ? 'Cerrada (Evento publicado)'
                            : bid.status === 'contraoferta_bar'
                            ? 'Contraoferta del Anfitrión'
                            : bid.status === 'contraoferta_musico'
                            ? 'Contraoferta Enviada'
                            : bid.status === 'rechazada'
                            ? 'Rechazada'
                            : 'Pendiente de Respuesta'}
                        </span>
                      </div>
                    </div>

                    <div
                      data-testid={`musician-bid-last-action-${bid.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="break-words">
                          <strong className="text-white">Último cambio:</strong>{' '}
                          <span className="text-amber-300 font-semibold">{bidLastAction.actorLabel}</span> — {bidLastAction.summary}
                        </span>
                      </span>
                      <span className="text-slate-400 font-mono text-[10px] shrink-0">
                        {bidLastAction.formattedTime}
                      </span>
                    </div>

                    {/* Schedule & Cachet info */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-slate-950/70 rounded-xl border border-slate-800 text-xs">
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-semibold block">Fecha</span>
                        <strong className="text-white">{formatDateBA(eventDateStr)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-semibold block">Horario Slot</span>
                        <strong className="text-amber-400 font-bold">
                          {slot ? `${slot.startTime} a ${slot.endTime} hs` : eventStartTime}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-semibold block">Músicos</span>
                        <strong className="text-white font-bold">
                          {bid.musiciansCount} {bid.musiciansCount === 1 ? 'músico' : 'músicos'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] uppercase font-semibold block">
                          {event?.agreedEconomicTerms?.remunerationMode === 'porcentaje_entradas' ? 'Condición Propuesta' : 'Caché Propuesto'}
                        </span>
                        <strong className="text-emerald-400 font-black">
                          {formatEventOrBidRemuneration({
                            economicTerms: slot?.agreedEconomicTerms || event?.agreedEconomicTerms,
                            amountARS: bid.proposedCachetARS,
                            cachetType: bid.cachetType,
                          })}
                        </strong>
                      </div>
                    </div>

                    {/* Equipment Details */}
                    <div className="text-[11px] text-slate-400 space-y-0.5">
                      <div>Llevás: <strong className="text-slate-200">{bid.equipmentProvided}</strong></div>
                      <div>Pedís al anfitrión: <strong className="text-slate-200">{bid.equipmentNeeded}</strong></div>
                    </div>

                    {/* Reminder, Counter-offer & Retract Actions */}
                    {!bid.retracted && bid.status !== 'rechazada' && !isClosedByPublish && !isReadOnlyEv && (
                      <div className="pt-2 border-t border-slate-800 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {/* Reminder Button */}
                          {(bid.status === 'pendiente_bar' || bid.status === 'contraoferta_musico') && (
                            <button
                              onClick={() => {
                                const res = sendMusicianProposalReminder(bid.id);
                                setRetractionFeedback({ id: bid.id, msg: res.message, success: res.success });
                              }}
                              className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 transition-colors"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              <span>
                                {bid.reminderCount
                                  ? `Recordatorio enviado (${bid.reminderCount})`
                                  : 'Enviar Recordatorio al Anfitrión'}
                              </span>
                            </button>
                          )}

                          {/* Counteroffer responses for Musician */}
                          {bid.status === 'contraoferta_bar' && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs text-cyan-300 font-bold">
                                Contraoferta: {formatEventOrBidRemuneration({
                                  economicTerms: slot?.agreedEconomicTerms || event?.agreedEconomicTerms,
                                  amountARS: bid.proposedCachetARS,
                                  cachetType: bid.cachetType,
                                })}
                              </span>
                              <button
                                onClick={() => {
                                  const res = respondToSlotBid(
                                    bid.id,
                                    'accept',
                                    bid.proposedCachetARS,
                                    'Contraoferta aceptada por el músico.'
                                  );
                                  if (!res.ok) {
                                    setNegError(res.message || 'No se pudo aceptar la contraoferta.');
                                  } else {
                                    setNegError(null);
                                    setCounterInputId(null);
                                  }
                                }}
                                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs"
                              >
                                Aceptar
                              </button>
                              <button
                                onClick={() => {
                                  setCounterCachetType(bid.cachetType === 'a_la_gorra' ? 'a_la_gorra' : 'fijo');
                                  setCounterAmountText(
                                    bid.proposedCachetARS > 0
                                      ? String(bid.proposedCachetARS)
                                      : String(event?.baseCachetARS || 70000)
                                  );
                                  setCounterMusiciansCount(bid.musiciansCount || 1);
                                  setCounterNote('');
                                  setNegError(null);
                                  setCounterInputId(counterInputId === bid.id ? null : bid.id);
                                }}
                                className="px-3 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-semibold rounded-lg text-xs"
                              >
                                Contraproponer
                              </button>
                              <button
                                onClick={() => {
                                  const res = respondToSlotBid(
                                    bid.id,
                                    'reject',
                                    undefined,
                                    'Rechazada por el músico.'
                                  );
                                  if (!res.ok) {
                                    setNegError(res.message || 'No se pudo rechazar la contraoferta.');
                                  } else {
                                    setNegError(null);
                                    setCounterInputId(null);
                                  }
                                }}
                                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-rose-400 rounded-lg text-xs"
                              >
                                Rechazar
                              </button>
                            </div>
                          )}

                          {/* Retraction button enforcing musician cancelDaysBefore policy or Admin Urgency */}
                          <div>
                            {canRetract ? (
                              confirmRetractBidId === bid.id ? (
                                <div className="flex items-center gap-1.5 bg-rose-950/40 border border-rose-500/30 rounded-xl px-2.5 py-1">
                                  <span className="text-[11px] text-rose-300 font-semibold">
                                    ¿Liberar horario?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = retractMusicianSlotBid(bid.id);
                                      setRetractionFeedback({ id: bid.id, msg: res.message, success: res.success });
                                      setConfirmRetractBidId(null);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px]"
                                  >
                                    Confirmar Retracción
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRetractBidId(null)}
                                    className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px]"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  data-testid={`musician-retract-btn-${bid.id}`}
                                  onClick={() => {
                                    setConfirmRetractBidId(bid.id);
                                    setUrgencyBidId(null);
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/50 text-rose-400 border border-slate-700 hover:border-rose-500/40 text-xs font-semibold flex items-center gap-1 transition-all"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Retractarme ({musCancelPolicy?.remainingLabel})</span>
                                </button>
                              )
                            ) : musCancelPolicy?.urgentOnly ? (
                              <button
                                type="button"
                                data-testid={`musician-urgency-btn-${bid.id}`}
                                onClick={() => {
                                  setUrgencyBidId(urgencyBidId === bid.id ? null : bid.id);
                                  setConfirmRetractBidId(null);
                                  setUrgencyReason('');
                                  setUrgencyError(null);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1 transition-all"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Enviar urgencia al administrador</span>
                              </button>
                            ) : null}
                          </div>
                        </div>

                        {musCancelPolicy && (
                          <div
                            data-testid={`musician-cancel-policy-${bid.id}`}
                            className={`px-3 py-1.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                              musCancelPolicy.canCancel
                                ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                                : 'bg-amber-950/30 border-amber-500/30 text-amber-300'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{musCancelPolicy.reason}</span>
                          </div>
                        )}

                        {musCancelPolicy?.urgentOnly && urgencyBidId === bid.id && event && (
                          <div
                            data-testid={`musician-urgency-panel-${bid.id}`}
                            className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 space-y-2"
                          >
                            <p className="text-xs font-bold text-amber-300">
                              Enviar solicitud urgente al administrador ({ADMIN_URGENCY_EMAIL}) por "{event.title}":
                            </p>
                            <input
                              type="text"
                              data-testid={`musician-urgency-input-${bid.id}`}
                              placeholder="Describí el motivo de fuerza mayor o urgencia..."
                              value={urgencyReason}
                              onChange={(e) => setUrgencyReason(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
                            />
                            {urgencyError && (
                              <p className="text-[11px] text-rose-400 font-semibold">{urgencyError}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                data-testid={`musician-send-urgency-${bid.id}`}
                                onClick={() => {
                                  const res = sendAdminUrgency({
                                    eventId: event.id,
                                    bidId: bid.id,
                                    reason: urgencyReason,
                                  });
                                  if (res.ok) {
                                    setUrgencyBidId(null);
                                    setUrgencyReason('');
                                    setUrgencyError(null);
                                    setRetractionFeedback({
                                      id: bid.id,
                                      msg: res.message,
                                      success: true,
                                    });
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
                                  setUrgencyBidId(null);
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

                        {bid.status === 'contraoferta_bar' && counterInputId === bid.id && (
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
                                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-600'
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
                                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-600'
                                }`}
                              >
                                Monto Fijo
                              </button>
                              <button
                                type="button"
                                onClick={() => setCounterCachetType('a_la_gorra')}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                  counterCachetType === 'a_la_gorra'
                                    ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-600'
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
                                  className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-amber-400 font-bold w-32 outline-none focus:border-amber-500"
                                />
                              </div>
                            )}

                            <input
                              type="text"
                              placeholder="Nota de contrapropuesta para el anfitrión..."
                              value={counterNote}
                              onChange={(e) => setCounterNote(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-500"
                            />
                            <button
                              type="button"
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
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs"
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

                          {/* Legacy applications under this event/local */}
                          {evGroup.legacyApplications.map((app) => (
                            <div
                              key={app.id}
                              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5 text-xs"
                            >
                              <div className="flex items-start justify-between">
                                <div>
                                  <div className="font-bold text-white text-sm">{app.callVenue}</div>
                                  <div className="text-slate-400">
                                    Fecha: {formatDateBA(app.callDate)} ({app.callNeighborhood})
                                  </div>
                                </div>

                                {(() => {
                                  const isLegacyArch = isLegacyCallArchived(app, nowTickMs);
                                  return (
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${
                                        isLegacyArch
                                          ? 'bg-slate-800 text-slate-300 border-slate-700'
                                          : app.status === 'aceptada'
                                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                          : app.status === 'rechazada' || app.callStatus === 'cerrada_confirmada'
                                          ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                      }`}
                                    >
                                      {isLegacyArch
                                        ? app.status === 'aceptada'
                                          ? 'Acordada • Archivada'
                                          : 'Vencida • Archivada'
                                        : app.status === 'aceptada'
                                        ? 'Aceptada & Confirmada'
                                        : app.status === 'rechazada' || app.callStatus === 'cerrada_confirmada'
                                        ? 'No seleccionada'
                                        : 'En evaluación por el anfitrión'}
                                    </span>
                                  );
                                })()}
                              </div>

                              <div className="p-2.5 bg-slate-950/70 rounded-xl border border-slate-800 text-slate-300 italic">
                                "{app.note}"
                              </div>

                              <div className="flex justify-between items-center text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                                <span>Caché propuesto: <strong className="text-emerald-400">{formatARS(app.proposedCachetARS)}</strong></span>
                                <span>Demo: {app.demoTrackTitle}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'opportunity_proposals' && (
        <MusicianOpportunitiesSection
          mode="acuerdos"
          onViewVenue={onViewVenue}
          onViewMusician={onViewMusician}
        />
      )}
    </div>
  );
};
