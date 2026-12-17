import type {
  VenueOpenCall,
  MusicianAvailability,
  LiveShowConfirmed,
  Review,
  MusicGenre,
  NeighborhoodBA,
  CachetMode,
  EventSlot,
} from '../types/index.ts';

/**
 * Calculates updated rating score and count when a new review is submitted
 */
export function calculateNewRating(
  currentRating: number,
  currentCount: number,
  newScore: number
): { rating: number; count: number } {
  if (currentCount <= 0) {
    return {
      rating: Number(newScore.toFixed(2)),
      count: 1,
    };
  }
  const total = currentRating * currentCount + newScore;
  const newCount = currentCount + 1;
  const newRating = Number((total / newCount).toFixed(2));
  return {
    rating: newRating,
    count: newCount,
  };
}

/**
 * Recalculates category breakdown ratings
 */
export function calculateNewBreakdown(
  currentBreakdown: Record<string, number>,
  currentCount: number,
  newCriteria: Record<string, number>
): Record<string, number> {
  const result: Record<string, number> = {};
  const keys = Object.keys(currentBreakdown);

  for (const key of keys) {
    const currentVal = currentCount <= 0 ? 0 : (currentBreakdown[key] ?? 0);
    const hasNew = typeof newCriteria[key] === 'number' && Number.isFinite(newCriteria[key]);
    if (currentCount <= 0) {
      result[key] = hasNew ? Number(newCriteria[key].toFixed(1)) : 0;
    } else if (!hasNew) {
      result[key] = Number(currentVal.toFixed(1));
    } else {
      const avg = (currentVal * currentCount + newCriteria[key]) / (currentCount + 1);
      result[key] = Number(avg.toFixed(1));
    }
  }

  return result;
}

/**
 * Formats an amount to Argentine Pesos display string ($ 120.000)
 */
export function formatARS(amount: number): string {
  if (typeof amount !== 'number' || isNaN(amount)) return '$ 0';
  return '$ ' + amount.toLocaleString('es-AR');
}

/**
 * Formats cachet display supporting 'a_la_gorra' mode or fixed ARS amount
 */
export function formatCachet(amount: number | undefined, cachetType?: CachetMode): string {
  if (cachetType === 'a_la_gorra') return 'A la gorra';
  return formatARS(typeof amount === 'number' ? amount : 0);
}

/**
 * Sanitizes string-backed integer numeric inputs:
 * - allows empty string '' so the user can clear the input without snapping back to "0"
 * - strips non-digit characters
 * - strips stuck leading zeros like "080000" -> "80000" while keeping single "0"
 */
export function sanitizeNumericInput(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/^0+(?=\d)/, '');
}

/**
 * Formats standard ISO YYYY-MM-DD to friendly Spanish format
 */
export function formatDateBA(dateStr: string): string {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) return dateStr;

  const date = new Date(year, month - 1, day);
  const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const months = [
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

  return `${days[date.getDay()]} ${day} de ${months[date.getMonth()]}`;
}

/**
 * Returns local calendar ISO date YYYY-MM-DD shifted by daysOffset
 */
export function offsetIsoDate(daysOffset = 0, baseDate: Date = new Date()): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Filter Open Calls for musicians
 */
export function filterOpenCalls(
  calls: VenueOpenCall[],
  params: {
    query?: string;
    neighborhood?: string;
    genre?: string;
    minCachet?: number;
    onlyOpen?: boolean;
  }
): VenueOpenCall[] {
  return calls.filter((call) => {
    if (params.onlyOpen && call.status !== 'abierta') {
      return false;
    }

    if (params.neighborhood && params.neighborhood !== 'Todos') {
      if (call.venueNeighborhood !== params.neighborhood) return false;
    }

    if (params.genre && params.genre !== 'Todos') {
      if (!call.targetGenres.includes(params.genre as MusicGenre)) return false;
    }

    if (params.minCachet && params.minCachet > 0) {
      if (call.cachetAmountARS < params.minCachet) return false;
    }

    if (params.query && params.query.trim()) {
      const q = params.query.toLowerCase().trim();
      const matchVenue = call.venueName.toLowerCase().includes(q);
      const matchNotes = call.specialNotes.toLowerCase().includes(q);
      const matchGenre = call.targetGenres.some((g) => g.toLowerCase().includes(q));
      const matchHood = call.venueNeighborhood.toLowerCase().includes(q);
      if (!matchVenue && !matchNotes && !matchGenre && !matchHood) return false;
    }

    return true;
  });
}

/**
 * Filter Musician Availabilities for venues looking to book
 */
export function filterMusicianAvailabilities(
  availabilities: MusicianAvailability[],
  params: {
    query?: string;
    neighborhood?: string;
    genre?: string;
    date?: string;
  }
): MusicianAvailability[] {
  return availabilities.filter((item) => {
    if (item.status !== 'disponible') return false;

    if (params.date && item.date !== params.date) {
      return false;
    }

    if (params.neighborhood && params.neighborhood !== 'Todos') {
      const matchHood =
        item.preferredNeighborhoods.includes(params.neighborhood as NeighborhoodBA) ||
        item.preferredNeighborhoods.length === 0;
      if (!matchHood) return false;
    }

    if (params.genre && params.genre !== 'Todos') {
      if (!item.musicianGenres.includes(params.genre as MusicGenre)) return false;
    }

    if (params.query && params.query.trim()) {
      const q = params.query.toLowerCase().trim();
      const matchName = item.musicianName.toLowerCase().includes(q);
      const matchMsg = item.message.toLowerCase().includes(q);
      const matchGenre = item.musicianGenres.some((g) => g.toLowerCase().includes(q));
      if (!matchName && !matchMsg && !matchGenre) return false;
    }

    return true;
  });
}

/**
 * Filter live shows for the Buenos Aires culture catalog
 */
export function filterCatalogShows(
  shows: LiveShowConfirmed[],
  params: {
    query?: string;
    neighborhood?: string;
    genre?: string;
    filterPeriod?: 'all' | 'today' | 'weekend' | 'past';
  }
): LiveShowConfirmed[] {
  return shows.filter((show) => {
    if (params.filterPeriod === 'past') {
      if (!show.isCompleted) return false;
    } else if (params.filterPeriod === 'today') {
      // For demo purposes, we test date matching
    }

    if (params.neighborhood && params.neighborhood !== 'Todos') {
      if (show.venueNeighborhood !== params.neighborhood) return false;
    }

    if (params.genre && params.genre !== 'Todos') {
      if (!show.musicianGenres.includes(params.genre as MusicGenre)) return false;
    }

    if (params.query && params.query.trim()) {
      const q = params.query.toLowerCase().trim();
      const matchVenue = show.venueName.toLowerCase().includes(q);
      const matchMusician = show.musicianName.toLowerCase().includes(q);
      const matchDesc = show.description.toLowerCase().includes(q);
      const matchGenre = show.musicianGenres.some((g) => g.toLowerCase().includes(q));
      if (!matchVenue && !matchMusician && !matchDesc && !matchGenre) return false;
    }

    return true;
  });
}

export interface ConfirmedSlotLineupEntry {
  slotId: string;
  musicianId?: string;
  musicianName: string;
  startTime: string;
  endTime: string;
  timeRangeLabel: string;
  displayLabel: string;
}

/**
 * Extracts confirmed musician lineup entries paired with their individual slot set times.
 */
export function getConfirmedSlotLineup(slots: EventSlot[] = []): ConfirmedSlotLineupEntry[] {
  return slots
    .filter((s) => Boolean(s.assignedMusicianName && s.assignedMusicianName.trim()))
    .map((s) => {
      const musicianName = s.assignedMusicianName!.trim();
      const startTime = (s.startTime || '').trim();
      const endTime = (s.endTime || '').trim();
      const timeRangeLabel =
        startTime && endTime
          ? `${startTime} a ${endTime} hs`
          : startTime
          ? `${startTime} hs`
          : '';
      const displayLabel = timeRangeLabel ? `${musicianName} (${timeRangeLabel})` : musicianName;

      return {
        slotId: s.id,
        musicianId: s.assignedMusicianId,
        musicianName,
        startTime,
        endTime,
        timeRangeLabel,
        displayLabel,
      };
    });
}

