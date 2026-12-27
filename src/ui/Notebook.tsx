import { FormDot, useWordForms } from './WordForm';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { readPerson, writePerson } from '../app/personStore';
import { useKept, useKeptScroll } from '../app/kept';
import { byKanaRow } from '../domain/kanaRows';
import { toKana } from 'wanakana';
import { useApp } from '../app/state';
import { inSelection, topicCounts } from '../app/topics';
import { Icon } from '../app/icons';
import { toHiragana } from '../domain/kana';
import { romajiOf } from '../app/exercise';
import { MY_WORDS, wordSummary } from '../domain/wordPath';
import { skillsOf } from '../domain/session';
import { SKILLS, type Skill, type SkillState, type Word } from '../domain/types';

type Filter = 'all' | 'new' | 'learned' | 'mastered' | 'red' | 'fav';
type Sort = 'topic' | 'newest' | 'reading';
const FILTERS: [Filter, string][] = [['all', 'All'], ['new', 'To learn'], ['learned', 'Learned'], ['mastered', 'Mastered'], ['red', 'Needs work'], ['fav', 'Favourites']];

/** One square per skill: empty = not asked yet, half = missed or only just taught, full = right the last time. */
export function Squares({ states, word }: { states: Map<Skill, SkillState>; word?: Word }) {
  return <span aria-label="Skill progress">{(word ? skillsOf(word) : SKILLS).map((s) => { const b = states.get(s)?.box; return <i key={s} class={`sq${b === undefined ? '' : b >= 1 ? ' k' : ' s'}`} />; })}</span>;
}

/** A menu that looks like one of the filter chips. */
function Pick({ label, value, options, on = false, onChange }: { label: string; value: string; options: [string, string][]; on?: boolean; onChange: (v: string) => void }) {
  const text = options.find(([v]) => v === value)?.[1] ?? '';
  return (
    <span class={`chip pick${on ? ' on' : ''}`}><span aria-hidden="true">{text}</span><span class="chev" aria-hidden="true">▾</span>
      <select aria-label={label} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </span>
  );
}

/** あかさたな down the right edge, like the letters in the iPhone's contacts: tap one, or slide along it. */
function KanaStrip({ rows, screen }: { rows: string[]; screen: { current: HTMLDivElement | null } }) {
  const [at, setAt] = useState<{ row: string; y: number } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const go = (e: PointerEvent) => {
    const r = bar.current!.getBoundingClientRect(), i = Math.max(0, Math.min(rows.length - 1, Math.floor(((e.clientY - r.top) / r.height) * rows.length)));
    const el = screen.current, group = el?.querySelector<HTMLElement>(`[data-row="${rows[i]}"]`);
    if (el && group) el.scrollTop += group.getBoundingClientRect().top - el.getBoundingClientRect().top;
    setAt({ row: rows[i]!, y: Math.max(r.top + 34, Math.min(r.bottom - 34, e.clientY)) });
  };
  return <>
    <div class="kana-strip" ref={bar} role="group" aria-label="Jump to a kana row" onPointerDown={(e) => { (e.currentTarget as Element).setPointerCapture(e.pointerId); go(e); }}
      onPointerMove={(e) => { if (at) go(e); }} onPointerUp={() => setAt(null)} onPointerCancel={() => setAt(null)}>{rows.map((r) => <span key={r} lang="ja">{r}</span>)}</div>
    {at && <div class="kana-bubble" lang="ja" aria-hidden="true" style={`top:${at.y}px`}>{at.row}</div>}
  </>;
}

export function Notebook({ onOpen, onAdd, onSettings }: { onOpen: (id: string) => void; onAdd: () => void; onSettings: () => void }) {
  const { words, states, attempts, profile } = useApp();
  const scroll = useKeptScroll('notebook');
  const [q, setQ] = useKept('notebook.q', '');
  const [filter, setFilter] = useKept<Filter>('notebook.filter', 'all');
  const [sort, setSortNow] = useKept<Sort>('notebook.sort', () => (['newest', 'topic'].includes(readPerson('notebook-sort', profile.id) ?? '') ? readPerson('notebook-sort', profile.id) as Sort : 'reading'));
  const setSort = (v: Sort) => { writePerson('notebook-sort', profile.id, v); setSortNow(v); };
  const [topic, setTopic] = useKept('notebook.topic', '');
  const topics = useMemo(() => topicCounts(words), [words]);
  const forms = useWordForms();

  const byWord = useMemo(() => {
    const m = new Map<string, Map<Skill, SkillState>>();
    for (const s of states) { if (!m.has(s.wordId)) m.set(s.wordId, new Map()); m.get(s.wordId)!.set(s.skill, s); }
    return m;
  }, [states]);
  const levels = useMemo(() => wordSummary(words, states, attempts).levels, [words, states, attempts]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const kana = needle ? toHiragana(toKana(needle)) : '';
    let list = words.filter((w) => {
      const level = levels.get(w.id) ?? 'new';
      if (filter === 'new' && level !== 'new' && level !== 'learning') return false;
      if ((filter === 'learned' || filter === 'mastered') && level !== filter) return false;
      if (filter === 'red' && forms.get(w.id)?.tone !== 'red') return false;
      if (filter === 'fav' && !w.favourite) return false;
      if (topic && !inSelection(w, [topic], [])) return false;
      if (!needle) return true;
      const hay = `${w.text} ${w.reading} ${toHiragana(w.reading)} ${w.meaning} ${w.topic ?? ''} ${w.unit ?? ''} ${w.note ?? ''}`.toLowerCase();
      return hay.includes(needle) || (kana !== '' && hay.includes(kana));
    });
    if (sort === 'newest') list = [...list].sort((a, b) => b.createdAt - a.createdAt);
    if (sort === 'reading') list = [...list].sort((a, b) => toHiragana(a.reading).localeCompare(toHiragana(b.reading), 'ja'));
    return list;
  }, [words, levels, forms, q, filter, sort, topic]);

  const groups = useMemo(() => {
    if (sort === 'reading') return byKanaRow(shown);
    if (sort !== 'topic') return [['', shown]] as [string, Word[]][];
    const m = new Map<string, Word[]>();
    for (const w of shown) { const t = w.topic ?? MY_WORDS; m.set(t, [...(m.get(t) ?? []), w]); }
    return [...m.entries()].sort((a, b) => Number(b[0] === MY_WORDS) - Number(a[0] === MY_WORDS) || a[0].localeCompare(b[0]));
  }, [shown, sort]);

  const filtered = filter !== 'all' || !!topic || !!q.trim();
  const showAll = () => { setFilter('all'); setTopic(''); setQ(''); };
  // the filter that is on can be further along the row than fits
  const chips = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const on = chips.current?.querySelector<HTMLElement>('[aria-pressed=true]'); if (on && filter !== 'all') chips.current!.scrollLeft = on.offsetLeft - chips.current!.offsetLeft - 60; }, []);

  const strip = sort === 'reading' && groups.length > 2 && shown.length > 12;
  const row = (w: Word) => (
    <button key={w.id} class="row tap word-row" onClick={() => onOpen(w.id)}>
      <span style="min-width:0"><FormDot tone={forms.get(w.id)?.tone} /> <span class="j" lang="ja" style="font-size:21px">{w.text}</span>{w.reading !== w.text && <> <span class="m" lang="ja">{w.reading}</span></>}
        <span class="roma" style="display:block">{romajiOf(w.reading || w.text, w.meaning)}</span></span>
      <span style="text-align:right;flex:none"><span style="font-size:14px;display:block">{w.meaning}</span><Squares word={w} states={byWord.get(w.id) ?? new Map()} /></span>
    </button>
  );
  return (
    <div class={`screen${strip ? ' with-strip' : ''}`} ref={scroll}>
      <div class="head"><h1>Notebook</h1><button class="icon-btn ring" aria-label="Settings" onClick={onSettings}><Icon name="gear" size={20} /></button></div>
      <input class="input" type="search" aria-label="Search" placeholder={`Search ${words.length} words`} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} enterkeyhint="search" autocapitalize="off" autocorrect="off" />
      <div class="chips" style="margin-top:10px" ref={chips}>
        <Pick label="Sort" value={sort} onChange={(v) => setSort(v as Sort)} options={[['reading', 'あ to わ'], ['newest', 'Newest'], ['topic', 'By topic']]} />
        <Pick label="Topic" value={topic} on={!!topic} onChange={setTopic} options={[['', 'All topics'], ...topics.map(([t, n]) => [t, `${t} (${n})`] as [string, string])]} />
        {FILTERS.map(([k, l]) => <button key={k} class="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {filtered && words.length > 0 && <div class="showing"><span>{shown.length} of {words.length} words</span><button class="link" name="show-all" onClick={showAll}>Show all</button></div>}
      {words.length === 0 ? (
        <div class="empty"><span class="j">単</span>Your notebook is empty.<br />Add the first word you met in Duolingo.<div style="margin-top:16px"><button class="btn primary" style="max-width:240px" onClick={onAdd}>Add words</button></div></div>
      ) : shown.length === 0 ? (
        <div class="empty">Nothing matches.</div>
      ) : groups.map(([topic, list]) => (
        <div key={topic} data-row={topic}>{topic && <h2 class="group" lang={sort === 'reading' ? 'ja' : undefined}>{topic}</h2>}<div class="list">{list.map(row)}</div></div>
      ))}
      {strip && <KanaStrip rows={groups.map(([k]) => k)} screen={scroll} />}
    </div>
  );
}
