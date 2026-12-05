import type { TourStep } from '../content/tour.ts';

export interface SpeechVoiceCandidate {
  lang: string;
  name?: string;
  default?: boolean;
  localService?: boolean;
}

const SPANISH_LANG_PRIORITY = ['es-ar', 'es-419', 'es-uy', 'es-cl', 'es-mx', 'es-es'];

/**
 * Selects the best Spanish ("castellano") voice available in the browser SpeechSynthesis API,
 * prioritizing Rioplatense / Latin American Spanish (`es-AR`, `es-419`) and falling back to any `es*` voice.
 */
export function selectSpanishVoice<T extends SpeechVoiceCandidate>(voices: readonly T[]): T | null {
  if (!voices || voices.length === 0) return null;

  const spanishVoices = voices.filter((v) =>
    typeof v.lang === 'string' && v.lang.trim().toLowerCase().startsWith('es')
  );
  if (spanishVoices.length === 0) return null;

  const scoreVoice = (voice: T): number => {
    const normalizedLang = voice.lang.trim().toLowerCase().replace('_', '-');
    const tierIndex = SPANISH_LANG_PRIORITY.indexOf(normalizedLang);
    const langScore = tierIndex >= 0 ? (SPANISH_LANG_PRIORITY.length - tierIndex) * 100 : 10;
    const defaultBonus = voice.default ? 20 : 0;
    const naturalBonus = /natural|google|online|neural/i.test(voice.name || '') ? 15 : 0;
    return langScore + defaultBonus + naturalBonus;
  };

  let best = spanishVoices[0];
  let bestScore = scoreVoice(best);
  for (let i = 1; i < spanishVoices.length; i += 1) {
    const candidate = spanishVoices[i];
    const score = scoreVoice(candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Clamps a tour step index to valid bounds [0, totalSteps - 1].
 */
export function clampTourStepIndex(index: number, totalSteps: number): number {
  if (totalSteps <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(totalSteps - 1, Math.max(0, Math.floor(index)));
}

/**
 * Finds the active tour step index for a given playback position in seconds.
 */
export function findTourStepForTime(
  steps: readonly Pick<TourStep, 'startSec' | 'endSec'>[],
  timeSec: number
): number {
  if (!steps || steps.length === 0) return 0;
  if (!Number.isFinite(timeSec) || timeSec <= steps[0].startSec) return 0;

  for (let i = 0; i < steps.length; i += 1) {
    const s = steps[i];
    if (timeSec >= s.startSec && timeSec < s.endSec) {
      return i;
    }
  }
  return steps.length - 1;
}

/**
 * Formats seconds as M:SS (e.g. 0:14, 0:56) for tabular time indicators.
 */
export function formatSecondsMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const rounded = Math.floor(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
