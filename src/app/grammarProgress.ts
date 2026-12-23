/**
 * Best score per grammar lesson, kept on this device for each person and included in the backup file.
 * A score is { score, total }: lessons grew from 3 questions to 5 (check + build), so older scores were out of 3.
 */
export interface GrammarScore { score: number; total: number }
export type GrammarScores = Record<string, GrammarScore>;

const key = (profileId: string) => `jb:grammar:${profileId}`;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Reads saved scores; a plain number (the old format) was a score out of 3. Anything malformed is dropped. */
export function normaliseScores(raw: unknown): GrammarScores {
  const out: GrammarScores = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isNum(v)) out[id] = { score: v, total: 3 };
    else if (v && typeof v === 'object' && isNum((v as GrammarScore).score) && isNum((v as GrammarScore).total) && (v as GrammarScore).total > 0) out[id] = { score: (v as GrammarScore).score, total: (v as GrammarScore).total };
  }
  return out;
}

export function loadGrammar(profileId: string): GrammarScores {
  try { return normaliseScores(JSON.parse(localStorage.getItem(key(profileId)) ?? '{}')); } catch { return {}; }
}
function store(profileId: string, all: GrammarScores) {
  try { localStorage.setItem(key(profileId), JSON.stringify(all)); } catch { /* private mode */ }
}
/** The better of two scores: the higher share right; on a tie, the longer lesson. */
export const better = (a: GrammarScore | undefined, b: GrammarScore): GrammarScore =>
  !a ? b : b.score / b.total > a.score / a.total || (b.score / b.total === a.score / a.total && b.total > a.total) ? b : a;

export function saveGrammar(profileId: string, id: string, score: number, total: number): GrammarScores {
  const all = loadGrammar(profileId);
  all[id] = better(all[id], { score, total });
  store(profileId, all);
  return all;
}
/** Merges scores from a backup: each lesson keeps the better score. Nothing is removed. */
export function mergeGrammar(profileId: string, incoming: unknown): number {
  const all = loadGrammar(profileId);
  let n = 0;
  for (const [id, s] of Object.entries(normaliseScores(incoming))) { const b = better(all[id], s); if (b !== all[id]) { all[id] = b; n++; } }
  store(profileId, all);
  return n;
}
export const isPerfect = (s: GrammarScore | undefined) => !!s && s.score === s.total;
