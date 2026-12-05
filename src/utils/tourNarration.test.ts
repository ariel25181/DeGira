import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampTourStepIndex,
  findTourStepForTime,
  formatSecondsMMSS,
  selectSpanishVoice,
} from './tourNarration.ts';
import { TOUR } from '../content/tour.ts';

test('selectSpanishVoice prioritizes es-AR, then es-419, then es-ES, returning null when none match', () => {
  const englishOnly = [{ lang: 'en-US', name: 'Alex' }, { lang: 'pt-BR', name: 'Luciana' }];
  assert.equal(selectSpanishVoice(englishOnly), null);
  assert.equal(selectSpanishVoice([]), null);

  const mixed = [
    { lang: 'en-US', name: 'English' },
    { lang: 'es-ES', name: 'Monica', default: true },
    { lang: 'es-419', name: 'Latin Spanish' },
    { lang: 'es-AR', name: 'Tomas' },
  ];
  assert.equal(selectSpanishVoice(mixed)?.lang, 'es-AR');

  const withoutAr = [
    { lang: 'es-ES', name: 'Monica' },
    { lang: 'es-419', name: 'Google español de Estados Unidos' },
  ];
  assert.equal(selectSpanishVoice(withoutAr)?.lang, 'es-419');

  const genericEs = [{ lang: 'es', name: 'Castellano' }];
  assert.equal(selectSpanishVoice(genericEs)?.name, 'Castellano');
});

test('findTourStepForTime maps playback seconds cleanly across all 4 steps', () => {
  const steps = TOUR.anfitrion;
  assert.equal(findTourStepForTime(steps, -2), 0);
  assert.equal(findTourStepForTime(steps, 0), 0);
  assert.equal(findTourStepForTime(steps, 13.9), 0);
  assert.equal(findTourStepForTime(steps, 14), 1);
  assert.equal(findTourStepForTime(steps, 27.5), 1);
  assert.equal(findTourStepForTime(steps, 28), 2);
  assert.equal(findTourStepForTime(steps, 41.9), 2);
  assert.equal(findTourStepForTime(steps, 42), 3);
  assert.equal(findTourStepForTime(steps, 56), 3);
  assert.equal(findTourStepForTime(steps, 99), 3);
  assert.equal(findTourStepForTime([], 10), 0);
});

test('clampTourStepIndex and formatSecondsMMSS enforce safe bounds and formatting', () => {
  assert.equal(clampTourStepIndex(-5, 4), 0);
  assert.equal(clampTourStepIndex(2.8, 4), 2);
  assert.equal(clampTourStepIndex(10, 4), 3);
  assert.equal(clampTourStepIndex(2, 0), 0);

  assert.equal(formatSecondsMMSS(0), '0:00');
  assert.equal(formatSecondsMMSS(14), '0:14');
  assert.equal(formatSecondsMMSS(56.8), '0:56');
  assert.equal(formatSecondsMMSS(75), '1:15');
  assert.equal(formatSecondsMMSS(-3), '0:00');
});
