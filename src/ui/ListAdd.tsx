import { useMemo, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { romajiOf } from '../app/exercise';
import { lookupList, type DictIndex, type ListRow, type Match } from '../domain/lookup';
import type { Word } from '../domain/types';

const keyOf = (text: string, reading: string) => `${text.normalize('NFKC')}|${reading.normalize('NFKC')}`;

/**
 * Add > A list: paste or type several words (one per line, or separated by commas), in English, romaji or Japanese.
 * Each is looked up in the built-in dictionary and the best match is pre-picked; the learner can pick another match
 * or untick a row, then adds them all at once. Words already in the notebook are shown but not ticked.
 */
export function ListAdd({ ix, onAdded }: { ix: DictIndex | null; onAdded: (words: Word[]) => void }) {
  const { repo, words, reload, toast } = useApp();
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ListRow[] | null>(null);
  const [pick, setPick] = useState<number[]>([]);   // chosen option per row, -1 = skip
  const [busy, setBusy] = useState(false);
  const have = useMemo(() => new Set(words.filter((w) => !w.deletedAt).map((w) => keyOf(w.text, w.reading))), [words]);

  /** In the notebook as it is, or (a verb) as its polite form: the starter word 読みます is 読む. */
  const owned = (m: Match) => have.has(keyOf(m.text, m.reading)) || (!!m.polite && have.has(keyOf(m.polite.text, m.polite.reading)));

  const look = () => {
    if (!ix) return;
    const r = lookupList(ix, text);
    setRows(r);
    setPick(r.map((row) => (row.options[0] && !owned(row.options[0]) ? 0 : -1)));
  };
  const chosen = rows ? rows.flatMap((r, i) => (pick[i]! >= 0 && r.options[pick[i]!] ? [r.options[pick[i]!]!] : [])) : [];
  const addAll = async () => {
    if (!chosen.length) return;
    setBusy(true);
    try {
      const seen = new Set<string>();
      const fresh = chosen.filter((m) => { const k = keyOf(m.text, m.reading); if (have.has(k) || seen.has(k)) return false; seen.add(k); return true; });
      const added = await repo.addWords(fresh.map((m) => ({ text: m.text, reading: m.reading, meaning: m.meaning, kind: m.kind, source: 'user' as const })));
      await reload();
      onAdded(added);
      setRows(null); setText('');
    } catch { toast('Could not add the words. Nothing was changed.'); }
    finally { setBusy(false); }
  };

  if (!rows) return (
    <div data-list-add="">
      <textarea class="input" name="word-list" aria-label="Words to add" rows={6} style="width:100%;resize:vertical;font-size:17px"
        placeholder={'One word per line, or separated by commas:\nwater\nto eat, train station\nneko, tabemasu'} value={text}
        onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} autocapitalize="off" autocorrect="off" spellcheck={false} />
      <button class="btn primary" name="look-up-list" style="width:100%;margin-top:10px" disabled={!ix || !text.trim()} onClick={look}>{ix ? 'Look them up' : 'Loading the dictionary…'}</button>
      <p class="m" style="margin-top:8px">Handy after a Duolingo lesson: type the new words in one go, check the matches, add them all.</p>
    </div>
  );

  return (
    <div data-list-add="">
      {rows.map((r, i) => {
        const m = pick[i]! >= 0 ? r.options[pick[i]!] : undefined;
        const shown = m ?? r.options[0];
        return (
          <div key={r.query + i} class="row list-row" data-list-row="">
            <label style="display:flex;gap:10px;align-items:flex-start;flex:1;min-width:0">
              <input type="checkbox" style="width:22px;height:22px;margin-top:4px;flex:none" disabled={!r.options.length} checked={pick[i]! >= 0}
                onChange={(e) => setPick(pick.map((p, j) => (j === i ? ((e.target as HTMLInputElement).checked ? 0 : -1) : p)))} aria-label={`Add ${r.query}`} />
              <span style="min-width:0;flex:1">
                <span class="m" style="display:block;font-size:13px">{r.query}</span>
                {!r.options.length ? <span class="m">No match. Add it by hand later.</span> : <>
                  <span class="j" lang="ja" style="font-size:21px">{shown!.text}</span>
                  {shown!.reading !== shown!.text && <span class="m" lang="ja"> {shown!.reading}</span>}
                  <span class="roma" style="display:block">{romajiOf(shown!.reading)}{owned(shown!) ? ' · already in your notebook' : ''}</span>
                  {shown!.form && <span class="m" style="display:block;font-size:13px"><span lang="ja">{shown!.form.text}</span> is the {shown!.form.name}</span>}
                </>}
              </span>
            </label>
            {r.options.length > 1 && (
              <select class="input" style="flex:none;width:44%;padding:6px 8px" aria-label={`Meaning for ${r.query}`} value={String(Math.max(0, pick[i]!))}
                onChange={(e) => setPick(pick.map((p, j) => (j === i ? Number((e.target as HTMLSelectElement).value) : p)))}>
                {r.options.map((o, j) => <option key={j} value={String(j)}>{o.text} · {o.meaning.slice(0, 40)}</option>)}
              </select>
            )}
            {r.options.length === 1 && <span class="m" style="flex:none;max-width:44%;font-size:14px">{r.options[0]!.meaning}</span>}
          </div>
        );
      })}
      <div style="display:flex;gap:8px;margin-top:12px">
        <button class="btn" style="flex:none" onClick={() => setRows(null)}>Edit list</button>
        <button class="btn primary" style="flex:1" name="add-list" disabled={busy || !chosen.length} onClick={addAll}>Add {chosen.length} word{chosen.length === 1 ? '' : 's'}</button>
      </div>
    </div>
  );
}
