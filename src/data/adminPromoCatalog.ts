import type { EventProposal, MusicGenre, NeighborhoodBA } from '../types/index.ts';
import { DEFAULT_EVENT_PHOTO } from '../utils/eventPhoto.ts';

interface AdminPromoCatalogInput {
  id: string;
  eventCode: string;
  title: string;
  directLineupDescription: string;
  directEventType: string;
  venueName: string;
  venueAddress: string;
  venueNeighborhood: NeighborhoodBA;
  date: string;
  startTime: string;
  endTime: string;
  targetGenres: MusicGenre[];
  youtubeUrl: string;
  spotifyUrl: string;
  promoNote: string;
}

const CATALOG_ITEMS: AdminPromoCatalogInput[] = [
  {
    id: 'ev-promo-seed-01',
    eventCode: 'DG-PRO-9001',
    title: 'Caras Extrañas en Teatro Flores',
    directLineupDescription: 'Caras Extrañas',
    directEventType: 'Recital',
    venueName: 'El Teatro Flores',
    venueAddress: 'Av. Rivadavia 7806, Flores, CABA',
    venueNeighborhood: 'Flores',
    date: '2026-12-26',
    startTime: '19:00',
    endTime: '23:00',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/c/CarasExtra%C3%B1as',
    spotifyUrl: 'https://open.spotify.com/artist/5Bc5XHQ2svsLbZjwQqEIEP',
    promoNote: 'CABA · Cierre de año en vivo. Entradas por Passline. Confirmar disponibilidad en la ticketera oficial.',
  },
  {
    id: 'ev-promo-seed-02',
    eventCode: 'DG-PRO-9002',
    title: 'Cumbión del Paraná · Despedida de Año',
    directLineupDescription: 'Nico Mattioli, Yerba Brava, El Brujo Ezequiel, Los Peñaloza y DJ China',
    directEventType: 'Festival / Fiesta',
    venueName: 'La Segunda Seguros Arena',
    venueAddress: 'Av. Córdoba 3475 (esq. Cafferata), Rosario, Santa Fe',
    venueNeighborhood: 'Rosario',
    date: '2026-12-26',
    startTime: '23:00',
    endTime: '04:00',
    targetGenres: ['Funk & Groove'],
    youtubeUrl: 'https://www.youtube.com/@NicoMattioliOficial',
    spotifyUrl: 'https://open.spotify.com/artist/0vgn3z8TJUy4eS0ti81Xas',
    promoNote: 'Rosario · Solo mayores de 18 años. Entradas desde $ 10.000 vía Entrada Play.',
  },
  {
    id: 'ev-promo-seed-03',
    eventCode: 'DG-PRO-9003',
    title: 'Rush · Fifty Something Tour',
    directLineupDescription: 'Rush',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-01-15',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/@rush',
    spotifyUrl: 'https://open.spotify.com/artist/2Hkut4rAAyrQxRdof7FVJq',
    promoNote: 'CABA · Gira 50 años. Puertas 19:00 hs, show 21:00 hs. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-04',
    eventCode: 'DG-PRO-9004',
    title: 'Festival Levitation Argentina',
    directLineupDescription: 'Melvins, Osees, Boris, Frankie and the Witch Fingers y Winona Riders',
    directEventType: 'Festival',
    venueName: 'Ciudad Cultural Konex',
    venueAddress: 'Sarmiento 3131, Abasto, CABA',
    venueNeighborhood: 'Abasto',
    date: '2027-01-20',
    startTime: '18:00',
    endTime: '23:30',
    targetGenres: ['Rock', 'Indie'],
    youtubeUrl: 'https://www.youtube.com/@melvinsdotcom',
    spotifyUrl: 'https://open.spotify.com/artist/6aVjo0xHSiuW5hkasoYSR3',
    promoNote: 'CABA · Edición argentina del festival psicodélico y rock alternativo al aire libre. Consultar ticketera oficial de Konex.',
  },
  {
    id: 'ev-promo-seed-05',
    eventCode: 'DG-PRO-9005',
    title: 'Festival Nacional de Folklore de Cosquín · 1ª Luna',
    directLineupDescription: 'Soledad, Raúl Lavié, Campedrinos y artistas invitados',
    directEventType: 'Festival',
    venueName: 'Plaza Próspero Molina',
    venueAddress: 'Av. San Martín 585, Cosquín, Córdoba',
    venueNeighborhood: 'Córdoba',
    date: '2027-01-23',
    startTime: '21:00',
    endTime: '02:00',
    targetGenres: ['Folklore'],
    youtubeUrl: 'https://www.youtube.com/@SoledadPastorutti',
    spotifyUrl: 'https://open.spotify.com/artist/1b9v9u3TjHzwibpzz6LlkE',
    promoNote: 'Córdoba · 67ª edición (9 lunas del 23 al 31 de enero). Entradas por Autoentrada y sitio oficial de Cosquín.',
  },
  {
    id: 'ev-promo-seed-06',
    eventCode: 'DG-PRO-9006',
    title: 'Festival FARO 2027',
    directLineupDescription: 'Zoe Gotusso, Virus, Gauchito Club, Juan Ingaramo, Cielo Razzo y más',
    directEventType: 'Festival',
    venueName: 'Parque Urquiza y Anfiteatro Humberto de Nito',
    venueAddress: 'Av. Belgrano y Av. Diario La Capital, Rosario, Santa Fe',
    venueNeighborhood: 'Rosario',
    date: '2027-01-29',
    startTime: '19:00',
    endTime: '00:00',
    targetGenres: ['Indie', 'Pop', 'Rock'],
    youtubeUrl: 'https://www.youtube.com/@ZoeGotusso',
    spotifyUrl: 'https://open.spotify.com/artist/6P26L7G9K8j4GqLq10n82i',
    promoNote: 'Rosario · Del 29 al 31 de enero. Entrada libre y gratuita con cupo limitado (inscripción previa con QR en rosario.gob.ar).',
  },
  {
    id: 'ev-promo-seed-07',
    eventCode: 'DG-PRO-9007',
    title: 'La H no Murió en Auditorio Oeste',
    directLineupDescription: "La H no Murió (Claudio O'Connor, Tano Romano y músicos de Malón)",
    directEventType: 'Recital',
    venueName: 'Auditorio Oeste',
    venueAddress: 'Av. Rivadavia 17230, Haedo, Gran Buenos Aires',
    venueNeighborhood: 'Gran Buenos Aires',
    date: '2027-02-05',
    startTime: '20:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/@malonoficial2023',
    spotifyUrl: 'https://open.spotify.com/artist/3MBsvBr8B6mfjO6txfT6uL',
    promoNote: 'GBA Oeste · Homenaje a Hermética. Apertura de puertas 20:00 hs. Entradas por Passline.',
  },
  {
    id: 'ev-promo-seed-08',
    eventCode: 'DG-PRO-9008',
    title: 'Cosquín Rock 2027 · Día 1',
    directLineupDescription: 'Ciro y Los Persas, Divididos, Babasónicos, Wos, No Te Va Gustar, Los Fabulosos Cadillacs, Catupecu Machu y Él Mató',
    directEventType: 'Festival',
    venueName: 'Aeródromo Municipal Santa María de Punilla',
    venueAddress: 'Av. San Martín 1909, Santa María de Punilla, Córdoba',
    venueNeighborhood: 'Córdoba',
    date: '2027-02-06',
    startTime: '14:00',
    endTime: '02:00',
    targetGenres: ['Rock', 'Indie'],
    youtubeUrl: 'https://www.youtube.com/@CiroyLosPersasOficial',
    spotifyUrl: 'https://open.spotify.com/artist/2Eo4Yaukt9d6dnZrY5hQKi',
    promoNote: 'Córdoba · Festival 6 y 7 de febrero. Apertura de puertas 14:00 hs. Entradas vía Edén Entradas y cosquinrock.net.',
  },
  {
    id: 'ev-promo-seed-09',
    eventCode: 'DG-PRO-9009',
    title: 'Mustafunk en Auditorio Oeste',
    directLineupDescription: 'Mustafunk',
    directEventType: 'Recital',
    venueName: 'Auditorio Oeste',
    venueAddress: 'Av. Rivadavia 17230, Haedo, Gran Buenos Aires',
    venueNeighborhood: 'Gran Buenos Aires',
    date: '2027-02-07',
    startTime: '22:00',
    endTime: '01:00',
    targetGenres: ['Funk & Groove', 'Rock'],
    youtubeUrl: 'https://www.youtube.com/@Mustafunkmusica',
    spotifyUrl: 'https://open.spotify.com/artist/5pQLa1PMOMiym6nfiUWqbu',
    promoNote: 'GBA Oeste · Show de funk rock en Haedo. Entradas por Passline.',
  },
  {
    id: 'ev-promo-seed-10',
    eventCode: 'DG-PRO-9010',
    title: 'Tan Biónica en Movistar Arena',
    directLineupDescription: 'Tan Biónica',
    directEventType: 'Recital',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-02-11',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop', 'Rock'],
    youtubeUrl: 'https://www.youtube.com/@tanbionica',
    spotifyUrl: 'https://open.spotify.com/artist/1wZCY7ioVYmdCYpT8535yV',
    promoNote: 'CABA · Puertas 19:00 hs, show 21:00 hs (también función el 12 de febrero). Entradas vía Movistar Arena.',
  },
];

const SEED_CREATED_AT = '2026-12-25T21:40:00.000Z';

export const ADMIN_PROMO_CATALOG_EVENTS: EventProposal[] = CATALOG_ITEMS.map((item) => ({
  id: item.id,
  venueId: 'admin-promo',
  venueName: item.venueName,
  venueAddress: item.venueAddress,
  venueNeighborhood: item.venueNeighborhood,
  venuePhoto: DEFAULT_EVENT_PHOTO,
  title: item.title,
  date: item.date,
  startTime: item.startTime,
  endTime: item.endTime,
  totalCapacity: 1,
  remainingCapacity: 1,
  baseCachetARS: 0,
  cachetType: 'a_la_gorra',
  publicEntryMode: 'gratuita',
  originType: 'bar',
  isDirectEvent: true,
  isPromoOnly: true,
  directCreatorRole: 'admin',
  directCreatorId: 'admin-seed',
  directEventType: item.directEventType,
  directLineupDescription: item.directLineupDescription,
  youtubeUrl: item.youtubeUrl,
  spotifyUrl: item.spotifyUrl,
  promoNote: item.promoNote,
  demoLinks: [item.youtubeUrl, item.spotifyUrl],
  ticketPriceARS: 0,
  targetGenres: item.targetGenres,
  slots: [
    {
      id: `${item.id}-slot-1`,
      startTime: item.startTime,
      endTime: item.endTime,
      requiredMusicians: 1,
      status: 'confirmado',
    },
  ],
  rider: {
    stageSize: 'Solo difusión',
    soundSystem: 'Solo difusión',
    micCount: 0,
    backline: [],
    lighting: 'Solo difusión',
  },
  status: 'publicada',
  eventCode: item.eventCode,
  createdAt: SEED_CREATED_AT,
  lastActionAt: SEED_CREATED_AT,
  lastActionActor: 'Admin (DeGira)',
  lastActionSummary: 'Recital real cargado para difusión en Cartelera',
}));

export const ADMIN_PROMO_CATALOG_IDS = new Set<string>(CATALOG_ITEMS.map((item) => item.id));

export function mergeAdminPromoCatalogEvents(
  events: EventProposal[],
  deletedSeedIds: ReadonlySet<string>
): EventProposal[] {
  const existingIds = new Set(events.map((ev) => ev.id));
  const missing = ADMIN_PROMO_CATALOG_EVENTS.filter(
    (seed) => !existingIds.has(seed.id) && !deletedSeedIds.has(seed.id)
  );
  if (missing.length === 0) return events;
  return [...events, ...missing];
}
