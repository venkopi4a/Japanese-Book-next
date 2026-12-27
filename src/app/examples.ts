import type { Repo } from '../data/repo';
import type { Word } from '../domain/types';
import { readPerson, writePerson } from './personStore';
import { checkedExamples, examplesFor, needsExample, untouched, type Checked, type PackEntry } from '../domain/examplePack';
import { inflect } from '../domain/formDrill';

let pack: Promise<PackEntry[]> | null = null;
/** The sentence pack (about 250 KB compressed), loaded only when a word needs an example, then cached for offline use. */
const loadPack = () => (pack ??= import('../data/tatoeba.json').then((m) => m.default as PackEntry[]));
let checked: Promise<Checked[]> | null = null;
const loadChecked = () => (checked ??= import('../data/word-sentences.json').then((m) => m.default as Checked[]));
/** In the "already tried" list: this word was also looked up among the recorded sentences (added in v0.30). */
const RECORDED = 'v:';

/** The words that were already given a chance (ids), so an example the learner removed never comes back. */
export function loadTried(profileId: string): Set<string> {
  try { const v: unknown = JSON.parse(readPerson('examples-tried', profileId) ?? '[]'); return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []); } catch { return new Set(); }
}
const saveTried = (profileId: string, tried: Set<string>) => writePerson('examples-tried', profileId, JSON.stringify([...tried]));
/** Adds the list from a backup file (older files have none). */
export function mergeTried(profileId: string, incoming: unknown): void {
  if (!Array.isArray(incoming) || !incoming.length) return;
  const tried = loadTried(profileId);
  for (const id of incoming) if (typeof id === 'string') tried.add(id);
  saveTried(profileId, tried);
}

/**
 * Gives the learner's own words (added by typing, from a list or from a photo) up to two example sentences when they
 * have none, a checked and recorded one first. Each word is tried once; an example the learner later edits or removes is
 * never put back. Words that got their examples before the recorded sentences existed get one in front, also once, unless
 * the learner changed or removed their examples.
 * Returns how many words got examples.
 */
export async function fillExamples(repo: Repo, words: Word[], profileId: string): Promise<number> {
  const tried = loadTried(profileId);
  const todo = needsExample(words, tried);
  const older = words.filter((w) => !w.deletedAt && w.source !== 'library' && (w.examples ?? []).length > 0 && !tried.has(RECORDED + w.id));
  if (!todo.length && !older.length) return 0;
  let p: PackEntry[], c: Checked[];
  try { [p, c] = await Promise.all([loadPack(), loadChecked()]); } catch { return 0; } // offline before the pack was ever loaded: try again next time
  // 飲みます is looked up as 飲む
  const recorded = (w: Word) => { const own = checkedExamples(w, c, p), x = own.length ? null : inflect(w); return x?.baseReading ? checkedExamples({ text: x.base, reading: x.baseReading }, c, p) : own; };
  let n = 0;
  for (const w of todo) {
    const first = recorded(w), ex = [...first, ...examplesFor(w, p).filter((e) => !first.some((f) => f.ja === e.ja))].slice(0, 2);
    if (ex.length) { await repo.updateWord(w.id, { examples: ex }); n++; }
    tried.add(w.id); tried.add(RECORDED + w.id);
  }
  for (const w of older) {
    const have = w.examples ?? [], first = untouched(w, p) ? recorded(w)[0] : undefined;
    if (first && have[0]?.ja !== first.ja) { await repo.updateWord(w.id, { examples: [first, ...have.filter((e) => e.ja !== first.ja)] }); n++; }
    tried.add(RECORDED + w.id);
  }
  saveTried(profileId, tried);
  return n;
}
