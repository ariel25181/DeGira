import type { EventProposal } from '../types/index.ts';
import { resolveEventEntryType } from './eventEntryType.ts';

export interface ResolvedTicketLink {
  url: string;
  label: string;
  isDirect: boolean;
}

const GENERIC_SEARCH_OR_SOCIAL_RE =
  /(?:google\.|bing\.com|duckduckgo\.com|yahoo\.com|youtube\.com|youtu\.be|open\.spotify\.com|spotify\.link|instagram\.com|facebook\.com|fb\.com|tiktok\.com|twitter\.com|x\.com)/i;

const GENERIC_SEARCH_QUERY_RE = /(?:\/results\b|\/search\b|[?&](?:q|query|search_query)=)/i;

const EXPLICIT_DOMAIN_RE =
  /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com\.ar|gob\.ar|org\.ar|net\.ar|com|net|org|live|ar|tv|io|fm))(\/[^\s,.;)]*)?/gi;

interface KnownTicketingPlatform {
  pattern: RegExp;
  url: string;
  label: string;
}

/**
 * Verified official Argentine ticketing and venue box-office websites.
 * Only concrete platforms explicitly referenced in an event's note are matched;
 * vague phrases such as "ticketera oficial" intentionally return null.
 */
const KNOWN_TICKETING_PLATFORMS: KnownTicketingPlatform[] = [
  { pattern: /\bpassline\b/i, url: 'https://www.passline.com', label: 'Passline' },
  { pattern: /\bmovistar arena\b/i, url: 'https://www.movistararena.com.ar', label: 'Movistar Arena' },
  { pattern: /\ballaccess\b/i, url: 'https://www.allaccess.com.ar', label: 'AllAccess' },
  { pattern: /\bventi\b/i, url: 'https://venti.live', label: 'Venti' },
  { pattern: /\bquality tickets\b/i, url: 'https://tickets.qualitycenter.com', label: 'Quality Tickets' },
  { pattern: /\bticketek\b/i, url: 'https://www.ticketek.com.ar', label: 'Ticketek' },
  { pattern: /\btickethoy\b/i, url: 'https://bue.tickethoy.com', label: 'TicketHoy' },
  { pattern: /\blivepass\b/i, url: 'https://livepass.com.ar', label: 'Livepass' },
  { pattern: /\benigma tickets\b/i, url: 'https://www.enigmatickets.com', label: 'Enigma Tickets' },
  { pattern: /\bed[eé]n entradas\b/i, url: 'https://www.edenentradas.com.ar', label: 'Edén Entradas' },
  { pattern: /\bautoentrada\b/i, url: 'https://autoentrada.com', label: 'Autoentrada' },
  { pattern: /\bentrada\s*play\b/i, url: 'https://entradaplay.com', label: 'Entrada Play' },
  { pattern: /\bentradasonline\b/i, url: 'https://entradasonline.com.ar', label: 'EntradasOnline' },
  { pattern: /\bplateanet\b/i, url: 'https://www.plateanet.com', label: 'Plateanet' },
  { pattern: /\btuentrada\b/i, url: 'https://www.tuentrada.com', label: 'TuEntrada' },
  { pattern: /\balpogo\b/i, url: 'https://alpogo.com', label: 'Alpogo' },
  { pattern: /\bentradauno\b/i, url: 'https://entradauno.com', label: 'EntradaUno' },
  { pattern: /\balternativa\s*teatral\b/i, url: 'https://www.alternativateatral.com', label: 'Alternativa Teatral' },
  { pattern: /\bla tangente\b/i, url: 'https://latangente.com.ar', label: 'La Tangente' },
  { pattern: /\bniceto club\b/i, url: 'https://nicetoclub.com', label: 'Niceto Club' },
  { pattern: /\bbebop club\b/i, url: 'https://www.bebopclub.com.ar', label: 'Bebop Club' },
  { pattern: /\bla trastienda\b/i, url: 'https://www.latrastienda.com', label: 'La Trastienda' },
  { pattern: /\b(?:cc\s*konex|cckonex|konex)\b/i, url: 'https://www.cckonex.org', label: 'CC Konex' },
];

const KNOWN_DOMAIN_LABELS: Record<string, string> = {
  'cosquinrock.net': 'cosquinrock.net',
  'festivaljesusmaria.com': 'festivaljesusmaria.com',
  'cckonex.org': 'CC Konex',
  'teatrocolon.org.ar': 'Teatro Colón',
  'teatrocoliseo.org.ar': 'Teatro Coliseo',
  'rockenbaradero.com': 'rockenbaradero.com',
  'ultrabuenosaires.com': 'ultrabuenosaires.com',
  'clubparaguay.com.ar': 'Club Paraguay',
  'passline.com': 'Passline',
  'allaccess.com.ar': 'AllAccess',
  'movistararena.com.ar': 'Movistar Arena',
  'venti.live': 'Venti',
  'ticketek.com.ar': 'Ticketek',
  'tickets.qualitycenter.com': 'Quality Tickets',
  'bue.tickethoy.com': 'TicketHoy',
  'livepass.com.ar': 'Livepass',
  'enigmatickets.com': 'Enigma Tickets',
  'edenentradas.com.ar': 'Edén Entradas',
  'autoentrada.com': 'Autoentrada',
  'entradaplay.com': 'Entrada Play',
  'entradasonline.com.ar': 'EntradasOnline',
  'plateanet.com': 'Plateanet',
  'tuentrada.com': 'TuEntrada',
  'alpogo.com': 'Alpogo',
  'entradauno.com': 'EntradaUno',
  'alternativateatral.com': 'Alternativa Teatral',
  'latangente.com.ar': 'La Tangente',
  'nicetoclub.com': 'Niceto Club',
  'bebopclub.com.ar': 'Bebop Club',
  'latrastienda.com': 'La Trastienda',
};

const KNOWN_DOMAIN_CANONICAL_URLS: Record<string, string> = {
  'cckonex.org': 'https://www.cckonex.org',
  'teatrocoliseo.org.ar': 'https://www.teatrocoliseo.org.ar',
};

export function formatTicketLinkLabel(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    return KNOWN_DOMAIN_LABELS[host] || host;
  } catch {
    return 'Sitio oficial';
  }
}

export function cleanTicketUrl(url?: string | null): string | undefined {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return undefined;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^www\.|[a-z0-9-]+\.[a-z]{2,}/i.test(trimmed) && !/\s/.test(trimmed) && !trimmed.includes(':')
    ? `https://${trimmed}`
    : '';
  if (!candidate) return undefined;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes('.') || host === 'localhost') return undefined;
    if (GENERIC_SEARCH_OR_SOCIAL_RE.test(host)) return undefined;
    if (GENERIC_SEARCH_QUERY_RE.test(`${parsed.pathname}${parsed.search}`)) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Resolves the real ticketing website or direct event ticket link for an event.
 * Returns null unless the event has detected paid entry ("con_entrada") AND a real URL.
 */
export function resolveEventTicketLink(
  event: Pick<EventProposal, 'isPromoOnly' | 'ticketPriceARS' | 'promoNote' | 'ticketUrl'>
): ResolvedTicketLink | null {
  const entryInfo = resolveEventEntryType(event);
  if (entryInfo.type !== 'con_entrada') {
    return null;
  }

  const directUrl = cleanTicketUrl(event.ticketUrl);
  if (directUrl) {
    return {
      url: directUrl,
      label: formatTicketLinkLabel(directUrl),
      isDirect: true,
    };
  }

  // Non-promo events sell tickets directly inside DeGira unless an external ticketUrl is set.
  if (!event.isPromoOnly) {
    return null;
  }

  const note = String(event.promoNote || '').trim();
  if (!note) return null;

  // 1) Explicit official domain written directly in the event note (e.g., cosquinrock.net, cckonex.org)
  EXPLICIT_DOMAIN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = EXPLICIT_DOMAIN_RE.exec(note)) !== null) {
    const rawHost = match[1].toLowerCase().replace(/^www\./, '');
    const rawPath = (match[2] || '').replace(/[.,;)]+$/, '');
    if (GENERIC_SEARCH_OR_SOCIAL_RE.test(rawHost)) continue;
    const canonicalBase = KNOWN_DOMAIN_CANONICAL_URLS[rawHost] || `https://${rawHost}`;
    const valid = cleanTicketUrl(rawPath ? `${canonicalBase}${rawPath}` : canonicalBase);
    if (valid) {
      return {
        url: valid,
        label: formatTicketLinkLabel(valid),
        isDirect: false,
      };
    }
  }

  // 2) Known verified ticketing platform explicitly named in the event note
  for (const platform of KNOWN_TICKETING_PLATFORMS) {
    if (platform.pattern.test(note)) {
      return {
        url: platform.url,
        label: platform.label,
        isDirect: false,
      };
    }
  }

  return null;
}
