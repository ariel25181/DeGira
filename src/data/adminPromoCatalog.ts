import type { EventProposal, MusicGenre, NeighborhoodBA } from '../types/index.ts';
import { DEFAULT_EVENT_PHOTO } from '../utils/eventPhoto.ts';
import { isGenericSearchMusicUrl, isLegacyYouTubeHandleUrl } from '../utils/musicLinks.ts';
import {
  ADMIN_PROMO_CATALOG_2027_EXTRA,
  type AdminPromoCatalogInput,
} from './adminPromoCatalog2027.ts';

const CATALOG_ITEMS: AdminPromoCatalogInput[] = [
  // --- Primeros 10 recitales reales cargados por Admin ---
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
    youtubeUrl: 'https://www.youtube.com/channel/UCw8c-DdwjyvuY5YPsET4O0w',
    spotifyUrl: 'https://open.spotify.com/artist/5Bc5XHQ2svsLbZjwQqEIEP',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb2109129b41a8f3795c7e4fd4',
    promoNote: 'CABA · Cierre de año en vivo. Entradas por Passline.',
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
    youtubeUrl: 'https://www.youtube.com/channel/UCR0lusWV0KA9aeeyRFSBa8Q',
    spotifyUrl: 'https://open.spotify.com/artist/6WVAHhEnELJ0NI11yZu9j1',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebbcb628b9bbd76e2928e4ae56',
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
    youtubeUrl: 'https://www.youtube.com/channel/UC5C-Asy_myoWCkLEtZR72SA',
    spotifyUrl: 'https://open.spotify.com/artist/2Hkut4rAAyrQxRdof7FVJq',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5eb896c4b043fb3063178afd716',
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
    youtubeUrl: 'https://www.youtube.com/channel/UCaoEPkhVvqVQVv-BoaQl5bQ',
    spotifyUrl: 'https://open.spotify.com/artist/6aVjo0xHSiuW5hkasoYSR3',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5eb7c310dd6a7f9b800b2fb8728',
    promoNote: 'CABA · Edición argentina del festival psicodélico al aire libre. Consultar ticketera de Konex.',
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
    youtubeUrl: 'https://www.youtube.com/channel/UCHdmFPerxgEUdLeDNO2F_NA',
    spotifyUrl: 'https://open.spotify.com/artist/0K59Fm1y7s3j498ueS4qzY',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb54960c29287904f30be6e286',
    promoNote: 'Córdoba · 67ª edición (9 lunas del 23 al 31 de enero). Entradas por Autoentrada y sitio oficial.',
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
    youtubeUrl: 'https://www.youtube.com/channel/UC1ZsRi6JPNHJBTYYA5DvMYg',
    spotifyUrl: 'https://open.spotify.com/artist/3XBw8ImFEo86mEB2dYh0vS',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebb177b7b2fdb9ea6cf85f9664',
    promoNote: 'Rosario · Del 29 al 31 de enero. Entrada libre y gratuita con QR previo en rosario.gob.ar.',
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
    youtubeUrl: 'https://www.youtube.com/channel/UCBP3aHFn5qXh_lk3Oq7Btag',
    spotifyUrl: 'https://open.spotify.com/artist/3MBsvBr8B6mfjO6txfT6uL',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebf8a13a114b5179f735952876',
    promoNote: 'GBA Oeste · Homenaje a Hermética. Puertas 20:00 hs. Entradas por Passline.',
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
    youtubeUrl: 'https://www.youtube.com/channel/UCY0SsIPUI8qwvwcXhj6V5og',
    spotifyUrl: 'https://open.spotify.com/artist/2Eo4Yaukt9d6dnZrY5hQKi',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb2feb2271cb610e54b350d250',
    promoNote: 'Córdoba · Festival 6 y 7 de febrero. Puertas 14:00 hs. Entradas vía Edén Entradas y cosquinrock.net.',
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
    youtubeUrl: 'https://www.youtube.com/channel/UCLc6_jlm5fT8IN35gPiZVFw',
    spotifyUrl: 'https://open.spotify.com/artist/5pQLa1PMOMiym6nfiUWqbu',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5eb38d0b438a985b38aeeee7d64',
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
    youtubeUrl: 'https://www.youtube.com/channel/UCC2c2apix6TAX4ScSKSTjVA',
    spotifyUrl: 'https://open.spotify.com/artist/37MCoi4pcUf9EKsPXeuCqU',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5eb246dece9f4be99566cd31607',
    promoNote: 'CABA · Puertas 19:00 hs, show 21:00 hs (también 12 de febrero y abril). Entradas vía Movistar Arena.',
  },

  // --- 30 recitales reales adicionales cargados por Admin (2027) ---
  {
    id: 'ev-promo-seed-11',
    eventCode: 'DG-PRO-9011',
    title: 'Karol G en Estadio River Plate',
    directLineupDescription: 'Karol G',
    directEventType: 'Recital Internacional',
    venueName: 'Estadio Monumental (River Plate)',
    venueAddress: 'Av. Pres. Figueroa Alcorta 7597, Núñez, CABA',
    venueNeighborhood: 'Núñez',
    date: '2027-02-05',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UCZuPJZ2kGFdlbQu1qotZaHw',
    spotifyUrl: 'https://open.spotify.com/artist/790FomKkXshlbRYZFtlgla',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5eb3869e286c9043f85e8e4bc06',
    promoNote: 'CABA · Show en estadio. Confirmar horarios de puertas y entradas en la ticketera oficial.',
  },
  {
    id: 'ev-promo-seed-12',
    eventCode: 'DG-PRO-9012',
    title: 'Jack Johnson en Movistar Arena',
    directLineupDescription: 'Jack Johnson',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-02-05',
    startTime: '21:00',
    endTime: '23:15',
    targetGenres: ['Acústico', 'Indie'],
    youtubeUrl: 'https://www.youtube.com/channel/UCGtoY2YzP_nP54-aRK8s7VA',
    spotifyUrl: 'https://open.spotify.com/artist/3GBPw9NK25X1Wt2OUvOwY3',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb9d51a41ee2f307c8fb60c93b',
    promoNote: 'CABA · Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-13',
    eventCode: 'DG-PRO-9013',
    title: 'María Becerra · Quimera Tour',
    directLineupDescription: 'María Becerra',
    directEventType: 'Recital',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-02-06',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UCEcb76oxfjpX5eGysQCHvcA',
    spotifyUrl: 'https://open.spotify.com/artist/1DxLCyH42yaHKGK3cl5bvG',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5eb0087126b6230568a9ae706c1',
    promoNote: 'CABA · También función el 7 de febrero. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-14',
    eventCode: 'DG-PRO-9014',
    title: 'Pitbull en Movistar Arena',
    directLineupDescription: 'Pitbull',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-02-13',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UCv8nzwVPQDRjkPCkEsOdEwA',
    spotifyUrl: 'https://open.spotify.com/artist/0TnOYISbd1XYRBk9myaseg',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb700606d9484bcfff3fba700d',
    promoNote: 'CABA · Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-15',
    eventCode: 'DG-PRO-9015',
    title: 'Illya Kuryaki & The Valderramas · Noches del Lunario',
    directLineupDescription: 'Illya Kuryaki and the Valderramas',
    directEventType: 'Recital',
    venueName: 'Anfiteatro Municipal Humberto de Nito',
    venueAddress: 'Av. Belgrano y Av. Diario La Capital, Parque Urquiza, Rosario',
    venueNeighborhood: 'Rosario',
    date: '2027-02-13',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Funk & Groove', 'Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCAlsCW8cxILUU46y0o8Le_Q',
    spotifyUrl: 'https://open.spotify.com/artist/2Rc3Tb5XUPF1YlnQwuPgjg',
    venuePhoto: 'https://i.scdn.co/image/062d42f7718df93e5a6026e1a60787f9f592d37f',
    promoNote: 'Rosario · Ciclo Noches del Lunario al aire libre. Consultar ticketeras oficiales de Rosario.',
  },
  {
    id: 'ev-promo-seed-16',
    eventCode: 'DG-PRO-9016',
    title: 'Reik en Movistar Arena',
    directLineupDescription: 'Reik',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-02-14',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UCahVGI5idD85mQlBD2InzzA',
    spotifyUrl: 'https://open.spotify.com/artist/0vR2qb8m9WHeZ5ByCbimq2',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5ebe6797a9790d420f56e308f42',
    promoNote: 'CABA · Especial San Valentín. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-17',
    eventCode: 'DG-PRO-9017',
    title: 'Laura Pausini en Movistar Arena',
    directLineupDescription: 'Laura Pausini',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-02-17',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UC2ScTcowKLzbyCl8ogJ_KKg',
    spotifyUrl: 'https://open.spotify.com/artist/2e4nwiX8ZCU09LGLOpeqTH',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb13bfc3576c7b50e25a1fbc66',
    promoNote: 'CABA · Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-18',
    eventCode: 'DG-PRO-9018',
    title: 'Reik en Quality Arena',
    directLineupDescription: 'Reik',
    directEventType: 'Recital Internacional',
    venueName: 'Quality Arena',
    venueAddress: 'Cruz Roja Argentina 200, Córdoba',
    venueNeighborhood: 'Córdoba',
    date: '2027-02-18',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UCahVGI5idD85mQlBD2InzzA',
    spotifyUrl: 'https://open.spotify.com/artist/0vR2qb8m9WHeZ5ByCbimq2',
    venuePhoto: 'https://cdn-images.dzcdn.net/images/cover/6c4677c979be20a7d4da8ad5e70cbc28/1000x1000-000000-80-0-0.jpg',
    promoNote: 'Córdoba · Entradas vía Quality Tickets.',
  },
  {
    id: 'ev-promo-seed-19',
    eventCode: 'DG-PRO-9019',
    title: 'Maluma en Movistar Arena',
    directLineupDescription: 'Maluma',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-02-19',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UClZuKq2m0Qu-HkopkSBLpEw',
    spotifyUrl: 'https://open.spotify.com/artist/1r4hJ1h58CWwUQe3MxPuau',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb1b0d196ca84f4a0d076b4570',
    promoNote: 'CABA · También función el 20 de febrero. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-20',
    eventCode: 'DG-PRO-9020',
    title: 'Social Distortion en C Art Media',
    directLineupDescription: 'Social Distortion',
    directEventType: 'Recital Internacional',
    venueName: 'C Art Media',
    venueAddress: 'Av. Corrientes 6271, Chacarita, CABA',
    venueNeighborhood: 'Chacarita',
    date: '2027-02-19',
    startTime: '20:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCa-TUmJpU-jaz4gNtNR9G3g',
    spotifyUrl: 'https://open.spotify.com/artist/16nn7kCHPWIB6uK09GQCNI',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebd3870d0ed0f0453fefa2f975',
    promoNote: 'CABA · También función el 20 de febrero. Punk rock estadounidense en Chacarita.',
  },
  {
    id: 'ev-promo-seed-21',
    eventCode: 'DG-PRO-9021',
    title: "La K'onga en Anfiteatro Municipal",
    directLineupDescription: "La K'onga",
    directEventType: 'Recital',
    venueName: 'Anfiteatro Municipal Humberto de Nito',
    venueAddress: 'Av. Belgrano y Av. Diario La Capital, Parque Urquiza, Rosario',
    venueNeighborhood: 'Rosario',
    date: '2027-02-19',
    startTime: '21:00',
    endTime: '00:00',
    targetGenres: ['Pop', 'Funk & Groove'],
    youtubeUrl: 'https://www.youtube.com/channel/UCN1uKoxszK8mgaMvT4dBAcw',
    spotifyUrl: 'https://open.spotify.com/artist/3ghRXw2nUEH2THaL82hw8R',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5eb124a6a41568f43401994f4c8',
    promoNote: 'Rosario · Show de cuarteto al aire libre en el Parque Urquiza.',
  },
  {
    id: 'ev-promo-seed-22',
    eventCode: 'DG-PRO-9022',
    title: 'DENY en Estadio Obras',
    directLineupDescription: 'DENY',
    directEventType: 'Recital',
    venueName: 'Estadio Obras Sanitarias',
    venueAddress: 'Av. del Libertador 7395, Núñez, CABA',
    venueNeighborhood: 'Núñez',
    date: '2027-02-20',
    startTime: '20:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCnN05AbKKGM5bLB5qfF4Cug',
    spotifyUrl: 'https://open.spotify.com/artist/3qm8i1mP2kcjSrPOrHofDi',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebedfd0a503d7658e2d6d9865c',
    promoNote: 'CABA · Templo del rock. Consultar ticketera oficial.',
  },
  {
    id: 'ev-promo-seed-23',
    eventCode: 'DG-PRO-9023',
    title: 'Foo Fighters en Estadio River Plate',
    directLineupDescription: 'Foo Fighters · Bandas invitadas: Usted Señalemelo y Pacifica',
    directEventType: 'Recital Internacional',
    venueName: 'Estadio Monumental (River Plate)',
    venueAddress: 'Av. Pres. Figueroa Alcorta 7597, Núñez, CABA',
    venueNeighborhood: 'Núñez',
    date: '2027-02-25',
    startTime: '20:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCi2KNss4Yx73NG0JARSFe0A',
    spotifyUrl: 'https://open.spotify.com/artist/7jy3rLJdDQY21OgRLCZ9sD',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb1db35bc9c01d2b1c151e44ce',
    promoNote: 'CABA · Show masivo en estadio con soporte nacional. Consultar ticketera oficial.',
  },
  {
    id: 'ev-promo-seed-24',
    eventCode: 'DG-PRO-9024',
    title: 'Sin Bandera en Quality Arena',
    directLineupDescription: 'Sin Bandera',
    directEventType: 'Recital Internacional',
    venueName: 'Quality Arena',
    venueAddress: 'Cruz Roja Argentina 200, Córdoba',
    venueNeighborhood: 'Córdoba',
    date: '2027-02-25',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UC74jt8Y_Yc5YRzJr6-Ipi9g',
    spotifyUrl: 'https://open.spotify.com/artist/7xeM7V59cA1X8GKyKKQV87',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5ebe9ca5b96ca8e0b3587e0b4c7',
    promoNote: 'Córdoba · Entradas vía Quality Tickets.',
  },
  {
    id: 'ev-promo-seed-25',
    eventCode: 'DG-PRO-9025',
    title: 'LP (Laura Pergolizzi) en Estadio Obras',
    directLineupDescription: 'LP (Laura Pergolizzi)',
    directEventType: 'Recital Internacional',
    venueName: 'Estadio Obras Sanitarias',
    venueAddress: 'Av. del Libertador 7395, Núñez, CABA',
    venueNeighborhood: 'Núñez',
    date: '2027-02-26',
    startTime: '20:00',
    endTime: '23:00',
    targetGenres: ['Indie', 'Pop', 'Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCGZhNQ6mRnvLa0_oVJNG_kA',
    spotifyUrl: 'https://open.spotify.com/artist/0J7U24vlOOIeMpuaO6Q85A',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb433c36d13316024feb02e3bf',
    promoNote: 'CABA · Consultar ticketera oficial de Obras Sanitarias.',
  },
  {
    id: 'ev-promo-seed-26',
    eventCode: 'DG-PRO-9026',
    title: 'Sin Bandera en Movistar Arena',
    directLineupDescription: 'Sin Bandera',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-02-27',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UC74jt8Y_Yc5YRzJr6-Ipi9g',
    spotifyUrl: 'https://open.spotify.com/artist/7xeM7V59cA1X8GKyKKQV87',
    venuePhoto: 'https://cdn-images.dzcdn.net/images/cover/3ae43a24a28a4d757792cd3a429f5fd8/1000x1000-000000-80-0-0.jpg',
    promoNote: 'CABA · Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-27',
    eventCode: 'DG-PRO-9027',
    title: 'Lali + Miranda! · Bailar o Morir Tour',
    directLineupDescription: 'Lali y Miranda!',
    directEventType: 'Recital',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-03-01',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UCZSr0sPwNK3O-hhPYRdJFwA',
    spotifyUrl: 'https://open.spotify.com/artist/22P1OY4TRFRwhP0q29loQ8',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb8310ac461aab698ef6c0e363',
    promoNote: 'CABA · BOM: Bailar o Morir Tour. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-28',
    eventCode: 'DG-PRO-9028',
    title: 'Ludovico Einaudi en Movistar Arena',
    directLineupDescription: 'Ludovico Einaudi',
    directEventType: 'Concierto',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-03-03',
    startTime: '21:00',
    endTime: '23:00',
    targetGenres: ['Acústico'],
    youtubeUrl: 'https://www.youtube.com/channel/UCQxsahIsaO7_nDwVlFRMQiA',
    spotifyUrl: 'https://open.spotify.com/artist/2uFUBdaVGtyMqckSeCl0Qj',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb194e3f91e6c0c81e82ba4328',
    promoNote: 'CABA · Piano contemporáneo y ensamble. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-29',
    eventCode: 'DG-PRO-9029',
    title: 'Alejandro Sanz en Movistar Arena',
    directLineupDescription: 'Alejandro Sanz',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-03-09',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop'],
    youtubeUrl: 'https://www.youtube.com/channel/UC1SeYJBhNX48ksKnO9JzAMA',
    spotifyUrl: 'https://open.spotify.com/artist/5sUrlPAHlS9NEirDB8SEbF',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb772fcf734332fc3b37e011fc',
    promoNote: 'CABA · También función el 10 de marzo. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-30',
    eventCode: 'DG-PRO-9030',
    title: 'Serú Girán (David Lebón y Pedro Aznar)',
    directLineupDescription: 'David Lebón y Pedro Aznar · Homenaje a Serú Girán',
    directEventType: 'Recital',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-03-11',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCd7HjSpY5Vgpcwhrw1cHxSg',
    spotifyUrl: 'https://open.spotify.com/artist/6CrQKZeuSKNYgrE7PeYqJ1',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb65b686a674b413dcc31e4b08',
    promoNote: 'CABA · Clásicos del rock nacional. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-31',
    eventCode: 'DG-PRO-9031',
    title: 'El Kanka en Teatro Gran Rex',
    directLineupDescription: 'El Kanka',
    directEventType: 'Recital Internacional',
    venueName: 'Teatro Gran Rex',
    venueAddress: 'Av. Corrientes 857, San Nicolás, CABA',
    venueNeighborhood: 'San Nicolás (Centro)',
    date: '2027-03-13',
    startTime: '21:00',
    endTime: '23:00',
    targetGenres: ['Acústico', 'Indie'],
    youtubeUrl: 'https://www.youtube.com/channel/UCxn6Ag-erNnNDViouKVkwLQ',
    spotifyUrl: 'https://open.spotify.com/artist/4Byu6VBhuMYzcoIUrIyLuL',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebc3e85e376c1bea3f22261eda',
    promoNote: 'CABA · Cantautor español en Av. Corrientes. Consultar ticketera oficial del Gran Rex.',
  },
  {
    id: 'ev-promo-seed-32',
    eventCode: 'DG-PRO-9032',
    title: 'La Oreja de Van Gogh · Gira 30 Años',
    directLineupDescription: 'La Oreja de Van Gogh (con Amaia Montero)',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-03-19',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop', 'Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCQ4MZOOAHcxQREVb_PDejLg',
    spotifyUrl: 'https://open.spotify.com/artist/4U7lXyKdSf1JbM1aXvsodC',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebe117b72110c334c07dc13135',
    promoNote: 'CABA · También 20 y 21 de marzo. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-33',
    eventCode: 'DG-PRO-9033',
    title: 'U2 + Beck en Estadio River Plate',
    directLineupDescription: 'U2 · Artista invitado: Beck',
    directEventType: 'Recital Internacional',
    venueName: 'Estadio Monumental (River Plate)',
    venueAddress: 'Av. Pres. Figueroa Alcorta 7597, Núñez, CABA',
    venueNeighborhood: 'Núñez',
    date: '2027-03-23',
    startTime: '20:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UC4gPNusMDwx2Xm-YI35AkCA',
    spotifyUrl: 'https://open.spotify.com/artist/51Blml2LZPmy7TTiAg47vQ',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebba9faec141011cab24faccf5',
    promoNote: 'CABA · Fechas 23, 25, 27 y 29 de marzo en River Plate.',
  },
  {
    id: 'ev-promo-seed-34',
    eventCode: 'DG-PRO-9034',
    title: 'Jungle en Movistar Arena',
    directLineupDescription: 'Jungle',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-04-01',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Funk & Groove', 'Indie'],
    spotifyUrl: 'https://open.spotify.com/artist/59oA5WbbQvomJz2BuRG071',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb21f6e9ccd576bb2ef541a3fe',
    promoNote: 'CABA · Funk, soul y electrónica británica. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-35',
    eventCode: 'DG-PRO-9035',
    title: 'Louis Tomlinson en Movistar Arena',
    directLineupDescription: 'Louis Tomlinson',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-04-02',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Pop', 'Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCBSxVE6JoMg0WXvpm47OS3g',
    spotifyUrl: 'https://open.spotify.com/artist/57WHJIHrjOE3iAxpihhMnp',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5ebc39e1d45f466dd9f7d3411a3',
    promoNote: 'CABA · Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-36',
    eventCode: 'DG-PRO-9036',
    title: 'Pixies en Movistar Arena',
    directLineupDescription: 'Pixies',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-04-04',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Rock', 'Indie'],
    youtubeUrl: 'https://www.youtube.com/channel/UCEMVQmE2DNpGqdwJi7-o5LQ',
    spotifyUrl: 'https://open.spotify.com/artist/6zvul52xwTWzilBZl6BUbT',
    venuePhoto: 'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5eb419ffe5eb82b7460c76a986a',
    promoNote: 'CABA · Referentes del rock alternativo mundial. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-37',
    eventCode: 'DG-PRO-9037',
    title: 'Trueno en Movistar Arena',
    directLineupDescription: 'Trueno',
    directEventType: 'Recital',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-04-06',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Funk & Groove'],
    youtubeUrl: 'https://www.youtube.com/channel/UCR8xLrhLmZoMirYnjj4zEWg',
    spotifyUrl: 'https://open.spotify.com/artist/2x7PC78TmgqpEIjaGAZ0Oz',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb2315882f47bbd20b3b808232',
    promoNote: 'CABA · También función el 11 de abril. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-38',
    eventCode: 'DG-PRO-9038',
    title: 'Deep Purple en Movistar Arena',
    directLineupDescription: 'Deep Purple',
    directEventType: 'Recital Internacional',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-04-19',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UChFONkdHg3zrt3zaHmx1bKA',
    spotifyUrl: 'https://open.spotify.com/artist/568ZhdwyaiCyOGJRtNYhWf',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb0097f1c2830a6ecdda16d4de',
    promoNote: 'CABA · Leyendas del hard rock británico. Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-39',
    eventCode: 'DG-PRO-9039',
    title: 'Andrés Calamaro en Movistar Arena',
    directLineupDescription: 'Andrés Calamaro',
    directEventType: 'Recital',
    venueName: 'Movistar Arena',
    venueAddress: 'Humboldt 450, Villa Crespo, CABA',
    venueNeighborhood: 'Villa Crespo',
    date: '2027-05-01',
    startTime: '21:00',
    endTime: '23:30',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UC0vt8kHpp0gSmyV2a29hs1Q',
    spotifyUrl: 'https://open.spotify.com/artist/3tAICgiSR5PfYY4B8qsoAU',
    venuePhoto: 'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb46de1ff7aab6d657f7776229',
    promoNote: 'CABA · Entradas vía Movistar Arena.',
  },
  {
    id: 'ev-promo-seed-40',
    eventCode: 'DG-PRO-9040',
    title: "Marky Ramone's Blitzkrieg en Teatro Ópera La Plata",
    directLineupDescription: "Marky Ramone's Blitzkrieg",
    directEventType: 'Recital Internacional',
    venueName: 'Teatro Ópera La Plata',
    venueAddress: 'Calle 58 Nº 770 (entre 10 y 11), La Plata',
    venueNeighborhood: 'La Plata',
    date: '2027-05-05',
    startTime: '20:30',
    endTime: '23:00',
    targetGenres: ['Rock'],
    youtubeUrl: 'https://www.youtube.com/channel/UCk56rTZCSAR-yy7wfyQW-3w',
    spotifyUrl: 'https://open.spotify.com/artist/32a9EW1q6Wwx4SBdrNETpI',
    venuePhoto: 'https://i.scdn.co/image/ab6772690000c46c282c7c7fc4d5611f12c5dd00',
    promoNote: 'La Plata · Clásicos de los Ramones en vivo. Entradas vía Livepass.',
  },
  ...ADMIN_PROMO_CATALOG_2027_EXTRA,
];

const SEED_CREATED_AT = '2026-12-25T21:40:00.000Z';
const KNOWN_IG_PUBLISHED_DEFAULT_AT = '2026-12-30T12:00:00.000Z';

/**
 * Eventos ya verificados en la grilla real de @degiraoficial (capturas del 31/12/2026 y 01/01/2027:
 * 68 publicaciones en total, 65 eventos únicos y 3 duplicados: seed-41, seed-42 y seed-67).
 * Si Firestore todavía no tiene `instagramPublishedAt`, se hidrata con este respaldo
 * para bloquear reenvíos duplicados y reflejar `IG enviado` en todos los dispositivos.
 */
export const KNOWN_IG_PUBLISHED_SEED_IDS: ReadonlySet<string> = new Set<string>([
  'ev-promo-seed-03', // Rush · Fifty Something Tour
  'ev-promo-seed-04', // Festival Levitation Argentina
  'ev-promo-seed-05', // Festival Nacional de Folklore de Cosquín · 1ª Luna
  'ev-promo-seed-06', // Festival FARO 2027
  'ev-promo-seed-07', // La H no Murió en Auditorio Oeste
  'ev-promo-seed-08', // Cosquín Rock 2027 · Día 1
  'ev-promo-seed-09', // Mustafunk en Auditorio Oeste
  'ev-promo-seed-10', // Tan Biónica en Movistar Arena
  'ev-promo-seed-11', // Karol G en Estadio River Plate
  'ev-promo-seed-12', // Jack Johnson en Movistar Arena
  'ev-promo-seed-13', // María Becerra · Quimera Tour
  'ev-promo-seed-14', // Pitbull en Movistar Arena
  'ev-promo-seed-15', // Illya Kuryaki & The Valderramas · Noches del Lunario
  'ev-promo-seed-16', // Reik en Movistar Arena
  'ev-promo-seed-17', // Laura Pausini en Movistar Arena
  'ev-promo-seed-18', // Reik en Quality Arena
  'ev-promo-seed-19', // Maluma en Movistar Arena
  'ev-promo-seed-20', // Social Distortion en C Art Media
  'ev-promo-seed-21', // La K'onga en Anfiteatro Municipal
  'ev-promo-seed-22', // DENY en Estadio Obras
  'ev-promo-seed-23', // Foo Fighters en Estadio River Plate
  'ev-promo-seed-24', // Sin Bandera en Quality Arena
  'ev-promo-seed-25', // LP (Laura Pergolizzi) en Estadio Obras
  'ev-promo-seed-26', // Sin Bandera en Movistar Arena
  'ev-promo-seed-27', // Lali + Miranda! · Bailar o Morir Tour
  'ev-promo-seed-28', // Ludovico Einaudi en Movistar Arena
  'ev-promo-seed-29', // Alejandro Sanz en Movistar Arena
  'ev-promo-seed-30', // Serú Girán (David Lebón y Pedro Aznar)
  'ev-promo-seed-31', // El Kanka en Teatro Gran Rex
  'ev-promo-seed-32', // La Oreja de Van Gogh · Gira 30 Años
  'ev-promo-seed-33', // U2 + Beck en Estadio River Plate
  'ev-promo-seed-34', // Jungle en Movistar Arena
  'ev-promo-seed-35', // Louis Tomlinson en Movistar Arena
  'ev-promo-seed-36', // Pixies en Movistar Arena
  'ev-promo-seed-37', // Trueno en Movistar Arena
  'ev-promo-seed-38', // Deep Purple en Movistar Arena
  'ev-promo-seed-39', // Andrés Calamaro en Movistar Arena
  'ev-promo-seed-40', // Marky Ramone's Blitzkrieg en Teatro Ópera La Plata
  'ev-promo-seed-41', // Groove Metal Fest 2027 (⚠️ duplicado en IG)
  'ev-promo-seed-42', // Encuentro Metalero Solidario 2027 (⚠️ duplicado en IG)
  'ev-promo-seed-43', // Wayne Krantz en Bebop Club
  'ev-promo-seed-44', // Tributo a Michael Brecker en Thelonious
  'ev-promo-seed-45', // Camping Bariloche 2027 · Fecha 1
  'ev-promo-seed-46', // Festival de Jesús María · Noche Inaugural
  'ev-promo-seed-47', // Dominic Miller en Bebop Club · Summertime
  'ev-promo-seed-48', // Ekathe + Palta & The Mood en Niceto Club
  'ev-promo-seed-49', // Lucas Sequeira & la lovely band en Strummer Bar
  'ev-promo-seed-50', // Massacre Rave en Uniclub
  'ev-promo-seed-51', // Rockstar Fest en Club Lucille
  'ev-promo-seed-52', // Villanos y Pier en Makena
  'ev-promo-seed-53', // Rose Girls · Bailar o Morir en The Roxy Live
  'ev-promo-seed-54', // Guido Baucia Quartet en Thelonious
  'ev-promo-seed-55', // Boom Boom Kid en Niceto Club
  'ev-promo-seed-56', // Avatar en Teatro Flores
  'ev-promo-seed-57', // Geoff Tate en Teatro Vorterix
  'ev-promo-seed-58', // Dame tu mano 2027 · Shaila + Da-Skate + Asphix
  'ev-promo-seed-59', // Pablo Malaurie + El Hipnotizador Romántico + Katya Ninja
  'ev-promo-seed-63', // El Natty Combo Instrumental en La Tangente
  'ev-promo-seed-64', // Fiesta Clandestina · Eterna Inocencia + Loquero
  'ev-promo-seed-65', // Fiesta Ricotera XXL · Superlógico
  'ev-promo-seed-66', // The Beatles On Demand by The Shouts
  'ev-promo-seed-67', // Corey Harris en La Trastienda (⚠️ duplicado en IG)
  'ev-promo-seed-68', // Oasis Jam en The Roxy Bar
  'ev-promo-seed-69', // Soledad · 30 Años en Jesús María
  'ev-promo-seed-71', // Hellripper en Uniclub
]);

export const ADMIN_PROMO_CATALOG_EVENTS: EventProposal[] = CATALOG_ITEMS.map((item) => ({
  id: item.id,
  venueId: 'admin-promo',
  venueName: item.venueName,
  venueAddress: item.venueAddress,
  venueNeighborhood: item.venueNeighborhood,
  venuePhoto: item.venuePhoto || DEFAULT_EVENT_PHOTO,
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
  ...(item.youtubeUrl ? { youtubeUrl: item.youtubeUrl } : {}),
  ...(item.spotifyUrl ? { spotifyUrl: item.spotifyUrl } : {}),
  promoNote: item.promoNote,
  promoContributorName: 'Admin',
  promoContributedAt: SEED_CREATED_AT,
  demoLinks: [item.youtubeUrl, item.spotifyUrl].filter((u): u is string => Boolean(u)),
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
  lastActionActor: 'Admin',
  lastActionSummary: 'Recital real aportado por Admin para difusión en Cartelera',
  ...(KNOWN_IG_PUBLISHED_SEED_IDS.has(item.id)
    ? { instagramPublishedAt: KNOWN_IG_PUBLISHED_DEFAULT_AT }
    : {}),
}));

export const ADMIN_PROMO_CATALOG_IDS = new Set<string>(CATALOG_ITEMS.map((item) => item.id));

const SEED_BY_ID = new Map<string, EventProposal>(
  ADMIN_PROMO_CATALOG_EVENTS.map((ev) => [ev.id, ev])
);

const LEGACY_BROKEN_SPOTIFY_URLS = new Set<string>([
  'https://open.spotify.com/artist/0vgn3z8TJUy4eS0ti81Xas',
  'https://open.spotify.com/artist/1b9v9u3TjHzwibpzz6LlkE',
  'https://open.spotify.com/artist/6P26L7G9K8j4GqLq10n82i',
  'https://open.spotify.com/artist/1wZCY7ioVYmdCYpT8535yV',
  'https://open.spotify.com/artist/2xvbtkAMsvyj971hA3zZpx',
  'https://open.spotify.com/artist/06Q5VlSAku57lFzyME3HrM',
  'https://open.spotify.com/artist/27xW8xio9ck8gI87r6H9c2',
  'https://open.spotify.com/artist/0b1sfnJEXJSx8yOK4B4GjC',
  'https://open.spotify.com/artist/0omUvY0ewgjlwROm645Xm7',
  'https://open.spotify.com/search/El%20Kanka',
]);

const LEGACY_DUPLICATE_SPOTIFY_PHOTOS = new Set<string>([
  'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5ebe6797a9790d420f56e308f42',
  'https://image-cdn-ak.spotifycdn.com/image/ab6761610000e5ebe9ca5b96ca8e0b3587e0b4c7',
  'https://image-cdn-fa.spotifycdn.com/image/ab6761610000e5eb194e3f91e6c0c81e82ba4328',
  'https://i.scdn.co/image/ab6772690000c46c282c7c7fc4d5611f12c5dd00',
]);

export function hydrateAdminPromoSeedVisuals(events: EventProposal[]): EventProposal[] {
  let changed = false;
  const next = events.map((ev) => {
    const seed = SEED_BY_ID.get(ev.id);
    if (!seed) return ev;

    const currentPhoto = (ev.venuePhoto || '').trim();
    const needsPhotoUpgrade =
      !currentPhoto ||
      currentPhoto === DEFAULT_EVENT_PHOTO ||
      (LEGACY_DUPLICATE_SPOTIFY_PHOTOS.has(currentPhoto) && currentPhoto !== seed.venuePhoto);

    const currentYoutube = (ev.youtubeUrl || '').trim();
    const hasLegacyYoutubeSearch =
      isGenericSearchMusicUrl(currentYoutube) || isLegacyYouTubeHandleUrl(currentYoutube);
    const needsYoutubeUpgrade =
      hasLegacyYoutubeSearch || (!currentYoutube && Boolean(seed.youtubeUrl));

    const currentSpotify = (ev.spotifyUrl || '').trim();
    const hasLegacySpotifySearch =
      isGenericSearchMusicUrl(currentSpotify) || LEGACY_BROKEN_SPOTIFY_URLS.has(currentSpotify);
    const needsSpotifyUpgrade =
      hasLegacySpotifySearch || (!currentSpotify && Boolean(seed.spotifyUrl));

    const hasLegacyDemoLinks =
      Array.isArray(ev.demoLinks) &&
      ev.demoLinks.some(
        (u) =>
          isGenericSearchMusicUrl(u) ||
          isLegacyYouTubeHandleUrl(u) ||
          LEGACY_BROKEN_SPOTIFY_URLS.has((u || '').trim())
      );

    const needsIgPublishedBackfill =
      !ev.instagramPublishedAt?.trim() && KNOWN_IG_PUBLISHED_SEED_IDS.has(ev.id);

    if (
      !needsPhotoUpgrade &&
      !needsYoutubeUpgrade &&
      !needsSpotifyUpgrade &&
      !hasLegacyDemoLinks &&
      !needsIgPublishedBackfill
    ) {
      return ev;
    }

    changed = true;
    const nextYoutube = needsYoutubeUpgrade ? seed.youtubeUrl : ev.youtubeUrl;
    const nextSpotify = needsSpotifyUpgrade ? seed.spotifyUrl : ev.spotifyUrl;
    const cleanedDemoLinks = [nextYoutube, nextSpotify].filter(
      (u): u is string => Boolean(u && !isGenericSearchMusicUrl(u) && !LEGACY_BROKEN_SPOTIFY_URLS.has(u.trim()))
    );

    const updated: EventProposal = {
      ...ev,
      venuePhoto: needsPhotoUpgrade ? seed.venuePhoto : ev.venuePhoto,
      demoLinks:
        needsYoutubeUpgrade || needsSpotifyUpgrade || hasLegacyDemoLinks
          ? cleanedDemoLinks
          : ev.demoLinks,
      ...(needsIgPublishedBackfill
        ? { instagramPublishedAt: seed.instagramPublishedAt || KNOWN_IG_PUBLISHED_DEFAULT_AT }
        : {}),
    };
    if (needsYoutubeUpgrade) {
      if (nextYoutube) {
        updated.youtubeUrl = nextYoutube;
      } else {
        delete updated.youtubeUrl;
      }
    }
    if (needsSpotifyUpgrade) {
      if (nextSpotify) {
        updated.spotifyUrl = nextSpotify;
      } else {
        delete updated.spotifyUrl;
      }
    }
    return updated;
  });
  return changed ? next : events;
}

export function mergeAdminPromoCatalogEvents(
  events: EventProposal[],
  deletedSeedIds: ReadonlySet<string>
): EventProposal[] {
  const hydrated = hydrateAdminPromoSeedVisuals(events);
  const existingIds = new Set(hydrated.map((ev) => ev.id));
  const missing = ADMIN_PROMO_CATALOG_EVENTS.filter(
    (seed) => !existingIds.has(seed.id) && !deletedSeedIds.has(seed.id)
  );
  if (missing.length === 0) return hydrated;
  return [...hydrated, ...missing];
}
