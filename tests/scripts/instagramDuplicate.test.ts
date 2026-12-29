import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoPublishNewPromoToInstagramOnServer,
  hasInstagramEventBeenSent,
  InstagramHttpError,
  publishToInstagramOnServer,
  resetInstagramDuplicateCacheForTests,
} from '../../server/instagram.ts';
import {
  buildInstagramEventPayload,
  buildMonthlyReelCaption,
  buildMonthlyReelScript,
  buildReelScript,
  DUPLICATE_IG_PUBLISH_ERROR,
  formatMonthLabelEs,
  isEventPublishedToInstagram,
} from '../../src/utils/instagramShare.ts';
import type { EventProposal } from '../../src/types/index.ts';

const TEST_ENV: NodeJS.ProcessEnv = {
  INSTAGRAM_WEBHOOK_URL: 'https://hook.us2.make.com/testwebhook123456',
  INSTAGRAM_HANDLE: 'degiraoficial',
  VITE_FIREBASE_API_KEY: 'test-api-key',
};

function createFakeFetch() {
  let webhookCalls = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    // Firebase token lookup -> verified admin
    if (url.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
      return new Response(
        JSON.stringify({
          users: [
            {
              localId: 'admin-uid-1',
              email: 'ariel.najlis@gmail.com',
              emailVerified: true,
              disabled: false,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Pre-flight image check
    if (url === 'https://i.scdn.co/image/test-artist-photo.jpg') {
      return new Response('fakejpeg', {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
      });
    }

    // Make webhook dispatch
    if (url.includes('hook.us2.make.com')) {
      assert.equal(init?.method, 'POST');
      webhookCalls += 1;
      return new Response(JSON.stringify({ ok: true, id: `ig-media-${webhookCalls}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response('not found', { status: 404 });
  };

  return {
    fetchImpl,
    getWebhookCalls: () => webhookCalls,
  };
}

test('blocks second manual publish of same eventId with HTTP 409 and does not hit webhook twice', async () => {
  resetInstagramDuplicateCacheForTests();
  const fake = createFakeFetch();

  const payload = {
    eventId: 'ev-promo-dup-test-1',
    title: 'Noche Indie en Palermo',
    imageUrl: 'https://i.scdn.co/image/test-artist-photo.jpg',
    caption: 'Show en vivo #DeGira',
    trigger: 'manual',
    bearerToken: 'fake-admin-token',
  };

  const first = await publishToInstagramOnServer(payload, fake.fetchImpl, TEST_ENV);
  assert.equal(first.ok, true);
  assert.equal(fake.getWebhookCalls(), 1);
  assert.equal(hasInstagramEventBeenSent('ev-promo-dup-test-1'), true);

  await assert.rejects(
    () => publishToInstagramOnServer(payload, fake.fetchImpl, TEST_ENV),
    (err: unknown) => {
      assert.ok(err instanceof InstagramHttpError);
      assert.equal(err.statusCode, 409);
      assert.match(err.message, /ya fue publicado/i);
      return true;
    }
  );
  assert.equal(fake.getWebhookCalls(), 1);
});

test('blocks manual publish with HTTP 409 when instagramPublishedAt is already set (survives server restart)', async () => {
  resetInstagramDuplicateCacheForTests();
  const fake = createFakeFetch();

  await assert.rejects(
    () =>
      publishToInstagramOnServer(
        {
          eventId: 'ev-promo-cloud-flag-1',
          title: 'Recital ya publicado',
          imageUrl: 'https://i.scdn.co/image/test-artist-photo.jpg',
          caption: 'Show en vivo #DeGira',
          trigger: 'manual',
          instagramPublishedAt: '2026-12-28T12:00:00.000Z',
          bearerToken: 'fake-admin-token',
        },
        fake.fetchImpl,
        TEST_ENV
      ),
    (err: unknown) => {
      assert.ok(err instanceof InstagramHttpError);
      assert.equal(err.statusCode, 409);
      assert.equal(err.message, DUPLICATE_IG_PUBLISH_ERROR);
      return true;
    }
  );
  assert.equal(fake.getWebhookCalls(), 0);
});

test('blocks manual publish after auto-publish already sent the same eventId', async () => {
  resetInstagramDuplicateCacheForTests();
  const fake = createFakeFetch();

  const autoFirst = await autoPublishNewPromoToInstagramOnServer(
    {
      eventId: 'ev-promo-auto-then-manual',
      title: 'Ciclo Acústico',
      imageUrl: 'https://i.scdn.co/image/test-artist-photo.jpg',
      caption: 'Show en vivo #DeGira',
      bearerToken: 'fake-admin-token',
    },
    fake.fetchImpl,
    TEST_ENV
  );
  assert.equal(autoFirst.ok, true);
  assert.equal(autoFirst.duplicate, undefined);
  assert.equal(fake.getWebhookCalls(), 1);

  // Second auto-publish stays idempotent
  const autoSecond = await autoPublishNewPromoToInstagramOnServer(
    {
      eventId: 'ev-promo-auto-then-manual',
      title: 'Ciclo Acústico',
      imageUrl: 'https://i.scdn.co/image/test-artist-photo.jpg',
      caption: 'Show en vivo #DeGira',
      bearerToken: 'fake-admin-token',
    },
    fake.fetchImpl,
    TEST_ENV
  );
  assert.equal(autoSecond.duplicate, true);
  assert.equal(fake.getWebhookCalls(), 1);

  // Manual retry is rejected with 409
  await assert.rejects(
    () =>
      publishToInstagramOnServer(
        {
          eventId: 'ev-promo-auto-then-manual',
          title: 'Ciclo Acústico',
          imageUrl: 'https://i.scdn.co/image/test-artist-photo.jpg',
          caption: 'Show en vivo #DeGira',
          trigger: 'manual',
          bearerToken: 'fake-admin-token',
        },
        fake.fetchImpl,
        TEST_ENV
      ),
    (err: unknown) => err instanceof InstagramHttpError && err.statusCode === 409
  );
  assert.equal(fake.getWebhookCalls(), 1);
});

test('isEventPublishedToInstagram and buildInstagramEventPayload honor Firestore instagramPublishedAt', () => {
  const unpublished = {
    id: 'ev-promo-helper-1',
    title: 'Show sin publicar',
    venueName: 'Niceto',
    venueNeighborhood: 'Palermo Soho',
    date: '2027-02-10',
    startTime: '21:00',
    endTime: '23:00',
    venuePhoto: 'https://i.scdn.co/image/test-artist-photo.jpg',
  } as EventProposal;

  const published: EventProposal = {
    ...unpublished,
    id: 'ev-promo-helper-2',
    instagramPublishedAt: '2026-12-28T13:00:00.000Z',
  };

  assert.equal(isEventPublishedToInstagram(unpublished, []), false);
  assert.equal(isEventPublishedToInstagram(unpublished, ['ev-promo-helper-1']), true);
  assert.equal(isEventPublishedToInstagram(published, []), true);

  const payload = buildInstagramEventPayload(published, 'Caption');
  assert.equal(payload.instagramPublishedAt, '2026-12-28T13:00:00.000Z');
  const unpublishedPayload = buildInstagramEventPayload(unpublished, 'Caption');
  assert.equal(unpublishedPayload.instagramPublishedAt, undefined);
});

test('allows Admin allowRepublish bypass with republished flag and supports Reel videoUrl', async () => {
  resetInstagramDuplicateCacheForTests();
  const capturedBodies: Record<string, unknown>[] = [];
  const baseFake = createFakeFetch();
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('hook.us2.make.com') && typeof init?.body === 'string') {
      capturedBodies.push(JSON.parse(init.body));
    }
    return baseFake.fetchImpl(input, init);
  };

  const res = await publishToInstagramOnServer(
    {
      eventId: 'ev-promo-republish-reel-1',
      title: 'Noche de Rock',
      imageUrl: 'https://i.scdn.co/image/test-artist-photo.jpg',
      videoUrl: 'https://i.scdn.co/image/test-artist-photo.jpg',
      mediaType: 'reel',
      caption: 'Reel en vivo #DeGira',
      trigger: 'manual',
      instagramPublishedAt: '2026-12-28T12:00:00.000Z',
      allowRepublish: true,
      bearerToken: 'fake-admin-token',
    },
    fetchImpl,
    TEST_ENV
  );
  assert.equal(res.ok, true);
  assert.equal(capturedBodies.length, 1);
  assert.equal(capturedBodies[0].republished, true);
  assert.equal(capturedBodies[0].mediaType, 'reel');
  assert.equal(capturedBodies[0].videoUrl, 'https://i.scdn.co/image/test-artist-photo.jpg');
});

test('buildReelScript produces concise Argentine rock promo referencing DeGira Oficial', () => {
  const script = buildReelScript({
    id: 'ev-promo-script-1',
    title: 'Horcas en Groove',
    directLineupDescription: 'Horcas y bandas invitadas',
    venueName: 'Palermo Groove',
    venueNeighborhood: 'Palermo Soho',
    date: '2027-01-02',
    startTime: '19:00',
    endTime: '23:30',
    publicEntryMode: 'paga',
    ticketPriceARS: 15000,
    venuePhoto: 'https://i.scdn.co/image/test-artist-photo.jpg',
  } as EventProposal);
  assert.match(script, /Horcas en Groove/);
  assert.match(script, /Palermo Groove/);
  assert.match(script, /DeGira Oficial/i);
  assert.ok(script.length <= 580);
});

test('monthly reel helpers build formatted month label, Argentine rock script and caption', () => {
  assert.equal(formatMonthLabelEs('2027-01'), 'Enero 2027');
  const events = [
    {
      id: 'ev-m1',
      title: 'Horcas en Groove',
      venueName: 'Palermo Groove',
      venueNeighborhood: 'Palermo Soho',
      date: '2027-01-02',
      startTime: '19:00',
      endTime: '23:30',
      venuePhoto: 'https://i.scdn.co/image/test-artist-photo.jpg',
    },
    {
      id: 'ev-m2',
      title: 'Catupecu en Estadio Obras',
      venueName: 'Obras',
      venueNeighborhood: 'Núñez',
      date: '2027-01-18',
      startTime: '21:00',
      endTime: '23:30',
      venuePhoto: 'https://i.scdn.co/image/test-artist-photo.jpg',
    },
  ] as EventProposal[];

  const script = buildMonthlyReelScript('2027-01', events, 14);
  assert.match(script, /Enero 2027/);
  assert.match(script, /14 fechas cargadas/);
  assert.match(script, /Horcas/);
  assert.match(script, /DeGira Oficial/i);
  assert.ok(script.length <= 820);

  const caption = buildMonthlyReelCaption('2027-01', events, 14);
  assert.match(caption, /AGENDA DE ENERO 2027/);
  assert.match(caption, /14 fechas en vivo/);
  assert.match(caption, /#AgendaEnero2027/);
  assert.match(caption, /4 fechas más en la cartelera/);
  assert.ok(caption.length <= 2100);
});

