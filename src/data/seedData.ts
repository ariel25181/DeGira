import {
  VenueProfile,
  MusicianProfile,
  VenueOpenCall,
  MusicianAvailability,
  LiveShowConfirmed,
  PublicUserProfile,
  SpectatorReservation,
  EventProposal,
  MusicianSlotBid,
  PublicEventReservation,
  EventReview360,
} from '../types/index.ts';
import { offsetIsoDate } from '../utils/bookingLogic.ts';

// Inicio en blanco: sin locales precargados
export const INITIAL_VENUES: VenueProfile[] = [];

// Perfiles base de músicos de prueba (sin reseñas ni eventos previos)
export const INITIAL_MUSICIANS: MusicianProfile[] = [
  {
    id: 'mus-1',
    stageName: 'Músico Test 1',
    format: 'Trío',
    genres: ['Jazz', 'Blues & Soul'],
    bio: 'Proyecto de prueba Músico Test 1. Trío de jazz y soul contemporáneo formado en Buenos Aires. Repertorio propio y standards.',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=800&auto=format&fit=crop&q=80',
    ],
    membersCount: 3,
    instagramHandle: '@musicotest1',
    spotifyDemoTitle: 'Midnight Sessions (Live Demo)',
    youtubeSampleUrl: 'https://youtube.com/@musicotest1',
    musicLinks: {
      spotifyUrl: 'https://open.spotify.com/artist/degira-mus-1',
      youtubeUrl: 'https://youtube.com/@musicotest1',
      bandcampUrl: 'https://musicotest1.bandcamp.com',
      soundcloudUrl: 'https://soundcloud.com/musicotest1',
    },
    defaultInputList: [
      { channel: 1, instrument: 'Voz Principal (Voz + FX)', micOrDI: 'Micrófono', notes: 'Shure Beta 58 provisto o propio' },
      { channel: 2, instrument: 'Piano Eléctrico / Nord L', micOrDI: 'Caja Directa (DI)', notes: 'Estéreo Ch 2 y 3' },
      { channel: 3, instrument: 'Piano Eléctrico / Nord R', micOrDI: 'Caja Directa (DI)', notes: 'Estéreo Ch 2 y 3' },
      { channel: 4, instrument: 'Contrabajo / Bajo Activo', micOrDI: 'Caja Directa (DI)', notes: 'Salida directa XLR' },
      { channel: 5, instrument: 'Batería (Overhead / Room)', micOrDI: 'Micrófono', notes: 'Condenser' },
    ],
    minCachetDefault: 120000,
    technicalRider: 'Línea estéreo para piano/teclado, 1 mic vocal Shure Beta 58, 1 mic para contrabajo o caja directa activa, toma de 220V para batería/laptop.',
    rating: 5.0,
    reviewCount: 0,
    ratingBreakdown: {
      punctuality: 5.0,
      liveSound: 5.0,
      crowdDrawing: 5.0,
      professionalism: 5.0,
    },
    reviews: [],
  },
  {
    id: 'mus-2',
    stageName: 'Músico Test 2',
    format: 'Dúo',
    genres: ['Rock', 'Indie'],
    bio: 'Dúo de prueba Músico Test 2. Rock alternativo e indie acústico de la Ciudad de Buenos Aires con guitarras eléctricas, sintetizadores y percusión.',
    avatarUrl: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&auto=format&fit=crop&q=80',
    photos: [
      'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800&auto=format&fit=crop&q=80',
    ],
    membersCount: 2,
    instagramHandle: '@musicotest2',
    spotifyDemoTitle: 'Distorsión y Viento (EP)',
    youtubeSampleUrl: 'https://youtube.com/@musicotest2',
    musicLinks: {
      spotifyUrl: 'https://open.spotify.com/artist/degira-mus-2',
      youtubeUrl: 'https://youtube.com/@musicotest2',
      soundcloudUrl: 'https://soundcloud.com/musicotest2',
    },
    defaultInputList: [
      { channel: 1, instrument: 'Voz Principal', micOrDI: 'Micrófono', notes: 'Shure SM58 con pie' },
      { channel: 2, instrument: 'Guitarra Eléctrica (Amp Mic)', micOrDI: 'Micrófono', notes: 'Shure SM57 al cono' },
      { channel: 3, instrument: 'Guitarra Electroacústica', micOrDI: 'Caja Directa (DI)', notes: 'Bss / Whirlwind' },
      { channel: 4, instrument: 'Sintetizador / Secuencias', micOrDI: 'Línea Estéreo', notes: '2x Jack 1/4 balanceado' },
    ],
    minCachetDefault: 95000,
    technicalRider: '2 cajas directas para guitarras acústicas/eléctricas, 2 micrófonos vocales Shure SM58, monitoreo independiente.',
    rating: 5.0,
    reviewCount: 0,
    ratingBreakdown: {
      punctuality: 5.0,
      liveSound: 5.0,
      crowdDrawing: 5.0,
      professionalism: 5.0,
    },
    reviews: [],
  },
];

// 2 USUARIOS DE PÚBLICO GENERAL: Usuario Público 1 y Usuario Público 2
export const INITIAL_PUBLIC_USERS: PublicUserProfile[] = [
  {
    id: 'user-pub-1',
    name: 'Usuario Público 1',
    email: 'publico1@degira.com.ar',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    favoriteGenres: ['Jazz', 'Blues & Soul'],
    preferredNeighborhoods: ['Palermo Soho', 'Palermo Hollywood'],
    createdAt: offsetIsoDate(-45),
  },
  {
    id: 'user-pub-2',
    name: 'Usuario Público 2',
    email: 'publico2@degira.com.ar',
    avatarUrl: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&auto=format&fit=crop&q=80',
    favoriteGenres: ['Rock', 'Indie'],
    preferredNeighborhoods: ['San Telmo', 'Colegiales'],
    createdAt: offsetIsoDate(-40),
  },
];

// Inicio en blanco: sin convocatorias, disponibilidades, shows, reservas, eventos, postulaciones ni reseñas previas
export const INITIAL_OPEN_CALLS: VenueOpenCall[] = [];
export const INITIAL_MUSICIAN_AVAILABILITIES: MusicianAvailability[] = [];
export const INITIAL_LIVE_SHOWS: LiveShowConfirmed[] = [];
export const INITIAL_SPECTATOR_RESERVATIONS: SpectatorReservation[] = [];
export const INITIAL_EVENT_PROPOSALS: EventProposal[] = [];
export const INITIAL_SLOT_BIDS: MusicianSlotBid[] = [];
export const INITIAL_EVENT_RESERVATIONS: PublicEventReservation[] = [];
export const INITIAL_REVIEWS_360: EventReview360[] = [];

