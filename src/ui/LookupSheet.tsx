import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { romajiOf } from '../app/exercise';
import { buildIndex, lookup, warmUp, type DictIndex, type Match } from '../domain/lookup';
import { ListAdd } from './ListAdd';
import { learnNowLabel } from '../domain/wordPath';
import type { Word } from '../domain/types';

let cached: Promise<DictIndex> | null = null;
/** The dictionary is a separate file (about 1 MB compressed), loaded the first time someone looks a word up and then kept for offline use. */
const loadIndex = () => (cached ??= import('../data/dictionary.json').then((m) => buildIndex(m.default as never)));

const keyOf = (text: string, reading: string) => `${text.normalize('NFKC')}|${reading.normalize('NFKC')}`;

/** Ties the form Duolingo teaches to the dictionary form that is saved: "食べます is the polite form". */
export function FormNote({ m, owned }: { m: Match; owned: boolean }) {
  const f = (!owned && m.form) || (m.polite && { text: m.polite.text, name: 'polite form' });
  return f ? <span class="m" data-form="" style="display:block;font-size:13px"><span lang="ja">{f.text}</span> is the {f.name}{owned && '. You already have it.'}</span> : null;
}

/** "Add a word": type the English, pick the Japanese. One tap adds it to the notebook. */
export function LookupSheet({ onClose, onManual, onLearn }: { onClose: () => void; onManual: () => void; onLearn: (added: Word[]) => void }) {
  const { repo, words, reload, toast } = useApp();
  const [q, setQ] = useState('');
  const [ix, setIx] = useState<DictIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<'one' | 'list'>('one');
  const [fresh, setFresh] = useState<Word[]>([]); // everything added while this sheet is open, for "Learn these now"
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { loadIndex().then((i) => { setIx(i); setTimeout(() => warmUp(i), 50); }, () => setFailed(true)); input.current?.focus(); }, []);

  const have = useMemo(() => new Set(words.filter((w) => !w.deletedAt).map((w) => keyOf(w.text, w.reading))), [words]);
  const [debounced, setDebounced] = useState('');
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 120); return () => clearTimeout(t); }, [q]);
  const results = useMemo(() => (ix ? lookup(ix, debounced, 8) : []), [ix, debounced]);

  const add = async (m: Match) => {
    const k = keyOf(m.text, m.reading);
    setBusy(k);
    try {
      const [w] = await repo.addWords([{ text: m.text, reading: m.reading, meaning: m.meaning, kind: m.kind, source: 'user' }]);
      await reload();
      setAdded((a) => new Set(a).add(k)); setFresh((f) => [...f, w!]);
    } catch { toast('Could not add that word. Nothing was changed.'); }
    finally { setBusy(null); }
  };

  const typed = debounced.trim().length >= 2 || results.length > 0 || /[぀-ヿ㐀-鿿]/.test(debounced);
  return (
    <div class="sheet-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Add a word">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <h2 style="font-size:22px;margin:0">Add a word</h2>
          <button class="btn" onClick={onClose}>Done{fresh.length ? ` (${fresh.length} added)` : ''}</button>
        </div>
        <div class="seg-toggle" role="group" aria-label="How many" style="margin:0 0 12px">
          <button aria-pressed={mode === 'one'} onClick={() => setMode('one')}>One word</button>
          <button aria-pressed={mode === 'list'} name="list-mode" onClick={() => setMode('list')}>A list</button>
        </div>
        {fresh.length > 0 && <button class="btn primary" name="learn-now" style="width:100%;margin:0 0 12px" onClick={() => onLearn(fresh.map((f) => words.find((w) => w.id === f.id) ?? f))}>{learnNowLabel(fresh.length)}</button>}
        {mode === 'list' && <ListAdd ix={ix} onAdded={(l) => setFresh((f) => [...f, ...l])} />}
        {mode === 'one' && <>
        <input ref={input} class="input" type="search" name="english" aria-label="English word" placeholder="English or romaji: cat, to eat, neko" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} enterkeyhint="search" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck={false} />
        <div style="margin-top:6px" aria-live="polite">
          {failed && <p class="m">The dictionary could not load. Check your connection once, then try again.</p>}
          {!failed && !ix && typed && <p class="m">Loading the dictionary…</p>}
          {ix && !typed && <p class="m">Type it in English (<b>cat</b>, <b>to eat</b>) or the Japanese word in English letters (<b>neko</b>, <b>tabemasu</b>), then pick the right one.</p>}
          {ix && typed && !results.length && <p class="m">No match for “{debounced.trim()}”. Check the spelling, try a simpler word (cat instead of kitten), or add it by hand below.</p>}
          {results.map((m) => {
            const k = keyOf(m.text, m.reading);
            const done = added.has(k), inBook = have.has(k) && !done;
            const asPolite = !inBook && !done && !!m.polite && have.has(keyOf(m.polite.text, m.polite.reading));
            return (
              <div key={k + m.meaning} class="row" data-result>
                <span style="min-width:0">
                  <span class="j" lang="ja" style="font-size:22px">{m.text}</span>{m.reading !== m.text && <> <span class="m" lang="ja">{m.reading}</span></>}
                  <span class="roma" style="display:block">{romajiOf(m.reading)}</span>
                  <span style="display:block;font-size:14px">{m.meaning}{m.pos && <span class="m"> · {m.pos}</span>}</span>
                  <FormNote m={m} owned={asPolite} />
                </span>
                <button class="btn add" style="flex:none;min-width:84px" name="add-result" disabled={done || inBook || busy === k} onClick={() => add(m)}>
                  {done ? '✓ Added' : inBook ? 'In notebook' : 'Add'}
                </button>
              </div>
            );
          })}
        </div>
        </>}
        <button class="btn" style="width:100%;margin-top:14px" onClick={onManual}>Can’t find it? Add it by hand</button>
      </div>
    </div>
  );
}
