import { mulberry32, shuffle } from './distractors';
import { KANA, type KanaChar } from './kanaCourse';
import type { KanaForm, KanaLevel } from './kanaPlan';

export const WRITE_ROUND = 8;
/** They sound exactly like じ and ず, so nobody could know which one is meant. */
const SAME_SOUND = 'ぢづヂヅ';

/** Kana that can be asked for writing: one character each, answered right at least once. */
export const writable = (levels: Map<string, KanaLevel>): KanaChar[] =>
  KANA.filter((k) => k.stage !== 'combo' && !SAME_SOUND.includes(k.char) && ['learned', 'mastered'].includes(levels.get(k.id) ?? 'new'));

/** One round, the ones that go wrong lately first, otherwise in a new order every time. */
export function writeRound(levels: Map<string, KanaLevel>, form: Map<string, KanaForm>, seed: number): KanaChar[] {
  const rank = (k: KanaChar) => ({ red: 0, yellow: 1, green: 2, none: 2 })[form.get(k.id)?.tone ?? 'none'];
  return shuffle(writable(levels), mulberry32(seed)).sort((a, b) => rank(a) - rank(b)).slice(0, WRITE_ROUND);
}
