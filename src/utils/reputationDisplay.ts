import type { EventReview360, Review } from '../types/index.ts';

export type ReputationTargetType = 'venue' | 'musician';

export interface ReputationCategoryDef {
  key: string;
  label: string;
}

export const VENUE_RATING_CATEGORIES: ReputationCategoryDef[] = [
  { key: 'soundQuality', label: 'Sonido & Acústica' },
  { key: 'paymentReliability', label: 'Puntualidad de Pago' },
  { key: 'hospitality', label: 'Hospitalidad & Trato' },
  { key: 'respect', label: 'Respeto al Músico' },
];

export const MUSICIAN_RATING_CATEGORIES: ReputationCategoryDef[] = [
  { key: 'punctuality', label: 'Puntualidad Prueba' },
  { key: 'liveSound', label: 'Sonido en Vivo' },
  { key: 'crowdDrawing', label: 'Convocatoria Público' },
  { key: 'professionalism', label: 'Profesionalismo' },
];

export function getReputationCategories(targetType: ReputationTargetType): ReputationCategoryDef[] {
  return targetType === 'venue' ? VENUE_RATING_CATEGORIES : MUSICIAN_RATING_CATEGORIES;
}

export interface UnifiedReviewItem {
  id: string;
  authorName: string;
  authorRoleLabel: string;
  authorAvatar?: string;
  eventTitle: string;
  date: string;
  rating: number;
  categoryRatings: Record<string, number>;
  comment: string;
  tags: string[];
}

export interface ReputationCategorySummary {
  key: string;
  label: string;
  average: number | null;
  count: number;
}

export interface UnifiedReputationSummary {
  count: number;
  average: number | null;
  categories: ReputationCategorySummary[];
  reviews: UnifiedReviewItem[];
}

function mapRoleLabel(role: string): string {
  if (role === 'bar' || role === 'venue') return 'Anfitrión';
  if (role === 'musico' || role === 'musician') return 'Músico';
  return 'Público';
}

function makeReviewFingerprint(authorName: string, rating: number, comment: string): string {
  return `${authorName.trim().toLowerCase()}|${Math.round(rating * 10)}|${comment.trim().toLowerCase()}`;
}

export function buildUnifiedReputationSummary(params: {
  targetType: ReputationTargetType;
  targetId?: string;
  legacyReviews?: Review[] | null;
  reviews360?: EventReview360[] | null;
}): UnifiedReputationSummary {
  const { targetType, targetId, legacyReviews, reviews360 } = params;
  const defs = getReputationCategories(targetType);
  const items: UnifiedReviewItem[] = [];
  const seenIds = new Set<string>();
  const seenFingerprints = new Set<string>();

  if (targetId && Array.isArray(reviews360)) {
    for (const r of reviews360) {
      if (!r || r.toType !== targetType || r.toId !== targetId) continue;
      const numericRating = Number(r.rating);
      if (!Number.isFinite(numericRating) || numericRating <= 0) continue;
      if (seenIds.has(r.id)) continue;
      const fp = makeReviewFingerprint(r.fromUserName || '', numericRating, r.comment || '');
      seenIds.add(r.id);
      seenFingerprints.add(fp);
      items.push({
        id: r.id,
        authorName: r.fromUserName || 'Usuario verificado',
        authorRoleLabel: mapRoleLabel(r.fromRole),
        eventTitle: r.eventTitle || 'Show verificado',
        date: r.createdAt || '',
        rating: numericRating,
        categoryRatings: r.categoryRatings && typeof r.categoryRatings === 'object' ? r.categoryRatings : {},
        comment: r.comment || '',
        tags: [],
      });
    }
  }

  if (Array.isArray(legacyReviews)) {
    for (const rev of legacyReviews) {
      if (!rev) continue;
      const numericRating = Number(rev.rating);
      if (!Number.isFinite(numericRating) || numericRating <= 0) continue;
      if (seenIds.has(rev.id)) continue;
      const fp = makeReviewFingerprint(rev.authorName || '', numericRating, rev.comment || '');
      if (seenFingerprints.has(fp)) continue;
      seenIds.add(rev.id);
      seenFingerprints.add(fp);
      items.push({
        id: rev.id,
        authorName: rev.authorName || 'Usuario verificado',
        authorRoleLabel: mapRoleLabel(rev.authorType),
        authorAvatar: rev.authorAvatar || undefined,
        eventTitle: rev.showVenueName || 'Show verificado',
        date: rev.showDate || rev.createdAt || '',
        rating: numericRating,
        categoryRatings:
          rev.criteriaBreakdown && typeof rev.criteriaBreakdown === 'object'
            ? rev.criteriaBreakdown
            : {},
        comment: rev.comment || '',
        tags: Array.isArray(rev.tags) ? rev.tags : [],
      });
    }
  }

  if (items.length === 0) {
    return {
      count: 0,
      average: null,
      categories: defs.map((d) => ({ key: d.key, label: d.label, average: null, count: 0 })),
      reviews: [],
    };
  }

  const totalRating = items.reduce((sum, item) => sum + item.rating, 0);
  const average = Number((totalRating / items.length).toFixed(2));

  const categories: ReputationCategorySummary[] = defs.map((def) => {
    const vals = items
      .map((item) => Number(item.categoryRatings?.[def.key]))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (vals.length === 0) {
      return { key: def.key, label: def.label, average: null, count: 0 };
    }
    const avg = vals.reduce((s, v) => s + v, 0) / vals.length;
    return {
      key: def.key,
      label: def.label,
      average: Number(avg.toFixed(1)),
      count: vals.length,
    };
  });

  return {
    count: items.length,
    average,
    categories,
    reviews: items,
  };
}

export function formatReputationScore(
  score: number | null | undefined,
  count: number,
  decimals = 2
): string {
  if (count <= 0 || score == null || !Number.isFinite(score) || score <= 0) {
    return '—';
  }
  return score.toFixed(decimals);
}

export function formatReputationCount(
  count: number,
  variant: 'short' | 'bilateral' | 'shows' = 'short'
): string {
  if (count <= 0) return 'Sin reseñas aún';
  if (variant === 'bilateral') {
    return count === 1 ? '1 reseña bilateral' : `${count} reseñas bilaterales`;
  }
  if (variant === 'shows') {
    return count === 1 ? '1 show' : `${count} shows`;
  }
  return count === 1 ? '1 reseña' : `${count} reseñas`;
}
