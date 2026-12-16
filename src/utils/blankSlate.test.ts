import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNTS_BLANK_SLATE_CUTOFF_MS,
  BLANK_SLATE_CUTOFF_MS,
  VENUES_BLANK_SLATE_CUTOFF_MS,
  resolveTimestampMillis,
  isPreAccountBlankSlateDoc,
  isPreBlankSlateDoc,
  isPreVenueBlankSlateDoc,
} from './blankSlate.ts';
import {
  INITIAL_VENUES,
  INITIAL_OPEN_CALLS,
  INITIAL_MUSICIAN_AVAILABILITIES,
  INITIAL_LIVE_SHOWS,
  INITIAL_SPECTATOR_RESERVATIONS,
  INITIAL_EVENT_PROPOSALS,
  INITIAL_SLOT_BIDS,
  INITIAL_EVENT_RESERVATIONS,
  INITIAL_REVIEWS_360,
  INITIAL_MUSICIANS,
} from '../data/seedData.ts';

test('seedData starts completely blank for venues, events, bids, reservations, and 360 reviews', () => {
  assert.equal(INITIAL_VENUES.length, 0);
  assert.equal(INITIAL_OPEN_CALLS.length, 0);
  assert.equal(INITIAL_MUSICIAN_AVAILABILITIES.length, 0);
  assert.equal(INITIAL_LIVE_SHOWS.length, 0);
  assert.equal(INITIAL_SPECTATOR_RESERVATIONS.length, 0);
  assert.equal(INITIAL_EVENT_PROPOSALS.length, 0);
  assert.equal(INITIAL_SLOT_BIDS.length, 0);
  assert.equal(INITIAL_EVENT_RESERVATIONS.length, 0);
  assert.equal(INITIAL_REVIEWS_360.length, 0);

  for (const m of INITIAL_MUSICIANS) {
    assert.equal(m.reviewCount, 0);
    assert.equal(m.reviews.length, 0);
  }
});

test('resolveTimestampMillis handles Firestore-like objects, numbers, Dates, and null/invalid values', () => {
  assert.equal(resolveTimestampMillis(null), null);
  assert.equal(resolveTimestampMillis(undefined), null);
  assert.equal(resolveTimestampMillis(1700000000000), 1700000000000);
  assert.equal(resolveTimestampMillis(new Date('2026-12-01T12:00:00.000Z')), Date.parse('2026-12-01T12:00:00.000Z'));
  assert.equal(resolveTimestampMillis({ toMillis: () => 123456789 }), 123456789);
  assert.equal(resolveTimestampMillis({ seconds: 1700000000 }), 1700000000000);
});

test('isPreBlankSlateDoc and isPreAccountBlankSlateDoc filter docs before their cutoffs and keep optimistic/new docs', () => {
  assert.equal(isPreBlankSlateDoc(undefined), false);
  assert.equal(isPreBlankSlateDoc({ title: 'Optimistic write without server timestamp' }), false);
  assert.equal(
    isPreBlankSlateDoc({ updatedAtTimestamp: { toMillis: () => BLANK_SLATE_CUTOFF_MS - 1000 } }),
    true
  );
  assert.equal(
    isPreBlankSlateDoc({ createdAtTimestamp: { toMillis: () => BLANK_SLATE_CUTOFF_MS - 60000 } }),
    true
  );
  assert.equal(
    isPreBlankSlateDoc({ updatedAtTimestamp: { toMillis: () => BLANK_SLATE_CUTOFF_MS } }),
    false
  );
  assert.equal(
    isPreBlankSlateDoc({ updatedAtTimestamp: { toMillis: () => BLANK_SLATE_CUTOFF_MS + 1000 } }),
    false
  );

  assert.equal(BLANK_SLATE_CUTOFF_MS, Date.parse('2026-12-16T18:18:00.000Z'));
  assert.equal(ACCOUNTS_BLANK_SLATE_CUTOFF_MS, Date.parse('2026-12-16T20:42:00.000Z'));
  assert.equal(VENUES_BLANK_SLATE_CUTOFF_MS, ACCOUNTS_BLANK_SLATE_CUTOFF_MS);

  assert.equal(isPreAccountBlankSlateDoc(undefined), false);
  assert.equal(isPreAccountBlankSlateDoc({ ownerFullName: 'Optimistic' }), false);
  assert.equal(
    isPreAccountBlankSlateDoc({ updatedAtTimestamp: { toMillis: () => ACCOUNTS_BLANK_SLATE_CUTOFF_MS - 1 } }),
    true
  );
  assert.equal(
    isPreAccountBlankSlateDoc({ updatedAtTimestamp: { toMillis: () => ACCOUNTS_BLANK_SLATE_CUTOFF_MS } }),
    false
  );
  assert.equal(
    isPreVenueBlankSlateDoc({ updatedAtTimestamp: { toMillis: () => ACCOUNTS_BLANK_SLATE_CUTOFF_MS - 1000 } }),
    true
  );
  assert.equal(
    isPreVenueBlankSlateDoc({ updatedAtTimestamp: { toMillis: () => ACCOUNTS_BLANK_SLATE_CUTOFF_MS + 1000 } }),
    false
  );
});
