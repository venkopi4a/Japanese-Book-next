import type { Repo } from '../data/repo';
import type { Word } from '../domain/types';
import { examplesFor, needsExample, type PackEntry } from '../domain/examplePack';

let pack: Promise<PackEntry[]> | null = null;
/** The sentence pack (about 250 KB compressed), loaded only when a word needs an example, then cached for offline use. */
const loadPack = () => (pack ??= import('../data/tatoeba.json').then((m) => m.default as PackEntry[]));

const key = (profileId: string) => `jb:examples-tried:${profileId}`;
const loadTried = (profileId: string) => { try { return new Set<string>(JSON.parse(localStorage.getItem(key(profileId)) ?? '[]')); } catch { return new Set<string>(); } };

/**
 * Gives the learner's own words (added by typing, from a list or from a photo) up to two example sentences when they
 * have none. Each word is tried once; an example the learner later edits or removes is never put back.
 * Returns how many words got examples.
 */
export async function fillExamples(repo: Repo, words: Word[], profileId: string): Promise<number> {
  const tried = loadTried(profileId);
  const todo = needsExample(words, tried);
  if (!todo.length) return 0;
  let p: PackEntry[];
  try { p = await loadPack(); } catch { return 0; } // offline before the pack was ever loaded: try again next time
  let n = 0;
  for (const w of todo) {
    const ex = examplesFor(w, p);
    if (ex.length) { await repo.updateWord(w.id, { examples: ex }); n++; }
    tried.add(w.id);
  }
  try { localStorage.setItem(key(profileId), JSON.stringify([...tried])); } catch { /* private mode */ }
  return n;
}
