import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedReputationSummary,
  formatReputationCount,
  formatReputationScore,
} from './reputationDisplay.ts';
import type { EventReview360, Review } from '../types/index.ts';

test('returns null averages and zero count when there are no actual reviews', () => {
  const venueSummary = buildUnifiedReputationSummary({
    targetType: 'venue',
    targetId: 'venue-1',
    legacyReviews: [],
    reviews360: [],
  });
  assert.equal(venueSummary.count, 0);
  assert.equal(venueSummary.average, null);
  assert.equal(venueSummary.categories.length, 4);
  for (const cat of venueSummary.categories) {
    assert.equal(cat.average, null);
    assert.equal(cat.count, 0);
  }
  assert.equal(formatReputationScore(venueSummary.average, venueSummary.count, 2), '—');
  assert.equal(formatReputationScore(4.94, 0, 2), '—');
  assert.equal(formatReputationCount(0), 'Sin reseñas aún');
  assert.equal(formatReputationCount(0, 'bilateral'), 'Sin reseñas aún');
});

test('aggregates legacy reviews and reviews360 without double counting duplicates', () => {
  const legacy: Review[] = [
    {
      id: 'rev-1',
      targetType: 'venue',
      targetId: 'venue-1',
      authorType: 'musician',
      authorId: 'mus-1',
      authorName: 'Músico Test 1',
      authorAvatar: '',
      showDate: '2026-12-10',
      showVenueName: 'Noche de Jazz',
      rating: 4,
      criteriaBreakdown: { soundQuality: 4, paymentReliability: 5, hospitality: 4, respect: 3 },
      comment: 'Muy buen trato',
      tags: ['puntual'],
      createdAt: '2026-12-11',
    },
    {
      // Duplicate of rev360-1 mirrored into profile.reviews with a different id
      id: 'rev-mirror',
      targetType: 'venue',
      targetId: 'venue-1',
      authorType: 'musician',
      authorId: 'mus-2',
      authorName: 'Músico Test 2',
      authorAvatar: '',
      showDate: '2026-12-12',
      showVenueName: 'Ciclo Indie',
      rating: 5,
      criteriaBreakdown: { soundQuality: 5, paymentReliability: 5 },
      comment: 'Excelente sonido',
      tags: [],
      createdAt: '2026-12-13',
    },
  ];

  const reviews360: EventReview360[] = [
    {
      id: 'rev360-1',
      eventId: 'ev-2',
      eventTitle: 'Ciclo Indie',
      fromRole: 'musico',
      fromUserId: 'mus-2',
      fromUserName: 'Músico Test 2',
      toType: 'venue',
      toId: 'venue-1',
      toName: 'Bar Test 1',
      rating: 5,
      categoryRatings: { soundQuality: 5, paymentReliability: 5, hospitality: 5 },
      comment: 'Excelente sonido',
      createdAt: '2026-12-13',
    },
    {
      // Belongs to another venue, must be ignored
      id: 'rev360-other',
      eventId: 'ev-3',
      eventTitle: 'Otro',
      fromRole: 'musico',
      fromUserId: 'mus-2',
      fromUserName: 'Músico Test 2',
      toType: 'venue',
      toId: 'venue-2',
      toName: 'Bar Test 2',
      rating: 1,
      categoryRatings: { soundQuality: 1 },
      comment: 'Otro local',
      createdAt: '2026-12-13',
    },
  ];

  const summary = buildUnifiedReputationSummary({
    targetType: 'venue',
    targetId: 'venue-1',
    legacyReviews: legacy,
    reviews360,
  });

  assert.equal(summary.count, 2);
  assert.equal(summary.average, 4.5);
  assert.equal(formatReputationScore(summary.average, summary.count, 2), '4.50');
  assert.equal(formatReputationCount(1), '1 reseña');
  assert.equal(formatReputationCount(2, 'bilateral'), '2 reseñas bilaterales');

  const sound = summary.categories.find((c) => c.key === 'soundQuality');
  const respect = summary.categories.find((c) => c.key === 'respect');
  assert.deepEqual(sound, { key: 'soundQuality', label: 'Sonido & Acústica', average: 4.5, count: 2 });
  assert.deepEqual(respect, { key: 'respect', label: 'Respeto al Músico', average: 3, count: 1 });
});
