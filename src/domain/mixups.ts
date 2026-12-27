import { mulberry32, shuffle, type Rng } from './distractors';
import { alsoRight } from './fair';
import { isKanaId } from './kanaCourse';
import { DAY, startOfDay } from './scheduler';
import { isPatternSkill, type Attempt, type Word } from './types';

/**
 * Mistakes that repeat. Two kinds, both worked out from the stored answers every time:
 * - two words that are taken for each other: seen side by side, and offered against each other in reviews;
 * - a word that keeps being missed: more questions do not help then, so its lesson card comes back.
 */
export interface MixUp { a: Word; b: Word; times: number; last: number }

const WINDOW = 60;       // days a mix-up counts
const MIN_TIMES = 2;     // once is a slip of the finger
const CLEAR = 2;         // both words right this often since the last mix-up: solved

/** The other word an answer belongs to: the meaning, the written word or the reading that was picked or typed. */
function takenFor(a: Attempt, word: Word, find: { meaning: Map<string, Word[]>; form: Map<string, Word[]> }): Word | null {
  const list = a.skill === 'recognition' || a.skill === 'listening' ? find.meaning.get(a.submitted) : find.form.get(a.submitted.normalize('NFKC').trim());
  const others = (list ?? []).filter((w) => w.id !== word.id && !alsoRight(word, w, a.skill));
  return others.length === 1 ? others[0]! : null; // two words it could be: nobody knows which one was meant
}

export function mixUps(words: Word[], attempts: Attempt[], now: number): MixUp[] {
  const live = words.filter((w) => !w.deletedAt), byId = new Map(live.map((w) => [w.id, w]));
  const meaning = new Map<string, Word[]>(), form = new Map<string, Word[]>();
  const put = (m: Map<string, Word[]>, k: string, w: Word) => { const l = m.get(k); if (l) { if (!l.includes(w)) l.push(w); } else m.set(k, [w]); };
  for (const w of live) { put(meaning, w.meaning, w); put(form, w.text.normalize('NFKC'), w); if (w.reading) put(form, w.reading.normalize('NFKC'), w); }
  const since = startOfDay(now) - WINDOW * DAY;
  const list = attempts.filter((a) => a.ts >= since && a.firstTry && !isKanaId(a.wordId) && a.skill !== 'forms').sort((x, y) => x.ts - y.ts);
  const pairs = new Map<string, MixUp>();
  for (const a of list) {
    const word = byId.get(a.wordId);
    if (!word || a.correct) continue;
    const other = takenFor(a, word, { meaning, form });
    if (!other) continue;
    const [x, y] = word.id < other.id ? [word, other] : [other, word], k = `${x.id}|${y.id}`, p = pairs.get(k);
    if (p) { p.times++; p.last = a.ts; } else pairs.set(k, { a: x, b: y, times: 1, last: a.ts });
  }
  const rightSince = (w: Word, t: number) => list.filter((a) => a.wordId === w.id && a.correct && a.ts > t).length;
  return [...pairs.values()].filter((p) => p.times >= MIN_TIMES && !(rightSince(p.a, p.last) >= CLEAR && rightSince(p.b, p.last) >= CLEAR))
    .sort((p, q) => q.times - p.times || q.last - p.last);
}
/** For the question builder: which words each word is taken for. */
export function mixedWith(pairs: MixUp[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const { a, b } of pairs) for (const [x, y] of [[a, b], [b, a]] as const) (out.get(x.id) ?? out.set(x.id, new Set()).get(x.id)!).add(y.id);
  return out;
}

/** Words missed on three or more days in the last month, and not right twice in a row since. */
export function stubbornWords(attempts: Attempt[], now: number): Set<string> {
  const since = startOfDay(now) - 30 * DAY, by = new Map<string, Attempt[]>();
  for (const a of attempts) if (a.ts >= since && a.firstTry && !isKanaId(a.wordId) && !isPatternSkill(a.skill)) (by.get(a.wordId) ?? by.set(a.wordId, []).get(a.wordId)!).push(a);
  const out = new Set<string>();
  for (const [id, list] of by) {
    list.sort((x, y) => x.ts - y.ts);
    const days = new Set(list.filter((a) => !a.correct).map((a) => startOfDay(a.ts)));
    if (days.size >= 3 && !list.slice(-2).every((a) => a.correct)) out.add(id);
  }
  return out;
}

/** Side by side: six quick choices between just the two words, each asked from all sides. */
export interface PairQuestion { word: Word; other: Word; kind: 'meaning' | 'word' | 'sound' }
export function pairRound(p: Pick<MixUp, 'a' | 'b'>, seed: number, audio = true): PairQuestion[] {
  const rng: Rng = mulberry32(seed), kinds = (['meaning', 'word', ...(audio ? ['sound' as const] : ['word' as const])] as const);
  const all = kinds.flatMap((kind) => [{ word: p.a, other: p.b, kind }, { word: p.b, other: p.a, kind }]);
  // never the same word three times in a row, or the answer gives itself away
  for (let t = 0; t < 20; t++) { const r = shuffle(all, rng); if (!r.some((q, i) => i > 1 && r[i - 1]!.word === q.word && r[i - 2]!.word === q.word)) return r; }
  return all;
}
