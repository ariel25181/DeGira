export const ACCOUNTS_BLANK_SLATE_ISO = '2026-12-16T20:42:00.000Z';
export const ACCOUNTS_BLANK_SLATE_CUTOFF_MS = Date.parse(ACCOUNTS_BLANK_SLATE_ISO);
export const VENUES_BLANK_SLATE_CUTOFF_MS = ACCOUNTS_BLANK_SLATE_CUTOFF_MS;
export const BLANK_SLATE_CUTOFF_MS = Date.parse('2026-12-16T18:18:00.000Z');

export function resolveTimestampMillis(ts: unknown): number | null {
  if (!ts) return null;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts instanceof Date) return Number.isFinite(ts.getTime()) ? ts.getTime() : null;
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  return null;
}

export function isPreBlankSlateDoc(data: Record<string, any> | undefined): boolean {
  if (!data) return false;
  const ms =
    resolveTimestampMillis(data.updatedAtTimestamp) ??
    resolveTimestampMillis(data.createdAtTimestamp);
  if (ms === null) return false;
  return ms < BLANK_SLATE_CUTOFF_MS;
}

export function isPreAccountBlankSlateDoc(data: Record<string, any> | undefined): boolean {
  if (!data) return false;
  const ms =
    resolveTimestampMillis(data.updatedAtTimestamp) ??
    resolveTimestampMillis(data.createdAtTimestamp);
  if (ms === null) return false;
  return ms < ACCOUNTS_BLANK_SLATE_CUTOFF_MS;
}

export function isPreVenueBlankSlateDoc(data: Record<string, any> | undefined): boolean {
  if (!data) return false;
  const ms =
    resolveTimestampMillis(data.updatedAtTimestamp) ??
    resolveTimestampMillis(data.createdAtTimestamp);
  if (ms === null) return false;
  return ms < VENUES_BLANK_SLATE_CUTOFF_MS;
}
