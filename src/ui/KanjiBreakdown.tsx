import { useMemo } from 'preact/hooks';
import { useKanjiTable } from '../app/kanjiTable';
import { gradeLabel, kanjiCards, kanjiIn } from '../domain/kanji';

/** "Kanji in this word": each kanji with its meaning and readings. Renders nothing for words without kanji. */
export function KanjiBreakdown({ text }: { text: string }) {
  const has = kanjiIn(text).length > 0;
  const { table, failed } = useKanjiTable(has);
  const cards = useMemo(() => (table ? kanjiCards(text, table) : []), [table, text]);
  if (!has) return null;
  return (
    <div data-kanji="">
      <h2 style="margin-top:22px">Kanji in this word</h2>
      {failed && <div class="m">The kanji table could not load. Check your connection once, then reopen this word.</div>}
      {!table && !failed && <div class="m">Loading…</div>}
      {cards.map((c) => (
        <div class="kanji-card" key={c.char}>
          <div class="kanji-big j" lang="ja">{c.char}</div>
          <div class="kanji-info">
            <div><b>{c.meanings.join(', ') || '—'}</b></div>
            {c.on.length > 0 && <div class="m" lang="ja">On: {c.on.join('、')}</div>}
            {c.kun.length > 0 && <div class="m" lang="ja">Kun: {c.kun.join('、')}</div>}
            <div class="m">{c.strokes} strokes{gradeLabel(c.grade) ? ` · ${gradeLabel(c.grade)}` : ''}</div>
          </div>
        </div>
      ))}
      {cards.length > 0 && <div class="m" style="font-size:12px;margin-top:6px">On readings (katakana) come from Chinese, kun readings (hiragana) are native Japanese. Brackets show the part written in kana.</div>}
    </div>
  );
}
