import type { EventProposal } from '../types/index.ts';
import { formatDateBA } from './bookingLogic.ts';
import {
  resolvePromoContributedDateLabel,
  resolvePromoContributorName,
} from './promoAttribution.ts';
import { getDownloadURL, ref, uploadString } from 'firebase/storage';
import { storage } from '../lib/firebase.ts';
import { resolveEventPhotoUrl, DEFAULT_EVENT_PHOTO } from './eventPhoto.ts';
import { resolveEventEntryType } from './eventEntryType.ts';
import { resolveEventMusicLinks } from './musicLinks.ts';
import { resolveEventTicketLink } from './ticketLinks.ts';

export const INSTAGRAM_HANDLE = 'degiraoficial';
export const INSTAGRAM_PROFILE_URL = `https://www.instagram.com/${INSTAGRAM_HANDLE}/`;

function toHashtagToken(raw: string): string {
  const firstSegment = raw.split(/[/(,]/)[0] || '';
  const cleaned = firstSegment
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  if (!cleaned) return '';
  const token = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
  return token.length >= 2 && token.length <= 28 ? `#${token}` : '';
}

function buildInstagramHashtags(event: EventProposal, isFree: boolean): string {
  const tags: string[] = [
    '#DeGira',
    '#Recitales',
    '#MusicaEnVivo',
    '#EventosDeMusica',
    '#RecitalesBA',
    '#BuenosAiresMusica',
    '#AgendaCultural',
    '#SalirEnBuenosAires',
  ];

  const locationTag = event.venueNeighborhood ? toHashtagToken(event.venueNeighborhood) : '';
  if (locationTag) {
    tags.push(locationTag);
  }
  const locationText = `${event.venueNeighborhood || ''} ${event.venueAddress || ''}`.toUpperCase();
  if (locationText.includes('CABA')) {
    tags.push('#CABA');
  }
  if (isFree) {
    tags.push('#RecitalesGratis');
  }

  const seen = new Set<string>();
  return tags
    .filter((tag) => {
      const key = tag.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(' ');
}

export function buildInstagramCaption(event: EventProposal): string {
  const contributor = resolvePromoContributorName(event);
  const contributedDate = resolvePromoContributedDateLabel(event);
  const entryInfo = resolveEventEntryType(event);

  const musicLinks = resolveEventMusicLinks(event);
  const ticketLink = resolveEventTicketLink(event);
  const hashtags = buildInstagramHashtags(event, entryInfo.type === 'gratis');

  const lines = [
    `🎶 ${event.title}`,
    event.directLineupDescription ? `🎸 ${event.directLineupDescription}` : '',
    `📅 ${formatDateBA(event.date)} · ${event.startTime} hs${event.endTime ? ` a ${event.endTime} hs` : ''}`,
    `📍 ${event.venueName}${event.venueNeighborhood ? ` (${event.venueNeighborhood})` : ''}`,
    event.venueAddress ? `🗺️ ${event.venueAddress}` : '',
    `🎟️ Entrada: ${entryInfo.label}`,
    event.promoNote ? `\nℹ️ ${event.promoNote}` : '',
    ticketLink ? `\n🎫 Entradas (${ticketLink.label}): ${ticketLink.url}` : '',
    musicLinks.youtubeUrl ? `${ticketLink ? '' : '\n'}▶️ YouTube: ${musicLinks.youtubeUrl}` : '',
    musicLinks.spotifyUrl ? `🎧 Spotify: ${musicLinks.spotifyUrl}` : '',
    `\n📢 Solo difusión · Aportado por ${contributor}${contributedDate ? ` (${contributedDate})` : ''}`,
    `🔗 Más fechas en el link de la bio · @${INSTAGRAM_HANDLE}`,
    `\n${hashtags}`,
  ].filter(Boolean);

  return lines.join('\n').slice(0, 2200);
}

export interface ReelRockTrackOption {
  id: 'rock-power-120' | 'rock-blues-96' | 'rock-punk-148' | 'none';
  label: string;
  description: string;
  previewUrl?: string;
}

export const REEL_ROCK_TRACKS: ReelRockTrackOption[] = [
  {
    id: 'rock-power-120',
    label: 'Estadio Power Rock',
    description: 'Riff potente con batería al palo · 120 BPM',
    previewUrl: '/audio/rock-power-120.mp3',
  },
  {
    id: 'rock-blues-96',
    label: 'Blues Rock de Bar',
    description: 'Shuffle porteño con guitarra crunch · 96 BPM',
    previewUrl: '/audio/rock-blues-96.mp3',
  },
  {
    id: 'rock-punk-148',
    label: 'Garage / Punk Vivo',
    description: 'Energía rápida de sótano rockero · 148 BPM',
    previewUrl: '/audio/rock-punk-148.mp3',
  },
  {
    id: 'none',
    label: 'Sin música (para Instagram)',
    description: 'MP4 limpio listo para sumar un tema real en Instagram',
  },
];

export function buildReelScript(event: EventProposal): string {
  const entryInfo = resolveEventEntryType(event);
  const lineup = (event.directLineupDescription || '').trim();
  const venue = event.venueName || 'vivo';
  const barrio = event.venueNeighborhood ? ` en ${event.venueNeighborhood}` : '';
  const dateLabel = formatDateBA(event.date);
  const timeLabel = event.startTime ? ` a las ${event.startTime}` : '';
  const entryLine =
    entryInfo.type === 'gratis'
      ? '¡Y encima es entrada gratis, loco!'
      : entryInfo.type === 'con_entrada'
      ? 'Sacá tu entrada antes de que vuele.'
      : 'Agendátelo ya.';

  const parts = [
    `¡Atención gente del rock!`,
    `${event.title}${lineup && !event.title.toLowerCase().includes(lineup.toLowerCase()) ? `, con ${lineup}` : ''}.`,
    `El ${dateLabel}${timeLabel}, en ${venue}${barrio}.`,
    entryLine,
    `Seguí a DeGira Oficial para enterarte de todas las fechas en vivo.`,
    `¡Nos vemos ahí, a puro volumen!`,
  ];
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 580);
}

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export function formatMonthLabelEs(monthKey: string): string {
  const m = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthKey;
  const year = m[1];
  const monthIdx = parseInt(m[2], 10) - 1;
  const name = MONTH_NAMES_ES[monthIdx] || m[2];
  return `${name} ${year}`;
}

export function buildMonthlyReelScript(
  monthKey: string,
  events: EventProposal[],
  totalMonthEvents?: number
): string {
  const monthLabel = formatMonthLabelEs(monthKey);
  const count = totalMonthEvents && totalMonthEvents > events.length ? totalMonthEvents : events.length;
  const highlights = events
    .slice(0, 5)
    .map((ev) => {
      const shortTitle = ev.title.split(' en ')[0].trim();
      return ev.venueName ? `${shortTitle} en ${ev.venueName}` : shortTitle;
    })
    .filter(Boolean);

  const highlightsLine =
    highlights.length > 0
      ? `Entre los shows que se vienen: ${highlights.join(', ')}.`
      : '';

  const parts = [
    `¡Atención gente del rock y la música en vivo!`,
    `Llegó la agenda de ${monthLabel} en DeGira Oficial.`,
    count > 0
      ? `Tenés ${count} ${count === 1 ? 'fecha cargada' : 'fechas cargadas'} para salir a vibrar.`
      : '',
    highlightsLine,
    `Mirá el calendario completo, escuchá a las bandas y fijate dónde sacar entradas en degira punto onrender punto com.`,
    `Seguí a DeGira Oficial y nos vemos frente al escenario.`,
  ];
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 820);
}

export function buildMonthlyReelCaption(
  monthKey: string,
  events: EventProposal[],
  totalMonthEvents?: number
): string {
  const monthLabel = formatMonthLabelEs(monthKey);
  const count = totalMonthEvents && totalMonthEvents > events.length ? totalMonthEvents : events.length;
  const lines = [
    `🔥 AGENDA DE ${monthLabel.toUpperCase()} · ${count} ${count === 1 ? 'fecha en vivo' : 'fechas en vivo'}`,
    '',
    ...events.slice(0, 10).map((ev) => {
      const dayPart = ev.date ? ev.date.slice(8, 10) : '';
      return `• ${dayPart ? `${dayPart}: ` : ''}${ev.title}${ev.venueName && !ev.title.includes(ev.venueName) ? ` · ${ev.venueName}` : ''}`;
    }),
    count > 10 ? `... ¡y ${count - 10} fechas más en la cartelera!` : '',
    '',
    '📲 Entrá a degira.onrender.com para ver horarios, lugares, música y links reales de entradas.',
    `🎵 Seguí a @${INSTAGRAM_HANDLE} para no perderte ninguna fecha.`,
    '',
    `#DeGira #Agenda${monthLabel.replace(/\s+/g, '')} #MusicaEnVivo #RecitalesArgentina #RockNacional #AgendaCultural`,
  ];
  return lines.filter((l, i, arr) => l !== '' || arr[i - 1] !== '').join('\n').trim().slice(0, 2100);
}

export async function compressFlyerForReel(dataUrl: string, targetW = 720, targetH = 900): Promise<string> {
  if (typeof document === 'undefined') return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, targetW, targetH);
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (targetW - w) / 2, (targetH - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function renderMonthlyReelCoverDataUrl(
  monthKey: string,
  totalEvents: number
): string | null {
  if (typeof document === 'undefined') return null;
  const W = 720;
  const H = 900;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#09090b');
  grad.addColorStop(0.45, '#1e1b4b');
  grad.addColorStop(1, '#3b0764');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle stage spotlight glow
  const glow = ctx.createRadialGradient(W / 2, H * 0.42, 40, W / 2, H * 0.42, 380);
  glow.addColorStop(0, 'rgba(251, 191, 36, 0.30)');
  glow.addColorStop(0.55, 'rgba(236, 72, 153, 0.14)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Decorative top pill
  ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 140, 180, 280, 48, 24);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('AGENDA MENSUAL', W / 2, 211);

  const monthLabel = formatMonthLabelEs(monthKey).toUpperCase();
  const [mName, mYear] = monthLabel.split(' ');
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 78px system-ui, -apple-system, sans-serif';
  ctx.fillText(mName || monthLabel, W / 2, 365);

  if (mYear) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 66px system-ui, -apple-system, sans-serif';
    ctx.fillText(mYear, W / 2, 442);
  }

  // Divider
  ctx.fillStyle = 'rgba(244, 114, 182, 0.75)';
  ctx.fillRect(W / 2 - 90, 492, 180, 4);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${totalEvents} ${totalEvents === 1 ? 'FECHA EN VIVO' : 'FECHAS EN VIVO'}`,
    W / 2,
    562
  );

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Recitales · Festivales · Bares · Entradas', W / 2, 608);

  ctx.fillStyle = '#f472b6';
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(`@${INSTAGRAM_HANDLE}`, W / 2, 745);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  ctx.fillText('degira.onrender.com', W / 2, 785);

  return canvas.toDataURL('image/jpeg', 0.85);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1).trimEnd()}…` : last;
  }
  return lines;
}

function loadCorsImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = src;
  });
}

export async function renderInstagramFlyerDataUrl(
  event: EventProposal,
  format: 'image/png' | 'image/jpeg' = 'image/png'
): Promise<{ dataUrl: string; usedRemotePhoto: boolean }> {
  const WIDTH = 1080;
  const HEIGHT = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el generador de flyers.');
  }

  // Dark concert backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, '#020617');
  bg.addColorStop(0.5, '#0f172a');
  bg.addColorStop(1, '#083344');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Accent glow
  const glow = ctx.createRadialGradient(WIDTH * 0.85, 180, 40, WIDTH * 0.85, 180, 520);
  glow.addColorStop(0, 'rgba(34, 211, 238, 0.28)');
  glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glow2 = ctx.createRadialGradient(180, 1180, 30, 180, 1180, 480);
  glow2.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
  glow2.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Load band photo with CORS fallback
  const photoUrl = resolveEventPhotoUrl(event.venuePhoto, DEFAULT_EVENT_PHOTO);
  const img = await loadCorsImage(photoUrl);
  let usedRemotePhoto = false;

  const photoX = 56;
  const photoY = 148;
  const photoW = WIDTH - 112;
  const photoH = 740;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 40);
  ctx.clip();

  if (img && img.width > 0 && img.height > 0) {
    try {
      const imgAspect = img.width / img.height;
      const boxAspect = photoW / photoH;
      let drawW = photoW;
      let drawH = photoH;
      let offsetX = photoX;
      let offsetY = photoY;

      if (imgAspect > boxAspect) {
        drawW = photoH * imgAspect;
        offsetX = photoX - (drawW - photoW) / 2;
      } else {
        drawH = photoW / imgAspect;
        offsetY = photoY - (drawH - photoH) * 0.16;
      }
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
      // Verify canvas isn't tainted
      canvas.toDataURL('image/png');
      usedRemotePhoto = true;
    } catch {
      const fb = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
      fb.addColorStop(0, '#1e293b');
      fb.addColorStop(1, '#0f172a');
      ctx.fillStyle = fb;
      ctx.fillRect(photoX, photoY, photoW, photoH);
    }
  } else {
    const fb = ctx.createLinearGradient(photoX, photoY, photoX + photoW, photoY + photoH);
    fb.addColorStop(0, '#1e293b');
    fb.addColorStop(1, '#0f172a');
    ctx.fillStyle = fb;
    ctx.fillRect(photoX, photoY, photoW, photoH);
  }

  // Deep top & bottom scrims so overlaid text and links are crisp on any photo
  const topVig = ctx.createLinearGradient(0, photoY, 0, photoY + 130);
  topVig.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  topVig.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = topVig;
  ctx.fillRect(photoX, photoY, photoW, 130);

  const vig = ctx.createLinearGradient(0, photoY + photoH * 0.42, 0, photoY + photoH);
  vig.addColorStop(0, 'rgba(2, 6, 23, 0)');
  vig.addColorStop(0.55, 'rgba(2, 6, 23, 0.78)');
  vig.addColorStop(1, 'rgba(2, 6, 23, 0.96)');
  ctx.fillStyle = vig;
  ctx.fillRect(photoX, photoY, photoW, photoH);

  // Overlaid entry type pill at top-right of photo (GRATIS / CON ENTRADA / CONSULTAR)
  const entryInfo = resolveEventEntryType(event);
  const entryBadgeText = entryInfo.shortLabel.toUpperCase();
  ctx.font = '800 21px system-ui, -apple-system, sans-serif';
  const entryBadgeW = ctx.measureText(entryBadgeText).width + 40;
  ctx.fillStyle =
    entryInfo.type === 'gratis'
      ? 'rgba(16, 185, 129, 0.96)'
      : entryInfo.type === 'con_entrada'
      ? 'rgba(251, 191, 36, 0.96)'
      : 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle =
    entryInfo.type === 'gratis'
      ? 'rgba(110, 231, 183, 0.9)'
      : entryInfo.type === 'con_entrada'
      ? 'rgba(253, 230, 138, 0.9)'
      : 'rgba(148, 163, 184, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(photoX + photoW - 28 - entryBadgeW, photoY + 26, entryBadgeW, 44, 22);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = entryInfo.type === 'sin_confirmar' ? '#e2e8f0' : '#020617';
  ctx.fillText(entryBadgeText, photoX + photoW - 28 - entryBadgeW + 20, photoY + 55);

  // Overlaid Date, Venue/Address, Promo details & Links row inside photo bottom
  const overlayPadX = photoX + 34;
  const overlayMaxW = photoW - 68;

  // Date & time pill
  const dateLabel = `${formatDateBA(event.date)}  ·  ${event.startTime}${event.endTime ? `–${event.endTime}` : ''} hs`;
  ctx.font = '800 28px system-ui, -apple-system, sans-serif';
  const datePillW = Math.min(ctx.measureText(dateLabel).width + 44, overlayMaxW);
  const datePillY = photoY + photoH - 252;
  ctx.fillStyle = 'rgba(245, 158, 11, 0.96)';
  ctx.beginPath();
  ctx.roundRect(overlayPadX, datePillY, datePillW, 52, 16);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.fillText(dateLabel, overlayPadX + 22, datePillY + 35, datePillW - 44);

  // Venue & full address
  const venueLineRaw = `${event.venueName}${
    event.venueAddress
      ? ` · ${event.venueAddress}`
      : event.venueNeighborhood
      ? ` · ${event.venueNeighborhood}`
      : ''
  }`;
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 29px system-ui, -apple-system, sans-serif';
  const venueOverlayLine = wrapCanvasText(ctx, venueLineRaw, overlayMaxW, 1)[0] || venueLineRaw;
  ctx.fillText(venueOverlayLine, overlayPadX, photoY + photoH - 156);

  // Concise details / promoNote on photo
  const detailSource = (event.promoNote || event.directEventType || event.directLineupDescription || '').trim();
  if (detailSource) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 23px system-ui, -apple-system, sans-serif';
    const detailLine = wrapCanvasText(ctx, detailSource, overlayMaxW, 1)[0] || detailSource;
    ctx.fillText(detailLine, overlayPadX, photoY + photoH - 114);
  }

  // Link chips overlaid at bottom of photo
  const musicLinks = resolveEventMusicLinks(event);
  const linkChips: { label: string; bg: string; border: string; fg: string }[] = [];
  if (musicLinks.youtubeUrl) {
    linkChips.push({
      label: '▶ YouTube',
      bg: 'rgba(136, 19, 55, 0.92)',
      border: 'rgba(251, 113, 133, 0.7)',
      fg: '#ffe4e6',
    });
  }
  if (musicLinks.spotifyUrl) {
    linkChips.push({
      label: '● Spotify',
      bg: 'rgba(6, 78, 59, 0.92)',
      border: 'rgba(52, 211, 153, 0.7)',
      fg: '#d1fae5',
    });
  }
  linkChips.push({
    label: '⌖ Maps',
    bg: 'rgba(15, 23, 42, 0.9)',
    border: 'rgba(148, 163, 184, 0.55)',
    fg: '#f1f5f9',
  });
  linkChips.push({
    label: 'degira.onrender.com',
    bg: 'rgba(8, 51, 68, 0.92)',
    border: 'rgba(34, 211, 238, 0.65)',
    fg: '#cffafe',
  });

  let chipX = overlayPadX;
  const chipY = photoY + photoH - 80;
  ctx.font = '700 21px system-ui, -apple-system, sans-serif';
  for (const chip of linkChips) {
    const cW = ctx.measureText(chip.label).width + 32;
    if (chipX + cW > photoX + photoW - 24) break;
    ctx.fillStyle = chip.bg;
    ctx.strokeStyle = chip.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(chipX, chipY, cW, 44, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = chip.fg;
    ctx.fillText(chip.label, chipX + 16, chipY + 29);
    chipX += cW + 12;
  }

  ctx.restore();

  // Photo border
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 40);
  ctx.stroke();

  // Header brand + badge
  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.fillText('DeGira', 56, 106);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(`@${INSTAGRAM_HANDLE}`, 222, 104);

  // SOLO DIFUSION pill
  const badgeText = event.isPromoOnly ? 'SOLO DIFUSIÓN' : 'SHOW EN VIVO';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 44;
  ctx.fillStyle = event.isPromoOnly ? '#06b6d4' : '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(WIDTH - 56 - badgeW, 68, badgeW, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.fillText(badgeText, WIDTH - 56 - badgeW + 22, 100);

  // Event Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 54px system-ui, -apple-system, sans-serif';
  const titleLines = wrapCanvasText(ctx, event.title, WIDTH - 112, 2);
  let y = 960;
  titleLines.forEach((line) => {
    ctx.fillText(line, 56, y);
    y += 64;
  });

  // Lineup
  if (event.directLineupDescription) {
    ctx.fillStyle = '#fcd34d';
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    const lineupLines = wrapCanvasText(ctx, event.directLineupDescription, WIDTH - 112, 2);
    y += 10;
    lineupLines.forEach((line) => {
      ctx.fillText(line, 56, y);
      y += 40;
    });
  }

  // Details & links strip below title
  const stripY = 1142;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(56, stripY, WIDTH - 112, 104, 24);
  ctx.fill();
  ctx.stroke();

  const neighborhoodLabel = event.venueNeighborhood || 'Argentina';
  const stripLine1 = `${neighborhoodLabel}${event.directEventType ? ` · ${event.directEventType}` : ''}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(wrapCanvasText(ctx, stripLine1, WIDTH - 172, 1)[0] || stripLine1, 88, stripY + 44);

  const linkSummaryParts = [
    musicLinks.youtubeUrl ? 'YouTube' : '',
    musicLinks.spotifyUrl ? 'Spotify' : '',
    'Links y fechas en degira.onrender.com',
  ].filter(Boolean);
  ctx.fillStyle = '#22d3ee';
  ctx.font = '600 23px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    wrapCanvasText(ctx, linkSummaryParts.join(' · '), WIDTH - 172, 1)[0] || '',
    88,
    stripY + 80
  );

  // Attribution footer
  const contributor = resolvePromoContributorName(event);
  const contributedDate = resolvePromoContributedDateLabel(event);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Aportado por ${contributor}${contributedDate ? ` · ${contributedDate}` : ''}`,
    56,
    1296
  );

  ctx.fillStyle = '#22d3ee';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  const cta = `@${INSTAGRAM_HANDLE}`;
  const ctaW = ctx.measureText(cta).width;
  ctx.fillText(cta, WIDTH - 56 - ctaW, 1296);

  return {
    dataUrl:
      format === 'image/jpeg'
        ? canvas.toDataURL('image/jpeg', 0.88)
        : canvas.toDataURL('image/png'),
    usedRemotePhoto,
  };
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

const PUBLISHED_IG_STORAGE_KEY = 'degira_ig_published_ids';
const PUBLISHED_IG_RESET_MIGRATION_KEY = 'degira_ig_published_reset_2026_12_31';

export function readPublishedInstagramIds(): string[] {
  try {
    if (localStorage.getItem(PUBLISHED_IG_RESET_MIGRATION_KEY) !== '1') {
      localStorage.removeItem(PUBLISHED_IG_STORAGE_KEY);
      localStorage.setItem(PUBLISHED_IG_RESET_MIGRATION_KEY, '1');
      return [];
    }
    const raw = localStorage.getItem(PUBLISHED_IG_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function markInstagramEventPublished(eventId: string): string[] {
  const current = readPublishedInstagramIds();
  if (current.includes(eventId)) return current;
  const next = [...current, eventId];
  try {
    localStorage.setItem(PUBLISHED_IG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export interface PendingInstagramCloudSyncItem {
  eventId: string;
  publishedAt: string;
  mediaId?: string;
  permalink?: string;
}

const PENDING_IG_CLOUD_SYNC_KEY = 'degira_ig_pending_cloud_sync';

export function readPendingInstagramCloudSync(): PendingInstagramCloudSyncItem[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(PENDING_IG_CLOUD_SYNC_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PendingInstagramCloudSyncItem =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as PendingInstagramCloudSyncItem).eventId === 'string' &&
            typeof (item as PendingInstagramCloudSyncItem).publishedAt === 'string'
        )
    );
  } catch {
    return [];
  }
}

export function enqueuePendingInstagramCloudSync(item: PendingInstagramCloudSyncItem): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const current = readPendingInstagramCloudSync().filter((x) => x.eventId !== item.eventId);
    localStorage.setItem(PENDING_IG_CLOUD_SYNC_KEY, JSON.stringify([...current, item]));
  } catch {
    // ignore storage errors
  }
}

export function removePendingInstagramCloudSync(eventId: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const current = readPendingInstagramCloudSync();
    const next = current.filter((x) => x.eventId !== eventId);
    if (next.length === current.length) return;
    if (next.length === 0) {
      localStorage.removeItem(PENDING_IG_CLOUD_SYNC_KEY);
    } else {
      localStorage.setItem(PENDING_IG_CLOUD_SYNC_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
}

export const DUPLICATE_IG_PUBLISH_ERROR =
  'Este evento ya fue publicado en @degiraoficial anteriormente. No se permite publicarlo dos veces.';

export function isEventPublishedToInstagram(
  event: Pick<EventProposal, 'id' | 'instagramPublishedAt'>,
  localPublishedIds?: string[]
): boolean {
  if (typeof event.instagramPublishedAt === 'string' && event.instagramPublishedAt.trim().length > 0) {
    return true;
  }
  const ids = localPublishedIds ?? readPublishedInstagramIds();
  return ids.includes(event.id);
}

export interface InstagramStatusResponse {
  configured: boolean;
  provider?: 'webhook' | 'meta' | 'none';
  webhookConfigured?: boolean;
  metaConfigured?: boolean;
  publicFlyerHostReady?: boolean;
  handle: string;
  graphApiVersion: string;
  mode: 'live' | 'manual_ready';
  checkError?: string;
}

export interface InstagramPublishPayload {
  eventId: string;
  title: string;
  caption: string;
  imageUrl: string;
  date: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueNeighborhood: string;
  venueAddress: string;
  lineup: string;
  genres: string[];
  youtubeUrl?: string;
  spotifyUrl?: string;
  ticketUrl?: string;
  ticketLabel?: string;
  promoNote?: string;
  contributorName: string;
  trigger: 'manual' | 'initial_batch' | 'new_event';
  instagramPublishedAt?: string;
  allowRepublish?: boolean;
  mediaType?: 'image' | 'reel';
  videoUrl?: string;
}

export type UploadedFlyerResult = {
  url: string | null;
  source: 'firebase_storage' | 'server_flyer' | 'fallback_original';
  reason?: string;
};

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function convertDataUrlToJpeg(dataUrl: string): Promise<string> {
  if (dataUrl.startsWith('data:image/jpeg;base64,')) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function uploadInstagramFlyerDataUrl(
  eventId: string,
  flyerDataUrl: string,
  idToken?: string | null
): Promise<UploadedFlyerResult> {
  const safeId = eventId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 70) || `ev-${Date.now()}`;
  const jpegDataUrl =
    typeof document !== 'undefined' ? await convertDataUrlToJpeg(flyerDataUrl) : flyerDataUrl;
  const isJpeg = jpegDataUrl.startsWith('data:image/jpeg;base64,');
  const ext = isJpeg ? 'jpg' : 'png';
  const contentType = isJpeg ? 'image/jpeg' : 'image/png';

  // 1. Primary: Firebase Storage (globally public HTTPS even when dev server sleeps)
  if (storage) {
    try {
      const storageRef = ref(storage, `instagram-flyers/${safeId}-${Date.now()}.${ext}`);
      await withTimeout(uploadString(storageRef, jpegDataUrl, 'data_url', { contentType }), 5500);
      const downloadUrl = await withTimeout(getDownloadURL(storageRef), 3500);
      if (downloadUrl.startsWith('https://')) {
        return { url: downloadUrl, source: 'firebase_storage' };
      }
    } catch {
      // Storage bucket not enabled or denied rules — fall through to server flyer host
    }
  }

  // 2. Fallback: DeGira server public endpoint (works automatically on degira.onrender.com)
  if (idToken) {
    try {
      const resp = await fetch('/api/instagram/flyer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'degira-instagram',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ eventId: safeId, dataUrl: jpegDataUrl }),
      });
      if (resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; publicUrl?: string };
        if (data.ok && typeof data.publicUrl === 'string' && data.publicUrl.startsWith('https://')) {
          return { url: data.publicUrl, source: 'server_flyer' };
        }
      }
      return {
        url: null,
        source: 'fallback_original',
        reason: resp.status === 503 ? 'no_public_host' : 'upload_failed',
      };
    } catch {
      return { url: null, source: 'fallback_original', reason: 'network_error' };
    }
  }

  return { url: null, source: 'fallback_original', reason: 'no_auth_token' };
}

export async function uploadInstagramReelDataUrl(
  eventId: string,
  reelDataUrl: string
): Promise<string | null> {
  const safeId = eventId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 70) || `ev-${Date.now()}`;
  if (storage && reelDataUrl.startsWith('data:video/mp4;base64,')) {
    try {
      const storageRef = ref(storage, `instagram-reels/${safeId}-${Date.now()}.mp4`);
      await withTimeout(
        uploadString(storageRef, reelDataUrl, 'data_url', { contentType: 'video/mp4' }),
        15000
      );
      const downloadUrl = await withTimeout(getDownloadURL(storageRef), 5000);
      if (downloadUrl.startsWith('https://')) {
        return downloadUrl;
      }
    } catch {
      // Storage bucket not enabled or denied rules — caller falls back to server publicUrl
    }
  }
  return null;
}

export function buildInstagramEventPayload(
  event: EventProposal,
  captionOverride?: string,
  trigger: InstagramPublishPayload['trigger'] = 'manual',
  imageUrlOverride?: string,
  options?: {
    allowRepublish?: boolean;
    mediaType?: 'image' | 'reel';
    videoUrl?: string;
  }
): InstagramPublishPayload {
  const safeOverride =
    typeof imageUrlOverride === 'string' && imageUrlOverride.trim().startsWith('https://')
      ? imageUrlOverride.trim()
      : undefined;
  return {
    eventId: event.id,
    title: event.title,
    caption: captionOverride ?? buildInstagramCaption(event),
    imageUrl: safeOverride || resolveEventPhotoUrl(event.venuePhoto, DEFAULT_EVENT_PHOTO),
    date: event.date || '',
    startTime: event.startTime || '',
    endTime: event.endTime || '',
    venueName: event.venueName || '',
    venueNeighborhood: event.venueNeighborhood || '',
    venueAddress: event.venueAddress || '',
    lineup: event.directLineupDescription || '',
    genres: Array.isArray(event.targetGenres) ? event.targetGenres : [],
    ...(() => {
      const ml = resolveEventMusicLinks(event);
      const tl = resolveEventTicketLink(event);
      return {
        ...(ml.youtubeUrl ? { youtubeUrl: ml.youtubeUrl } : {}),
        ...(ml.spotifyUrl ? { spotifyUrl: ml.spotifyUrl } : {}),
        ...(tl ? { ticketUrl: tl.url, ticketLabel: tl.label } : {}),
      };
    })(),
    promoNote: event.promoNote,
    contributorName: resolvePromoContributorName(event),
    trigger,
    ...(event.instagramPublishedAt ? { instagramPublishedAt: event.instagramPublishedAt } : {}),
    ...(options?.allowRepublish ? { allowRepublish: true } : {}),
    ...(options?.mediaType === 'reel' && options.videoUrl
      ? { mediaType: 'reel' as const, videoUrl: options.videoUrl }
      : {}),
  };
}

export async function fetchInstagramStatus(): Promise<InstagramStatusResponse> {
  try {
    const resp = await fetch(`/api/instagram/status?_t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (resp.ok) {
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return {
          configured: false,
          provider: 'none',
          webhookConfigured: false,
          metaConfigured: false,
          handle: INSTAGRAM_HANDLE,
          graphApiVersion: 'v21.0',
          mode: 'manual_ready',
          checkError: 'El servidor no respondió JSON. Recargá la página.',
        };
      }
      const data = (await resp.json()) as Partial<InstagramStatusResponse>;
      if (typeof data.configured === 'boolean') {
        return {
          configured: data.configured,
          provider: data.provider || (data.configured ? 'meta' : 'none'),
          webhookConfigured: Boolean(data.webhookConfigured),
          metaConfigured: Boolean(data.metaConfigured),
          publicFlyerHostReady: Boolean(data.publicFlyerHostReady),
          handle: data.handle || INSTAGRAM_HANDLE,
          graphApiVersion: data.graphApiVersion || 'v21.0',
          mode: data.configured ? 'live' : 'manual_ready',
        };
      }
    }
    return {
      configured: false,
      provider: 'none',
      webhookConfigured: false,
      metaConfigured: false,
      handle: INSTAGRAM_HANDLE,
      graphApiVersion: 'v21.0',
      mode: 'manual_ready',
      checkError: `No se pudo verificar la conexión (HTTP ${resp.status}).`,
    };
  } catch {
    return {
      configured: false,
      provider: 'none',
      webhookConfigured: false,
      metaConfigured: false,
      handle: INSTAGRAM_HANDLE,
      graphApiVersion: 'v21.0',
      mode: 'manual_ready',
      checkError: 'No se pudo consultar el estado del servidor.',
    };
  }
}

export async function autoPublishPromoEventToWebhook(
  event: EventProposal,
  getIdToken: () => Promise<string | null>
): Promise<{
  sent: boolean;
  duplicate?: boolean;
  mediaId?: string;
  permalink?: string;
  reason?: string;
}> {
  try {
    if (isEventPublishedToInstagram(event)) {
      return { sent: false, duplicate: true, reason: 'already_published' };
    }
    const status = await fetchInstagramStatus();
    if (!status.configured) {
      return { sent: false, reason: 'not_configured' };
    }
    const idToken = await getIdToken();
    if (!idToken) {
      return { sent: false, reason: 'no_auth_token' };
    }
    let hostedFlyerUrl: string | undefined;
    if (typeof document !== 'undefined') {
      try {
        const rendered = await renderInstagramFlyerDataUrl(event, 'image/jpeg');
        const uploaded = await uploadInstagramFlyerDataUrl(event.id, rendered.dataUrl, idToken);
        if (uploaded.url) {
          hostedFlyerUrl = uploaded.url;
        }
      } catch {
        // Fallback cleanly to original event photo URL if flyer generation/upload fails
      }
    }
    const payload = buildInstagramEventPayload(event, undefined, 'new_event', hostedFlyerUrl);
    const resp = await fetch('/api/instagram/auto-publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'degira-instagram',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      duplicate?: boolean;
      mediaId?: string;
      permalink?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { sent: false, reason: data.error || 'request_failed' };
    }
    markInstagramEventPublished(event.id);
    return {
      sent: !data.duplicate,
      duplicate: Boolean(data.duplicate),
      mediaId: data.mediaId,
      permalink: data.permalink,
    };
  } catch {
    return { sent: false, reason: 'network_error' };
  }
}

