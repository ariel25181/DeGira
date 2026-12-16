import test from 'node:test';
import assert from 'node:assert/strict';
import type { EventProposal } from '../types/index.ts';
import {
  canActorEditEventPhoto,
  DEFAULT_BAR_PHOTO,
  DEFAULT_EVENT_PHOTO,
  DEFAULT_MUSICIAN_PHOTO,
  MAX_EVENT_PHOTO_LENGTH,
  resolveEventPhotoUrl,
  validateEventPhotoInput,
} from './eventPhoto.ts';

function makeEvent(overrides: Partial<EventProposal> = {}): EventProposal {
  return {
    id: 'ev-photo-1',
    venueId: 'venue-1',
    venueName: 'Club Jazz',
    venueAddress: 'Honduras 4800',
    venueNeighborhood: 'Palermo Soho',
    venuePhoto: DEFAULT_EVENT_PHOTO,
    title: 'Noche de Prueba',
    date: '2026-12-20',
    startTime: '21:00',
    endTime: '23:30',
    totalCapacity: 80,
    remainingCapacity: 80,
    baseCachetARS: 60000,
    cachetType: 'fijo',
    ticketPriceARS: 8000,
    targetGenres: ['Jazz'],
    slots: [
      {
        id: 'slot-1',
        startTime: '21:00',
        endTime: '23:30',
        requiredMusicians: 2,
        status: 'libre',
      },
    ],
    rider: {
      stageSize: '5x4 m',
      soundSystem: 'PA',
      micCount: 4,
      backline: [],
      lighting: 'LED',
    },
    status: 'publicada',
    eventCode: 'DG-TEST-1',
    createdAt: '2026-12-01T12:00:00.000Z',
    ...overrides,
  };
}

test('validateEventPhotoInput accepts HTTPS URLs, safe local paths, and compressed data images while rejecting invalid schemes or oversized payloads', () => {
  assert.equal(validateEventPhotoInput('https://example.com/cover.jpg').valid, true);
  assert.equal(validateEventPhotoInput(DEFAULT_BAR_PHOTO).valid, true);
  assert.equal(validateEventPhotoInput(DEFAULT_MUSICIAN_PHOTO).valid, true);
  assert.equal(
    validateEventPhotoInput('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==').valid,
    true
  );

  assert.equal(validateEventPhotoInput('').valid, false);
  assert.equal(validateEventPhotoInput('//evil.example.com/x.jpg').valid, false);
  assert.equal(validateEventPhotoInput('/images/../secret.jpg').valid, false);
  assert.equal(validateEventPhotoInput('javascript:alert(1)').valid, false);
  assert.equal(validateEventPhotoInput('data:image/svg+xml;base64,PHN2Zz4=').valid, false);

  const oversized = `data:image/jpeg;base64,${'A'.repeat(MAX_EVENT_PHOTO_LENGTH)}`;
  assert.equal(validateEventPhotoInput(oversized).valid, false);

  assert.equal(resolveEventPhotoUrl('invalid-url'), DEFAULT_EVENT_PHOTO);
  assert.equal(resolveEventPhotoUrl('invalid-url', DEFAULT_MUSICIAN_PHOTO), DEFAULT_MUSICIAN_PHOTO);
  assert.equal(resolveEventPhotoUrl('https://example.com/a.jpg'), 'https://example.com/a.jpg');
});

test('canActorEditEventPhoto enforces creator ownership and blocks cancelled or archived events', () => {
  const barEvent = makeEvent({ venueId: 'venue-1' });
  const nowMs = Date.parse('2026-12-10T12:00:00-03:00');

  assert.equal(
    canActorEditEventPhoto({ event: barEvent, role: 'bar', venueId: 'venue-1', nowMs }),
    true
  );
  assert.equal(
    canActorEditEventPhoto({ event: barEvent, role: 'bar', venueId: 'venue-2', nowMs }),
    false
  );
  assert.equal(
    canActorEditEventPhoto({ event: barEvent, role: 'musico', musicianId: 'mus-1', nowMs }),
    false
  );
  assert.equal(
    canActorEditEventPhoto({ event: barEvent, role: 'espectador', nowMs }),
    false
  );

  const musicianDirect = makeEvent({
    originType: 'musico',
    isDirectEvent: true,
    directCreatorRole: 'musico',
    directCreatorId: 'mus-1',
  });
  assert.equal(
    canActorEditEventPhoto({ event: musicianDirect, role: 'musico', musicianId: 'mus-1', nowMs }),
    true
  );
  assert.equal(
    canActorEditEventPhoto({ event: musicianDirect, role: 'musico', musicianId: 'mus-2', nowMs }),
    false
  );
  assert.equal(
    canActorEditEventPhoto({ event: musicianDirect, role: 'bar', venueId: 'venue-1', nowMs }),
    false
  );

  const musicianConfirmedOpp = makeEvent({
    originType: 'musico',
    slots: [
      {
        id: 'slot-1',
        startTime: '21:00',
        endTime: '23:30',
        requiredMusicians: 2,
        assignedMusicianId: 'mus-1',
        status: 'confirmado',
      },
    ],
  });
  assert.equal(
    canActorEditEventPhoto({
      event: musicianConfirmedOpp,
      role: 'musico',
      musicianId: 'mus-1',
      nowMs,
    }),
    true
  );
  assert.equal(
    canActorEditEventPhoto({
      event: musicianConfirmedOpp,
      role: 'bar',
      venueId: 'venue-1',
      nowMs,
    }),
    true
  );

  const cancelledEvent = makeEvent({ status: 'cancelada' });
  assert.equal(
    canActorEditEventPhoto({ event: cancelledEvent, role: 'bar', venueId: 'venue-1', nowMs }),
    false
  );
});
