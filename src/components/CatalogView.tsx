import React, { useState, useEffect } from 'react';
import { ModalBackButton } from './common/ModalBackButton.tsx';
import {
  MapPin,
  Clock,
  Star,
  Ticket,
  ChevronRight,
  ArrowRight,
  Users,
  CheckCircle,
  X,
  ExternalLink,
  Music,
  Link2,
  Headphones,
  Disc3,
  Camera,
  Heart,
  Calendar,
  Play,
  Share2,
  Megaphone,
  Instagram,
  ArrowUpDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import {
  LiveShowConfirmed,
  EventProposal,
  MusicianProfile,
  PublicEventReservation,
} from '../types/index.ts';
import { formatARS, formatDateBA, getConfirmedSlotLineup } from '../utils/bookingLogic.ts';
import {
  buildCatalogCascadingFilters,
  getSpectatorCarteleraEvents,
  getSpectatorVenueHistoryEvents,
} from '../utils/eventHierarchy.ts';
import {
  buildDefaultEventDemoLinks,
  classifyDemoLinkPlatform,
  sanitizeEventDemoLinks,
} from '../utils/eventDemoLinks.ts';
import { CascadingDropdownBar } from './common/CascadingDropdownBar.tsx';
import { AirbnbSearchBar, type CatalogQuickCategory } from './common/AirbnbSearchBar.tsx';
import { MercadoPagoPaymentPanel } from './common/MercadoPagoPaymentPanel.tsx';
import { EventPhotoEditor } from './common/EventPhotoEditor.tsx';
import { InstagramPublishModal } from './modals/InstagramPublishModal.tsx';
import {
  canActorEditEventPhoto,
  DEFAULT_EVENT_PHOTO,
  resolveEventPhotoUrl,
} from '../utils/eventPhoto.ts';
import { AIRBNB_POLICY_DETAILS } from '../domain/cuentaYOrdenRules.ts';
import { DEFAULT_CANCELLATION_POLICY } from '../config/platformConfig.ts';
import {
  buildUnifiedReputationSummary,
  formatReputationCount,
  formatReputationScore,
} from '../utils/reputationDisplay.ts';
import {
  resolvePromoContributedDateLabel,
  resolvePromoContributorName,
} from '../utils/promoAttribution.ts';

interface CatalogViewProps {
  onSelectShow?: (show: LiveShowConfirmed) => void;
  onSelectEventProposal?: (event: EventProposal) => void;
  onViewVenue: (venueId: string) => void;
  onViewMusician: (musicianId: string) => void;
  onGoToReservations?: () => void;
  isGuest?: boolean;
  onOpenAuth?: () => void;
}

const NEIGHBORHOODS: string[] = [
  'Todos',
  'Palermo Hollywood',
  'Palermo Soho',
  'San Telmo',
  'Colegiales',
  'Recoleta',
  'Villa Crespo',
  'Almagro',
  'Chacarita',
];

const GENRES: string[] = [
  'Todos',
  'Jazz',
  'Rock',
  'Acústico',
  'Tango & Fusión',
  'Indie',
  'Bossa & MPB',
  'Blues & Soul',
  'Folklore',
];

const FAVORITES_STORAGE_KEY = 'degira_favorite_event_ids';

type CatalogSortOption = 'fecha' | 'fecha_estilo' | 'estilo_fecha' | 'recientes' | 'nombre';

const QUICK_SORT_OPTIONS: { id: CatalogSortOption; label: string }[] = [
  { id: 'fecha', label: 'Fecha' },
  { id: 'fecha_estilo', label: 'Fecha + Estilo' },
  { id: 'estilo_fecha', label: 'Estilo + Fecha' },
  { id: 'recientes', label: 'Recientes' },
  { id: 'nombre', label: 'A–Z' },
];

export const CatalogView: React.FC<CatalogViewProps> = ({
  onViewVenue,
  onViewMusician,
  onGoToReservations,
  isGuest = false,
  onOpenAuth,
}) => {
  const {
    eventProposals,
    venues,
    musicians,
    reviews360,
    role,
    currentVenue,
    currentMusician,
    updateEventPhoto,
    createPublicEventReservation,
    confirmMercadoPagoReservationPayment,
    getAuthIdToken,
    joinEventWaitlist,
    currentPublicUser,
  } = useApp();

  const [editingCatalogPhotoEventId, setEditingCatalogPhotoEventId] = useState<string | null>(null);
  const [editingCatalogPhotoUrl, setEditingCatalogPhotoUrl] = useState<string>('');
  const [editingCatalogPhotoError, setEditingCatalogPhotoError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CatalogQuickCategory>('todos');
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [selectedNeighborhood, setSelectedNeighborhood] = useState('Todos');
  const [selectedVenueId, setSelectedVenueId] = useState('todos');
  const [selectedGenre, setSelectedGenre] = useState('Todos');
  const [selectedDayPreset, setSelectedDayPreset] = useState<string>('todos');
  const [selectedExactDate, setSelectedExactDate] = useState<string>('');
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('todas');
  const [selectedBand, setSelectedBand] = useState<string>('todas');
  const [selectedFormat, setSelectedFormat] = useState<string>('todos');
  const [selectedContributor, setSelectedContributor] = useState<string>('todos');
  const [onlyFavoritesToggle, setOnlyFavoritesToggle] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<CatalogSortOption>('fecha');

  const [favoriteEventIds, setFavoriteEventIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteEventIds));
    } catch {
      // ignore storage errors
    }
  }, [favoriteEventIds]);

  const toggleFavorite = (eventId: string) => {
    setFavoriteEventIds((prev) =>
      prev.includes(eventId) ? prev.filter((id) => id !== eventId) : [...prev, eventId]
    );
  };

  // Detail sheet state (Airbnb-style show detail popup)
  const [detailEvent, setDetailEvent] = useState<EventProposal | null>(null);

  // Quick booking state modal
  const [reservingEvent, setReservingEvent] = useState<EventProposal | null>(null);
  const [selectedPartySize, setSelectedPartySize] = useState<number>(2);
  const [bookingSuccessInfo, setBookingSuccessInfo] = useState<{
    code: string;
    qrCode?: string;
    isFree: boolean;
    isMercadoPagoPaid?: boolean;
    mpPaymentId?: string;
    reservation?: PublicEventReservation;
  } | null>(null);

  // Modal para consultar reseñas del anfitrión, últimos 10 eventos y músicos
  const [inspectingVenueEvent, setInspectingVenueEvent] = useState<EventProposal | null>(null);
  const [reviewModalTab, setReviewModalTab] = useState<
    'venue_reviews' | 'last_10_events' | 'musician_reviews'
  >('venue_reviews');

  // Modal rápido "Ver mi música" para consultar temas/demos del músico del evento
  const [inspectingMusicTarget, setInspectingMusicTarget] = useState<{
    event: EventProposal;
    musician: MusicianProfile | null;
    musicianName: string;
  } | null>(null);
  const [sharedPromoId, setSharedPromoId] = useState<string | null>(null);
  const [instagramEvent, setInstagramEvent] = useState<EventProposal | null>(null);

  const handleSharePromoEvent = async (ev: EventProposal) => {
    const shareText = [
      `🎵 ${ev.title}`,
      ev.directLineupDescription ? `Toca: ${ev.directLineupDescription}` : '',
      `📍 ${ev.venueName} (${ev.venueNeighborhood}${ev.venueAddress ? ` · ${ev.venueAddress}` : ''})`,
      `📅 ${formatDateBA(ev.date)} · ${ev.startTime} hs`,
      ev.youtubeUrl ? `YouTube: ${ev.youtubeUrl}` : '',
      ev.spotifyUrl ? `Spotify: ${ev.spotifyUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: ev.title, text: shareText });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
    } catch {
      // ignore cancel/permission errors
    }
    setSharedPromoId(ev.id);
    window.setTimeout(() => {
      setSharedPromoId((prev) => (prev === ev.id ? null : prev));
    }, 2200);
  };

  // Cartelera del público general: invitados ven directo los eventos de solo difusión; logueados ven cartelera completa
  const allPublishedCartelera = getSpectatorCarteleraEvents(eventProposals);
  const carteleraEvents = isGuest
    ? allPublishedCartelera.filter((ev) => Boolean(ev.isPromoOnly))
    : allPublishedCartelera;
  const dynamicNeighborhoods = Array.from(
    new Set([
      ...NEIGHBORHOODS,
      ...carteleraEvents.map((e) => e.venueNeighborhood).filter(Boolean),
    ])
  );
  const dynamicGenres = Array.from(
    new Set([
      ...GENRES,
      ...carteleraEvents.flatMap((e) => e.targetGenres).filter(Boolean),
    ])
  );
  const catalogCascade = buildCatalogCascadingFilters({
    publishedEvents: carteleraEvents,
    neighborhoods: dynamicNeighborhoods,
    genres: dynamicGenres,
    selectedNeighborhood,
    selectedVenueId,
    selectedGenre,
  });

  const handleCategoryChange = (cat: CatalogQuickCategory) => {
    setActiveCategory(cat);
    if (cat === 'favoritos') {
      setOnlyFavoritesToggle(true);
    } else if (onlyFavoritesToggle && cat === 'todos') {
      setOnlyFavoritesToggle(false);
    }
    if (cat === 'Jazz' || cat === 'Rock' || cat === 'Acústico' || cat === 'Indie') {
      setSelectedGenre(cat);
    } else if (
      selectedGenre === 'Jazz' ||
      selectedGenre === 'Rock' ||
      selectedGenre === 'Acústico' ||
      selectedGenre === 'Indie'
    ) {
      setSelectedGenre('Todos');
    }
  };

  const resetAllFilters = () => {
    setSelectedNeighborhood('Todos');
    setSelectedVenueId('todos');
    setSelectedGenre('Todos');
    setSelectedDayPreset('todos');
    setSelectedExactDate('');
    setSelectedTimeSlot('todas');
    setSelectedBand('todas');
    setSelectedFormat('todos');
    setSelectedContributor('todos');
    setOnlyFavoritesToggle(false);
    setSortBy('fecha');
    setActiveCategory('todos');
    setSearchQuery('');
  };

  const extractEventBands = (ev: EventProposal): string[] => {
    const raw: string[] = [];
    if (ev.directLineupDescription?.trim()) {
      ev.directLineupDescription
        .split(/[,·]|\sy\s/gi)
        .map((part) => part.replace(/^(bandas invitadas|artista invitado|invitados):?\s*/i, '').trim())
        .filter((p) => p.length >= 2 && p.length <= 60 && !/^más$/i.test(p))
        .forEach((p) => raw.push(p));
    }
    ev.slots.forEach((s) => {
      if (s.assignedMusicianName?.trim()) raw.push(s.assignedMusicianName.trim());
    });
    return Array.from(new Set(raw));
  };

  const bandOptions = Array.from(
    new Set(carteleraEvents.flatMap((ev) => extractEventBands(ev)))
  ).sort((a, b) => a.localeCompare(b, 'es'));

  const contributorOptions = Array.from(
    new Set(
      carteleraEvents
        .filter((ev) => ev.isPromoOnly)
        .map((ev) => resolvePromoContributorName(ev))
    )
  ).sort((a, b) => a.localeCompare(b, 'es'));

  const matchesDayPreset = (dateStr: string): boolean => {
    if (selectedExactDate) return dateStr === selectedExactDate;
    if (selectedDayPreset === 'todos') return true;
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowIso = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;
    if (selectedDayPreset === 'hoy') return dateStr === todayIso;
    if (selectedDayPreset === 'manana') return dateStr === tomorrowIso;
    const parsed = new Date(`${dateStr}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return false;
    const diffDays = (parsed.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).getTime()) / 86400000;
    if (selectedDayPreset === 'semana') return diffDays >= 0 && diffDays <= 7;
    if (selectedDayPreset === 'mes') return diffDays >= 0 && diffDays <= 30;
    if (selectedDayPreset === 'finde') {
      const dow = parsed.getDay();
      return diffDays >= 0 && (dow === 5 || dow === 6 || dow === 0);
    }
    return true;
  };

  const matchesTimeSlot = (startTime: string): boolean => {
    if (selectedTimeSlot === 'todas') return true;
    const hour = Number(String(startTime || '').split(':')[0]);
    if (!Number.isFinite(hour)) return false;
    if (selectedTimeSlot === 'tarde') return hour >= 12 && hour < 19;
    if (selectedTimeSlot === 'noche') return hour >= 19 && hour < 22;
    if (selectedTimeSlot === 'trasnoche') return hour >= 22 || hour < 6;
    return true;
  };

  const filteredPublicEvents = catalogCascade.filteredEvents.filter((ev) => {
    const ticketPrice = ev.ticketPriceARS ?? 8000;
    if ((activeCategory === 'favoritos' || onlyFavoritesToggle) && !favoriteEventIds.includes(ev.id)) {
      return false;
    }
    if (activeCategory === 'difusion' && !ev.isPromoOnly) return false;
    if (activeCategory === 'gratis' && (ev.isPromoOnly || ticketPrice !== 0)) return false;
    if (activeCategory === 'pagos' && (ev.isPromoOnly || ticketPrice === 0)) return false;

    if (selectedFormat === 'difusion' && !ev.isPromoOnly) return false;
    if (selectedFormat === 'gratis' && (ev.isPromoOnly || ticketPrice !== 0)) return false;
    if (selectedFormat === 'pagos' && (ev.isPromoOnly || ticketPrice === 0)) return false;
    if (selectedFormat === 'con_musica' && !(ev.youtubeUrl || ev.spotifyUrl || (ev.demoLinks && ev.demoLinks.length > 0))) {
      return false;
    }

    if (!matchesDayPreset(ev.date)) return false;
    if (!matchesTimeSlot(ev.startTime)) return false;

    if (selectedBand !== 'todas') {
      const evBands = extractEventBands(ev);
      if (!evBands.some((b) => b.toLowerCase() === selectedBand.toLowerCase())) {
        const fallbackText = `${ev.title} ${ev.directLineupDescription || ''}`.toLowerCase();
        if (!fallbackText.includes(selectedBand.toLowerCase())) return false;
      }
    }

    if (selectedContributor !== 'todos') {
      if (!ev.isPromoOnly) return false;
      if (resolvePromoContributorName(ev) !== selectedContributor) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const contributorText = ev.isPromoOnly ? resolvePromoContributorName(ev).toLowerCase() : '';
      const match =
        ev.title.toLowerCase().includes(q) ||
        ev.venueName.toLowerCase().includes(q) ||
        ev.venueNeighborhood.toLowerCase().includes(q) ||
        (ev.directEventType || '').toLowerCase().includes(q) ||
        (ev.directLineupDescription || '').toLowerCase().includes(q) ||
        contributorText.includes(q) ||
        ev.targetGenres.some((g) => g.toLowerCase().includes(q)) ||
        ev.slots.some((s) => s.assignedMusicianName?.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });

  const getPrimaryGenreKey = (ev: EventProposal): string =>
    (ev.targetGenres?.[0] || '').trim().toLowerCase() || 'zzz';

  const publicEvents = [...filteredPublicEvents].sort((a, b) => {
    if (sortBy === 'nombre') return a.title.localeCompare(b.title, 'es');
    if (sortBy === 'recientes') {
      const ta = new Date(a.promoContributedAt || a.createdAt || 0).getTime();
      const tb = new Date(b.promoContributedAt || b.createdAt || 0).getTime();
      return tb - ta;
    }
    if (sortBy === 'estilo_fecha') {
      const genreCmp = getPrimaryGenreKey(a).localeCompare(getPrimaryGenreKey(b), 'es');
      if (genreCmp !== 0) return genreCmp;
      const keyA = `${a.date || ''}T${a.startTime || '00:00'}`;
      const keyB = `${b.date || ''}T${b.startTime || '00:00'}`;
      return keyA.localeCompare(keyB);
    }
    if (sortBy === 'fecha_estilo') {
      const dateCmp = (a.date || '').localeCompare(b.date || '');
      if (dateCmp !== 0) return dateCmp;
      const genreCmp = getPrimaryGenreKey(a).localeCompare(getPrimaryGenreKey(b), 'es');
      if (genreCmp !== 0) return genreCmp;
      return (a.startTime || '00:00').localeCompare(b.startTime || '00:00');
    }
    const keyA = `${a.date || ''}T${a.startTime || '00:00'}`;
    const keyB = `${b.date || ''}T${b.startTime || '00:00'}`;
    const timeCmp = keyA.localeCompare(keyB);
    if (timeCmp !== 0) return timeCmp;
    return getPrimaryGenreKey(a).localeCompare(getPrimaryGenreKey(b), 'es');
  });

  const handleStartReservation = (event: EventProposal) => {
    setReservingEvent(event);
    setSelectedPartySize(Math.min(2, Math.max(1, event.remainingCapacity)));
    setBookingSuccessInfo(null);
  };

  const handleConfirmReservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reservingEvent) return;

    const res = createPublicEventReservation(reservingEvent.id, selectedPartySize);
    setBookingSuccessInfo({
      code: res.eventCode,
      qrCode: res.qrTicketCode,
      isFree: (reservingEvent.ticketPriceARS ?? 8000) === 0 || res.status === 'confirmada',
      reservation: res,
    });
  };

  const activeFiltersCount = [
    selectedNeighborhood !== 'Todos',
    catalogCascade.effectiveVenueId !== 'todos',
    catalogCascade.effectiveGenre !== 'Todos',
    selectedDayPreset !== 'todos',
    Boolean(selectedExactDate),
    selectedTimeSlot !== 'todas',
    selectedBand !== 'todas',
    selectedFormat !== 'todos',
    selectedContributor !== 'todos',
    onlyFavoritesToggle,
  ].filter(Boolean).length;

  const renderAirbnbEventCard = (event: EventProposal, isCarouselItem: boolean) => {
    const isPromoOnly = Boolean(event.isPromoOnly);
    const isAgotada = !isPromoOnly && (event.status === 'agotada' || event.remainingCapacity <= 0);
    const slotLineup = getConfirmedSlotLineup(event.slots);
    const ticketPrice = event.ticketPriceARS ?? 8000;
    const isFreeEvent = ticketPrice === 0;
    const eventDemoLinks = sanitizeEventDemoLinks(event.demoLinks);
    const isFav = favoriteEventIds.includes(event.id);
    const venueObj = venues.find((v) => v.id === event.venueId);
    const venueRep = buildUnifiedReputationSummary({
      targetType: 'venue',
      targetId: venueObj?.id || event.venueId,
      legacyReviews: venueObj?.reviews,
      reviews360,
    });
    const venueRating = formatReputationScore(venueRep.average, venueRep.count, 2);

    return (
      <article
        key={event.id}
        data-testid={`catalog-event-card-${event.id}`}
        className={`group flex flex-col bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-3 transition-all shadow-lg ${
          isCarouselItem
            ? 'shrink-0 w-[80vw] max-w-[320px] snap-start md:w-auto md:max-w-none'
            : 'w-full'
        }`}
      >
        {/* Photo-first Header with overlaid details, dates, music style & direct links */}
        <div
          onClick={() => setDetailEvent(event)}
          className="relative aspect-[5/4] w-full rounded-xl overflow-hidden bg-slate-950 cursor-pointer"
        >
          <img
            src={resolveEventPhotoUrl(event.venuePhoto, DEFAULT_EVENT_PHOTO)}
            alt={event.title}
            data-testid={`catalog-event-photo-${event.id}`}
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.src.endsWith(DEFAULT_EVENT_PHOTO)) {
                img.src = DEFAULT_EVENT_PHOTO;
              }
            }}
            className={`w-full h-full object-cover ${isPromoOnly ? 'object-[50%_18%]' : 'object-center'} group-hover:scale-105 transition-transform duration-500`}
          />

          {/* Top & bottom contrast scrims for crisp readability over any photo */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-slate-950/75 via-slate-950/30 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-transparent" />

          {/* Top-left status badge + music style pill + compact attribution */}
          <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1 max-w-[78%]">
            <div className="flex flex-wrap items-center gap-1">
              {isPromoOnly ? (
                <span
                  data-testid={`catalog-promo-badge-${event.id}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500 text-slate-950 shadow-sm"
                >
                  <Megaphone className="w-2.5 h-2.5" />
                  <span>Solo difusión</span>
                </span>
              ) : isAgotada ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white shadow-sm">
                  Agotada
                </span>
              ) : isFreeEvent ? (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500 text-slate-950 shadow-sm">
                  Gratis · En vivo
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950/90 text-amber-300 border border-amber-500/40 shadow-sm">
                  Show confirmado
                </span>
              )}
              {event.targetGenres?.[0] && (
                <span
                  data-testid={`catalog-genre-pill-${event.id}`}
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-950/85 text-amber-200 border border-amber-400/40 shadow-sm truncate max-w-[140px]"
                >
                  {event.targetGenres[0]}
                </span>
              )}
            </div>
            {isPromoOnly && (
              <span
                data-testid={`catalog-promo-attribution-${event.id}`}
                className="px-1.5 py-0.5 rounded-md bg-slate-950/80 border border-cyan-500/30 text-[9.5px] font-medium text-cyan-100/95 shadow-sm truncate max-w-full"
              >
                Por {resolvePromoContributorName(event)}
                {resolvePromoContributedDateLabel(event)
                  ? ` · ${resolvePromoContributedDateLabel(event)}`
                  : ''}
              </span>
            )}
          </div>

          {/* Top-right Favorite Heart */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(event.id);
            }}
            aria-label={isFav ? `Quitar ${event.title} de favoritos` : `Guardar ${event.title} en favoritos`}
            data-testid={`catalog-fav-btn-${event.id}`}
            className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/85 hover:bg-slate-900 border border-slate-700/80 flex items-center justify-center shadow-sm transition-transform active:scale-90"
          >
            <Heart
              className={`w-4 h-4 ${
                isFav ? 'text-rose-500 fill-rose-500' : 'text-slate-200'
              }`}
            />
          </button>

          {/* Bottom overlay: date/time, venue/address, concise detail, and direct clickable links */}
          <div
            data-testid={`catalog-photo-overlay-${event.id}`}
            className="absolute inset-x-0 bottom-0 p-2.5 flex flex-col gap-1"
          >
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-amber-300 drop-shadow-sm">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/85 border border-amber-400/35 text-amber-200">
                <Calendar className="w-3 h-3 shrink-0" />
                <span>
                  {formatDateBA(event.date)} · {event.startTime}
                  {event.endTime ? `–${event.endTime}` : ''} hs
                </span>
              </span>
            </div>

            <div className="space-y-0.5 px-0.5">
              <p className="text-[11px] font-semibold text-white/95 line-clamp-1 flex items-center gap-1 drop-shadow-sm">
                <MapPin className="w-3 h-3 text-cyan-300 shrink-0" />
                <span className="truncate">
                  {event.venueName}
                  {event.venueAddress
                    ? ` · ${event.venueAddress}`
                    : event.venueNeighborhood
                    ? ` · ${event.venueNeighborhood}`
                    : ''}
                </span>
              </p>
              {(event.promoNote || event.directLineupDescription) && (
                <p className="text-[10.5px] text-slate-200/90 line-clamp-1 drop-shadow-sm">
                  {event.promoNote || event.directLineupDescription}
                </p>
              )}
            </div>

            {/* Direct links over image */}
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {event.youtubeUrl && (
                <a
                  href={event.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/90 hover:bg-rose-900 border border-rose-400/50 text-rose-100 text-[10px] font-bold transition-colors"
                >
                  <Play className="w-2.5 h-2.5 fill-rose-300 text-rose-300 shrink-0" />
                  <span>YouTube</span>
                </a>
              )}
              {event.spotifyUrl && (
                <a
                  href={event.spotifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-400/50 text-emerald-100 text-[10px] font-bold transition-colors"
                >
                  <Disc3 className="w-2.5 h-2.5 text-emerald-300 shrink-0" />
                  <span>Spotify</span>
                </a>
              )}
              {!event.youtubeUrl &&
                !event.spotifyUrl &&
                eventDemoLinks.slice(0, 2).map((url, idx) => {
                  const { label } = classifyDemoLinkPlatform(url);
                  return (
                    <a
                      key={`${url}-ov-${idx}`}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/90 hover:bg-slate-800 border border-slate-600/80 text-slate-100 text-[10px] font-bold transition-colors"
                    >
                      <Link2 className="w-2.5 h-2.5 text-cyan-300 shrink-0" />
                      <span>{label}</span>
                    </a>
                  );
                })}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  `${event.venueName}, ${event.venueAddress || ''}, ${event.venueNeighborhood}${
                    event.venueNeighborhood === 'Córdoba' ||
                    event.venueNeighborhood === 'Rosario' ||
                    event.venueNeighborhood === 'Gran Buenos Aires' ||
                    event.venueNeighborhood === 'La Plata'
                      ? ', Argentina'
                      : ', Buenos Aires'
                  }`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/90 hover:bg-slate-800 border border-slate-600/80 text-slate-100 text-[10px] font-bold transition-colors"
              >
                <MapPin className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                <span>Maps</span>
              </a>
            </div>
          </div>
        </div>

        {/* Clean 3-Line Card Copy */}
        <div className="pt-3 space-y-1 flex-1 flex flex-col">
          {/* Line 1: Event Title + Venue Rating */}
          <div className="flex items-start justify-between gap-2">
            <h3
              onClick={() => setDetailEvent(event)}
              className="text-[15px] font-bold text-white leading-snug line-clamp-1 cursor-pointer hover:text-amber-400 transition-colors"
            >
              {event.title}
            </h3>
            <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-slate-200 shrink-0 tabular-nums">
              <Star
                className={`w-3.5 h-3.5 ${
                  venueRep.count > 0 ? 'text-amber-400 fill-amber-400' : 'text-slate-500'
                }`}
              />
              <span className={venueRep.count > 0 ? 'text-slate-200' : 'text-slate-400'}>
                {venueRating}
              </span>
            </span>
          </div>

          {/* Line 2: Venue · Neighborhood · Genre */}
          <p className="text-[13px] text-slate-400 truncate">
            {event.venueName} · {event.venueNeighborhood}
            {event.targetGenres.length > 0 ? ` · ${event.targetGenres.slice(0, 2).join(', ')}` : ''}
          </p>

          {/* Line 3: Price + Remaining Seats (hidden for promo-only events) */}
          {isPromoOnly ? (
            <div className="text-xs text-cyan-300 font-semibold pt-0.5 space-y-0.5">
              <div>Publicación informativa{event.directEventType ? ` · ${event.directEventType}` : ''}</div>
              {event.promoNote && (
                <p className="text-[11px] text-slate-400 font-normal line-clamp-1">{event.promoNote}</p>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] pt-0.5">
              <span
                data-testid={`catalog-price-${event.id}`}
                className={`font-bold tabular-nums ${isFreeEvent ? 'text-emerald-400' : 'text-amber-400'}`}
              >
                {isFreeEvent ? 'Entrada Gratis ($ 0)' : `Entrada ${formatARS(ticketPrice)}`}
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-xs text-slate-400 tabular-nums">
                {isAgotada
                  ? 'Sin lugares'
                  : `Quedan ${event.remainingCapacity} de ${event.totalCapacity}`}
              </span>
              {!isFreeEvent && (
                <span
                  data-testid={`catalog-cancellation-badge-${event.id}`}
                  className="text-[11px] text-slate-400"
                >
                  · {AIRBNB_POLICY_DETAILS[event.cancellationPolicy || DEFAULT_CANCELLATION_POLICY].shortLabel}
                </span>
              )}
            </div>
          )}

          {/* Direct event label & photo edit action if allowed */}
          {((event.isDirectEvent && !isPromoOnly) ||
            canActorEditEventPhoto({
              event,
              role,
              venueId: currentVenue?.id,
              musicianId: currentMusician?.id,
            })) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {event.isDirectEvent && !isPromoOnly && (
                <span
                  data-testid={`catalog-direct-badge-${event.id}`}
                  className="text-[11px] font-semibold text-cyan-300 bg-cyan-950/50 border border-cyan-500/30 px-2 py-0.5 rounded-md"
                >
                  Evento Directo • Ticketera
                </span>
              )}
              {canActorEditEventPhoto({
                event,
                role,
                venueId: currentVenue?.id,
                musicianId: currentMusician?.id,
              }) &&
                editingCatalogPhotoEventId !== event.id && (
                  <button
                    type="button"
                    data-testid={`catalog-edit-event-photo-btn-${event.id}`}
                    onClick={() => {
                      setEditingCatalogPhotoEventId(event.id);
                      setEditingCatalogPhotoUrl(
                        resolveEventPhotoUrl(event.venuePhoto, DEFAULT_EVENT_PHOTO)
                      );
                      setEditingCatalogPhotoError(null);
                    }}
                    className="text-[11px] font-semibold text-slate-300 underline inline-flex items-center gap-1 hover:text-amber-400"
                  >
                    <Camera className="w-3 h-3 shrink-0" />
                    <span>Cambiar foto</span>
                  </button>
                )}
            </div>
          )}

          {editingCatalogPhotoEventId === event.id && (
            <div
              data-testid={`catalog-edit-event-photo-panel-${event.id}`}
              className="mt-2 space-y-2 p-3 rounded-xl bg-slate-950/80 border border-slate-800"
            >
              <EventPhotoEditor
                photoUrl={editingCatalogPhotoUrl}
                onChange={(nextUrl) => {
                  setEditingCatalogPhotoUrl(nextUrl);
                  if (editingCatalogPhotoError) setEditingCatalogPhotoError(null);
                }}
                defaultPhotoUrl={DEFAULT_EVENT_PHOTO}
                label="Cambiar foto del evento"
                helperText="Subí una foto o pegá una URL https:// para actualizar esta portada."
                testIdPrefix={`catalog-edit-photo-${event.id}`}
                accent="amber"
                errorMessage={editingCatalogPhotoError}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid={`catalog-save-event-photo-btn-${event.id}`}
                  onClick={() => {
                    const res = updateEventPhoto(event.id, editingCatalogPhotoUrl);
                    if (!res.ok) {
                      setEditingCatalogPhotoError(res.message || 'No se pudo actualizar la foto.');
                      return;
                    }
                    setEditingCatalogPhotoEventId(null);
                    setEditingCatalogPhotoError(null);
                  }}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors"
                >
                  Guardar foto
                </button>
                <button
                  type="button"
                  data-testid={`catalog-cancel-event-photo-btn-${event.id}`}
                  onClick={() => {
                    setEditingCatalogPhotoEventId(null);
                    setEditingCatalogPhotoError(null);
                  }}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs transition-colors"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Clean Hairline Musician Lineup & Demo Links */}
          {(slotLineup.length > 0 ||
            event.directLineupDescription ||
            event.directPaymentSummary ||
            eventDemoLinks.length > 0) && (
            <div
              data-testid="catalog-event-lineup"
              className="pt-2 mt-1 border-t border-slate-800 space-y-1.5 text-xs"
            >
              {slotLineup.map((item) => {
                const matchedMusician =
                  musicians.find(
                    (m) =>
                      (item.musicianId && m.id === item.musicianId) ||
                      m.stageName.trim().toLowerCase() === item.musicianName.trim().toLowerCase()
                  ) || null;
                const resolvedMusicianId = matchedMusician?.id || item.musicianId;

                return (
                  <div
                    key={item.slotId}
                    className="flex flex-wrap items-center justify-between gap-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-slate-400">Toca:</span>
                      {resolvedMusicianId ? (
                        <button
                          type="button"
                          data-testid={`catalog-musician-profile-btn-${event.id}-${item.slotId}`}
                          aria-label={`Ver perfil público de ${item.musicianName}`}
                          onClick={() => onViewMusician(resolvedMusicianId)}
                          className="font-semibold text-slate-100 hover:text-amber-400 underline underline-offset-2 text-left transition-colors"
                        >
                          {item.musicianName}
                        </button>
                      ) : (
                        <span className="font-semibold text-slate-100">{item.musicianName}</span>
                      )}
                      <button
                        type="button"
                        data-testid={`catalog-ver-musica-btn-${event.id}-${item.slotId}`}
                        aria-label={`Ver mi música de ${item.musicianName}`}
                        onClick={() =>
                          setInspectingMusicTarget({
                            event,
                            musician: matchedMusician,
                            musicianName: item.musicianName,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Headphones className="w-3 h-3 shrink-0" />
                        <span>Ver mi música</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {slotLineup.length === 0 &&
                event.directLineupDescription &&
                (() => {
                  const directMusician =
                    event.directCreatorRole === 'musico' && event.directCreatorId
                      ? musicians.find((m) => m.id === event.directCreatorId) || null
                      : null;
                  const directMusicianId =
                    directMusician?.id ||
                    (event.directCreatorRole === 'musico' ? event.directCreatorId : undefined);
                  const hasMusicToShow = !isPromoOnly && Boolean(directMusician || eventDemoLinks.length > 0);

                  return (
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-slate-400">Toca:</span>
                      {directMusicianId ? (
                        <button
                          type="button"
                          data-testid={`catalog-musician-profile-btn-${event.id}-direct`}
                          aria-label={`Ver perfil público de ${event.directLineupDescription}`}
                          onClick={() => onViewMusician(directMusicianId)}
                          className="font-semibold text-slate-100 hover:text-amber-400 underline underline-offset-2 text-left transition-colors"
                        >
                          {event.directLineupDescription}
                        </button>
                      ) : (
                        <span className="font-semibold text-slate-100">
                          {event.directLineupDescription}
                        </span>
                      )}
                      {hasMusicToShow && (
                        <button
                          type="button"
                          data-testid={`catalog-ver-musica-btn-${event.id}-direct`}
                          aria-label={`Ver mi música de ${event.directLineupDescription}`}
                          onClick={() =>
                            setInspectingMusicTarget({
                              event,
                              musician: directMusician,
                              musicianName:
                                directMusician?.stageName ||
                                event.directLineupDescription ||
                                event.title,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Headphones className="w-3 h-3 shrink-0" />
                          <span>Ver mi música</span>
                        </button>
                      )}
                    </div>
                  );
                })()}

              {!isPromoOnly && eventDemoLinks.length > 0 && (
                <div
                  data-testid={`catalog-demo-links-${event.id}`}
                  className="flex flex-wrap items-center gap-1.5 pt-0.5"
                >
                  {eventDemoLinks.map((url, idx) => {
                    const { label } = classifyDemoLinkPlatform(url);
                    return (
                      <a
                        key={`${url}-${idx}`}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid={`catalog-demo-link-${event.id}-${idx}`}
                        title={url}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-semibold transition-colors"
                      >
                        <Link2 className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{label}</span>
                        <ExternalLink className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Action Buttons Footer */}
          {isPromoOnly ? (
            <div className="pt-2.5 mt-auto space-y-2">
              {(event.youtubeUrl || event.spotifyUrl) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {event.youtubeUrl && (
                    <a
                      href={event.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-rose-950/55 hover:bg-rose-900/60 border border-rose-500/40 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-rose-400 text-rose-400 shrink-0" />
                      <span>YouTube</span>
                    </a>
                  )}
                  {event.spotifyUrl && (
                    <a
                      href={event.spotifyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[36px] px-2.5 rounded-xl bg-emerald-950/55 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Disc3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Spotify</span>
                    </a>
                  )}
                </div>
              )}
              <div className="flex items-center gap-2">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${event.venueName}, ${event.venueAddress || ''}, ${event.venueNeighborhood}${
                      event.venueNeighborhood === 'Córdoba' ||
                      event.venueNeighborhood === 'Rosario' ||
                      event.venueNeighborhood === 'Gran Buenos Aires' ||
                      event.venueNeighborhood === 'La Plata'
                        ? ', Argentina'
                        : ', Buenos Aires'
                    }`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[40px] px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Maps</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleSharePromoEvent(event)}
                  className="flex-1 min-h-[40px] px-3 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/40 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{sharedPromoId === event.id ? '¡Copiado!' : 'Compartir'}</span>
                </button>
                <button
                  type="button"
                  data-testid={`catalog-instagram-btn-${event.id}`}
                  onClick={() => setInstagramEvent(event)}
                  title="Preparar o publicar en Instagram @degiraoficial"
                  className="min-h-[40px] px-3 bg-pink-500/15 hover:bg-pink-500/25 text-pink-200 border border-pink-500/40 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Instagram className="w-3.5 h-3.5 shrink-0" />
                  <span>IG</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="pt-2.5 mt-auto flex items-center gap-2">
              {isAgotada ? (
                event.waitlist?.includes(currentPublicUser?.email || 'publico1@degira.com.ar') ? (
                  <div className="flex-1 min-h-[44px] px-3 bg-emerald-950/40 text-emerald-300 border border-emerald-500/30 font-semibold rounded-xl text-xs text-center flex items-center justify-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>En Lista de Espera</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      joinEventWaitlist(event.id, currentPublicUser?.email || 'publico1@degira.com.ar')
                    }
                    className="flex-1 min-h-[44px] px-3 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-semibold rounded-xl text-xs transition flex items-center justify-center gap-1.5"
                  >
                    <Ticket className="w-3.5 h-3.5" />
                    <span>Lista de Espera</span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => handleStartReservation(event)}
                  className="flex-1 min-h-[44px] px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Ticket className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {isFreeEvent ? 'Reservar Lugar Gratis' : 'Reservar Lugar'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setInspectingVenueEvent(event);
                  setReviewModalTab('venue_reviews');
                }}
                className="min-h-[44px] px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
                title="Consultar reseñas del anfitrión, últimos 10 eventos y músicos que participaron"
              >
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                <span>Reseñas & Info</span>
              </button>
            </div>
          )}
        </div>
      </article>
    );
  };

  // Non-overlapping grouped sections so every event appears at most once in the DOM
  const promoEvents = publicEvents.filter((ev) => Boolean(ev.isPromoOnly));
  const paidEvents = publicEvents.filter((ev) => !ev.isPromoOnly && (ev.ticketPriceARS ?? 8000) > 0);
  const freeEvents = publicEvents.filter((ev) => !ev.isPromoOnly && (ev.ticketPriceARS ?? 8000) === 0);
  const showSplitSections =
    activeCategory === 'todos' &&
    [promoEvents.length > 0, paidEvents.length > 0, freeEvents.length > 0].filter(Boolean).length >= 2;

  return (
    <div className="space-y-5 pb-16">
      {isGuest && (
        <div
          data-testid="guest-cartelera-banner"
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/35 text-xs"
        >
          <Megaphone className="w-4 h-4 text-cyan-300 shrink-0" />
          <p className="text-cyan-100 leading-snug">
            <strong className="font-bold text-white">Cartelera de difusión</strong> · Podés explorar fechas y guardar favoritos sin cuenta.
          </p>
        </div>
      )}

      {/* Airbnb-style Floating Search & Horizontal Category Rail */}
      <AirbnbSearchBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        activeCategory={activeCategory}
        onSelectCategory={handleCategoryChange}
        favoritesCount={favoriteEventIds.length}
        showFilters={showFiltersPanel}
        onToggleFilters={() => setShowFiltersPanel((prev) => !prev)}
        activeFiltersCount={activeFiltersCount}
      />

      {/* Visible Quick Sort & Music Style Bar */}
      <div
        data-testid="catalog-quick-sort-bar"
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-900/85 border border-slate-800"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 shrink-0 pr-1">
            <ArrowUpDown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Ordenar:</span>
          </span>
          {QUICK_SORT_OPTIONS.map((opt) => {
            const active = sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`catalog-quick-sort-${opt.id}`}
                onClick={() => setSortBy(opt.id)}
                className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors border ${
                  active
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950 text-slate-200 border-slate-700 hover:border-amber-400/50 hover:text-amber-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <label
            htmlFor="catalog-quick-genre-select"
            className="text-[11px] font-semibold text-slate-400 inline-flex items-center gap-1"
          >
            <Music className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="hidden sm:inline">Estilo:</span>
          </label>
          <select
            id="catalog-quick-genre-select"
            data-testid="catalog-quick-genre-select"
            value={catalogCascade.effectiveGenre}
            onChange={(e) => setSelectedGenre(e.target.value)}
            className="min-h-[30px] px-2.5 rounded-full bg-slate-950 border border-slate-700 text-[11px] font-semibold text-slate-100 focus:outline-none focus:border-cyan-400"
          >
            {catalogCascade.genreOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Cascading Dropdown Filters + Extra Smart Filters (always mounted in DOM for instant selection) */}
      <div className={showFiltersPanel ? 'space-y-3' : 'hidden'}>
        <CascadingDropdownBar
          title="Filtros"
          hasActiveFilters={activeFiltersCount > 0 || searchQuery.trim().length > 0}
          onReset={resetAllFilters}
          fields={[
            {
              id: 'catalog-neighborhood-select',
              testId: 'catalog-neighborhood-select',
              label: 'Barrio / Ciudad',
              value: selectedNeighborhood,
              onChange: (val) => {
                setSelectedNeighborhood(val);
                setSelectedVenueId('todos');
                setSelectedGenre('Todos');
              },
              options: catalogCascade.neighborhoodOptions,
            },
            {
              id: 'catalog-venue-select',
              testId: 'catalog-venue-select',
              label: 'Anfitrión / Lugar',
              value: catalogCascade.effectiveVenueId,
              onChange: (val) => {
                setSelectedVenueId(val);
                setSelectedGenre('Todos');
              },
              options: catalogCascade.venueOptions,
            },
            {
              id: 'catalog-genre-select',
              testId: 'catalog-genre-select',
              label: 'Estilo de música',
              value: catalogCascade.effectiveGenre,
              onChange: (val) => setSelectedGenre(val),
              options: catalogCascade.genreOptions,
            },
          ]}
        />

        <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="catalog-day-select"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1"
              >
                Día
              </label>
              <select
                id="catalog-day-select"
                data-testid="catalog-day-select"
                value={selectedDayPreset}
                onChange={(e) => {
                  setSelectedDayPreset(e.target.value);
                  setSelectedExactDate('');
                }}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="todos">Cualquier día</option>
                <option value="hoy">Hoy</option>
                <option value="manana">Mañana</option>
                <option value="finde">Fines de semana</option>
                <option value="semana">Próximos 7 días</option>
                <option value="mes">Próximos 30 días</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="catalog-exact-date"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1"
              >
                Fecha exacta
              </label>
              <input
                id="catalog-exact-date"
                type="date"
                value={selectedExactDate}
                onChange={(e) => {
                  setSelectedExactDate(e.target.value);
                  if (e.target.value) setSelectedDayPreset('todos');
                }}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label
                htmlFor="catalog-time-select"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1"
              >
                Franja horaria
              </label>
              <select
                id="catalog-time-select"
                data-testid="catalog-time-select"
                value={selectedTimeSlot}
                onChange={(e) => setSelectedTimeSlot(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="todas">Todas las franjas</option>
                <option value="tarde">Tarde (12 a 19 hs)</option>
                <option value="noche">Noche (19 a 22 hs)</option>
                <option value="trasnoche">Trasnoche (22 hs+)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="catalog-band-select"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1"
              >
                Banda / Artista
              </label>
              <select
                id="catalog-band-select"
                data-testid="catalog-band-select"
                value={selectedBand}
                onChange={(e) => setSelectedBand(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="todas">Todas las bandas</option>
                {bandOptions.map((band) => (
                  <option key={band} value={band}>
                    {band}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="catalog-format-select"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1"
              >
                Formato
              </label>
              <select
                id="catalog-format-select"
                value={selectedFormat}
                onChange={(e) => setSelectedFormat(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="todos">Todos los formatos</option>
                <option value="difusion">Solo difusión</option>
                <option value="gratis">Gratis / Gorra</option>
                <option value="pagos">Con entrada</option>
                <option value="con_musica">Con link YouTube / Spotify</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="catalog-contributor-select"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1"
              >
                Aportado por
              </label>
              <select
                id="catalog-contributor-select"
                value={selectedContributor}
                onChange={(e) => setSelectedContributor(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="todos">Cualquier usuario</option>
                {contributorOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="catalog-sort-select"
                className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1"
              >
                Ordenar por
              </label>
              <select
                id="catalog-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as CatalogSortOption)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
              >
                <option value="fecha">Fecha más próxima</option>
                <option value="fecha_estilo">Fecha y estilo de música</option>
                <option value="estilo_fecha">Estilo de música y fecha</option>
                <option value="recientes">Recién aportados</option>
                <option value="nombre">Nombre (A–Z)</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                data-testid="catalog-only-favorites-toggle"
                onClick={() => {
                  const next = !onlyFavoritesToggle;
                  setOnlyFavoritesToggle(next);
                  if (next) {
                    setActiveCategory('favoritos');
                  } else if (activeCategory === 'favoritos') {
                    setActiveCategory('todos');
                  }
                }}
                className={`w-full min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  onlyFavoritesToggle || activeCategory === 'favoritos'
                    ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                    : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-rose-400/40'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    onlyFavoritesToggle || activeCategory === 'favoritos'
                      ? 'fill-rose-400 text-rose-400'
                      : 'text-rose-400'
                  }`}
                />
                <span>Solo favoritos ({favoriteEventIds.length})</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Events Catalog Sections */}
      {publicEvents.length === 0 ? (
        <div className="text-center py-12 bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-2">
          {carteleraEvents.length === 0 ? (
            <>
              <p className="text-slate-100 text-sm font-semibold">
                Sin shows en cartelera todavía.
              </p>
              <p className="text-xs text-slate-400">
                Aparecen acá cuando se confirme una fecha.
              </p>
            </>
          ) : (
            <>
              <p className="text-slate-100 text-sm font-semibold">
                {activeCategory === 'favoritos'
                  ? 'Sin shows en Favoritos.'
                  : 'Sin shows con esos filtros.'}
              </p>
              <p className="text-xs text-slate-400">
                Probá limpiar los filtros para ver toda la cartelera.
              </p>
              {!showFiltersPanel && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="mt-2 inline-flex items-center px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
                >
                  Restablecer filtros
                </button>
              )}
            </>
          )}
        </div>
      ) : showSplitSections ? (
        <div className="space-y-8">
          {/* Section 1: Shows con entrada */}
          {paidEvents.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-white font-display">
                  Shows en vivo en Buenos Aires ({paidEvents.length})
                </h2>
                <button
                  type="button"
                  onClick={() => handleCategoryChange('pagos')}
                  aria-label="Ver todos los shows con entrada"
                  className="w-8 h-8 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200 shrink-0 transition-colors"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-6 md:overflow-visible no-scrollbar">
                {paidEvents.map((ev) => renderAirbnbEventCard(ev, paidEvents.length > 1))}
              </div>
            </section>
          )}

          {/* Section 2: Gratis y a la gorra */}
          {freeEvents.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-white font-display">
                  Entrada gratis y a la gorra ({freeEvents.length})
                </h2>
                <button
                  type="button"
                  onClick={() => handleCategoryChange('gratis')}
                  aria-label="Ver todos los shows gratis"
                  className="w-8 h-8 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200 shrink-0 transition-colors"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-6 md:overflow-visible no-scrollbar">
                {freeEvents.map((ev) => renderAirbnbEventCard(ev, freeEvents.length > 1))}
              </div>
            </section>
          )}

          {/* Section 3: Solo difusión (Admin) */}
          {promoEvents.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-white font-display flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-cyan-400 shrink-0" />
                  <span>Solo difusión ({promoEvents.length})</span>
                </h2>
              </div>
              <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-6 md:overflow-visible no-scrollbar">
                {promoEvents.map((ev) => renderAirbnbEventCard(ev, promoEvents.length > 1))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-extrabold text-white font-display">
              {activeCategory === 'favoritos'
                ? `Tus favoritos (${publicEvents.length})`
                : activeCategory === 'gratis'
                ? `Shows gratis y a la gorra (${publicEvents.length})`
                : activeCategory === 'pagos'
                ? `Shows con entrada (${publicEvents.length})`
                : `Eventos en cartelera (${publicEvents.length})`}
            </h2>
            <span className="text-xs font-medium text-slate-400">Buenos Aires</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {publicEvents.map((ev) => renderAirbnbEventCard(ev, false))}
          </div>
        </section>
      )}

      {/* EVENT DETAIL SHEET (Maps, horarios, capacidad, bandas y política) */}
      {detailEvent && (() => {
        const isPromoOnly = Boolean(detailEvent.isPromoOnly);
        const isAgotada = !isPromoOnly && (detailEvent.status === 'agotada' || detailEvent.remainingCapacity <= 0);
        const ticketPrice = detailEvent.ticketPriceARS ?? 8000;
        const isFreeEvent = ticketPrice === 0;
        const slotLineup = getConfirmedSlotLineup(detailEvent.slots);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
            <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
              <div className="relative h-52 w-full bg-slate-950 shrink-0">
                <img
                  src={resolveEventPhotoUrl(detailEvent.venuePhoto, DEFAULT_EVENT_PHOTO)}
                  alt={detailEvent.title}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.src.endsWith(DEFAULT_EVENT_PHOTO)) {
                      img.src = DEFAULT_EVENT_PHOTO;
                    }
                  }}
                  className={`w-full h-full object-cover ${isPromoOnly ? 'object-[50%_20%]' : ''}`}
                />
                <div className="absolute top-3 left-3 z-10">
                  <ModalBackButton
                    onClick={() => setDetailEvent(null)}
                    ariaLabel="Volver"
                    className="bg-slate-950/85 hover:bg-slate-900 border-slate-700 shadow-md"
                  />
                </div>
                {isPromoOnly && (
                  <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-1 max-w-[65%]">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-cyan-500 text-slate-950 shadow-md">
                      <Megaphone className="w-3 h-3" />
                      <span>Solo difusión</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-lg bg-slate-950/90 border border-cyan-500/40 text-[10px] font-semibold text-cyan-100 shadow-md truncate max-w-full">
                      Aportado por {resolvePromoContributorName(detailEvent)}
                      {resolvePromoContributedDateLabel(detailEvent)
                        ? ` · ${resolvePromoContributedDateLabel(detailEvent)}`
                        : ''}
                    </span>
                  </div>
                )}
              </div>

              <div className="p-5 space-y-4 overflow-y-auto text-xs text-slate-200">
                <div>
                  <h3 className="text-xl font-extrabold text-white font-display">
                    {detailEvent.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {detailEvent.venueName} · {detailEvent.venueNeighborhood}
                    {detailEvent.venueAddress ? ` · ${detailEvent.venueAddress}` : ''}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-400 font-semibold">Fecha</div>
                      <div className="font-bold text-slate-100">{formatDateBA(detailEvent.date)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-slate-400 font-semibold">Horario</div>
                      <div className="font-bold text-slate-100">
                        {detailEvent.startTime} a {detailEvent.endTime} hs
                      </div>
                    </div>
                  </div>
                  {!isPromoOnly && (
                    <>
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-amber-400 shrink-0" />
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold">Disponibilidad</div>
                          <div className="font-bold text-slate-100 tabular-nums">
                            {isAgotada
                              ? 'Agotada'
                              : `${detailEvent.remainingCapacity} / ${detailEvent.totalCapacity} lugares`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Ticket className="w-4 h-4 text-amber-400 shrink-0" />
                        <div>
                          <div className="text-[10px] text-slate-400 font-semibold">Entrada</div>
                          <div className={`font-bold tabular-nums ${isFreeEvent ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {isFreeEvent ? 'Gratis ($ 0)' : formatARS(ticketPrice)}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {isPromoOnly && detailEvent.directLineupDescription && (
                  <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Quién toca
                    </div>
                    <p className="text-sm font-bold text-amber-200 flex items-center gap-1.5">
                      <Music className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{detailEvent.directLineupDescription}</span>
                    </p>
                  </div>
                )}

                {isPromoOnly && detailEvent.promoNote && (
                  <div className="p-3 rounded-xl bg-cyan-950/35 border border-cyan-500/30 text-xs text-cyan-200">
                    {detailEvent.promoNote}
                  </div>
                )}

                {isPromoOnly && (detailEvent.youtubeUrl || detailEvent.spotifyUrl) && (
                  <div className="flex flex-wrap gap-2">
                    {detailEvent.youtubeUrl && (
                      <a
                        href={detailEvent.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/40 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Play className="w-4 h-4 fill-rose-400 text-rose-400 shrink-0" />
                        <span>Ver en YouTube</span>
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </a>
                    )}
                    {detailEvent.spotifyUrl && (
                      <a
                        href={detailEvent.spotifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Disc3 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Escuchar en Spotify</span>
                        <ExternalLink className="w-3 h-3 opacity-70" />
                      </a>
                    )}
                  </div>
                )}

                {!isPromoOnly && slotLineup.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      Lineup confirmado
                    </span>
                    <div className="space-y-1.5">
                      {slotLineup.map((item) => (
                        <div
                          key={item.slotId}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800"
                        >
                          <span className="font-semibold text-slate-100">{item.musicianName}</span>
                          {item.timeRangeLabel && (
                            <span className="text-slate-400">{item.timeRangeLabel}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {detailEvent.venueAddress && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${detailEvent.venueName}, ${detailEvent.venueAddress}, ${detailEvent.venueNeighborhood}, Buenos Aires`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5 text-amber-400" />
                    <span>Ver ubicación en Google Maps</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                )}

                {!isPromoOnly && !isFreeEvent && (
                  <div className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30 text-[11px] text-cyan-200 space-y-1">
                    <div className="font-bold text-cyan-300">
                      {
                        AIRBNB_POLICY_DETAILS[
                          detailEvent.cancellationPolicy || DEFAULT_CANCELLATION_POLICY
                        ].label
                      }
                    </div>
                    <p className="text-cyan-200/90">
                      {
                        AIRBNB_POLICY_DETAILS[
                          detailEvent.cancellationPolicy || DEFAULT_CANCELLATION_POLICY
                        ].summary
                      }
                    </p>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between gap-2">
                {isPromoOnly ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleSharePromoEvent(detailEvent)}
                      className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 font-bold text-xs transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>{sharedPromoId === detailEvent.id ? '¡Info copiada!' : 'Compartir'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="catalog-detail-instagram-btn"
                      onClick={() => setInstagramEvent(detailEvent)}
                      className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-pink-500/20 hover:bg-pink-500/30 border border-pink-500/40 text-pink-200 font-bold text-xs transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Instagram className="w-4 h-4 shrink-0" />
                      <span>Instagram @degiraoficial</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const ev = detailEvent;
                        setDetailEvent(null);
                        setInspectingVenueEvent(ev);
                        setReviewModalTab('venue_reviews');
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs transition-colors"
                    >
                      Reseñas del Anfitrión
                    </button>
                    {!isAgotada && (
                      <button
                        type="button"
                        onClick={() => {
                          const ev = detailEvent;
                          setDetailEvent(null);
                          handleStartReservation(ev);
                        }}
                        className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors"
                      >
                        {isFreeEvent ? 'Reservar Gratis' : 'Reservar Lugar'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* QUICK RESERVATION MODAL WITH 8-MINUTE TIMER */}
      {reservingEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto">
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center gap-3">
              <ModalBackButton onClick={() => setReservingEvent(null)} ariaLabel="Volver" />
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Ticket className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate">
                    Reservar Lugar en el Evento
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    {reservingEvent.venueName} · Código:{' '}
                    <span className="font-mono text-amber-300 font-semibold">
                      {reservingEvent.eventCode}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-200 max-h-[80vh] overflow-y-auto">
              {bookingSuccessInfo ? (
                bookingSuccessInfo.isFree || bookingSuccessInfo.isMercadoPagoPaid ? (
                  <div className="text-center py-4 space-y-3">
                    <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                      <CheckCircle className="w-6 h-6 stroke-[2.5]" />
                    </div>
                    <h4 className="text-base font-extrabold text-white">
                      {bookingSuccessInfo.isMercadoPagoPaid
                        ? '¡Pago Aprobado con Mercado Pago!'
                        : '¡Entrada Gratis Confirmada con Pase QR!'}
                    </h4>
                    <div className="p-4 bg-slate-950/70 rounded-2xl border border-emerald-500/30 space-y-2">
                      <div className="text-[11px] text-slate-400 uppercase font-semibold">
                        Pase QR Oficial (Confirmado al instante):
                      </div>
                      <div
                        data-testid={
                          bookingSuccessInfo.isMercadoPagoPaid
                            ? 'mp-ticket-qr-code'
                            : 'free-ticket-qr-code'
                        }
                        className="text-sm font-mono font-bold text-emerald-300 break-all"
                      >
                        {bookingSuccessInfo.qrCode || bookingSuccessInfo.code}
                      </div>
                      {bookingSuccessInfo.isMercadoPagoPaid && bookingSuccessInfo.mpPaymentId ? (
                        <div className="text-xs font-semibold text-cyan-300">
                          💳 Comprobante MP #{bookingSuccessInfo.mpPaymentId} · Ya podés mostrar tu QR en puerta.
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-emerald-300">
                          🎟️ Total: $ 0 (Gratis) · Ya podés mostrar tu QR en puerta.
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      También te enviamos el pase por correo y quedó guardado en{' '}
                      <strong className="text-slate-200">"Mis Reservas"</strong>.
                    </p>
                    <button
                      onClick={() => {
                        setReservingEvent(null);
                        setBookingSuccessInfo(null);
                        onGoToReservations?.();
                      }}
                      className="w-full min-h-[44px] py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all"
                    >
                      Entendido, ver mi pase QR
                    </button>
                  </div>
                ) : (
                  <div className="py-2 space-y-3.5">
                    <div className="text-center space-y-1.5">
                      <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle className="w-5 h-5 stroke-[2.5]" />
                      </div>
                      <h4 className="text-base font-extrabold text-white">
                        ¡Cupo Reservado con Éxito!
                      </h4>
                      <p className="text-[11px] text-amber-400 font-semibold">
                        ⏱️ Tenés 8 minutos para pagar y confirmar tus entradas.
                      </p>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        Pago online exclusivo con tarjeta vía Mercado Pago bajo custodia de DeGira. Tu Pase QR se emite al instante al aprobarse el pago.
                      </p>
                    </div>

                    {bookingSuccessInfo.reservation && (
                      <MercadoPagoPaymentPanel
                        reservation={bookingSuccessInfo.reservation}
                        eventTitle={reservingEvent.title}
                        unitPriceARS={reservingEvent.ticketPriceARS ?? 8000}
                        getAuthIdToken={getAuthIdToken}
                        onPaymentApproved={(mpResult) => {
                          const confirmed = confirmMercadoPagoReservationPayment({
                            reservationId: bookingSuccessInfo.reservation!.id,
                            paymentId: mpResult.paymentId,
                            status: mpResult.status,
                            statusDetail: mpResult.statusDetail,
                            paidAt: mpResult.paidAt,
                          });
                          setBookingSuccessInfo({
                            code: bookingSuccessInfo.code,
                            qrCode: confirmed?.qrTicketCode || bookingSuccessInfo.code,
                            isFree: false,
                            isMercadoPagoPaid: true,
                            mpPaymentId: mpResult.paymentId,
                            reservation: confirmed || bookingSuccessInfo.reservation,
                          });
                        }}
                      />
                    )}

                    <button
                      onClick={() => {
                        setReservingEvent(null);
                        setBookingSuccessInfo(null);
                        onGoToReservations?.();
                      }}
                      className="w-full min-h-[44px] py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-all"
                    >
                      Entendido, ir a mis reservas
                    </button>
                  </div>
                )
              ) : (
                <form onSubmit={handleConfirmReservation} className="space-y-4">
                  <div className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Evento:</span>
                      <strong className="text-white text-right">{reservingEvent.title}</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Horario del Anfitrión:</span>
                      <span className="text-slate-200 font-medium text-right">
                        {formatDateBA(reservingEvent.date)} · {reservingEvent.startTime} a{' '}
                        {reservingEvent.endTime} hs
                      </span>
                    </div>
                    {getConfirmedSlotLineup(reservingEvent.slots).length > 0 && (
                      <div className="flex justify-between items-start gap-2 pt-0.5">
                        <span className="text-slate-400 shrink-0">Bandas y horarios:</span>
                        <div className="text-right space-y-0.5">
                          {getConfirmedSlotLineup(reservingEvent.slots).map((item) => (
                            <div key={item.slotId} className="text-slate-100 font-semibold">
                              {item.displayLabel}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-400">Disponibilidad restante:</span>
                      <span className="text-emerald-400 font-bold tabular-nums">
                        {reservingEvent.remainingCapacity} lugares
                      </span>
                    </div>
                  </div>

                  {/* Party size selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-200 block">
                      Cantidad de personas (máx {reservingEvent.remainingCapacity}):
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {[1, 2, 4, 6]
                        .filter((num) => num <= reservingEvent.remainingCapacity)
                        .map((num) => (
                          <button
                            type="button"
                            key={num}
                            onClick={() => setSelectedPartySize(num)}
                            className={`min-h-[42px] py-2 rounded-xl border font-bold text-xs transition-all ${
                              selectedPartySize === num
                                ? 'bg-amber-500 text-slate-950 border-amber-400'
                                : 'bg-slate-950 border-slate-700 text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            {num} {num === 1 ? 'persona' : 'personas'}
                          </button>
                        ))}
                    </div>
                  </div>

                  {(() => {
                    const modalUnitPrice = reservingEvent.ticketPriceARS ?? 8000;
                    const isFreeModal = modalUnitPrice === 0;
                    return (
                      <>
                        <div className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 flex items-center justify-between">
                          <div>
                            <span className="text-slate-400 text-[11px] block">
                              Total estimado a pagar:
                            </span>
                            <strong
                              data-testid="booking-modal-total"
                              className={`text-base font-extrabold tabular-nums ${
                                isFreeModal ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {isFreeModal
                                ? 'Gratis ($ 0)'
                                : formatARS(modalUnitPrice * selectedPartySize)}
                            </strong>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-slate-400 font-semibold block">
                              {isFreeModal ? 'Confirmación' : 'Tiempo para pagar'}
                            </span>
                            <span className="text-xs font-bold text-slate-100">
                              {isFreeModal ? 'QR inmediato al confirmar' : '8 minutos al reservar'}
                            </span>
                          </div>
                        </div>

                        {!isFreeModal &&
                          (() => {
                            const tier =
                              reservingEvent.cancellationPolicy || DEFAULT_CANCELLATION_POLICY;
                            const policyInfo = AIRBNB_POLICY_DETAILS[tier];
                            return (
                              <div
                                data-testid="booking-modal-cancellation-policy"
                                className="p-3 rounded-xl bg-cyan-950/40 border border-cyan-500/30 space-y-1 text-[11px] text-cyan-200"
                              >
                                <div className="font-bold text-cyan-300">{policyInfo.label}</div>
                                <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-cyan-200/90">
                                  {policyInfo.rules.map((r, idx) => (
                                    <li key={idx}>{r}</li>
                                  ))}
                                </ul>
                              </div>
                            );
                          })()}

                        <button
                          type="submit"
                          className={`w-full min-h-[46px] py-3.5 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 ${
                            isFreeModal
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          }`}
                        >
                          <span>
                            {isFreeModal
                              ? `Confirmar Entrada Gratis (${selectedPartySize} personas)`
                              : `Confirmar Reserva y Obtener Código — Mercado Pago (${selectedPartySize} personas)`}
                          </span>
                        </button>
                      </>
                    );
                  })()}
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: RESEÑAS DEL BAR, ÚLTIMOS 10 EVENTOS Y MÚSICOS QUE PARTICIPARON */}
      {inspectingVenueEvent &&
        (() => {
          const targetVenue = venues.find((v) => v.id === inspectingVenueEvent.venueId);
          const last10Events = getSpectatorVenueHistoryEvents(
            eventProposals,
            inspectingVenueEvent.venueId
          );

          const musicianIds = new Set<string>();
          last10Events.forEach((e) => {
            e.slots.forEach((s) => {
              if (s.assignedMusicianId) musicianIds.add(s.assignedMusicianId);
            });
          });
          const participatingMusicians = musicians.filter((m) => musicianIds.has(m.id));

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
              <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[85vh] flex flex-col">
                <div className="p-4 sm:p-5 border-b border-slate-800 flex items-start gap-3">
                  <ModalBackButton onClick={() => setInspectingVenueEvent(null)} ariaLabel="Volver" />
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                      <Star className="w-5 h-5 fill-amber-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-white font-display truncate">
                        {inspectingVenueEvent.venueName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                        <span>
                          {inspectingVenueEvent.venueNeighborhood} ·{' '}
                          {inspectingVenueEvent.venueAddress}
                        </span>
                        {inspectingVenueEvent.venueAddress && (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              `${inspectingVenueEvent.venueName}, ${inspectingVenueEvent.venueAddress}, ${inspectingVenueEvent.venueNeighborhood}, Buenos Aires`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[11px] font-semibold transition-colors"
                          >
                            <ExternalLink className="w-3 h-3 text-amber-400" />
                            <span>Ver en Google Maps</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Subtabs switcher */}
                <div className="flex border-b border-slate-800 bg-slate-950 p-1.5 gap-1 text-xs">
                  <button
                    onClick={() => setReviewModalTab('venue_reviews')}
                    className={`flex-1 py-2 px-2 rounded-xl font-bold transition-all ${
                      reviewModalTab === 'venue_reviews'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    ⭐ Reseñas del Anfitrión ({targetVenue?.reviews.length || 0})
                  </button>
                  <button
                    onClick={() => setReviewModalTab('last_10_events')}
                    className={`flex-1 py-2 px-2 rounded-xl font-bold transition-all ${
                      reviewModalTab === 'last_10_events'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    📅 Últimos 10 Eventos ({last10Events.length})
                  </button>
                  <button
                    onClick={() => setReviewModalTab('musician_reviews')}
                    className={`flex-1 py-2 px-2 rounded-xl font-bold transition-all ${
                      reviewModalTab === 'musician_reviews'
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    🎸 Músicos ({participatingMusicians.length})
                  </button>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-200">
                  {reviewModalTab === 'venue_reviews' && (() => {
                    const targetVenueRep = buildUnifiedReputationSummary({
                      targetType: 'venue',
                      targetId: targetVenue?.id || inspectingVenueEvent.venueId,
                      legacyReviews: targetVenue?.reviews,
                      reviews360,
                    });
                    const soundCat = targetVenueRep.categories.find((c) => c.key === 'soundQuality');
                    const paymentCat = targetVenueRep.categories.find((c) => c.key === 'paymentReliability');
                    const hospitalityCat = targetVenueRep.categories.find((c) => c.key === 'hospitality');

                    return (
                      <div className="space-y-4">
                        <div className="p-4 bg-slate-950/70 rounded-2xl border border-slate-800 flex items-center justify-between gap-3">
                          <div>
                            <div className="text-2xl font-extrabold text-white flex items-center gap-1.5 tabular-nums">
                              <Star
                                className={`w-6 h-6 ${
                                  targetVenueRep.count > 0
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-500'
                                }`}
                              />
                              <span>
                                {formatReputationScore(targetVenueRep.average, targetVenueRep.count, 2)}
                              </span>
                              {targetVenueRep.count > 0 && (
                                <span className="text-xs text-slate-400 font-normal">/ 5.0</span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {targetVenueRep.count > 0
                                ? `Basado en ${targetVenueRep.count} ${
                                    targetVenueRep.count === 1 ? 'reseña' : 'reseñas'
                                  } de músicos y espectadores`
                                : 'Sin reseñas aún'}
                            </p>
                          </div>

                          <div className="space-y-1 text-[11px] text-slate-400 text-right tabular-nums">
                            <div>
                              Sonido:{' '}
                              <strong className="text-slate-100">
                                {formatReputationScore(soundCat?.average, soundCat?.count ?? 0, 1)}
                              </strong>
                            </div>
                            <div>
                              Pagos:{' '}
                              <strong className="text-slate-100">
                                {formatReputationScore(paymentCat?.average, paymentCat?.count ?? 0, 1)}
                              </strong>
                            </div>
                            <div>
                              Hospitalidad:{' '}
                              <strong className="text-slate-100">
                                {formatReputationScore(
                                  hospitalityCat?.average,
                                  hospitalityCat?.count ?? 0,
                                  1
                                )}
                              </strong>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                            Opiniones verificadas del anfitrión:
                          </span>
                          {targetVenueRep.reviews.length === 0 ? (
                            <p className="text-xs text-slate-400 italic p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                              Este anfitrión no posee reseñas anteriores registradas.
                            </p>
                          ) : (
                            targetVenueRep.reviews.map((rev) => (
                              <div
                                key={rev.id}
                                className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 space-y-1.5"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-white">{rev.authorName}</span>
                                  <div className="flex items-center text-amber-400 text-[11px] font-bold tabular-nums">
                                    <Star className="w-3 h-3 fill-amber-400 mr-1" />
                                    <span>{rev.rating.toFixed(1)}</span>
                                  </div>
                                </div>
                                {rev.comment && (
                                  <p className="text-xs text-slate-300 italic">"{rev.comment}"</p>
                                )}
                                {rev.date && (
                                  <div className="text-[10px] text-slate-500">{rev.date}</div>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {reviewModalTab === 'last_10_events' && (
                    <div className="space-y-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                        Cartelera histórica de los últimos 10 shows en{' '}
                        {inspectingVenueEvent.venueName}:
                      </span>

                      {last10Events.length === 0 ? (
                        <p className="text-xs text-slate-400 italic p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                          No hay registros de eventos anteriores para este local.
                        </p>
                      ) : (
                        last10Events.map((ev, idx) => {
                          const musiciansInEv = getConfirmedSlotLineup(ev.slots)
                            .map((i) => i.displayLabel)
                            .join(' · ');

                          return (
                            <div
                              key={ev.id}
                              className="p-3 bg-slate-950/70 rounded-xl border border-slate-800 flex items-center justify-between gap-2"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-white text-xs">
                                    {idx + 1}. {ev.title}
                                  </span>
                                  <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-slate-800 border border-slate-700 text-slate-300">
                                    {ev.status}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  Fecha: {formatDateBA(ev.date)} · Horario: {ev.startTime} a{' '}
                                  {ev.endTime} hs
                                </div>
                                {musiciansInEv && (
                                  <div className="text-[11px] text-slate-300">
                                    🎸 Participaron: <strong className="text-amber-300">{musiciansInEv}</strong>
                                  </div>
                                )}
                              </div>

                              <span className="text-[10px] text-slate-400 font-mono">
                                {ev.eventCode}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {reviewModalTab === 'musician_reviews' && (
                    <div className="space-y-3">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                        Reputación y opiniones de las bandas que tocaron en el local:
                      </span>

                      {participatingMusicians.length === 0 ? (
                        <p className="text-xs text-slate-400 italic p-4 bg-slate-950/60 rounded-xl border border-slate-800">
                          Aún no hay reseñas registradas para los músicos de estas fechas.
                        </p>
                      ) : (
                        participatingMusicians.map((m) => {
                          const mRep = buildUnifiedReputationSummary({
                            targetType: 'musician',
                            targetId: m.id,
                            legacyReviews: m.reviews,
                            reviews360,
                          });
                          return (
                            <div
                              key={m.id}
                              className="p-3.5 bg-slate-950/70 rounded-2xl border border-slate-800 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <img
                                    src={m.avatarUrl}
                                    alt={m.stageName}
                                    className="w-10 h-10 rounded-xl object-cover border border-slate-700 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <h4 className="font-bold text-white text-xs truncate">
                                      {m.stageName}
                                    </h4>
                                    <div className="text-[11px] text-slate-400 truncate">
                                      {m.format} · {m.genres.join(', ')}
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="flex items-center justify-end text-xs font-bold tabular-nums">
                                    <Star
                                      className={`w-3.5 h-3.5 mr-1 ${
                                        mRep.count > 0
                                          ? 'text-amber-400 fill-amber-400'
                                          : 'text-slate-500'
                                      }`}
                                    />
                                    <span className={mRep.count > 0 ? 'text-amber-400' : 'text-slate-400'}>
                                      {formatReputationScore(mRep.average, mRep.count, 2)}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-slate-400">
                                    {formatReputationCount(mRep.count, 'short')}
                                  </span>
                                </div>
                              </div>

                            {m.reviews.length > 0 && (
                              <div className="space-y-1.5 pt-1.5 border-t border-slate-800">
                                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                  Reseñas recientes de anfitriones:
                                </span>
                                {m.reviews.slice(0, 2).map((r) => (
                                  <div
                                    key={r.id}
                                    className="text-[11px] text-slate-200 italic bg-slate-900 p-2 rounded-lg border border-slate-800"
                                  >
                                    "{r.comment}" —{' '}
                                    <strong className="text-slate-400 not-italic">
                                      {r.authorName}
                                    </strong>
                                  </div>
                                ))}
                              </div>
                            )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                <div className="p-4 bg-slate-950/60 border-t border-slate-800 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setInspectingVenueEvent(null)}
                    className="px-4 py-2 bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl transition"
                  >
                    Cerrar
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const ev = inspectingVenueEvent;
                      setInspectingVenueEvent(null);
                      handleStartReservation(ev);
                    }}
                    className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1.5"
                  >
                    <Ticket className="w-4 h-4" />
                    <span>Reservar en este Espacio</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* MODAL: VER MI MÚSICA / TEMAS Y DEMOS DEL MÚSICO */}
      {inspectingMusicTarget &&
        (() => {
          const { event, musician, musicianName } = inspectingMusicTarget;
          const musicianPlatformLinks = buildDefaultEventDemoLinks(musician);
          const eventLinks = sanitizeEventDemoLinks(event.demoLinks);
          const extraEventLinks = eventLinks.filter(
            (url) => !musicianPlatformLinks.some((mUrl) => mUrl.toLowerCase() === url.toLowerCase())
          );

          const renderPlatformLinkRow = (url: string, idx: number, testIdPrefix: string) => {
            const { platform } = classifyDemoLinkPlatform(url);
            const actionText =
              platform === 'spotify'
                ? 'Escuchar en Spotify'
                : platform === 'youtube'
                ? 'Ver en YouTube'
                : platform === 'bandcamp'
                ? 'Escuchar en Bandcamp'
                : platform === 'soundcloud'
                ? 'Escuchar en SoundCloud'
                : 'Abrir Demo';
            const badgeClass =
              platform === 'spotify'
                ? 'bg-emerald-950/50 hover:bg-emerald-900/60 border-emerald-500/30 text-emerald-300'
                : platform === 'youtube'
                ? 'bg-rose-950/50 hover:bg-rose-900/60 border-rose-500/30 text-rose-300'
                : platform === 'bandcamp'
                ? 'bg-cyan-950/50 hover:bg-cyan-900/60 border-cyan-500/30 text-cyan-300'
                : 'bg-slate-950 hover:bg-slate-800 border-slate-700 text-slate-200';

            return (
              <a
                key={`${testIdPrefix}-${idx}-${url}`}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`${testIdPrefix}-${idx}`}
                className={`min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors ${badgeClass}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5 shrink-0" />
                    <span>{actionText}</span>
                  </div>
                  <span className="text-[10px] opacity-75 font-mono truncate block">
                    {url.replace(/^https?:\/\//i, '')}
                  </span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            );
          };

          return (
            <div
              data-testid="catalog-musician-music-modal"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
            >
              <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[85vh] flex flex-col">
                <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center gap-3">
                  <ModalBackButton onClick={() => setInspectingMusicTarget(null)} ariaLabel="Volver" />
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {musician?.avatarUrl ? (
                      <img
                        src={musician.avatarUrl}
                        alt={musicianName}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-2xl object-cover border border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                        <Headphones className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                        Música & Temas en Cartelera
                      </span>
                      <h3 className="text-base font-extrabold text-white font-display truncate">
                        {musicianName}
                      </h3>
                      <p className="text-[11px] text-slate-400 truncate">
                        {musician
                          ? `${musician.format} · ${musician.genres.join(', ')}`
                          : `${event.title} · ${event.venueName}`}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-200">
                  {musician?.spotifyDemoTitle && (
                    <div
                      data-testid="music-modal-featured-demo"
                      className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-1.5"
                    >
                      <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-400 flex items-center gap-1.5">
                        <Disc3 className="w-3.5 h-3.5 shrink-0" />
                        <span>Tema / Lanzamiento Destacado</span>
                      </span>
                      <div className="text-sm font-extrabold text-white">
                        {musician.spotifyDemoTitle}
                      </div>
                      {musician.instagramHandle && (
                        <div className="text-[11px] text-slate-400">
                          Artista: {musician.instagramHandle}
                        </div>
                      )}
                    </div>
                  )}

                  {musicianPlatformLinks.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                        Escuchá sus temas y demos:
                      </span>
                      <div className="space-y-2">
                        {musicianPlatformLinks.map((url, idx) =>
                          renderPlatformLinkRow(url, idx, 'music-modal-artist-link')
                        )}
                      </div>
                    </div>
                  )}

                  {extraEventLinks.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-800">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200 block">
                        Demos agregados para este evento ({event.title}):
                      </span>
                      <div className="space-y-2">
                        {extraEventLinks.map((url, idx) =>
                          renderPlatformLinkRow(url, idx, 'music-modal-event-link')
                        )}
                      </div>
                    </div>
                  )}

                  {!musician?.spotifyDemoTitle &&
                    musicianPlatformLinks.length === 0 &&
                    extraEventLinks.length === 0 && (
                      <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-center text-slate-400">
                        Este músico todavía no cargó temas o links públicos en Spotify o YouTube.
                      </div>
                    )}
                </div>

                <div className="p-4 bg-slate-950/60 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectingMusicTarget(null)}
                    className="px-4 py-2 bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl transition"
                  >
                    Cerrar
                  </button>
                  {musician?.id && (
                    <button
                      type="button"
                      data-testid="music-modal-open-profile-btn"
                      onClick={() => {
                        const targetId = musician.id;
                        setInspectingMusicTarget(null);
                        onViewMusician(targetId);
                      }}
                      className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition flex items-center gap-1.5"
                    >
                      <span>Ver perfil completo del músico</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      <InstagramPublishModal
        event={instagramEvent}
        onClose={() => setInstagramEvent(null)}
      />
    </div>
  );
};
