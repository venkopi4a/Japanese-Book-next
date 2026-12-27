import { shuffle, type Rng } from './distractors';
import { norm } from './lookup';

/**
 * Listening to whole sentences: hear one, then choose what it means or put together what you heard. Until v0.30 the ear
 * only ever got single words. The wrong meanings share words with the right one where possible, so catching one word is not enough.
 */
export interface Heard { ja: string; en: string; build: string }
export type ListenQuestion = Heard & ({ kind: 'meaning'; options: string[] } | { kind: 'build' });

const SMALL = new Set(['a', 'an', 'the', 'is', 'are', 'am', 'i', 'it', 'my', 'this', 'that', 'of', 'to', 'in', 'at', 'and', 'you', 'he', 'she', 'they', 'we', 'do', 'be']);
const content = (en: string) => new Set(norm(en).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !SMALL.has(w)));
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length;
/** "This is my friend." and "It is my friend.": nobody can hear a difference that English adds. */
const same = (a: string, b: string) => { const x = content(a), y = content(b); return x.size === y.size && shared(x, y) === x.size; };

/** Two wrong meanings for a sentence: the closest ones that still say something else. */
export function wrongMeanings(s: Heard, pool: Heard[], rng: Rng, n = 2): string[] {
  const mine = content(s.en), out: string[] = [];
  const list = shuffle(pool, rng).filter((x) => x.ja !== s.ja && !same(x.en, s.en))
    .map((x) => ({ en: x.en, close: shared(mine, content(x.en)) * 10 - Math.abs(x.en.length - s.en.length) / 10 })).sort((a, b) => b.close - a.close);
  for (const x of list) if (out.length < n && !out.some((o) => same(o, x.en))) out.push(x.en);
  return out;
}

/** A round: sentences with a natural recording first, choosing and building in turn (building needs three tiles or more). */
export function listenRound(pool: Heard[], rng: Rng, recorded: (ja: string) => boolean = () => true, n = 8): ListenQuestion[] {
  const seen = new Set<string>(), unique = pool.filter((s) => !seen.has(s.ja) && (seen.add(s.ja), true));
  const mixed = shuffle(unique, rng), list = [...mixed.filter((s) => recorded(s.ja)), ...mixed.filter((s) => !recorded(s.ja))].slice(0, n);
  let turn = 0;
  return list.map((s) => {
    const options = wrongMeanings(s, unique, rng), canBuild = s.build.split('|').length >= 3;
    if (options.length === 2 && (turn++ % 2 === 0 || !canBuild)) return { ...s, kind: 'meaning' as const, options: shuffle([s.en, ...options], rng) };
    return { ...s, kind: 'build' as const };
  });
}
