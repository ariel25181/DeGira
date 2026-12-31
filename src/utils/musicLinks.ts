const GENERIC_SEARCH_URL_RE =
  /(?:youtube\.com\/results|youtu\.be\/results|[?&]search_query=|open\.spotify\.com\/search(?:\/|\?|$))/i;

/**
 * Mapeo de handles legacy de YouTube (incluido `@SoledadPastorutti`, que devuelve 404)
 * hacia sus canales oficiales canónicos `/channel/UC...` verificados HTTP 200.
 * Evita enlaces rotos y evita que Instagram interprete `@...` como una mención falsa.
 */
export const LEGACY_YOUTUBE_CHANNEL_UPGRADES: Readonly<Record<string, string>> = {
  'https://www.youtube.com/c/carasextra%c3%b1as': 'https://www.youtube.com/channel/UCw8c-DdwjyvuY5YPsET4O0w',
  'https://www.youtube.com/@nicomattiolioficial': 'https://www.youtube.com/channel/UCR0lusWV0KA9aeeyRFSBa8Q',
  'https://www.youtube.com/@rush': 'https://www.youtube.com/channel/UC5C-Asy_myoWCkLEtZR72SA',
  'https://www.youtube.com/@melvinsdotcom': 'https://www.youtube.com/channel/UCaoEPkhVvqVQVv-BoaQl5bQ',
  'https://www.youtube.com/@soledadpastorutti': 'https://www.youtube.com/channel/UCHdmFPerxgEUdLeDNO2F_NA',
  'https://www.youtube.com/@zoegotusso': 'https://www.youtube.com/channel/UC1ZsRi6JPNHJBTYYA5DvMYg',
  'https://www.youtube.com/@malonoficial2023': 'https://www.youtube.com/channel/UCBP3aHFn5qXh_lk3Oq7Btag',
  'https://www.youtube.com/@ciroylospersasoficial': 'https://www.youtube.com/channel/UCY0SsIPUI8qwvwcXhj6V5og',
  'https://www.youtube.com/@mustafunkmusica': 'https://www.youtube.com/channel/UCLc6_jlm5fT8IN35gPiZVFw',
  'https://www.youtube.com/@tanbionica': 'https://www.youtube.com/channel/UCC2c2apix6TAX4ScSKSTjVA',
  'https://www.youtube.com/@karolg': 'https://www.youtube.com/channel/UCZuPJZ2kGFdlbQu1qotZaHw',
  'https://www.youtube.com/@jackjohnsonmusic': 'https://www.youtube.com/channel/UCGtoY2YzP_nP54-aRK8s7VA',
  'https://www.youtube.com/@mariabecerramusic': 'https://www.youtube.com/channel/UCEcb76oxfjpX5eGysQCHvcA',
  'https://www.youtube.com/@pitbull': 'https://www.youtube.com/channel/UCv8nzwVPQDRjkPCkEsOdEwA',
  'https://www.youtube.com/@ikvvevo': 'https://www.youtube.com/channel/UCAlsCW8cxILUU46y0o8Le_Q',
  'https://www.youtube.com/@reikvevo': 'https://www.youtube.com/channel/UCahVGI5idD85mQlBD2InzzA',
  'https://www.youtube.com/@laurapausinitv': 'https://www.youtube.com/channel/UC2ScTcowKLzbyCl8ogJ_KKg',
  'https://www.youtube.com/@maluma_official': 'https://www.youtube.com/channel/UClZuKq2m0Qu-HkopkSBLpEw',
  'https://www.youtube.com/@socialdistortion': 'https://www.youtube.com/channel/UCa-TUmJpU-jaz4gNtNR9G3g',
  'https://www.youtube.com/@lakonga': 'https://www.youtube.com/channel/UCN1uKoxszK8mgaMvT4dBAcw',
  'https://www.youtube.com/@denyoficial': 'https://www.youtube.com/channel/UCnN05AbKKGM5bLB5qfF4Cug',
  'https://www.youtube.com/@foofighters': 'https://www.youtube.com/channel/UCi2KNss4Yx73NG0JARSFe0A',
  'https://www.youtube.com/@sinbandera': 'https://www.youtube.com/channel/UC74jt8Y_Yc5YRzJr6-Ipi9g',
  'https://www.youtube.com/@iamlpofficial': 'https://www.youtube.com/channel/UCGZhNQ6mRnvLa0_oVJNG_kA',
  'https://www.youtube.com/@laliok': 'https://www.youtube.com/channel/UCZSr0sPwNK3O-hhPYRdJFwA',
  'https://www.youtube.com/@ludovicoeinaudi': 'https://www.youtube.com/channel/UCQxsahIsaO7_nDwVlFRMQiA',
  'https://www.youtube.com/@alejandrosanz': 'https://www.youtube.com/channel/UC1SeYJBhNX48ksKnO9JzAMA',
  'https://www.youtube.com/@serugiranok': 'https://www.youtube.com/channel/UCd7HjSpY5Vgpcwhrw1cHxSg',
  'https://www.youtube.com/@elkankamusica': 'https://www.youtube.com/channel/UCxn6Ag-erNnNDViouKVkwLQ',
  'https://www.youtube.com/@lodvgvideo': 'https://www.youtube.com/channel/UCQ4MZOOAHcxQREVb_PDejLg',
  'https://www.youtube.com/@u2official': 'https://www.youtube.com/channel/UC4gPNusMDwx2Xm-YI35AkCA',
  'https://www.youtube.com/@louistomlinson': 'https://www.youtube.com/channel/UCBSxVE6JoMg0WXvpm47OS3g',
  'https://www.youtube.com/@pixiesofficialtv': 'https://www.youtube.com/channel/UCEMVQmE2DNpGqdwJi7-o5LQ',
  'https://www.youtube.com/@truenooficial': 'https://www.youtube.com/channel/UCR8xLrhLmZoMirYnjj4zEWg',
  'https://www.youtube.com/@deeppurpleofficial': 'https://www.youtube.com/channel/UChFONkdHg3zrt3zaHmx1bKA',
  'https://www.youtube.com/@canalcalamaro': 'https://www.youtube.com/channel/UC0vt8kHpp0gSmyV2a29hs1Q',
  'https://www.youtube.com/@markyramoneofficial': 'https://www.youtube.com/channel/UCk56rTZCSAR-yy7wfyQW-3w',
};

export function normalizeLegacyYouTubeUrl(url: string): string {
  const key = url.trim().replace(/\/+$/, '').toLowerCase();
  const upgraded = LEGACY_YOUTUBE_CHANNEL_UPGRADES[key];
  if (upgraded) return upgraded;
  // Handle non-www variant too
  if (key.startsWith('https://youtube.com/')) {
    const withWww = key.replace('https://youtube.com/', 'https://www.youtube.com/');
    if (LEGACY_YOUTUBE_CHANNEL_UPGRADES[withWww]) {
      return LEGACY_YOUTUBE_CHANNEL_UPGRADES[withWww];
    }
  }
  return url;
}

export function isLegacyYouTubeHandleUrl(url?: string | null): boolean {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return false;
  return normalizeLegacyYouTubeUrl(trimmed) !== trimmed;
}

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
  return normalizeLegacyYouTubeUrl(trimmed);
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
