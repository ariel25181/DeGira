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
