import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveCustomAccountEntityId,
  mergeWithSeedProfiles,
  resolveCurrentMusicianStrict,
} from './accountIdentity.ts';
import { INITIAL_MUSICIANS } from '../data/seedData.ts';

test('resolveCustomAccountEntityId maps test accounts canonically and gives unique non-colliding IDs to custom accounts', () => {
  assert.equal(resolveCustomAccountEntityId('musico', 'musico1@degira.com.ar'), 'mus-1');
  assert.equal(resolveCustomAccountEntityId('musico', 'musico2@degira.com.ar'), 'mus-2');
  assert.equal(resolveCustomAccountEntityId('bar', 'bar1@degira.com.ar'), 'venue-1');
  assert.equal(resolveCustomAccountEntityId('bar', 'bar2@degira.com.ar'), 'venue-2');

  const qa1 = resolveCustomAccountEntityId('musico', 'qa1@degira.com.ar', 'Músico QA 1');
  const qa2 = resolveCustomAccountEntityId('musico', 'qa2@degira.com.ar', 'Músico QA 2');

  assert.notEqual(qa1, 'mus-1');
  assert.notEqual(qa1, 'mus-2');
  assert.notEqual(qa2, 'mus-1');
  assert.notEqual(qa2, 'mus-2');
  assert.notEqual(qa1, qa2);

  // Deterministic across logins
  assert.equal(resolveCustomAccountEntityId('musico', 'QA1@degira.com.ar ', 'Otro'), qa1);
});

test('mergeWithSeedProfiles guarantees mus-1 and mus-2 remain present even if localStorage dropped one', () => {
  const onlyCustom = [
    {
      ...INITIAL_MUSICIANS[0],
      id: 'mus-qa-1',
      stageName: 'Músico QA 1',
    },
  ];
  const merged = mergeWithSeedProfiles(INITIAL_MUSICIANS, onlyCustom);
  assert.ok(merged.some((m) => m.id === 'mus-1'));
  assert.ok(merged.some((m) => m.id === 'mus-2'));
  assert.ok(merged.some((m) => m.id === 'mus-qa-1'));
});

test('resolveCurrentMusicianStrict never falls back to mus-1 when activeMusicianId is mus-2 or custom', () => {
  const onlyMus1 = [{ ...INITIAL_MUSICIANS[0], stageName: 'Músico QA 1' }];

  const resolvedMus2 = resolveCurrentMusicianStrict({
    musicians: onlyMus1,
    activeMusicianId: 'mus-2',
    fallbackStageName: 'Músico Test 2',
  });
  assert.equal(resolvedMus2.id, 'mus-2');
  assert.equal(resolvedMus2.stageName, 'Músico Test 2');

  const resolvedCustom = resolveCurrentMusicianStrict({
    musicians: INITIAL_MUSICIANS,
    activeMusicianId: 'mus-acc-xyz',
    fallbackStageName: 'Músico QA 1',
  });
  assert.equal(resolvedCustom.id, 'mus-acc-xyz');
  assert.equal(resolvedCustom.stageName, 'Músico QA 1');
});
