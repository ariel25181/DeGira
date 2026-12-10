import type { EventProposal, MusicianProfile, UserRole } from '../types/index.ts';
import { isDirectEventCreator } from './directEvents.ts';
import { isEventArchived } from './slotBidding.ts';

export const MAX_EVENT_DEMO_LINKS = 10;

export type DemoLinkPlatform = 'spotify' | 'youtube' | 'soundcloud' | 'bandcamp' | 'other';

export interface DemoLinkClassification {
  platform: DemoLinkPlatform;
  label: string;
}

export function normalizeDemoLinkInput(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isValidDemoLinkUrl(raw: string): boolean {
  const normalized = normalizeDemoLinkInput(raw);
  if (!normalized || normalized.length > 400) return false;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return Boolean(parsed.hostname && parsed.hostname.includes('.'));
  } catch {
    return false;
  }
}

export function sanitizeEventDemoLinks(links?: string[]): string[] {
  if (!Array.isArray(links)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of links) {
    if (typeof raw !== 'string') continue;
    const normalized = normalizeDemoLinkInput(raw);
    if (!isValidDemoLinkUrl(normalized)) continue;
    const dedupKey = normalized.toLowerCase();
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    result.push(normalized.slice(0, 400));
    if (result.length >= MAX_EVENT_DEMO_LINKS) break;
  }

  return result;
}

export function validateEventDemoLinkInputs(rawLinks: string[]): {
  valid: boolean;
  sanitized: string[];
  error?: string;
} {
  if (!Array.isArray(rawLinks)) {
    return { valid: true, sanitized: [] };
  }

  const nonEmpty = rawLinks.map((l) => (typeof l === 'string' ? l.trim() : '')).filter(Boolean);
  if (nonEmpty.length > MAX_EVENT_DEMO_LINKS) {
    return {
      valid: false,
      sanitized: [],
      error: `Podés cargar hasta ${MAX_EVENT_DEMO_LINKS} links de demos como máximo.`,
    };
  }

  for (let i = 0; i < nonEmpty.length; i++) {
    if (!isValidDemoLinkUrl(nonEmpty[i])) {
      return {
        valid: false,
        sanitized: [],
        error: `El link #${i + 1} no es una URL válida (usá enlaces http:// o https:// de Spotify, YouTube, SoundCloud o Bandcamp).`,
      };
    }
  }

  return {
    valid: true,
    sanitized: sanitizeEventDemoLinks(nonEmpty),
  };
}

export function classifyDemoLinkPlatform(url: string): DemoLinkClassification {
  const normalized = normalizeDemoLinkInput(url);
  try {
    const host = new URL(normalized).hostname.toLowerCase();
    if (host.includes('spotify.com')) {
      return { platform: 'spotify', label: 'Spotify' };
    }
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      return { platform: 'youtube', label: 'YouTube' };
    }
    if (host.includes('soundcloud.com')) {
      return { platform: 'soundcloud', label: 'SoundCloud' };
    }
    if (host.includes('bandcamp.com')) {
      return { platform: 'bandcamp', label: 'Bandcamp' };
    }
  } catch {
    // Fallback below
  }
  return { platform: 'other', label: 'Demo' };
}

export function buildDefaultEventDemoLinks(
  musician?: Pick<MusicianProfile, 'musicLinks' | 'youtubeSampleUrl'> | null
): string[] {
  if (!musician) return [];
  const candidates = [
    musician.musicLinks?.spotifyUrl,
    musician.musicLinks?.youtubeUrl || musician.youtubeSampleUrl,
    musician.musicLinks?.bandcampUrl,
    musician.musicLinks?.soundcloudUrl,
  ].filter((val): val is string => Boolean(val && val.trim()));

  return sanitizeEventDemoLinks(candidates);
}

export function canActorEditEventDemoLinks(params: {
  event: Pick<
    EventProposal,
    | 'id'
    | 'venueId'
    | 'originType'
    | 'isDirectEvent'
    | 'directCreatorRole'
    | 'directCreatorId'
    | 'status'
    | 'date'
    | 'startTime'
    | 'endTime'
    | 'slots'
  >;
  role: UserRole;
  venueId?: string;
  musicianId?: string;
  nowMs?: number;
}): boolean {
  const { event, role, venueId, musicianId, nowMs = Date.now() } = params;
  if (role === 'espectador') return false;
  if (event.status === 'cancelada' || isEventArchived(event, nowMs)) return false;

  if (event.isDirectEvent) {
    return isDirectEventCreator({
      event,
      role,
      venueId,
      musicianId,
    });
  }

  if (event.originType === 'musico') {
    return Boolean(
      role === 'musico' &&
        musicianId &&
        event.slots.some((s) => s.assignedMusicianId === musicianId)
    );
  }

  return Boolean(role === 'bar' && venueId && event.venueId === venueId);
}
