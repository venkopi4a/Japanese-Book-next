import { kanaForm, type KanaForm } from './kanaPlan';
import { isKanaId } from './kanaCourse';
import { isPatternSkill, type Attempt, type Skill, type Word } from './types';

/** How each word is going lately (same rules as kana: last 6 first-try answers across all its skills). Words never answered are left out. */
export function wordForms(words: Word[], attempts: Attempt[]): Map<string, KanaForm> {
  const by = new Map<string, Attempt[]>();
  for (const a of attempts) if (!isKanaId(a.wordId) && !isPatternSkill(a.skill)) (by.get(a.wordId) ?? by.set(a.wordId, []).get(a.wordId)!).push(a);
  const out = new Map<string, KanaForm>();
  for (const w of words) {
    if (w.deletedAt) continue;
    const f = kanaForm(by.get(w.id) ?? []);
    if (f.tone !== 'none') out.set(w.id, f);
  }
  return out;
}

export interface WeakItem { wordId: string; skill: Skill; kind: 'review'; reason: string }

/** Practice items for red words first, then yellow. Each uses the skill that was missed most recently (recognition if none). redOnly: just the ones that keep slipping. */
export function weakWordItems(forms: Map<string, KanaForm>, attempts: Attempt[], limit = 15, redOnly = false): WeakItem[] {
  const lastMiss = new Map<string, Skill>();
  for (const a of [...attempts].sort((x, y) => x.ts - y.ts)) if (a.firstTry && !a.correct && !isKanaId(a.wordId) && !isPatternSkill(a.skill)) lastMiss.set(a.wordId, a.skill);
  const rank = (t: string) => (t === 'red' ? 0 : 1);
  return [...forms.entries()].filter(([, f]) => f.tone === 'red' || (!redOnly && f.tone === 'yellow'))
    .sort((a, b) => rank(a[1].tone) - rank(b[1].tone))
    .slice(0, limit)
    .map(([wordId, f]) => ({ wordId, skill: lastMiss.get(wordId) ?? 'recognition', kind: 'review' as const, reason: f.tone === 'red' ? 'You have been missing this one lately' : 'Still getting this one steady' }));
}
