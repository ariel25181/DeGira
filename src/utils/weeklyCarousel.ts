import type { EventProposal } from '../types/index.ts';
import { resolveEventEntryType } from './eventEntryType.ts';
import { resolveEventMusicLinks } from './musicLinks.ts';
import { resolveEventTicketLink } from './ticketLinks.ts';
import { INSTAGRAM_HANDLE, renderInstagramFlyerDataUrl } from './instagramShare.ts';

export const MAX_CAROUSEL_SLIDES = 10;
export const MAX_CAROUSEL_CONTENT_SLIDES = MAX_CAROUSEL_SLIDES - 1;

const DAY_NAMES_SHORT_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTH_NAMES_SHORT_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

export interface WeeklyEventGroup {
  weekKey: string;
  weekStart: string;
  weekEnd: string;
  label: string;
  shortLabel: string;
  events: EventProposal[];
}

export type WeeklyCarouselSlidePlan =
  | {
      index: number;
      total: number;
      kind: 'cover';
      weekKey: string;
      weekStart: string;
      weekEnd: string;
      label: string;
      shortLabel: string;
      events: EventProposal[];
    }
  | {
      index: number;
      total: number;
      kind: 'single';
      event: EventProposal;
      events: EventProposal[];
    }
  | {
      index: number;
      total: number;
      kind: 'group';
      events: EventProposal[];
      groupNumber: number;
      groupCount: number;
      rangeStart: number;
      rangeEnd: number;
    };

export interface WeeklyCarouselPlan {
  weekKey: string;
  totalEvents: number;
  isGrouped: boolean;
  slides: WeeklyCarouselSlidePlan[];
}

function parseIsoDateUtc(dateStr: string): Date | null {
  const m = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

function formatIsoUtc(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDayEs(dateStr: string): string {
  const d = parseIsoDateUtc(dateStr);
  if (!d) return dateStr;
  return `${DAY_NAMES_SHORT_ES[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_NAMES_SHORT_ES[d.getUTCMonth()]}`;
}

function formatCardDayBadge(dateStr: string, startTime?: string): string {
  const d = parseIsoDateUtc(dateStr);
  const dayPart = d
    ? `${DAY_NAMES_SHORT_ES[d.getUTCDay()].toUpperCase()} ${d.getUTCDate()} ${MONTH_NAMES_SHORT_ES[d.getUTCMonth()].toUpperCase()}`
    : dateStr;
  const timePart = startTime ? ` · ${startTime} hs` : '';
  return `${dayPart}${timePart}`;
}

export function getWeekRangeForDate(dateStr: string): Omit<WeeklyEventGroup, 'events'> | null {
  const d = parseIsoDateUtc(dateStr);
  if (!d) return null;
  const mondayOffset = (d.getUTCDay() + 6) % 7;
  const monday = new Date(d.getTime() - mondayOffset * 86400000);
  const sunday = new Date(monday.getTime() + 6 * 86400000);

  const weekStart = formatIsoUtc(monday);
  const weekEnd = formatIsoUtc(sunday);

  const startDay = monday.getUTCDate();
  const startMonth = MONTH_NAMES_SHORT_ES[monday.getUTCMonth()];
  const startYear = monday.getUTCFullYear();

  const endDay = sunday.getUTCDate();
  const endMonth = MONTH_NAMES_SHORT_ES[sunday.getUTCMonth()];
  const endYear = sunday.getUTCFullYear();

  const label =
    startYear !== endYear
      ? `Lun ${startDay} ${startMonth} ${startYear} – Dom ${endDay} ${endMonth} ${endYear}`
      : `Lun ${startDay} ${startMonth} – Dom ${endDay} ${endMonth} ${endYear}`;

  const shortLabel =
    monday.getUTCMonth() === sunday.getUTCMonth()
      ? `${startDay} – ${endDay} ${endMonth.toUpperCase()}`
      : `${startDay} ${startMonth.toUpperCase()} – ${endDay} ${endMonth.toUpperCase()}`;

  return {
    weekKey: weekStart,
    weekStart,
    weekEnd,
    label,
    shortLabel,
  };
}

export function groupEventsByWeek(events: EventProposal[]): WeeklyEventGroup[] {
  const map = new Map<string, WeeklyEventGroup>();
  for (const ev of events) {
    if (!ev.date) continue;
    const range = getWeekRangeForDate(ev.date);
    if (!range) continue;
    const existing = map.get(range.weekKey);
    if (existing) {
      existing.events.push(ev);
    } else {
      map.set(range.weekKey, { ...range, events: [ev] });
    }
  }

  const groups = Array.from(map.values());
  for (const group of groups) {
    group.events.sort((a, b) => {
      const cmpDate = (a.date || '').localeCompare(b.date || '');
      if (cmpDate !== 0) return cmpDate;
      const cmpTime = (a.startTime || '').localeCompare(b.startTime || '');
      if (cmpTime !== 0) return cmpTime;
      return (a.title || '').localeCompare(b.title || '');
    });
  }
  groups.sort((a, b) => a.weekKey.localeCompare(b.weekKey));
  return groups;
}

export function buildWeeklyCarouselPlan(week: WeeklyEventGroup): WeeklyCarouselPlan {
  const events = week.events;
  if (events.length === 0) {
    return {
      weekKey: week.weekKey,
      totalEvents: 0,
      isGrouped: false,
      slides: [
        {
          index: 1,
          total: 1,
          kind: 'cover',
          weekKey: week.weekKey,
          weekStart: week.weekStart,
          weekEnd: week.weekEnd,
          label: week.label,
          shortLabel: week.shortLabel,
          events: [],
        },
      ],
    };
  }

  if (events.length <= MAX_CAROUSEL_CONTENT_SLIDES) {
    const total = 1 + events.length;
    const slides: WeeklyCarouselSlidePlan[] = [
      {
        index: 1,
        total,
        kind: 'cover',
        weekKey: week.weekKey,
        weekStart: week.weekStart,
        weekEnd: week.weekEnd,
        label: week.label,
        shortLabel: week.shortLabel,
        events,
      },
      ...events.map((event, idx) => ({
        index: idx + 2,
        total,
        kind: 'single' as const,
        event,
        events: [event],
      })),
    ];
    return {
      weekKey: week.weekKey,
      totalEvents: events.length,
      isGrouped: false,
      slides,
    };
  }

  // Pack all events evenly across 9 content slides so zero events are left out.
  const groupCount = MAX_CAROUSEL_CONTENT_SLIDES;
  const total = 1 + groupCount;
  const baseSize = Math.floor(events.length / groupCount);
  const remainder = events.length % groupCount;

  const slides: WeeklyCarouselSlidePlan[] = [
    {
      index: 1,
      total,
      kind: 'cover',
      weekKey: week.weekKey,
      weekStart: week.weekStart,
      weekEnd: week.weekEnd,
      label: week.label,
      shortLabel: week.shortLabel,
      events,
    },
  ];

  let cursor = 0;
  for (let g = 0; g < groupCount; g += 1) {
    const size = baseSize + (g < remainder ? 1 : 0);
    const slice = events.slice(cursor, cursor + size);
    slides.push({
      index: g + 2,
      total,
      kind: 'group',
      events: slice,
      groupNumber: g + 1,
      groupCount,
      rangeStart: cursor + 1,
      rangeEnd: cursor + slice.length,
    });
    cursor += size;
  }

  return {
    weekKey: week.weekKey,
    totalEvents: events.length,
    isGrouped: true,
    slides,
  };
}

export function buildWeeklyCarouselCaption(week: WeeklyEventGroup): string {
  const count = week.events.length;
  const header = [
    `🔥 AGENDA DE LA SEMANA · ${week.shortLabel} (${count} ${count === 1 ? 'fecha' : 'fechas'})`,
    `📅 ${week.label}`,
    '',
  ];
  const footer = [
    '',
    '👉 Deslizá para ver todos los shows de la semana.',
    '📲 Horarios, lugares, música y links reales de entradas en degira.onrender.com',
    `🎵 Seguí a @${INSTAGRAM_HANDLE} para no perderte ninguna fecha.`,
    '',
    '#DeGira #AgendaSemanal #MusicaEnVivo #RecitalesBA #RecitalesArgentina #AgendaCultural #SalirEnBuenosAires',
  ];

  const maxLen = 2150;
  const baseLen = header.join('\n').length + footer.join('\n').length + 4;
  const budget = Math.max(200, maxLen - baseLen);

  const eventLines: string[] = [];
  let used = 0;
  let omitted = 0;

  for (let i = 0; i < week.events.length; i += 1) {
    const ev = week.events[i];
    const dayStr = formatShortDayEs(ev.date);
    const venuePart = ev.venueName && !ev.title.includes(ev.venueName) ? ` · ${ev.venueName}` : '';
    const timePart = ev.startTime ? ` (${ev.startTime} hs)` : '';
    const line = `• ${dayStr}: ${ev.title}${venuePart}${timePart}`;
    const remainingNoteReserve = i < week.events.length - 1 ? 65 : 0;
    if (used + line.length + 1 + remainingNoteReserve > budget) {
      omitted = week.events.length - i;
      break;
    }
    eventLines.push(line);
    used += line.length + 1;
  }

  if (omitted > 0) {
    eventLines.push(`… ¡y ${omitted} ${omitted === 1 ? 'fecha más' : 'fechas más'} en las hojas del carrusel!`);
  }

  return [...header, ...eventLines, ...footer].join('\n').trim().slice(0, 2200);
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

function drawConcertBackground(ctx: CanvasRenderingContext2D, W: number, H: number): void {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#020617');
  bg.addColorStop(0.5, '#0f172a');
  bg.addColorStop(1, '#083344');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(W * 0.82, 220, 40, W * 0.82, 220, 560);
  glow1.addColorStop(0, 'rgba(34, 211, 238, 0.25)');
  glow1.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(180, H - 180, 30, 180, H - 180, 520);
  glow2.addColorStop(0, 'rgba(245, 158, 11, 0.24)');
  glow2.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);
}

function drawSlideBadge(ctx: CanvasRenderingContext2D, W: number, index: number, total: number): void {
  const text = `${index} / ${total}`;
  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  const badgeW = ctx.measureText(text).width + 40;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(W - 56 - badgeW, 56, badgeW, 48, 24);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'center';
  ctx.fillText(text, W - 56 - badgeW / 2, 88);
  ctx.textAlign = 'left';
}

export function renderWeeklyCoverDataUrl(
  week: WeeklyEventGroup,
  totalSlides: number
): string | null {
  if (typeof document === 'undefined') return null;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  drawConcertBackground(ctx, W, H);

  // Outer card frame
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(42, 42, W - 84, H - 84, 42);
  ctx.stroke();

  // Brand top-left
  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 44px system-ui, -apple-system, sans-serif';
  ctx.fillText('DeGira', 76, 108);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(`@${INSTAGRAM_HANDLE}`, 246, 106);

  drawSlideBadge(ctx, W, 1, totalSlides);

  // Center pill
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 210, 290, 420, 62, 31);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('AGENDA DE LA SEMANA', W / 2, 330);

  // Main headline
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 88px system-ui, -apple-system, sans-serif';
  const shortLine = week.shortLabel;
  if (ctx.measureText(shortLine).width > W - 150) {
    ctx.font = '900 68px system-ui, -apple-system, sans-serif';
  }
  ctx.fillText(shortLine, W / 2, 498);

  const yearLabel = week.weekEnd.slice(0, 4);
  ctx.fillStyle = '#22d3ee';
  ctx.font = '900 66px system-ui, -apple-system, sans-serif';
  ctx.fillText(yearLabel, W / 2, 580);

  // Accent bar
  const barGrad = ctx.createLinearGradient(W / 2 - 140, 0, W / 2 + 140, 0);
  barGrad.addColorStop(0, '#f59e0b');
  barGrad.addColorStop(1, '#22d3ee');
  ctx.fillStyle = barGrad;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 140, 634, 280, 7, 4);
  ctx.fill();

  // Event count callout
  const count = week.events.length;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${count} ${count === 1 ? 'FECHA EN VIVO' : 'FECHAS EN VIVO'}`, W / 2, 728);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(week.label, W / 2, 782);

  // Unique locations preview (up to 4 neighborhoods/cities)
  const uniqueAreas = Array.from(
    new Set(
      week.events
        .map((e) => (e.venueNeighborhood || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 4);
  if (uniqueAreas.length > 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    const areaText = uniqueAreas.join('  ·  ');
    const wrappedAreas = wrapCanvasText(ctx, areaText, W - 180, 2);
    wrappedAreas.forEach((line, i) => {
      ctx.fillText(line, W / 2, 856 + i * 36);
    });
  }

  // Swipe CTA button
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.roundRect(W / 2 - 260, 1004, 520, 82, 41);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.font = '900 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('DESLIZÁ PARA VER TODOS →', W / 2, 1056);

  // Footer
  ctx.fillStyle = '#67e8f9';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('degira.onrender.com', W / 2, 1185);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('Entradas · Horarios · Lugares · YouTube · Spotify', W / 2, 1230);

  ctx.textAlign = 'left';
  return canvas.toDataURL('image/jpeg', 0.88);
}

export function renderWeeklyGroupSlideDataUrl(
  slide: Extract<WeeklyCarouselSlidePlan, { kind: 'group' }>,
  weekShortLabel: string
): string | null {
  if (typeof document === 'undefined') return null;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  drawConcertBackground(ctx, W, H);

  // Brand top-left
  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 36px system-ui, -apple-system, sans-serif';
  ctx.fillText('DeGira', 56, 90);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(`AGENDA · ${weekShortLabel}`, 196, 88);

  drawSlideBadge(ctx, W, slide.index, slide.total);

  // Sub-header
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Fechas ${slide.rangeStart} a ${slide.rangeEnd}`,
    56,
    144
  );

  // Dynamic stacked cards layout inside [172, 1244]
  const bodyTop = 174;
  const bodyBottom = 1246;
  const bodyHeight = bodyBottom - bodyTop;
  const items = slide.events;
  const n = items.length;
  const gap = n >= 6 ? 12 : n >= 4 ? 16 : 22;
  const cardH = Math.floor((bodyHeight - gap * Math.max(0, n - 1)) / Math.max(1, n));
  const cardX = 56;
  const cardW = W - 112;
  const isCompact = cardH < 175;
  const isUltraCompact = cardH < 130;

  items.forEach((ev, idx) => {
    const y = bodyTop + idx * (cardH + gap);

    // Card surface
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cardX, y, cardW, cardH, isUltraCompact ? 16 : 24);
    ctx.fill();
    ctx.stroke();

    // Left accent stripe
    const entryInfo = resolveEventEntryType(ev);
    ctx.fillStyle =
      entryInfo.type === 'gratis'
        ? '#10b981'
        : entryInfo.type === 'con_entrada'
        ? '#fbbf24'
        : '#22d3ee';
    ctx.beginPath();
    ctx.roundRect(cardX, y + 10, 8, Math.max(20, cardH - 20), 4);
    ctx.fill();

    const padX = cardX + 28;
    const innerW = cardW - 52;

    // Top row: Date/Time pill + Entry badge
    const dayBadge = formatCardDayBadge(ev.date, ev.startTime);
    const pillFontSize = isUltraCompact ? 17 : isCompact ? 20 : 23;
    ctx.font = `800 ${pillFontSize}px system-ui, -apple-system, sans-serif`;
    const pillW = Math.min(ctx.measureText(dayBadge).width + 26, innerW * 0.65);
    const pillH = isUltraCompact ? 28 : isCompact ? 34 : 40;
    const pillY = y + (isUltraCompact ? 10 : isCompact ? 16 : 22);

    ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
    ctx.beginPath();
    ctx.roundRect(padX, pillY, pillW, pillH, 10);
    ctx.fill();
    ctx.fillStyle = '#fcd34d';
    ctx.fillText(dayBadge, padX + 13, pillY + pillH - (isUltraCompact ? 8 : 10), pillW - 24);

    // Entry pill right-aligned
    const entryText = entryInfo.shortLabel.toUpperCase();
    ctx.font = `800 ${isUltraCompact ? 15 : isCompact ? 17 : 19}px system-ui, -apple-system, sans-serif`;
    const entryW = ctx.measureText(entryText).width + 24;
    const entryX = cardX + cardW - 24 - entryW;
    ctx.fillStyle =
      entryInfo.type === 'gratis'
        ? 'rgba(16, 185, 129, 0.92)'
        : entryInfo.type === 'con_entrada'
        ? 'rgba(251, 191, 36, 0.92)'
        : 'rgba(51, 65, 85, 0.92)';
    ctx.beginPath();
    ctx.roundRect(entryX, pillY, entryW, pillH, 10);
    ctx.fill();
    ctx.fillStyle = entryInfo.type === 'sin_confirmar' ? '#e2e8f0' : '#020617';
    ctx.fillText(entryText, entryX + 12, pillY + pillH - (isUltraCompact ? 8 : 10));

    // Title
    const titleFontSize = isUltraCompact ? 24 : isCompact ? 30 : n <= 2 ? 42 : 36;
    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 ${titleFontSize}px system-ui, -apple-system, sans-serif`;
    const titleMaxLines = isUltraCompact ? 1 : cardH >= 240 ? 2 : 1;
    const titleLines = wrapCanvasText(ctx, ev.title || 'Show en vivo', innerW, titleMaxLines);
    let cursorY = pillY + pillH + (isUltraCompact ? 26 : isCompact ? 36 : 48);
    titleLines.forEach((line) => {
      ctx.fillText(line, padX, cursorY);
      cursorY += titleFontSize + 8;
    });

    // Venue & Neighborhood
    const venueParts = [
      ev.venueName,
      ev.venueNeighborhood || ev.venueAddress,
    ].filter(Boolean);
    const venueStr = venueParts.join(' · ');
    if (venueStr) {
      const venueFontSize = isUltraCompact ? 19 : isCompact ? 22 : 26;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `600 ${venueFontSize}px system-ui, -apple-system, sans-serif`;
      const venueLine = wrapCanvasText(ctx, venueStr, innerW, 1)[0] || venueStr;
      ctx.fillText(venueLine, padX, cursorY - (isUltraCompact ? 4 : 2));
      cursorY += venueFontSize + (isCompact ? 10 : 14);
    }

    // Optional links hint (never genres!)
    if (!isUltraCompact && cursorY <= y + cardH - 12) {
      const ml = resolveEventMusicLinks(ev);
      const tl = resolveEventTicketLink(ev);
      const hints = [
        tl ? `Entradas (${tl.label})` : '',
        ml.youtubeUrl ? 'YouTube' : '',
        ml.spotifyUrl ? 'Spotify' : '',
      ].filter(Boolean);
      if (hints.length > 0) {
        ctx.fillStyle = '#67e8f9';
        ctx.font = `700 ${isCompact ? 18 : 21}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(
          wrapCanvasText(ctx, hints.join('  ·  '), innerW, 1)[0] || '',
          padX,
          Math.min(cursorY, y + cardH - 18)
        );
      }
    }
  });

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Más info y entradas en degira.onrender.com', 56, 1300);

  ctx.fillStyle = '#22d3ee';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  const handleText = `@${INSTAGRAM_HANDLE}`;
  const handleW = ctx.measureText(handleText).width;
  ctx.fillText(handleText, W - 56 - handleW, 1300);

  return canvas.toDataURL('image/jpeg', 0.88);
}

export async function renderWeeklyCarouselSlide(
  slide: WeeklyCarouselSlidePlan,
  week: WeeklyEventGroup
): Promise<{ dataUrl: string; filename: string }> {
  const baseName = `degira-semana-${week.weekKey}-hoja-${String(slide.index).padStart(2, '0')}.jpg`;
  if (slide.kind === 'cover') {
    const dataUrl = renderWeeklyCoverDataUrl(week, slide.total);
    if (!dataUrl) throw new Error('No se pudo generar la portada del carrusel.');
    return { dataUrl, filename: baseName };
  }
  if (slide.kind === 'single') {
    const rendered = await renderInstagramFlyerDataUrl(slide.event, 'image/jpeg');
    return { dataUrl: rendered.dataUrl, filename: baseName };
  }
  const dataUrl = renderWeeklyGroupSlideDataUrl(slide, week.shortLabel);
  if (!dataUrl) throw new Error(`No se pudo generar la hoja ${slide.index}.`);
  return { dataUrl, filename: baseName };
}
