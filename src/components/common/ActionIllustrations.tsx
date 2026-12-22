import React from 'react';

interface IllustrationProps {
  className?: string;
}

/**
 * Illustrated music bar / live venue façade for Step 1 (Seleccionar local).
 */
export const VenueStageIllustration: React.FC<IllustrationProps> = ({
  className = 'w-11 h-11',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="6" y="18" width="36" height="24" rx="4" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.8" />
    <path d="M4 19C4 14.5 7.5 11 12 11H36C40.5 11 44 14.5 44 19H4Z" fill="#F59E0B" />
    <path d="M10 11L8 19M18 11L17 19M30 11L31 19M38 11L40 19" stroke="#78350F" strokeWidth="1.6" strokeLinecap="round" />
    <rect x="19" y="27" width="10" height="15" rx="2" fill="#FDE68A" />
    <circle cx="26.5" cy="34.5" r="1.2" fill="#92400E" />
    <rect x="9.5" y="26" width="6.5" height="7" rx="1.5" fill="#38BDF8" fillOpacity="0.85" />
    <rect x="32" y="26" width="6.5" height="7" rx="1.5" fill="#38BDF8" fillOpacity="0.85" />
    <circle cx="38" cy="7" r="2.2" fill="#FBBF24" />
    <path d="M40.2 7V2.5L44 1.5V5.5" stroke="#FBBF24" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="42" cy="6" r="1.8" fill="#FBBF24" />
  </svg>
);

/**
 * Illustrated live-event calendar card with stage spotlight and plus star (Crear evento).
 */
export const CreateEventIllustration: React.FC<IllustrationProps> = ({
  className = 'w-11 h-11',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="6" y="10" width="32" height="32" rx="5" fill="#0F172A" stroke="#78350F" strokeWidth="1.8" />
    <path d="M6 15C6 12.2386 8.23858 10 11 10H33C35.7614 10 38 12.2386 38 15V19H6V15Z" fill="#78350F" />
    <rect x="13" y="6" width="3.5" height="7" rx="1.75" fill="#FEF3C7" />
    <rect x="27.5" y="6" width="3.5" height="7" rx="1.75" fill="#FEF3C7" />
    <rect x="11" y="24" width="6" height="5" rx="1.2" fill="#FBBF24" />
    <rect x="19" y="24" width="6" height="5" rx="1.2" fill="#334155" />
    <rect x="27" y="24" width="6" height="5" rx="1.2" fill="#334155" />
    <rect x="11" y="32" width="6" height="5" rx="1.2" fill="#334155" />
    <rect x="19" y="32" width="6" height="5" rx="1.2" fill="#F59E0B" />
    <circle cx="37" cy="35" r="8.5" fill="#10B981" stroke="#0F172A" strokeWidth="2" />
    <path d="M37 31V39M33 35H41" stroke="#ECFDF5" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

/**
 * Illustrated acoustic/electric guitar with warm soundwaves (Consultar propuestas de músicos / Oportunidades).
 */
export const MusicianProposalsIllustration: React.FC<IllustrationProps> = ({
  className = 'w-11 h-11',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M30 8L37 15" stroke="#FBBF24" strokeWidth="2" strokeLinecap="round" />
    <path d="M32 6L40 14L38 16L30 8L32 6Z" fill="#B45309" />
    <path d="M31 15L21 25" stroke="#FDE68A" strokeWidth="3.2" strokeLinecap="round" />
    <path
      d="M19.5 21.5C22.5 21.5 25.5 24 25.5 27.5C25.5 30 23.5 31.2 22.8 32.8C22 34.5 22.5 37.2 20 39.5C17 42.3 11.2 42 8.2 38.8C5.2 35.6 5.2 30 8.2 27.2C10.5 25 13 25.5 14.8 24.8C16.2 24.2 17 21.5 19.5 21.5Z"
      fill="#F59E0B"
      stroke="#FEF3C7"
      strokeWidth="1.5"
    />
    <circle cx="15.5" cy="31.5" r="3.4" fill="#451A03" />
    <rect x="9.5" y="34.5" width="6" height="2" rx="1" transform="rotate(42 9.5 34.5)" fill="#451A03" />
    <path d="M34 25C36.5 27.5 36.5 31.5 34 34" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
    <path d="M38.5 22C42.5 26 42.5 33 38.5 37" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.7" />
    <circle cx="12" cy="12" r="2.2" fill="#38BDF8" />
    <path d="M14.2 12V7.5L18 6.5V10.5" stroke="#38BDF8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="16" cy="11" r="1.8" fill="#38BDF8" />
  </svg>
);

/**
 * Illustrated vintage stage microphone with warm spotlight arcs (Convocatorias / Mis eventos creados).
 */
export const CallsSearchIllustration: React.FC<IllustrationProps> = ({
  className = 'w-11 h-11',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="18" y="6" width="12" height="20" rx="6" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1.6" />
    <path d="M19 12H29M19 16H29M19 20H29" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M13 21C13 27.0751 17.9249 32 24 32C30.0751 32 35 27.0751 35 21" stroke="#E2E8F0" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M24 32V40M17 40H31" stroke="#E2E8F0" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M9.5 13C7.5 15.5 7.5 19.5 9.5 22" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.85" />
    <path d="M38.5 13C40.5 15.5 40.5 19.5 38.5 22" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.85" />
    <path d="M5.5 10C2.5 14 2.5 21 5.5 25" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.45" />
    <path d="M42.5 10C45.5 14 45.5 21 42.5 25" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.45" />
  </svg>
);

/**
 * Illustrated live concert ticket with spotlight star (Crear evento directo).
 */
export const DirectEventIllustration: React.FC<IllustrationProps> = ({
  className = 'w-11 h-11',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <g transform="rotate(-8 24 24)">
      <path
        d="M6 16C6 13.7909 7.79086 12 10 12H38C40.2091 12 42 13.7909 42 16V20.5C40.067 20.5 38.5 22.067 38.5 24C38.5 25.933 40.067 27.5 42 27.5V32C42 34.2091 40.2091 36 38 36H10C7.79086 36 6 34.2091 6 32V27.5C7.933 27.5 9.5 25.933 9.5 24C9.5 22.067 7.933 20.5 6 20.5V16Z"
        fill="#059669"
        stroke="#A7F3D0"
        strokeWidth="1.6"
      />
      <path d="M30 13V35" stroke="#A7F3D0" strokeWidth="1.4" strokeDasharray="2.5 2.5" />
      <path
        d="M18.5 18.5L20.1 21.8L23.7 22.3L21.1 24.8L21.7 28.4L18.5 26.7L15.3 28.4L15.9 24.8L13.3 22.3L16.9 21.8L18.5 18.5Z"
        fill="#FEF08A"
      />
      <circle cx="35" cy="21" r="1.4" fill="#ECFDF5" />
      <circle cx="35" cy="27" r="1.4" fill="#ECFDF5" />
    </g>
  </svg>
);

/**
 * Illustrated stage artist / vinyl disc badge for Musician Step 1.
 */
export const MusicianProfileIllustration: React.FC<IllustrationProps> = ({
  className = 'w-11 h-11',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="24" cy="24" r="18" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.8" />
    <circle cx="24" cy="24" r="12" fill="#0F172A" stroke="#334155" strokeWidth="1.2" />
    <circle cx="24" cy="24" r="6" fill="#F59E0B" />
    <circle cx="24" cy="24" r="2" fill="#0F172A" />
    <path d="M12 16C14 12.5 17.5 10 21.5 9.2" stroke="#FDE68A" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.6" />
    <circle cx="36" cy="11" r="2.2" fill="#34D399" />
    <path d="M38.2 11V6L42 5V9.5" stroke="#34D399" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="40" cy="10" r="1.8" fill="#34D399" />
  </svg>
);

/**
 * Illustrated glowing stage note / marquee for "Tu propuesta / Título".
 */
export const TitleNoteIllustration: React.FC<IllustrationProps> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="7" y="10" width="34" height="28" rx="5" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.8" />
    <rect x="13" y="16" width="14" height="3.2" rx="1.6" fill="#FDE68A" />
    <rect x="13" y="23" width="22" height="3" rx="1.5" fill="#475569" />
    <rect x="13" y="29.5" width="15" height="3" rx="1.5" fill="#475569" />
    <circle cx="35" cy="14" r="5" fill="#F59E0B" />
    <path d="M33.5 16.2L35 12L36.5 16.2M34 15H36" stroke="#0F172A" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="33" cy="31" r="2.2" fill="#34D399" />
    <path d="M35.2 31V24L40 22.5V28.5" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="38" cy="29.5" r="2" fill="#34D399" />
  </svg>
);

/**
 * Illustrated vintage guitar amplifier for "Equipamiento / Rider técnico".
 */
export const GuitarAmpIllustration: React.FC<IllustrationProps> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="6" y="11" width="36" height="29" rx="5" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.8" />
    <path d="M16 11V8C16 6.89543 16.8954 6 18 6H30C31.1046 6 32 6.89543 32 8V11" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" />
    <rect x="10" y="15" width="28" height="6" rx="2" fill="#0F172A" stroke="#334155" strokeWidth="1.2" />
    <circle cx="15" cy="18" r="1.6" fill="#FBBF24" />
    <circle cx="21" cy="18" r="1.6" fill="#FBBF24" />
    <circle cx="27" cy="18" r="1.6" fill="#34D399" />
    <circle cx="33" cy="18" r="1.5" fill="#EF4444" />
    <rect x="10" y="24" width="28" height="12" rx="3" fill="#0F172A" stroke="#78350F" strokeWidth="1.4" />
    <circle cx="18" cy="30" r="4" stroke="#F59E0B" strokeWidth="1.4" strokeDasharray="2 2" />
    <circle cx="30" cy="30" r="4" stroke="#F59E0B" strokeWidth="1.4" strokeDasharray="2 2" />
    <circle cx="18" cy="30" r="1.4" fill="#FDE68A" />
    <circle cx="30" cy="30" r="1.4" fill="#FDE68A" />
  </svg>
);

/**
 * Illustrated headphones with glowing soundwave link for "Links de demos / Música".
 */
export const MusicLinksIllustration: React.FC<IllustrationProps> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M10 27V22C10 14.268 16.268 8 24 8C31.732 8 38 14.268 38 22V27" stroke="#E2E8F0" strokeWidth="2.8" strokeLinecap="round" />
    <rect x="7" y="24" width="8" height="14" rx="4" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.4" />
    <rect x="33" y="24" width="8" height="14" rx="4" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.4" />
    <circle cx="24" cy="27" r="7" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.8" />
    <path d="M22 23.5L28 27L22 30.5V23.5Z" fill="#34D399" />
  </svg>
);

/**
 * Illustrated glowing date calendar with clock badge for "Fechas y horarios".
 */
export const CalendarClockIllustration: React.FC<IllustrationProps> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="6" y="10" width="30" height="30" rx="5" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.7" />
    <path d="M6 15C6 12.2386 8.23858 10 11 10H31C33.7614 10 36 12.2386 36 15V19H6V15Z" fill="#F59E0B" />
    <rect x="12" y="6" width="3.5" height="7" rx="1.75" fill="#FEF3C7" />
    <rect x="26.5" y="6" width="3.5" height="7" rx="1.75" fill="#FEF3C7" />
    <rect x="11" y="24" width="6" height="5" rx="1.2" fill="#FDE68A" />
    <rect x="19" y="24" width="6" height="5" rx="1.2" fill="#334155" />
    <rect x="11" y="31" width="6" height="5" rx="1.2" fill="#334155" />
    <circle cx="35" cy="34" r="8.5" fill="#0F172A" stroke="#34D399" strokeWidth="2" />
    <path d="M35 29.5V34L38 36" stroke="#34D399" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * Illustrated golden coin & stage ticket for "Modalidad de pago y entradas".
 */
export const PaymentCoinIllustration: React.FC<IllustrationProps> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="6" y="14" width="29" height="20" rx="4" fill="#059669" stroke="#A7F3D0" strokeWidth="1.6" />
    <circle cx="20.5" cy="24" r="5" fill="#065F46" stroke="#A7F3D0" strokeWidth="1.4" />
    <path d="M11 20H13M11 28H13" stroke="#ECFDF5" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="33" cy="31" r="9.5" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.8" />
    <path d="M33 25.5V36.5M35.5 28C35.5 27 34.4 26.5 33 26.5C31.5 26.5 30.5 27.2 30.5 28.4C30.5 31 35.5 30.5 35.5 33.4C35.5 34.7 34.4 35.5 33 35.5C31.5 35.5 30.4 34.8 30.4 33.8" stroke="#451A03" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/**
 * Illustrated glowing location pin with stage roof for "Lugar y capacidad".
 */
export const LocationStageIllustration: React.FC<IllustrationProps> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <ellipse cx="24" cy="40" rx="14" ry="4" fill="#0F172A" stroke="#334155" strokeWidth="1.4" />
    <path
      d="M24 6C16.8203 6 11 11.8203 11 19C11 27.5 24 39 24 39C24 39 37 27.5 37 19C37 11.8203 31.1797 6 24 6Z"
      fill="#1E293B"
      stroke="#F59E0B"
      strokeWidth="2"
    />
    <circle cx="24" cy="19" r="7" fill="#F59E0B" />
    <circle cx="22.8" cy="21" r="1.8" fill="#0F172A" />
    <path d="M24.6 21V15.5L28 14.5V18.5" stroke="#0F172A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="26.5" cy="19.2" r="1.5" fill="#0F172A" />
  </svg>
);

/**
 * Illustrated backstage pass badge for spectator personal data and profile onboarding.
 */
export const UserPassIllustration: React.FC<IllustrationProps> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="9" y="11" width="30" height="30" rx="6" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.8" />
    <rect x="18" y="6" width="12" height="7" rx="3" fill="#0F172A" stroke="#F59E0B" strokeWidth="1.6" />
    <circle cx="24" cy="22" r="5" fill="#F59E0B" />
    <path d="M15 35C15 30.8 19 28.5 24 28.5C29 28.5 33 30.8 33 35" stroke="#38BDF8" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="36" cy="14" r="4" fill="#10B981" stroke="#0F172A" strokeWidth="1.5" />
    <path d="M34.5 14L35.6 15.1L37.8 12.9" stroke="#0F172A" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * Illustrated vinyl record with heart accent for favorite music genres.
 */
export const VinylHeartIllustration: React.FC<IllustrationProps> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="22" cy="24" r="16" fill="#0F172A" stroke="#F59E0B" strokeWidth="1.8" />
    <circle cx="22" cy="24" r="11" stroke="#334155" strokeWidth="1.4" strokeDasharray="6 4" />
    <circle cx="22" cy="24" r="6" fill="#F59E0B" />
    <circle cx="22" cy="24" r="2" fill="#0F172A" />
    <path
      d="M36 16C36 13.8 37.8 12 39.8 12C41.1 12 42.1 12.7 42.6 13.6C43.1 12.7 44.1 12 45.4 12C47.4 12 49 13.8 49 16C49 19.5 42.6 23 42.6 23C42.6 23 36 19.5 36 16Z"
      transform="translate(-4 0) scale(0.95)"
      fill="#FB7185"
      stroke="#0F172A"
      strokeWidth="1.4"
    />
  </svg>
);


