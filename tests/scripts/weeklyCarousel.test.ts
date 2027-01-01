import assert from 'node:assert/strict';
import test from 'node:test';
import type { EventProposal } from '../../src/types/index.ts';
import {
  buildWeeklyCarouselCaption,
  buildWeeklyCarouselPlan,
  getWeekRangeForDate,
  groupEventsByWeek,
  MAX_CAROUSEL_SLIDES,
} from '../../src/utils/weeklyCarousel.ts';
import {
  publishToInstagramOnServer,
  resetInstagramDuplicateCacheForTests,
  validateCarouselImageUrls,
} from '../../server/instagram.ts';

function makeEvent(id: string, date: string, startTime = '21:00', title?: string): EventProposal {
  return {
    id,
    title: title || `Show ${id}`,
    date,
    startTime,
    endTime: '23:00',
    venueName: `Bar ${id}`,
    venueNeighborhood: 'Palermo Soho',
    isPromoOnly: true,
    status: 'publicada',
    targetGenres: ['Rock'],
  } as EventProposal;
}

test('getWeekRangeForDate computes Monday-Sunday range including year boundary', () => {
  const newYearEve = getWeekRangeForDate('2026-12-31');
  assert.ok(newYearEve);
  assert.equal(newYearEve.weekStart, '2026-12-28');
  assert.equal(newYearEve.weekEnd, '2027-01-03');
  assert.equal(newYearEve.shortLabel, '28 DIC – 3 ENE');

  const monday = getWeekRangeForDate('2027-01-04');
  assert.ok(monday);
  assert.equal(monday.weekStart, '2027-01-04');
  assert.equal(monday.weekEnd, '2027-01-10');
  assert.equal(monday.shortLabel, '4 – 10 ENE');

  const sunday = getWeekRangeForDate('2027-01-10');
  assert.ok(sunday);
  assert.equal(sunday.weekKey, monday.weekKey);
});

test('groupEventsByWeek groups and sorts events chronologically', () => {
  const events = [
    makeEvent('w2-late', '2027-01-14', '22:00'),
    makeEvent('w1-b', '2027-01-06', '22:30'),
    makeEvent('w1-a', '2027-01-06', '20:00'),
    makeEvent('w1-first', '2027-01-04', '19:00'),
  ];
  const weeks = groupEventsByWeek(events);
  assert.equal(weeks.length, 2);
  assert.deepEqual(
    weeks[0].events.map((e) => e.id),
    ['w1-first', 'w1-a', 'w1-b']
  );
  assert.deepEqual(
    weeks[1].events.map((e) => e.id),
    ['w2-late']
  );
});

test('buildWeeklyCarouselPlan creates 1 slide per event when <= 9 events', () => {
  const events = Array.from({ length: 5 }, (_, i) =>
    makeEvent(`ev-${i + 1}`, `2027-01-0${i + 4}`)
  );
  const [week] = groupEventsByWeek(events);
  const plan = buildWeeklyCarouselPlan(week);

  assert.equal(plan.isGrouped, false);
  assert.equal(plan.slides.length, 6);
  assert.equal(plan.slides[0].kind, 'cover');
  assert.equal(plan.slides.slice(1).every((s) => s.kind === 'single'), true);
});

test('buildWeeklyCarouselPlan packs > 9 events into exactly 10 slides without omitting any event', () => {
  const events = Array.from({ length: 20 }, (_, i) =>
    makeEvent(
      `ev-${i + 1}`,
      `2027-01-${String(4 + (i % 7)).padStart(2, '0')}`,
      `${18 + (i % 5)}:00`
    )
  );
  const [week] = groupEventsByWeek(events);
  const plan = buildWeeklyCarouselPlan(week);

  assert.equal(plan.isGrouped, true);
  assert.equal(plan.slides.length, MAX_CAROUSEL_SLIDES);
  assert.equal(plan.slides[0].kind, 'cover');

  const groupSlides = plan.slides.slice(1);
  assert.equal(groupSlides.every((s) => s.kind === 'group'), true);
  const packedIds = groupSlides.flatMap((s) => s.events.map((e) => e.id));
  assert.equal(packedIds.length, 20);
  assert.equal(new Set(packedIds).size, 20);
  const sizes = groupSlides.map((s) => s.events.length);
  assert.deepEqual(sizes, [3, 3, 2, 2, 2, 2, 2, 2, 2]);
});

test('buildWeeklyCarouselCaption stays within Instagram 2200 char limit for large weeks', () => {
  const events = Array.from({ length: 45 }, (_, i) =>
    makeEvent(
      `ev-${i + 1}`,
      `2027-01-${String(4 + (i % 7)).padStart(2, '0')}`,
      '21:00',
      `Gran Noche de Música en Vivo Volumen ${i + 1} en Vivo`
    )
  );
  const [week] = groupEventsByWeek(events);
  const caption = buildWeeklyCarouselCaption(week);

  assert.ok(caption.length <= 2200);
  assert.ok(caption.includes('AGENDA DE LA SEMANA'));
  assert.ok(caption.includes('@degiraoficial'));
  assert.ok(caption.includes('fechas más'));
});

test('validateCarouselImageUrls enforces 2..10 public HTTPS URLs', () => {
  const valid = ['https://example.com/1.jpg', 'https://example.com/2.jpg'];
  assert.deepEqual(validateCarouselImageUrls(valid), valid);

  assert.throws(() => validateCarouselImageUrls('not-an-array'), /lista válida/i);
  assert.throws(() => validateCarouselImageUrls(['https://example.com/1.jpg']), /entre 2 y 10/i);
  assert.throws(
    () => validateCarouselImageUrls(Array.from({ length: 11 }, (_, i) => `https://example.com/${i}.jpg`)),
    /entre 2 y 10/i
  );
  assert.throws(
    () => validateCarouselImageUrls(['http://example.com/1.jpg', 'https://example.com/2.jpg']),
    /https:\/\//i
  );
  assert.throws(
    () => validateCarouselImageUrls(['https://localhost/1.jpg', 'https://example.com/2.jpg']),
    /privadas o locales/i
  );
});

test('publishToInstagramOnServer dispatches carousel payload to webhook', async () => {
  resetInstagramDuplicateCacheForTests();
  const captured: { body: Record<string, unknown> | null } = { body: null };

  const mockFetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({
          users: [{ email: 'ariel.najlis@gmail.com', emailVerified: true, localId: 'admin-1' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('hook.eu1.make.com')) {
      captured.body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      return new Response('Accepted', { status: 200 });
    }
    return new Response('Not found', { status: 404 });
  };

  const imageUrls = [
    'https://storage.googleapis.com/degira-test/slide-1.jpg',
    'https://storage.googleapis.com/degira-test/slide-2.jpg',
    'https://storage.googleapis.com/degira-test/slide-3.jpg',
  ];

  const env: NodeJS.ProcessEnv = {
    INSTAGRAM_WEBHOOK_URL: 'https://hook.eu1.make.com/test-webhook-id',
    FIREBASE_WEB_API_KEY: 'test-api-key',
    VITE_FIREBASE_API_KEY: 'test-api-key',
    INSTAGRAM_HANDLE: 'degiraoficial',
  };

  const res = await publishToInstagramOnServer(
    {
      eventId: 'weekly-2027-01-04',
      title: 'Agenda semanal: 4 – 10 ENE',
      caption: 'Agenda de la semana en @degiraoficial',
      imageUrl: imageUrls[0],
      imageUrls,
      mediaType: 'carousel',
      trigger: 'manual',
      allowRepublish: true,
      bearerToken: 'fake-admin-token',
    },
    mockFetch as typeof fetch,
    env
  );

  assert.equal(res.ok, true);
  assert.equal(res.provider, 'webhook');
  assert.ok(captured.body);
  assert.equal(captured.body.mediaType, 'carousel');
  assert.deepEqual(captured.body.imageUrls, imageUrls);
  assert.equal(captured.body.imageUrl, imageUrls[0]);
});
