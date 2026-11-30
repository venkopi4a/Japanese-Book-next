import { useEffect, useMemo, useState } from 'preact/hooks';
import { gradeLabel, kanjiCards, kanjiIn, type KanjiTable } from '../domain/kanji';

/** The kanji table is a separate file (about 100 KB compressed), loaded the first time a word with kanji is opened and then kept for offline use. */
let cached: Promise<KanjiTable> | null = null;
const loadKanji = () => (cached ??= import('../data/kanji.json').then((m) => m.default as unknown as KanjiTable));

/** "Kanji in this word": each kanji with its meaning and readings. Renders nothing for words without kanji. */
export function KanjiBreakdown({ text }: { text: string }) {
  const [table, setTable] = useState<KanjiTable | null>(null);
  const [failed, setFailed] = useState(false);
  const has = kanjiIn(text).length > 0;
  useEffect(() => { if (has) loadKanji().then(setTable, () => setFailed(true)); }, [has]);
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
