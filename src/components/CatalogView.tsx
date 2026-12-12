import React, { useState } from 'react';
import {
  Search,
  MapPin,
  Calendar,
  Clock,
  Star,
  Ticket,
  Filter,
  Sparkles,
  ChevronRight,
  UtensilsCrossed,
  Users,
  AlertCircle,
  CheckCircle,
  X,
  ExternalLink,
  Music,
  Link2,
  Headphones,
  Disc3,
  CreditCard,
  Camera,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { LiveShowConfirmed, EventProposal, MusicGenre, MusicianProfile, PublicEventReservation } from '../types/index.ts';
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
import { MercadoPagoPaymentPanel } from './common/MercadoPagoPaymentPanel.tsx';
import { EventPhotoEditor } from './common/EventPhotoEditor.tsx';
import {
  canActorEditEventPhoto,
  DEFAULT_EVENT_PHOTO,
  resolveEventPhotoUrl,
} from '../utils/eventPhoto.ts';

interface CatalogViewProps {
  onSelectShow?: (show: LiveShowConfirmed) => void;
  onSelectEventProposal?: (event: EventProposal) => void;
  onViewVenue: (venueId: string) => void;
  onViewMusician: (musicianId: string) => void;
  onGoToReservations?: () => void;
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

export const CatalogView: React.FC<CatalogViewProps> = ({
  onSelectShow,
  onSelectEventProposal,
  onViewVenue,
  onViewMusician,
  onGoToReservations,
}) => {
  const {
    eventProposals,
    liveShows,
    venues,
    musicians,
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
  const [selectedNeighborhood, setSelectedNeighborhood] = useState('Todos');
  const [selectedVenueId, setSelectedVenueId] = useState('todos');
  const [selectedGenre, setSelectedGenre] = useState('Todos');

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
  const [paidCheckoutMode, setPaidCheckoutMode] = useState<'mercadopago' | 'transferencia'>('mercadopago');

  // Modal para consultar reseñas del bar, últimos 10 eventos y músicos
  const [inspectingVenueEvent, setInspectingVenueEvent] = useState<EventProposal | null>(null);
  const [reviewModalTab, setReviewModalTab] = useState<'venue_reviews' | 'last_10_events' | 'musician_reviews'>('venue_reviews');

  // Modal rápido "Ver mi música" para consultar temas/demos del músico del evento
  const [inspectingMusicTarget, setInspectingMusicTarget] = useState<{
    event: EventProposal;
    musician: MusicianProfile | null;
    musicianName: string;
  } | null>(null);

  // Cartelera del público general: SOLO eventos publicados en cartelera por el bar ('publicada' o 'agotada', nunca propuestas ni archivados/cancelados)
  const carteleraEvents = getSpectatorCarteleraEvents(eventProposals);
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

  const publicEvents = catalogCascade.filteredEvents.filter((ev) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match =
        ev.title.toLowerCase().includes(q) ||
        ev.venueName.toLowerCase().includes(q) ||
        ev.venueNeighborhood.toLowerCase().includes(q) ||
        (ev.directEventType || '').toLowerCase().includes(q) ||
        (ev.directLineupDescription || '').toLowerCase().includes(q) ||
        ev.targetGenres.some((g) => g.toLowerCase().includes(q)) ||
        ev.slots.some((s) => s.assignedMusicianName?.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });

  const handleStartReservation = (event: EventProposal) => {
    setReservingEvent(event);
    setSelectedPartySize(Math.min(2, Math.max(1, event.remainingCapacity)));
    setBookingSuccessInfo(null);
    setPaidCheckoutMode('mercadopago');
  };

  const handleConfirmReservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reservingEvent) return;

    const res = createPublicEventReservation(reservingEvent.id, selectedPartySize);
    setPaidCheckoutMode('mercadopago');
    setBookingSuccessInfo({
      code: res.eventCode,
      qrCode: res.qrTicketCode,
      isFree: (reservingEvent.ticketPriceARS ?? 8000) === 0 || res.status === 'confirmada',
      reservation: res,
    });
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Hero Banner */}
      <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-amber-950/40 via-slate-900 to-slate-950 border border-slate-800 p-5 shadow-xl">
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <Sparkles className="w-3 h-3 mr-1" />
            Cartelera DeGira • Eventos Publicados
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-100 font-display tracking-tight">
            Música en Vivo en Bares de Buenos Aires
          </h1>
          <p className="text-xs text-slate-400 max-w-md leading-relaxed">
            Explorá eventos confirmados y publicados por los bares. Reservá tu lugar con el código oficial y confirmá en 8 minutos.
          </p>
        </div>

        {/* Ambient glow */}
        <div className="absolute -right-8 -bottom-8 w-44 h-44 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Buscar por bar, banda, barrio o estilo..."
          className="w-full bg-slate-900 border border-slate-800 rounded-xl py-3 pl-10 pr-4 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 shadow-sm transition-colors"
        />
      </div>

      {/* Cascading Dropdown Filters (Barrio -> Local -> Género) */}
      <CascadingDropdownBar
        title="Filtrar cartelera (Barrio → Local → Género)"
        hasActiveFilters={
          selectedNeighborhood !== 'Todos' ||
          catalogCascade.effectiveVenueId !== 'todos' ||
          catalogCascade.effectiveGenre !== 'Todos' ||
          searchQuery.trim().length > 0
        }
        onReset={() => {
          setSelectedNeighborhood('Todos');
          setSelectedVenueId('todos');
          setSelectedGenre('Todos');
          setSearchQuery('');
        }}
        fields={[
          {
            id: 'catalog-neighborhood-select',
            testId: 'catalog-neighborhood-select',
            label: '1. Barrio de CABA',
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
            label: '2. Local / Bar',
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
            label: '3. Género Musical',
            value: catalogCascade.effectiveGenre,
            onChange: (val) => setSelectedGenre(val),
            options: catalogCascade.genreOptions,
          },
        ]}
      />

      {/* Events List Header */}
      <div className="flex items-center justify-between pt-2">
        <h2 className="text-base font-bold text-slate-100 font-display">
          Eventos Publicados en Cartelera ({publicEvents.length})
        </h2>
        <span className="text-xs text-slate-400">Buenos Aires</span>
      </div>

      {/* Events Grid */}
      <div className="space-y-4">
        {publicEvents.length === 0 ? (
          <div className="text-center py-12 bg-slate-900/40 rounded-2xl border border-slate-800 p-6 space-y-2">
            {carteleraEvents.length === 0 ? (
              <>
                <p className="text-slate-300 font-medium">Todavía no hay eventos publicados en cartelera.</p>
                <p className="text-xs text-slate-500">
                  Cuando un bar publique una fecha confirmada va a aparecer acá.
                </p>
              </>
            ) : (
              <>
                <p className="text-slate-300 font-medium">No hay eventos publicados con esos filtros.</p>
                <p className="text-xs text-slate-500">
                  Probá seleccionando "Todos" los barrios, locales o géneros.
                </p>
                <button
                  onClick={() => {
                    setSelectedNeighborhood('Todos');
                    setSelectedVenueId('todos');
                    setSelectedGenre('Todos');
                    setSearchQuery('');
                  }}
                  className="mt-3 text-xs text-amber-400 underline font-semibold"
                >
                  Restablecer filtros
                </button>
              </>
            )}
          </div>
        ) : (
          publicEvents.map((event) => {
            const isAgotada = event.status === 'agotada' || event.remainingCapacity <= 0;
            const slotLineup = getConfirmedSlotLineup(event.slots);
            const ticketPrice = event.ticketPriceARS ?? 8000;
            const isFreeEvent = ticketPrice === 0;
            const eventDemoLinks = sanitizeEventDemoLinks(event.demoLinks);

            return (
              <div
                key={event.id}
                className="group bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 rounded-2xl overflow-hidden shadow-md transition-all hover:shadow-xl hover:shadow-amber-500/5"
              >
                {/* Photo & Badges */}
                <div className="relative h-44 w-full bg-slate-950 overflow-hidden">
                  <img
                    src={resolveEventPhotoUrl(event.venuePhoto, DEFAULT_EVENT_PHOTO)}
                    alt={event.title}
                    data-testid={`catalog-event-photo-${event.id}`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-transparent" />

                  {/* Date badge */}
                  <div className="absolute top-3 left-3 bg-slate-950/85 backdrop-blur-md border border-slate-700/60 rounded-xl px-2.5 py-1 text-center shadow-lg">
                    <div className="text-[10px] uppercase font-bold text-amber-400">
                      {formatDateBA(event.date).split(' ')[0]}
                    </div>
                    <div className="text-sm font-black text-slate-100">
                      {event.date.split('-')[2]}
                    </div>
                  </div>

                  {/* Status badge: Publicada vs Agotada */}
                  <div className="absolute top-3 right-3">
                    {isAgotada ? (
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-rose-500 text-white shadow-lg animate-pulse">
                        AGOTADA
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/90 text-slate-950 shadow-lg">
                        PUBLICADA
                      </span>
                    )}
                  </div>

                  {/* Venue and Neighborhood bottom label */}
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-slate-300">
                    <span className="font-bold flex items-center text-white drop-shadow">
                      <MapPin className="w-3.5 h-3.5 text-amber-400 mr-1 shrink-0" />
                      {event.venueName} • {event.venueNeighborhood}
                    </span>
                    <span className="text-amber-300 font-semibold drop-shadow">
                      {event.startTime} a {event.endTime} hs
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4 space-y-3">
                  {/* Event Title & Musicians */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-slate-100 font-display group-hover:text-amber-400 transition-colors">
                        {event.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {event.isDirectEvent && (
                          <span
                            data-testid={`catalog-direct-badge-${event.id}`}
                            className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[10px] font-bold"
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
                              className="min-h-[30px] px-2.5 py-0.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
                            >
                              <Camera className="w-3 h-3 shrink-0" />
                              <span>Cambiar foto</span>
                            </button>
                          )}
                      </div>
                    </div>
                    {editingCatalogPhotoEventId === event.id && (
                      <div
                        data-testid={`catalog-edit-event-photo-panel-${event.id}`}
                        className="mt-2.5 space-y-2"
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
                                setEditingCatalogPhotoError(
                                  res.message || 'No se pudo actualizar la foto.'
                                );
                                return;
                              }
                              setEditingCatalogPhotoEventId(null);
                              setEditingCatalogPhotoError(null);
                            }}
                            className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition-colors"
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
                            className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-amber-400 font-medium mt-0.5">
                      {event.directEventType ? `${event.directEventType} • ` : ''}
                      {event.targetGenres.join(', ')}
                    </p>
                    {(slotLineup.length > 0 || event.directLineupDescription || event.directPaymentSummary) && (
                      <div
                        data-testid="catalog-event-lineup"
                        className="mt-2 space-y-1.5 rounded-xl bg-slate-950/60 border border-slate-800/80 px-2.5 py-2"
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
                              className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span className="font-semibold text-slate-300">{'Toca: '}</span>
                                {resolvedMusicianId ? (
                                  <button
                                    type="button"
                                    data-testid={`catalog-musician-profile-btn-${event.id}-${item.slotId}`}
                                    aria-label={`Ver perfil público de ${item.musicianName}`}
                                    onClick={() => onViewMusician(resolvedMusicianId)}
                                    className="min-h-[32px] inline-flex items-center font-bold text-amber-300 hover:text-amber-200 underline decoration-amber-400/60 underline-offset-2 text-left transition-colors"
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
                                  className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
                                >
                                  <Headphones className="w-3 h-3 shrink-0" />
                                  <span>Ver mi música</span>
                                </button>
                              </div>
                              {item.timeRangeLabel && (
                                <span className="inline-flex items-center gap-1 text-amber-300 font-bold text-[11px] whitespace-nowrap shrink-0">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span>{item.timeRangeLabel}</span>
                                </span>
                              )}
                            </div>
                          );
                        })}
                        {slotLineup.length === 0 && event.directLineupDescription && (() => {
                          const directMusician =
                            event.directCreatorRole === 'musico' && event.directCreatorId
                              ? musicians.find((m) => m.id === event.directCreatorId) || null
                              : null;
                          const directMusicianId =
                            directMusician?.id ||
                            (event.directCreatorRole === 'musico' ? event.directCreatorId : undefined);
                          const hasMusicToShow = Boolean(directMusician || eventDemoLinks.length > 0);

                          return (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <Music className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span className="font-semibold text-slate-300">{'Toca: '}</span>
                                {directMusicianId ? (
                                  <button
                                    type="button"
                                    data-testid={`catalog-musician-profile-btn-${event.id}-direct`}
                                    aria-label={`Ver perfil público de ${event.directLineupDescription}`}
                                    onClick={() => onViewMusician(directMusicianId)}
                                    className="min-h-[32px] inline-flex items-center font-bold text-amber-300 hover:text-amber-200 underline decoration-amber-400/60 underline-offset-2 text-left transition-colors"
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
                                        musicianName: directMusician?.stageName || event.directLineupDescription || event.title,
                                      })
                                    }
                                    className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
                                  >
                                    <Headphones className="w-3 h-3 shrink-0" />
                                    <span>Ver mi música</span>
                                  </button>
                                )}
                              </div>
                              <span className="inline-flex items-center gap-1 text-amber-300 font-bold text-[11px] whitespace-nowrap shrink-0">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  {event.startTime} a {event.endTime} hs
                                </span>
                              </span>
                            </div>
                          );
                        })()}
                        {event.directPaymentSummary && (
                          <div className="text-[11px] text-emerald-300 font-semibold">
                            Modalidad: {event.directPaymentSummary}
                          </div>
                        )}
                      </div>
                    )}
                    {eventDemoLinks.length > 0 && (
                      <div
                        data-testid={`catalog-demo-links-${event.id}`}
                        className="mt-2 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                          <Link2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span>Escuchar demos del evento:</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {eventDemoLinks.map((url, idx) => {
                            const { platform, label } = classifyDemoLinkPlatform(url);
                            const chipClass =
                              platform === 'spotify'
                                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300'
                                : platform === 'youtube'
                                ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/35 text-rose-300'
                                : platform === 'bandcamp'
                                ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/35 text-cyan-300'
                                : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-300';
                            return (
                              <a
                                key={`${url}-${idx}`}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid={`catalog-demo-link-${event.id}-${idx}`}
                                title={url}
                                className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${chipClass}`}
                              >
                                <span>{label}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {event.venueAddress && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
                        <span>{event.venueAddress}</span>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            `${event.venueName}, ${event.venueAddress}, ${event.venueNeighborhood}, Buenos Aires`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-amber-300 text-[11px] font-semibold transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Ver en Google Maps</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {/* Availability Counter (Req 7: Disponibilidad remanente y estado agotada) */}
                  <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-amber-400 shrink-0" />
                      <div>
                        <span className="text-slate-400 text-[11px] block">Disponibilidad de sala:</span>
                        {isAgotada ? (
                          <span className="font-black text-rose-400">Sin lugares disponibles (Agotada)</span>
                        ) : (
                          <span className="font-bold text-slate-200">
                            Quedan <strong className="text-emerald-400 text-sm font-black">{event.remainingCapacity}</strong> de {event.totalCapacity} lugares
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right space-y-0.5">
                      <span
                        data-testid={`catalog-price-${event.id}`}
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black border ${
                          isFreeEvent
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {isFreeEvent ? '🎫 Entrada Gratis ($ 0)' : `Entrada ${formatARS(ticketPrice)}`}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-amber-400 block">
                        {event.eventCode}
                      </span>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center space-x-2 pt-1">
                    {isAgotada ? (
                      event.waitlist?.includes(currentPublicUser?.email || 'publico1@degira.com.ar') ? (
                        <div className="flex-1 py-2.5 px-3 bg-emerald-950/40 text-emerald-300 border border-emerald-500/40 font-bold rounded-xl text-xs text-center flex items-center justify-center gap-1.5">
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                          <span>¡Anotado en Lista de Espera! (Prioridad ante cupos liberados)</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => joinEventWaitlist(event.id, currentPublicUser?.email || 'publico1@degira.com.ar')}
                          className="flex-1 py-2.5 px-3 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                          <span>Anotarme en Lista de Espera (Aviso de lugar)</span>
                        </button>
                      )
                    ) : (
                      <button
                        onClick={() => handleStartReservation(event)}
                        className="flex-1 py-2.5 px-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-xl text-xs shadow-md transition-all flex items-center justify-center space-x-1.5"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        <span>
                          {isFreeEvent
                            ? 'Reservar Lugar Gratis (QR al instante)'
                            : 'Reservar Lugar (8 Minutos para Pagar)'}
                        </span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setInspectingVenueEvent(event);
                        setReviewModalTab('venue_reviews');
                      }}
                      className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors flex items-center space-x-1"
                      title="Consultar reseñas del bar, últimos 10 eventos y músicos que participaron"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      <span>Reseñas & Info</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* QUICK RESERVATION MODAL WITH 8-MINUTE TIMER */}
      {reservingEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Ticket className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100">
                    Reservar Lugar en el Evento
                  </h3>
                  <p className="text-xs text-slate-400">
                    {reservingEvent.venueName} • Código: <span className="font-mono text-amber-400 font-bold">{reservingEvent.eventCode}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReservingEvent(null)}
                aria-label="Cerrar modal"
                className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 text-xs text-slate-300 max-h-[80vh] overflow-y-auto">
              {bookingSuccessInfo ? (
                bookingSuccessInfo.isFree || bookingSuccessInfo.isMercadoPagoPaid ? (
                  <div className="text-center py-5 space-y-3">
                    <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mx-auto">
                      <CheckCircle className="w-6 h-6 stroke-[2.5]" />
                    </div>
                    <h4 className="text-base font-black text-slate-100">
                      {bookingSuccessInfo.isMercadoPagoPaid
                        ? '¡Pago Aprobado con Mercado Pago!'
                        : '¡Entrada Gratis Confirmada con Pase QR!'}
                    </h4>
                    <div className="p-4 bg-slate-950 rounded-2xl border border-emerald-500/40 space-y-2">
                      <div className="text-[11px] text-slate-400 uppercase font-semibold">
                        Pase QR Oficial (Confirmado al instante):
                      </div>
                      <div
                        data-testid={
                          bookingSuccessInfo.isMercadoPagoPaid
                            ? 'mp-ticket-qr-code'
                            : 'free-ticket-qr-code'
                        }
                        className="text-sm font-mono font-black text-emerald-300 break-all"
                      >
                        {bookingSuccessInfo.qrCode || bookingSuccessInfo.code}
                      </div>
                      {bookingSuccessInfo.isMercadoPagoPaid && bookingSuccessInfo.mpPaymentId ? (
                        <div className="text-xs font-bold text-cyan-300">
                          💳 Comprobante MP #{bookingSuccessInfo.mpPaymentId} • Ya podés mostrar tu QR en puerta.
                        </div>
                      ) : (
                        <div className="text-xs font-bold text-emerald-300">
                          🎟️ Total: $ 0 (Gratis) • Ya podés mostrar tu QR en puerta.
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      También te enviamos el pase por correo y quedó guardado en <strong>"Mis Reservas"</strong>.
                    </p>
                    <button
                      onClick={() => {
                        setReservingEvent(null);
                        setBookingSuccessInfo(null);
                        onGoToReservations?.();
                      }}
                      className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-md transition-all"
                    >
                      Entendido, ver mi pase QR
                    </button>
                  </div>
                ) : (
                  <div className="py-2 space-y-3.5">
                    <div className="text-center space-y-1.5">
                      <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mx-auto">
                        <CheckCircle className="w-5 h-5 stroke-[2.5]" />
                      </div>
                      <h4 className="text-base font-black text-slate-100">
                        ¡Cupo Reservado con Éxito!
                      </h4>
                      <p className="text-[11px] text-amber-300 font-semibold">
                        ⏱️ Tenés 8 minutos para pagar y confirmar tus entradas.
                      </p>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        Los lugares de la sala se descuentan cuando se acredita el pago (al instante con Mercado Pago o cuando el anfitrión aprueba la transferencia).
                      </p>
                    </div>

                    {/* Selector de medio de pago: Mercado Pago Online o Transferencia */}
                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
                      <button
                        type="button"
                        data-testid="checkout-tab-mercadopago"
                        onClick={() => setPaidCheckoutMode('mercadopago')}
                        className={`py-2 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all ${
                          paidCheckoutMode === 'mercadopago'
                            ? 'bg-[#009EE3] text-white shadow'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Mercado Pago (QR ya)</span>
                      </button>
                      <button
                        type="button"
                        data-testid="checkout-tab-transferencia"
                        onClick={() => setPaidCheckoutMode('transferencia')}
                        className={`py-2 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all ${
                          paidCheckoutMode === 'transferencia'
                            ? 'bg-amber-500 text-slate-950 shadow'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span>Transferencia</span>
                      </button>
                    </div>

                    {paidCheckoutMode === 'mercadopago' && bookingSuccessInfo.reservation ? (
                      <MercadoPagoPaymentPanel
                        reservation={bookingSuccessInfo.reservation}
                        eventTitle={reservingEvent.title}
                        unitPriceARS={reservingEvent.ticketPriceARS ?? 8000}
                        getAuthIdToken={getAuthIdToken}
                        onSwitchToTransfer={() => setPaidCheckoutMode('transferencia')}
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
                    ) : (
                      <div className="text-center p-4 bg-slate-950 rounded-2xl border border-amber-500/30 space-y-2">
                        <div className="text-[11px] text-slate-400 uppercase font-semibold">
                          Código del bar para transferir:
                        </div>
                        <div className="text-xl font-mono font-black text-amber-400">
                          {bookingSuccessInfo.code}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Podés subir el comprobante ahora desde <strong>"Mis Reservas"</strong>. El cupo se descuenta ni bien el bar confirme tu pago.
                        </p>
                      </div>
                    )}

                    <button
                      onClick={() => {
                        setReservingEvent(null);
                        setBookingSuccessInfo(null);
                        onGoToReservations?.();
                      }}
                      className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition-all"
                    >
                      Entendido, ir a mis reservas
                    </button>
                  </div>
                )
              ) : (
                <form onSubmit={handleConfirmReservation} className="space-y-4">
                  <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Evento:</span>
                      <strong className="text-slate-200">{reservingEvent.title}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Horario del Bar:</span>
                      <span className="text-slate-200">{formatDateBA(reservingEvent.date)} • {reservingEvent.startTime} a {reservingEvent.endTime} hs</span>
                    </div>
                    {getConfirmedSlotLineup(reservingEvent.slots).length > 0 && (
                      <div className="flex justify-between items-start gap-2 pt-0.5">
                        <span className="text-slate-400 shrink-0">Bandas y horarios:</span>
                        <div className="text-right space-y-0.5">
                          {getConfirmedSlotLineup(reservingEvent.slots).map((item) => (
                            <div key={item.slotId} className="text-amber-300 font-semibold">
                              {item.displayLabel}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-400">Disponibilidad restante:</span>
                      <span className="text-emerald-400 font-bold">{reservingEvent.remainingCapacity} lugares</span>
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
                            className={`py-2 rounded-xl border font-bold text-xs transition-all ${
                              selectedPartySize === num
                                ? 'bg-amber-500 text-slate-950 border-amber-500'
                                : 'bg-slate-950 border-slate-800 text-slate-300'
                            }`}
                          >
                            {num} {num === 1 ? 'persona' : 'personas'}
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* Summary of Price */}
                  {(() => {
                    const modalUnitPrice = reservingEvent.ticketPriceARS ?? 8000;
                    const isFreeModal = modalUnitPrice === 0;
                    return (
                      <>
                        <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                          <div>
                            <span className="text-slate-400 text-[11px] block">Total estimado a pagar:</span>
                            <strong
                              data-testid="booking-modal-total"
                              className={`text-base font-black ${
                                isFreeModal ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {isFreeModal
                                ? 'Gratis ($ 0)'
                                : formatARS(modalUnitPrice * selectedPartySize)}
                            </strong>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-amber-300 font-bold block">
                              {isFreeModal ? 'Confirmación' : 'Tiempo para pagar'}
                            </span>
                            <span className="text-xs font-bold text-slate-200">
                              {isFreeModal ? 'QR inmediato al confirmar' : '8 minutos al reservar'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="submit"
                          className={`w-full py-3.5 rounded-xl font-black text-xs shadow-lg transition-all flex items-center justify-center gap-2 ${
                            isFreeModal
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20'
                          }`}
                        >
                          <span>
                            {isFreeModal
                              ? `Confirmar Entrada Gratis (${selectedPartySize} personas)`
                              : `Confirmar Reserva y Obtener Código (${selectedPartySize} personas)`}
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
      {inspectingVenueEvent && (() => {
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
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[85vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="p-5 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <Star className="w-5 h-5 fill-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-100 font-display">
                      {inspectingVenueEvent.venueName}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                      <span>
                        {inspectingVenueEvent.venueNeighborhood} • {inspectingVenueEvent.venueAddress}
                      </span>
                      {inspectingVenueEvent.venueAddress && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            `${inspectingVenueEvent.venueName}, ${inspectingVenueEvent.venueAddress}, ${inspectingVenueEvent.venueNeighborhood}, Buenos Aires`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-amber-300 text-[11px] font-semibold transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Ver en Google Maps</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setInspectingVenueEvent(null)}
                  aria-label="Cerrar modal"
                  className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Subtabs switcher */}
              <div className="flex border-b border-slate-800 bg-slate-950 p-1.5 gap-1 text-xs">
                <button
                  onClick={() => setReviewModalTab('venue_reviews')}
                  className={`flex-1 py-2 px-2 rounded-xl font-bold transition-all ${
                    reviewModalTab === 'venue_reviews'
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  ⭐ Reseñas del Bar ({targetVenue?.reviews.length || 0})
                </button>
                <button
                  onClick={() => setReviewModalTab('last_10_events')}
                  className={`flex-1 py-2 px-2 rounded-xl font-bold transition-all ${
                    reviewModalTab === 'last_10_events'
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  📅 Últimos 10 Eventos ({last10Events.length})
                </button>
                <button
                  onClick={() => setReviewModalTab('musician_reviews')}
                  className={`flex-1 py-2 px-2 rounded-xl font-bold transition-all ${
                    reviewModalTab === 'musician_reviews'
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  🎸 Músicos ({participatingMusicians.length})
                </button>
              </div>

              {/* Body */}
              <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-300">
                {/* TAB 1: RESEÑAS DEL BAR */}
                {reviewModalTab === 'venue_reviews' && (
                  <div className="space-y-4">
                    {/* Score summary */}
                    <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="text-2xl font-black text-slate-100 flex items-center gap-1.5">
                          <Star className="w-6 h-6 fill-amber-400 text-amber-400" />
                          <span>{targetVenue?.rating.toFixed(2) || '4.95'}</span>
                          <span className="text-xs text-slate-400 font-normal">/ 5.0</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Basado en {targetVenue?.reviewCount || 12} reseñas de músicos y espectadores
                        </p>
                      </div>

                      {/* Criteria breakdown */}
                      {targetVenue?.ratingBreakdown && (
                        <div className="space-y-1 text-[11px] text-slate-400 text-right">
                          <div>Sonido: <strong className="text-amber-400">{(targetVenue.ratingBreakdown.soundQuality ?? 5).toFixed(1)}</strong></div>
                          <div>Pagos: <strong className="text-amber-400">{(targetVenue.ratingBreakdown.paymentReliability ?? 5).toFixed(1)}</strong></div>
                          <div>Hospitalidad: <strong className="text-amber-400">{(targetVenue.ratingBreakdown.hospitality ?? 5).toFixed(1)}</strong></div>
                        </div>
                      )}
                    </div>

                    {/* Reviews list */}
                    <div className="space-y-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                        Opiniones verificadas del bar:
                      </span>
                      {!targetVenue || targetVenue.reviews.length === 0 ? (
                        <p className="text-xs text-slate-500 italic p-4 bg-slate-950/60 rounded-xl">
                          Este bar no posee reseñas anteriores registradas.
                        </p>
                      ) : (
                        targetVenue.reviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-200">{rev.authorName}</span>
                              <div className="flex items-center text-amber-400 text-[11px] font-bold">
                                <Star className="w-3 h-3 fill-amber-400 mr-1" />
                                <span>{rev.rating.toFixed(1)}</span>
                              </div>
                            </div>
                            <p className="text-xs text-slate-300 italic">"{rev.comment}"</p>
                            <div className="text-[10px] text-slate-500">{rev.createdAt}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 2: ÚLTIMOS 10 EVENTOS DEL BAR */}
                {reviewModalTab === 'last_10_events' && (
                  <div className="space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                      Cartelera histórica de los últimos 10 shows en {inspectingVenueEvent.venueName}:
                    </span>

                    {last10Events.length === 0 ? (
                      <p className="text-xs text-slate-500 italic p-4 bg-slate-950 rounded-xl">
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
                            className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-100 text-xs">
                                  {idx + 1}. {ev.title}
                                </span>
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-slate-800 text-slate-300">
                                  {ev.status}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Fecha: {formatDateBA(ev.date)} • Horario: {ev.startTime} a {ev.endTime} hs
                              </div>
                              {musiciansInEv && (
                                <div className="text-[11px] text-amber-400">
                                  🎸 Participaron: <strong>{musiciansInEv}</strong>
                                </div>
                              )}
                            </div>

                            <span className="text-[10px] text-slate-500 font-mono">
                              {ev.eventCode}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {/* TAB 3: RESEÑAS DE LOS MÚSICOS QUE PARTICIPARON */}
                {reviewModalTab === 'musician_reviews' && (
                  <div className="space-y-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                      Reputación y opiniones de las bandas que tocaron en el local:
                    </span>

                    {participatingMusicians.length === 0 ? (
                      <p className="text-xs text-slate-500 italic p-4 bg-slate-950 rounded-xl">
                        Aún no hay reseñas registradas para los músicos de estas fechas.
                      </p>
                    ) : (
                      participatingMusicians.map((m) => (
                        <div
                          key={m.id}
                          className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <img
                                src={m.avatarUrl}
                                alt={m.stageName}
                                className="w-10 h-10 rounded-xl object-cover border border-slate-700"
                              />
                              <div>
                                <h4 className="font-bold text-slate-100 text-xs">{m.stageName}</h4>
                                <div className="text-[11px] text-slate-400">{m.format} • {m.genres.join(', ')}</div>
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="flex items-center text-amber-400 text-xs font-black">
                                <Star className="w-3.5 h-3.5 fill-amber-400 mr-1" />
                                <span>{m.rating.toFixed(2)}</span>
                              </div>
                              <span className="text-[10px] text-slate-500">{m.reviewCount} reseñas</span>
                            </div>
                          </div>

                          {m.reviews.length > 0 && (
                            <div className="space-y-1.5 pt-1.5 border-t border-slate-800">
                              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                                Reseñas recientes de bares:
                              </span>
                              {m.reviews.slice(0, 2).map((r) => (
                                <div key={r.id} className="text-[11px] text-slate-300 italic bg-slate-900/60 p-2 rounded-lg">
                                  "{r.comment}" — <strong className="text-slate-400 not-italic">{r.authorName}</strong>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setInspectingVenueEvent(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl transition"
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
                  className="px-5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition flex items-center gap-1.5"
                >
                  <Ticket className="w-4 h-4" />
                  <span>Reservar Mesa en este Bar</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: VER MI MÚSICA / TEMAS Y DEMOS DEL MÚSICO */}
      {inspectingMusicTarget && (() => {
        const { event, musician, musicianName } = inspectingMusicTarget;
        const musicianPlatformLinks = buildDefaultEventDemoLinks(musician);
        const eventLinks = sanitizeEventDemoLinks(event.demoLinks);
        const extraEventLinks = eventLinks.filter(
          (url) => !musicianPlatformLinks.some((mUrl) => mUrl.toLowerCase() === url.toLowerCase())
        );

        const renderPlatformLinkRow = (url: string, idx: number, testIdPrefix: string) => {
          const { platform, label } = classifyDemoLinkPlatform(url);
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
              ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
              : platform === 'youtube'
              ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-300'
              : platform === 'bandcamp'
              ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-300'
              : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300';

          return (
            <a
              key={`${testIdPrefix}-${idx}-${url}`}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`${testIdPrefix}-${idx}`}
              className={`min-h-[40px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-colors ${badgeClass}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span>{actionText}</span>
                </div>
                <span className="text-[10px] opacity-80 font-mono truncate block">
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
          >
            <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[85vh] flex flex-col">
              {/* Header */}
              <div className="p-5 border-b border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {musician?.avatarUrl ? (
                    <img
                      src={musician.avatarUrl}
                      alt={musicianName}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-2xl object-cover border border-emerald-500/40 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
                      <Headphones className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block">
                      Música & Temas en Cartelera
                    </span>
                    <h3 className="text-base font-extrabold text-slate-100 font-display truncate">
                      {musicianName}
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      {musician
                        ? `${musician.format} • ${musician.genres.join(', ')}`
                        : `${event.title} • ${event.venueName}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingMusicTarget(null)}
                  aria-label="Cerrar modal de música"
                  className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-100 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-300">
                {musician?.spotifyDemoTitle && (
                  <div
                    data-testid="music-modal-featured-demo"
                    className="p-3.5 rounded-2xl bg-slate-950 border border-emerald-500/35 space-y-1.5"
                  >
                    <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <Disc3 className="w-3.5 h-3.5 shrink-0" />
                      <span>Tema / Lanzamiento Destacado</span>
                    </span>
                    <div className="text-sm font-extrabold text-slate-100">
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
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 block">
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
                    <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-center text-slate-400">
                      Este músico todavía no cargó temas o links públicos en Spotify o YouTube.
                    </div>
                  )}
              </div>

              {/* Footer */}
              <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setInspectingMusicTarget(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl transition"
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
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow transition flex items-center gap-1.5"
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
    </div>
  );
};
