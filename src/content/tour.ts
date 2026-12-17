import type { Audience, ReservasTab } from './novedades.ts';

/** Subí este número para que todos vean de nuevo el tour (por ejemplo, tras un cambio grande). */
export const TOUR_VERSION = 2;

export const TOUR_STEP_DURATION_SEC = 14;
export const TOUR_TOTAL_DURATION_SEC = 56;

export interface TourStep {
  emoji: string;
  screenLabel: string;
  title: string;
  body: string;
  options: string[];
  narration: string;
  startSec: number;
  endSec: number;
  tab?: ReservasTab;
}

export const TOUR_VIDEO_URLS: Record<Audience, string> = {
  anfitrion: './tours/tour-anfitrion.mp4',
  musico: './tours/tour-musico.mp4',
  publico: './tours/tour-publico.mp4',
};

export const AUDIENCE_INFO: { id: Audience; emoji: string; label: string; desc: string }[] = [
  { id: 'anfitrion', emoji: '🍸', label: 'Soy anfitrión', desc: 'Tengo un espacio o sala y quiero programar música en vivo.' },
  { id: 'musico', emoji: '🎸', label: 'Soy músico o banda', desc: 'Quiero encontrar fechas, proponer shows y cobrar seguro.' },
  { id: 'publico', emoji: '🎟️', label: 'Soy público', desc: 'Quiero descubrir shows en vivo y reservar mi entrada.' },
];

export const TOUR: Record<Audience, TourStep[]> = {
  anfitrion: [
    {
      emoji: '📅',
      screenLabel: 'Pantalla 1 • Crear Evento',
      title: 'Creá eventos y elegí cómo pagar',
      body: 'Desde Convocatorias definís día, horario, capacidad y si pagás caché fijo, a la gorra o porcentaje de entradas.',
      options: [
        'Caché fijo garantizado o a la gorra (entrada gratis $0).',
        'Porcentaje de entradas según recaudación del show.',
        'El sistema evita superponer shows en el mismo local.',
      ],
      narration:
        'Pantalla uno, crear evento. Elegí fecha, local y modalidad económica: caché fijo, a la gorra o porcentaje de entradas.',
      startSec: 0,
      endSec: 14,
      tab: 'fechas',
    },
    {
      emoji: '🎸',
      screenLabel: 'Pantalla 2 • Oportunidades',
      title: 'Respondé oportunidades de músicos',
      body: 'Las bandas publican cuándo quieren tocar. Podés elegir tu local, proponer horario y enviar una oferta económica formal.',
      options: [
        'Seleccioná uno de tus locales habilitados para proponer.',
        'Aceptá la fecha pedida o sugerí día y horario alternativo.',
        'Negociá condiciones sin modificar el pedido original.',
      ],
      narration:
        'Pantalla dos, oportunidades de músicos. Explorá propuestas de bandas, elegí tu local y enviá una oferta de fecha y remuneración.',
      startSec: 14,
      endSec: 28,
      tab: 'reservas',
    },
    {
      emoji: '🎟️',
      screenLabel: 'Pantalla 3 • Cartelera y QR',
      title: 'Publicá en cartelera y validá QR',
      body: 'Los shows confirmados no salen al público hasta que activás Publicar en Cartelera. En puerta escaneás o validás códigos QR.',
      options: [
        'Control total: publicá en cartelera recién cuando esté listo.',
        'Cada reserva del público genera su código QR único.',
        'Checklist rápido de ingresos desde Puerta QR.',
      ],
      narration:
        'Pantalla tres, cartelera y puerta Q R. Publicá el show recién cuando esté confirmado y validá las entradas en puerta al instante.',
      startSec: 28,
      endSec: 42,
      tab: 'reservas',
    },
    {
      emoji: '📊',
      screenLabel: 'Pantalla 4 • Borderaux',
      title: 'Controlá tu Borderaux y Balance',
      body: 'Consultá en tiempo real cuántas entradas se reservaron, qué recaudó el show y cuál es el reparto acordado con la banda.',
      options: [
        'Detalle claro de entradas, modalidad y monto recaudado.',
        'Cálculo automático del reparto fijo o porcentual acordado.',
        'Historial de shows para repetir fechas exitosas.',
      ],
      narration:
        'Pantalla cuatro, borderaux y balance. Revisá entradas vendidas, recaudación total y el reparto acordado con cada banda.',
      startSec: 42,
      endSec: 56,
      tab: 'cuenta',
    },
  ],
  musico: [
    {
      emoji: '🔎',
      screenLabel: 'Pantalla 1 • Convocatorias',
      title: 'Postulate a fechas de anfitriones',
      body: 'En Convocatorias filtrás shows abiertos por barrio, género o remuneración y ves tus propuestas enviadas dentro de cada evento.',
      options: [
        'Filtrá por caché fijo, porcentaje de entradas o a la gorra.',
        'Enviá tu propuesta indicando tu disponibilidad y caché.',
        'Seguí el estado de tus postulaciones en el mismo evento.',
      ],
      narration:
        'Pantalla uno, convocatorias. Filtrá fechas abiertas por género o pago y postulate directo viendo tu estado en cada evento.',
      startSec: 0,
      endSec: 14,
      tab: 'explorar',
    },
    {
      emoji: '✨',
      screenLabel: 'Pantalla 2 • Oportunidad',
      title: 'Creá tu oportunidad para anfitriones',
      body: 'Si ya tenés fecha o show armado, creá una oportunidad para que los anfitriones te ofrezcan local, horario y condiciones.',
      options: [
        'Definí fecha deseada, duración, integrantes y técnica.',
        'Indicá si buscás caché fijo, a la gorra o porcentaje de entradas.',
        'Guardá como borrador o publicá para recibir ofertas.',
      ],
      narration:
        'Pantalla dos, crear oportunidad. Armá tu propuesta con fecha, técnica y modalidad de entrada para que los anfitriones te envíen ofertas.',
      startSec: 14,
      endSec: 28,
      tab: 'reservas',
    },
    {
      emoji: '🤝',
      screenLabel: 'Pantalla 3 • Acuerdos',
      title: 'Negociá y confirmá acuerdos',
      body: 'Cuando un anfitrión te envía una propuesta podés aceptarla, rechazarla o contraofertar hasta cerrar el show con total claridad.',
      options: [
        'Compará propuestas de varios anfitriones antes de elegir una.',
        'Hacé contraofertas de caché, porcentaje o fecha alternativa.',
        'El show queda confirmado recién cuando ambas partes acuerdan.',
      ],
      narration:
        'Pantalla tres, acuerdos. Compará ofertas de anfitriones, contraofertá condiciones y confirmá la fecha cuando ambos estén de acuerdo.',
      startSec: 28,
      endSec: 42,
      tab: 'reservas',
    },
    {
      emoji: '🎸',
      screenLabel: 'Pantalla 4 • Mi Perfil',
      title: 'Tu perfil artístico y reputación',
      body: 'Completá tu bio, enlaces de escucha y rider técnico para destacarte frente a los anfitriones y sumar reseñas verificadas.',
      options: [
        'Bio, géneros musicales e integrantes siempre visibles.',
        'Enlaces directos para que el anfitrión escuche tu proyecto.',
        'Historial de shows cumplidos y calificaciones del público.',
      ],
      narration:
        'Pantalla cuatro, mi perfil. Sumá tu biografía, enlaces y requerimientos técnicos para generar confianza y cerrar mejores fechas.',
      startSec: 42,
      endSec: 56,
      tab: 'cuenta',
    },
  ],
  publico: [
    {
      emoji: '🎶',
      screenLabel: 'Pantalla 1 • Cartelera',
      title: 'Explorá shows en cartelera',
      body: 'En Cartelera ves todos los recitales confirmados y publicados, con fecha, anfitrión, banda y modalidad de entrada.',
      options: [
        'Filtrá por barrio, género musical o entrada gratuita.',
        'Identificá al instante si es anticipada, gratis o a la gorra.',
        'Solo aparecen shows confirmados y habilitados por el anfitrión.',
      ],
      narration:
        'Pantalla uno, cartelera. Descubrí recitales confirmados cerca tuyo filtrando por barrio, género musical o entrada a la gorra.',
      startSec: 0,
      endSec: 14,
      tab: 'cartelera',
    },
    {
      emoji: '🎟️',
      screenLabel: 'Pantalla 2 • Reservar',
      title: 'Mirá el detalle y reservá lugar',
      body: 'Tocá cualquier show para ver dirección, horario, cupos disponibles y reservar tu entrada o mesa en segundos.',
      options: [
        'Consultá precio, descripción de la banda y horario de puerta.',
        'Elegí cantidad de entradas o lugares para tu grupo.',
        'Confirmá tu reserva en un paso sin trámites complicados.',
      ],
      narration:
        'Pantalla dos, detalle y reserva. Consultá el horario, la dirección del espacio y reservá tus entradas en pocos segundos.',
      startSec: 14,
      endSec: 28,
      tab: 'cartelera',
    },
    {
      emoji: '📱',
      screenLabel: 'Pantalla 3 • Tus Códigos QR',
      title: 'Llevá tu QR en Mi Perfil',
      body: 'Todas tus reservas quedan guardadas en Mi Perfil con su código listo para presentar al llegar al espacio.',
      options: [
        'Acceso rápido a tus próximas salidas y reservas activas.',
        'Código QR individual para validar rápido en la entrada.',
        'Podés cancelar si no podés ir para liberar el cupo.',
      ],
      narration:
        'Pantalla tres, tus códigos Q R. Desde mi perfil accedés a tus reservas activas para mostrar el código al llegar al espacio.',
      startSec: 28,
      endSec: 42,
      tab: 'reservas',
    },
    {
      emoji: '⭐',
      screenLabel: 'Pantalla 4 • Reseñas',
      title: 'Calificá el show y guardá favoritos',
      body: 'Después de cada recital podés dejar tu reseña sobre el anfitrión y la banda para ayudar a toda la comunidad.',
      options: [
        'Marcá eventos o bandas para no perderte próximas fechas.',
        'Compartí el link de la app o invitá amigos al show.',
        'Reseñas reales de espectadores después de cada noche.',
      ],
      narration:
        'Pantalla cuatro, reseñas y favoritos. Guardá tus recitales preferidos y dejá tu opinión después de cada show en vivo.',
      startSec: 42,
      endSec: 56,
      tab: 'favoritos',
    },
  ],
};

