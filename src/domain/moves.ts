import { DAY, INTERVAL_DAYS, startOfDay } from './scheduler';
import type { WordDue } from './wordSchedule';

/** What one round did to one word: how long it could wait before, and how long it waits now. */
export interface Move { wordId: string; from: number; to: number; back: boolean }

/** Words of this round whose schedule changed: the ones that moved furthest first, the ones that come back tomorrow last. Extra practice moves nothing and is left out. */
export function roundMoves(ids: Iterable<string>, before: Map<string, WordDue>, after: Map<string, WordDue>, now: number): Move[] {
  const today = startOfDay(now), out: Move[] = [];
  for (const wordId of ids) {
    const a = before.get(wordId), b = after.get(wordId);
    if (!a || !b || (a.dueDay === b.dueDay && a.step === b.step)) continue;
    const from = INTERVAL_DAYS[a.step]!;
    if (b.missed) out.push({ wordId, from, to: 1, back: true });
    else if (b.step > a.step) out.push({ wordId, from, to: Math.round((b.dueDay - today) / DAY), back: false });
  }
  return out.sort((x, y) => Number(x.back) - Number(y.back) || y.to - x.to || x.from - y.from);
}

export const daysText = (n: number): string => (n === 0 ? 'new' : n === 1 ? '1 day' : `${n} days`);
