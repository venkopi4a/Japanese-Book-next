import { isKanaId } from './kanaCourse';
import { startOfDay } from './scheduler';
import type { Attempt, SkillState } from './types';
import { isWordDue, wordSchedules } from './wordSchedule';

/** How many words were waiting this morning and have been answered since. Extra practice on words that were not due is not counted. */
export function wordsReviewedToday(states: SkillState[], attempts: Attempt[], now: number): number {
  const day = startOfDay(now);
  const today = new Set(attempts.filter((a) => a.firstTry && a.ts >= day && !isKanaId(a.wordId)).map((a) => a.wordId));
  if (!today.size) return 0;
  const morning = wordSchedules(states.filter((s) => s.introducedAt < day), attempts.filter((a) => a.ts < day));
  return [...today].filter((id) => isWordDue(morning.get(id), now)).length;
}

/** Kana answered today that were learned on an earlier day. */
export function kanaReviewedToday(states: SkillState[], attempts: Attempt[], now: number): number {
  const day = startOfDay(now);
  const old = new Set(states.filter((s) => isKanaId(s.wordId) && s.introducedAt < day).map((s) => s.wordId));
  return new Set(attempts.filter((a) => a.firstTry && a.ts >= day && old.has(a.wordId)).map((a) => a.wordId)).size;
}

/** How far today's plan is, 0 to 1. Each row weighs the same; a row that is half done counts half. Nothing to do is a finished day. */
export const planProgress = (parts: number[]): number => (parts.length ? parts.reduce((s, p) => s + Math.max(0, Math.min(1, p)), 0) / parts.length : 1);
