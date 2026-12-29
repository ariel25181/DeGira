const GENERIC_SEARCH_URL_RE =
  /(?:youtube\.com\/results|youtu\.be\/results|[?&]search_query=|open\.spotify\.com\/search(?:\/|\?|$))/i;

export function isGenericSearchMusicUrl(url?: string | null): boolean {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return false;
  return GENERIC_SEARCH_URL_RE.test(trimmed);
}

export function cleanMusicUrl(url?: string | null): string | undefined {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return undefined;
  if (!/^https?:\/\//i.test(trimmed)) return undefined;
  if (isGenericSearchMusicUrl(trimmed)) return undefined;
  return trimmed;
}

export function isYouTubeUrl(url: string): boolean {
  return /(?:youtube\.com|youtu\.be)/i.test(url);
}

export function isSpotifyUrl(url: string): boolean {
  return /open\.spotify\.com|spotify\.link/i.test(url);
}

export function resolveEventMusicLinks(event: {
  youtubeUrl?: string | null;
  spotifyUrl?: string | null;
  demoLinks?: string[] | null;
}): {
  youtubeUrl?: string;
  spotifyUrl?: string;
  extraLinks: string[];
} {
  let youtubeUrl = cleanMusicUrl(event.youtubeUrl);
  let spotifyUrl = cleanMusicUrl(event.spotifyUrl);
  const extraLinks: string[] = [];

  const seen = new Set<string>();
  if (youtubeUrl) seen.add(youtubeUrl);
  if (spotifyUrl) seen.add(spotifyUrl);

  const rawDemos = Array.isArray(event.demoLinks) ? event.demoLinks : [];
  for (const raw of rawDemos) {
    const valid = cleanMusicUrl(raw);
    if (!valid || seen.has(valid)) continue;
    if (!youtubeUrl && isYouTubeUrl(valid)) {
      youtubeUrl = valid;
      seen.add(valid);
    } else if (!spotifyUrl && isSpotifyUrl(valid)) {
      spotifyUrl = valid;
      seen.add(valid);
    } else {
      extraLinks.push(valid);
      seen.add(valid);
    }
  }

  return { youtubeUrl, spotifyUrl, extraLinks };
}
