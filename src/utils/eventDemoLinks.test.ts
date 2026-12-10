import test from 'node:test';
import assert from 'node:assert/strict';
import type { EventProposal } from '../types/index.ts';
import {
  buildDefaultEventDemoLinks,
  canActorEditEventDemoLinks,
  classifyDemoLinkPlatform,
  isValidDemoLinkUrl,
  normalizeDemoLinkInput,
  sanitizeEventDemoLinks,
  validateEventDemoLinkInputs,
} from './eventDemoLinks.ts';

function makeEvent(overrides: Partial<EventProposal> = {}): EventProposal {
  return {
    id: 'ev-test-1',
    venueId: 'venue-1',
    venueName: 'Bar Test 1',
    venueAddress: 'Defensa 850',
    venueNeighborhood: 'San Telmo',
    venuePhoto: '',
    title: 'Noche Clapper',
    date: '2026-12-20',
    startTime: '21:00',
    endTime: '23:30',
    totalCapacity: 80,
    remainingCapacity: 80,
    baseCachetARS: 0,
    cachetType: 'fijo',
    publicEntryMode: 'paga',
    ticketPriceARS: 8000,
    targetGenres: ['Indie'],
    slots: [
      {
        id: 'slot-1',
        startTime: '21:00',
        endTime: '23:30',
        requiredMusicians: 3,
        assignedMusicianId: 'mus-1',
        assignedMusicianName: 'Músico Test 1',
        status: 'confirmado',
      },
    ],
    rider: {
      stageSize: '5x4m',
      soundSystem: 'PA',
      micCount: 4,
      backline: [],
      lighting: 'LED',
    },
    status: 'publicada',
    eventCode: 'DG-BAR1-1234',
    createdAt: '2026-12-08T10:00:00.000Z',
    ...overrides,
  };
}

test('normalizeDemoLinkInput auto-prepends https for bare domains and blocks javascript:', () => {
  assert.equal(
    normalizeDemoLinkInput('open.spotify.com/artist/test'),
    'https://open.spotify.com/artist/test'
  );
  assert.equal(isValidDemoLinkUrl('open.spotify.com/artist/test'), true);
  assert.equal(isValidDemoLinkUrl('https://youtu.be/dQw4w9WgXcQ'), true);
  assert.equal(isValidDemoLinkUrl('javascript:alert(1)'), false);
  assert.equal(isValidDemoLinkUrl('not a url'), false);
});

test('classifyDemoLinkPlatform identifies Spotify, YouTube, Bandcamp, SoundCloud, and generic links', () => {
  assert.deepEqual(
    classifyDemoLinkPlatform('https://open.spotify.com/track/123'),
    { platform: 'spotify', label: 'Spotify' }
  );
  assert.deepEqual(
    classifyDemoLinkPlatform('https://youtube.com/@musicotest1'),
    { platform: 'youtube', label: 'YouTube' }
  );
  assert.deepEqual(
    classifyDemoLinkPlatform('https://youtu.be/abc123'),
    { platform: 'youtube', label: 'YouTube' }
  );
  assert.deepEqual(
    classifyDemoLinkPlatform('https://banda.bandcamp.com'),
    { platform: 'bandcamp', label: 'Bandcamp' }
  );
  assert.deepEqual(
    classifyDemoLinkPlatform('https://soundcloud.com/banda'),
    { platform: 'soundcloud', label: 'SoundCloud' }
  );
  assert.deepEqual(
    classifyDemoLinkPlatform('https://mibanda.com/audio'),
    { platform: 'other', label: 'Demo' }
  );
});

test('sanitizeEventDemoLinks deduplicates case-insensitively and caps at 10', () => {
  const sanitized = sanitizeEventDemoLinks([
    'https://open.spotify.com/artist/a',
    'HTTPS://open.spotify.com/artist/a',
    '  youtube.com/watch?v=123  ',
    'javascript:alert(1)',
    '',
  ]);
  assert.deepEqual(sanitized, [
    'https://open.spotify.com/artist/a',
    'https://youtube.com/watch?v=123',
  ]);

  const overLimit = Array.from({ length: 14 }, (_, i) => `https://youtube.com/watch?v=v${i}`);
  assert.equal(sanitizeEventDemoLinks(overLimit).length, 10);
});

test('validateEventDemoLinkInputs allows empty list (all defaults deleted) and flags bad URLs', () => {
  assert.deepEqual(validateEventDemoLinkInputs(['', '   ']), {
    valid: true,
    sanitized: [],
  });

  const invalid = validateEventDemoLinkInputs([
    'https://open.spotify.com/artist/ok',
    'link-invalido',
  ]);
  assert.equal(invalid.valid, false);
  assert.match(invalid.error || '', /link #2/i);
});

test('buildDefaultEventDemoLinks pulls Spotify, YouTube, Bandcamp, SoundCloud defaults without duplicates', () => {
  const links = buildDefaultEventDemoLinks({
    musicLinks: {
      spotifyUrl: 'https://open.spotify.com/artist/degira-mus-1',
      youtubeUrl: 'https://youtube.com/@musicotest1',
      bandcampUrl: 'https://musicotest1.bandcamp.com',
      soundcloudUrl: 'https://soundcloud.com/musicotest1',
    },
    youtubeSampleUrl: 'https://youtube.com/@musicotest1',
  });
  assert.deepEqual(links, [
    'https://open.spotify.com/artist/degira-mus-1',
    'https://youtube.com/@musicotest1',
    'https://musicotest1.bandcamp.com',
    'https://soundcloud.com/musicotest1',
  ]);
});

test('canActorEditEventDemoLinks enforces creator ownership and non-terminal status', () => {
  const nowMs = Date.UTC(2026, 11, 8, 12, 0, 0);

  // Musician-created direct event
  const musDirect = makeEvent({
    isDirectEvent: true,
    directCreatorRole: 'musico',
    directCreatorId: 'mus-1',
    originType: 'musico',
  });
  assert.equal(
    canActorEditEventDemoLinks({
      event: musDirect,
      role: 'musico',
      musicianId: 'mus-1',
      nowMs,
    }),
    true
  );
  assert.equal(
    canActorEditEventDemoLinks({
      event: musDirect,
      role: 'musico',
      musicianId: 'mus-2',
      nowMs,
    }),
    false
  );
  assert.equal(
    canActorEditEventDemoLinks({
      event: musDirect,
      role: 'bar',
      venueId: 'venue-1',
      nowMs,
    }),
    false
  );

  // Bar-created event
  const barEvent = makeEvent({
    isDirectEvent: false,
    originType: 'bar',
    venueId: 'venue-1',
  });
  assert.equal(
    canActorEditEventDemoLinks({
      event: barEvent,
      role: 'bar',
      venueId: 'venue-1',
      nowMs,
    }),
    true
  );
  assert.equal(
    canActorEditEventDemoLinks({
      event: barEvent,
      role: 'musico',
      musicianId: 'mus-1',
      nowMs,
    }),
    false
  );

  // Cancelled or archived event cannot be edited
  assert.equal(
    canActorEditEventDemoLinks({
      event: makeEvent({ ...barEvent, status: 'cancelada' }),
      role: 'bar',
      venueId: 'venue-1',
      nowMs,
    }),
    false
  );
  assert.equal(
    canActorEditEventDemoLinks({
      event: makeEvent({ ...barEvent, date: '2026-12-01' }),
      role: 'bar',
      venueId: 'venue-1',
      nowMs,
    }),
    false
  );
});
