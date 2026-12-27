import { useApp } from '../app/state';
import { useWordPath } from './WordPath';

/**
 * One way to show progress everywhere (Today, Progress, Kana, Words): a bar with three parts.
 * Green = mastered, pink = learned (answered right at least once), empty = still to learn.
 * `learned` includes the mastered ones, like every other count in the app.
 */
export function StageBar({ learned, mastered, total }: { learned: number; mastered: number; total: number }) {
  const t = Math.max(1, total);
  return (
    <div class="stagebar" role="img" aria-label={`${learned} of ${total} learned, ${mastered} mastered`}>
      <i class="m" style={`width:${(mastered / t) * 100}%`} />
      <i class="l" style={`width:${(Math.max(0, learned - mastered) / t) * 100}%`} />
    </div>
  );
}

/** Finished lessons, folded into one line so a path opens at the lesson that is next. */
export function Fold({ n, open, onToggle, what = 'finished' }: { n: number; open: boolean; onToggle: () => void; what?: string }) {
  return <button class="fold" name="fold-finished" aria-expanded={open} onClick={onToggle}><span><b>{n} {n === 1 ? 'lesson' : 'lessons'}</b> {what}</span><span class="fold-go">{open ? 'Hide' : 'Show'}</span></button>;
}

/** The key to the colours, written once in plain words. */
export function StageKey() {
  return (
    <div class="stagekey">
      <span><i class="m" /> Mastered <small>3 right in a row, on 2+ days</small></span>
      <span><i class="l" /> Learned <small>answered right once</small></span>
    </div>
  );
}

/** Hiragana, katakana and words: how far along each one is, in one card. Rows open the matching tab when given. */
export function Journey({ onKana, onWords }: { onKana?: () => void; onWords?: () => void }) {
  const { kana } = useApp();
  const { sum } = useWordPath();
  const rows: { key: string; label: string; sub: string; learned: number; mastered: number; total: number; go?: () => void }[] = [
    { key: 'h', label: 'Hiragana', sub: 'ひらがな', learned: kana.learned.hiragana, mastered: kana.mastered.hiragana, total: kana.total.hiragana, go: onKana },
    { key: 'k', label: 'Katakana', sub: 'カタカナ', learned: kana.learned.katakana, mastered: kana.mastered.katakana, total: kana.total.katakana, go: onKana },
    { key: 'w', label: 'Words', sub: '単語', learned: sum.learned, mastered: sum.mastered, total: sum.total, go: onWords },
  ];
  return (
    <div class="journey">
      {rows.map((r) => {
        const body = (
          <>
            <div class="jr-top"><span><b>{r.label}</b> <span class="j m" lang="ja">{r.sub}</span></span><span class="m"><b class="jr-n">{r.learned}</b> / {r.total}</span></div>
            <StageBar learned={r.learned} mastered={r.mastered} total={r.total} />
          </>
        );
        return r.go ? <button key={r.key} class="jr tap" onClick={r.go}>{body}</button> : <div key={r.key} class="jr">{body}</div>;
      })}
      <StageKey />
    </div>
  );
}
