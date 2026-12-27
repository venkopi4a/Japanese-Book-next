import { afterReview, startReviews } from '../domain/grammarReview';
import { readPerson, writePerson } from './personStore';

/**
 * Best score per grammar lesson, kept on this device for each person and included in the backup file.
 * A score is { score, total }: lessons grew from 3 questions to 5 (check + build), so older scores were out of 3.
 */
export interface GrammarScore {
  score: number; total: number;
  /** The review schedule (since v0.30, see domain/grammarReview.ts). Missing on lessons finished before that: those count as due. */
  step?: number; due?: number; last?: number;
}
export type GrammarScores = Record<string, GrammarScore>;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Reads saved scores; a plain number (the old format) was a score out of 3. Anything malformed is dropped. */
export function normaliseScores(raw: unknown): GrammarScores {
  const out: GrammarScores = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isNum(v)) out[id] = { score: v, total: 3 };
    else if (v && typeof v === 'object' && isNum((v as GrammarScore).score) && isNum((v as GrammarScore).total) && (v as GrammarScore).total > 0) {
      const { score, total, step, due, last } = v as GrammarScore;
      out[id] = { score, total, ...(isNum(step) && isNum(due) ? { step: Math.max(0, Math.min(6, Math.floor(step))), due, ...(isNum(last) ? { last } : {}) } : {}) };
    }
  }
  return out;
}

export function loadGrammar(profileId: string): GrammarScores {
  try { return normaliseScores(JSON.parse(readPerson('grammar', profileId) ?? '{}')); } catch { return {}; }
}
function store(profileId: string, all: GrammarScores) {
  writePerson('grammar', profileId, JSON.stringify(all));
}
/** The better of two scores: the higher share right; on a tie, the longer lesson. */
export const better = (a: GrammarScore | undefined, b: GrammarScore): GrammarScore =>
  !a ? b : b.score / b.total > a.score / a.total || (b.score / b.total === a.score / a.total && b.total > a.total) ? b : a;

/** Best score of one, review dates of the one answered last. */
const combine = (a: GrammarScore | undefined, b: GrammarScore): GrammarScore => {
  const { score, total } = better(a, b), when = (a?.last ?? 0) >= (b.last ?? 0) && a?.due !== undefined ? a : b;
  return { score, total, ...(when.due !== undefined ? { step: when.step ?? 0, due: when.due, ...(when.last !== undefined ? { last: when.last } : {}) } : {}) };
};

/** A lesson was finished: keep the best score, and let its reviews start tomorrow if they have not yet. */
export function saveGrammar(profileId: string, id: string, score: number, total: number, now = Date.now()): GrammarScores {
  const all = loadGrammar(profileId);
  all[id] = startReviews({ ...combine(all[id], { score, total }) }, now);
  store(profileId, all);
  return all;
}
/** One grammar question in the daily reviews was answered. */
export function saveGrammarReview(profileId: string, id: string, correct: boolean, now = Date.now()): GrammarScores {
  const all = loadGrammar(profileId);
  if (all[id]) { all[id] = afterReview(all[id]!, correct, now); store(profileId, all); }
  return all;
}
/** Merges scores from a backup: each lesson keeps the better score and the later review. Nothing is removed. */
export function mergeGrammar(profileId: string, incoming: unknown): number {
  const all = loadGrammar(profileId);
  let n = 0;
  for (const [id, s] of Object.entries(normaliseScores(incoming))) { const b = combine(all[id], s); if (JSON.stringify(b) !== JSON.stringify(all[id])) { all[id] = b; n++; } }
  store(profileId, all);
  return n;
}
export const isPerfect = (s: GrammarScore | undefined) => !!s && s.score === s.total;
