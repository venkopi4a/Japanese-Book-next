import { shuffle, type Rng } from './distractors';

/**
 * Pairs of words that differ only in length: a long vowel (おばさん / おばあさん) or a small っ (きて / きって).
 * Japanese listeners hear this difference immediately; learners miss it. The drill plays one word and asks which spelling it was.
 * None of these words is in the starter library, so each has its own recording (scripts/make-contrast-audio.py, one voice for both sides).
 */
export interface Contrast { short: { text: string; en: string }; long: { text: string; en: string }; kind: 'long vowel' | 'small っ' }

export const CONTRASTS: Contrast[] = [
  { short: { text: 'おばさん', en: 'aunt' }, long: { text: 'おばあさん', en: 'grandmother' }, kind: 'long vowel' },
  { short: { text: 'おじさん', en: 'uncle' }, long: { text: 'おじいさん', en: 'grandfather' }, kind: 'long vowel' },
  { short: { text: 'ビル', en: 'building' }, long: { text: 'ビール', en: 'beer' }, kind: 'long vowel' },
  { short: { text: 'とる', en: 'to take' }, long: { text: 'とおる', en: 'to pass through' }, kind: 'long vowel' },
  { short: { text: 'くき', en: 'stem' }, long: { text: 'くうき', en: 'air' }, kind: 'long vowel' },
  { short: { text: 'きて', en: 'come (and…)' }, long: { text: 'きって', en: 'stamp' }, kind: 'small っ' },
  { short: { text: 'いた', en: 'was there' }, long: { text: 'いった', en: 'went' }, kind: 'small っ' },
  { short: { text: 'さか', en: 'slope' }, long: { text: 'さっか', en: 'writer' }, kind: 'small っ' },
  { short: { text: 'おと', en: 'sound' }, long: { text: 'おっと', en: 'husband' }, kind: 'small っ' },
];

export interface ContrastQuestion { contrast: Contrast; heard: 'short' | 'long'; options: string[]; answer: string }
export const ROUND = 8;

/** One round: each pair at most once, a random side played, option order shuffled. */
export function contrastRound(rng: Rng, n = ROUND): ContrastQuestion[] {
  return shuffle(CONTRASTS, rng).slice(0, n).map((contrast) => {
    const heard: 'short' | 'long' = rng() < 0.5 ? 'short' : 'long';
    return { contrast, heard, options: shuffle([contrast.short.text, contrast.long.text], rng), answer: contrast[heard].text };
  });
}
