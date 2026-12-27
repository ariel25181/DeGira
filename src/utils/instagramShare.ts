import type { EventProposal } from '../types/index.ts';
import { formatDateBA } from './bookingLogic.ts';
import {
  resolvePromoContributedDateLabel,
  resolvePromoContributorName,
} from './promoAttribution.ts';
import { resolveEventPhotoUrl, DEFAULT_EVENT_PHOTO } from './eventPhoto.ts';

export const INSTAGRAM_HANDLE = 'degiraoficial';
export const INSTAGRAM_PROFILE_URL = `https://www.instagram.com/${INSTAGRAM_HANDLE}/`;

function toHashtag(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .trim();
}

export function buildInstagramCaption(event: EventProposal): string {
  const contributor = resolvePromoContributorName(event);
  const contributedDate = resolvePromoContributedDateLabel(event);

  const genreTags = (event.targetGenres || [])
    .map((g) => toHashtag(g))
    .filter(Boolean)
    .slice(0, 3)
    .map((t) => `#${t}`);

  const cityTag = event.venueNeighborhood ? `#${toHashtag(event.venueNeighborhood)}` : '';
  const hashtags = Array.from(
    new Set([
      '#DeGira',
      '#MusicaEnVivo',
      '#RecitalesArgentina',
      '#SoloDifusion',
      cityTag,
      ...genreTags,
    ].filter(Boolean))
  ).join(' ');

  const lines = [
    `🎶 ${event.title}`,
    event.directLineupDescription ? `🎸 ${event.directLineupDescription}` : '',
    `📅 ${formatDateBA(event.date)} · ${event.startTime} hs${event.endTime ? ` a ${event.endTime} hs` : ''}`,
    `📍 ${event.venueName}${event.venueNeighborhood ? ` (${event.venueNeighborhood})` : ''}`,
    event.venueAddress ? `🗺️ ${event.venueAddress}` : '',
    event.promoNote ? `\nℹ️ ${event.promoNote}` : '',
    `\n📢 Solo difusión · Aportado por ${contributor}${contributedDate ? ` (${contributedDate})` : ''}`,
    `🔗 Más fechas, YouTube y Spotify en el link de la bio · @${INSTAGRAM_HANDLE}`,
    `\n${hashtags}`,
  ].filter(Boolean);

  return lines.join('\n').slice(0, 2200);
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
  event: EventProposal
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

  const photoX = 64;
  const photoY = 165;
  const photoW = WIDTH - 128;
  const photoH = 620;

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
        offsetY = photoY - (drawH - photoH) * 0.2;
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

  // Subtle bottom vignette on photo
  const vig = ctx.createLinearGradient(0, photoY + photoH * 0.5, 0, photoY + photoH);
  vig.addColorStop(0, 'rgba(2, 6, 23, 0)');
  vig.addColorStop(1, 'rgba(2, 6, 23, 0.72)');
  ctx.fillStyle = vig;
  ctx.fillRect(photoX, photoY, photoW, photoH);
  ctx.restore();

  // Photo border
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoW, photoH, 40);
  ctx.stroke();

  // Header brand + badge
  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.fillText('DeGira', 64, 112);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(`@${INSTAGRAM_HANDLE}`, 230, 110);

  // SOLO DIFUSION pill
  const badgeText = 'SOLO DIFUSIÓN';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 44;
  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.roundRect(WIDTH - 64 - badgeW, 74, badgeW, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.fillText(badgeText, WIDTH - 64 - badgeW + 22, 106);

  // Event Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 54px system-ui, -apple-system, sans-serif';
  const titleLines = wrapCanvasText(ctx, event.title, WIDTH - 128, 2);
  let y = 858;
  titleLines.forEach((line) => {
    ctx.fillText(line, 64, y);
    y += 64;
  });

  // Lineup
  if (event.directLineupDescription) {
    ctx.fillStyle = '#fcd34d';
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    const lineupLines = wrapCanvasText(ctx, event.directLineupDescription, WIDTH - 128, 2);
    y += 10;
    lineupLines.forEach((line) => {
      ctx.fillText(line, 64, y);
      y += 40;
    });
  }

  // Date & Venue box
  const boxY = 1065;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(64, boxY, WIDTH - 128, 165, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${formatDateBA(event.date)}  ·  ${event.startTime} hs`, 98, boxY + 62);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  const venueLabel = `${event.venueName}${event.venueNeighborhood ? ` · ${event.venueNeighborhood}` : ''}`;
  const venueLine = wrapCanvasText(ctx, venueLabel, WIDTH - 196, 1)[0] || venueLabel;
  ctx.fillText(venueLine, 98, boxY + 114);

  // Attribution footer
  const contributor = resolvePromoContributorName(event);
  const contributedDate = resolvePromoContributedDateLabel(event);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Aportado por ${contributor}${contributedDate ? ` · ${contributedDate}` : ''}`,
    64,
    1292
  );

  ctx.fillStyle = '#22d3ee';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  const cta = 'Cartelera en vivo';
  const ctaW = ctx.measureText(cta).width;
  ctx.fillText(cta, WIDTH - 64 - ctaW, 1292);

  return {
    dataUrl: canvas.toDataURL('image/png'),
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

export function readPublishedInstagramIds(): string[] {
  try {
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

export interface InstagramStatusResponse {
  configured: boolean;
  provider?: 'webhook' | 'meta' | 'none';
  webhookConfigured?: boolean;
  metaConfigured?: boolean;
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
  promoNote?: string;
  contributorName: string;
  trigger: 'manual' | 'initial_batch' | 'new_event';
}

export function buildInstagramEventPayload(
  event: EventProposal,
  captionOverride?: string,
  trigger: InstagramPublishPayload['trigger'] = 'manual'
): InstagramPublishPayload {
  return {
    eventId: event.id,
    title: event.title,
    caption: captionOverride ?? buildInstagramCaption(event),
    imageUrl: resolveEventPhotoUrl(event.venuePhoto, DEFAULT_EVENT_PHOTO),
    date: event.date || '',
    startTime: event.startTime || '',
    endTime: event.endTime || '',
    venueName: event.venueName || '',
    venueNeighborhood: event.venueNeighborhood || '',
    venueAddress: event.venueAddress || '',
    lineup: event.directLineupDescription || '',
    genres: Array.isArray(event.targetGenres) ? event.targetGenres : [],
    youtubeUrl: event.youtubeUrl,
    spotifyUrl: event.spotifyUrl,
    promoNote: event.promoNote,
    contributorName: resolvePromoContributorName(event),
    trigger,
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
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const status = await fetchInstagramStatus();
    if (!status.configured) {
      return { sent: false, reason: 'not_configured' };
    }
    const idToken = await getIdToken();
    if (!idToken) {
      return { sent: false, reason: 'no_auth_token' };
    }
    const payload = buildInstagramEventPayload(event, undefined, 'new_event');
    const resp = await fetch('/api/instagram/auto-publish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'degira-instagram',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!resp.ok || !data.ok) {
      return { sent: false, reason: data.error || 'request_failed' };
    }
    markInstagramEventPublished(event.id);
    return { sent: true };
  } catch {
    return { sent: false, reason: 'network_error' };
  }
}

