import { WordFormStrip } from './WordForm';
import { useMemo, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Icon } from '../app/icons';
import { inSelection, topicCounts, unitCounts } from '../app/topics';
import { mulberry32, shuffle } from '../domain/distractors';
import { DAY, startOfDay } from '../domain/scheduler';
import { isWordDue } from '../domain/wordSchedule';
import { canInflect, drillWords, formStats } from '../domain/formDrill';
import { weakWordItems, wordForms } from '../domain/wordForm';
import { speechSupported } from '../app/speech';
import { planMistakes, planToday, unlockedSkills, wordsIntroducedToday } from '../domain/session';
import { kanaOf } from '../domain/kanaCourse';
import type { Skill, SkillState } from '../domain/types';
import type { SessionItem } from './Session';
import { BuildPractice } from './BuildSentence';
import { ListenSentences } from './ListenSentences';
import { KanjiPractice } from './KanjiPractice';
import { MixUpDrill, MixUpList, useMixUps } from './MixUps';
import { MIN_KANJI } from '../domain/kanjiPractice';
import { kanjiIn } from '../domain/kanji';
import type { MixUp } from '../domain/mixups';
import type { StartKana } from './Kana';
import { Sheet } from './Layer';
import { ListenClosely } from './ListenClosely';
import { useKept, useKeptScroll } from '../app/kept';
import { WRITE_ROUND, writable } from '../domain/writeKana';
import { WriteKana } from './WriteKana';
import { lookalikeIds } from '../domain/lookalikes';
import { REVIEW_SESSION } from '../domain/kanaPlan';

const wrap = (items: { wordId: string; skill: Skill; kind: 'new' | 'review'; reason: string }[]): SessionItem[] => items.map((i) => ({ ...i, promote: true }));

type Drill = 'build' | 'listen' | 'kanji' | 'ear' | 'write';

/** Every drill in one place, as tiles: what needs work first, then by what you do with it (listen, write, read). */
export function Practise({ onStart, onKana, onSettings }: { onStart: (title: string, items: SessionItem[]) => void; onKana: StartKana; onSettings: () => void }) {
  const scroll = useKeptScroll('practise');
  const [drill, setDrill] = useState<Drill | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [pair, setPair] = useState<MixUp | null>(null);
  const pairs = useMixUps();
  const { words, states, attempts, settings, schedule, kana } = useApp();
  const [topics, setTopics] = useKept<string[]>('practise.topics', []);
  const [units, setUnits] = useKept<string[]>('practise.units', []);
  const now = Date.now();
  const allTopics = useMemo(() => topicCounts(words), [words]);
  const allUnits = useMemo(() => unitCounts(words), [words]);
  const toggle = (list: string[], set: (l: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const d = useMemo(() => {
    const day = startOfDay(now);
    const pool = words.filter((w) => inSelection(w, topics, units));
    const ids = new Set(pool.map((w) => w.id));
    const mine = <T extends { wordId: string }>(l: T[]) => l.filter((i) => ids.has(i.wordId));
    const introducedToday = wordsIntroducedToday(states, day);
    const plan = planToday(pool, states, schedule, { now, newLimit: settings.newLimit, introducedToday, romaji: settings.readingMode === 'romaji', audio: speechSupported() });
    // a right answer moves a word's schedule only on a day the word is due
    const asExtra = (l: { wordId: string; skill: Skill; kind: 'new' | 'review'; reason: string }[]): SessionItem[] => l.map((i) => ({ ...i, promote: isWordDue(schedule.get(i.wordId), now) }));
    const byWord = new Map<string, Map<Skill, SkillState>>();
    for (const s of states) { if (!byWord.has(s.wordId)) byWord.set(s.wordId, new Map()); byWord.get(s.wordId)!.set(s.skill, s); }
    const free = (skill: Skill): SessionItem[] => {
      const out: SessionItem[] = [];
      for (const w of pool) {
        const m = byWord.get(w.id);
        if (!m?.has('recognition') || !unlockedSkills(w, m, settings.readingMode === 'romaji').includes(skill)) continue;
        const due = isWordDue(schedule.get(w.id), now);
        out.push({ wordId: w.id, skill, kind: 'review', reason: due ? 'Due today' : 'Extra practice', promote: due });
      }
      return shuffle(out, mulberry32(Math.floor(now / 60000))).slice(0, 10);
    };
    // verbs and adjectives that were right at least once: the patterns that need work come first
    const right = new Set(states.filter((s) => s.skill === 'recognition' && s.box >= 1).map((s) => s.wordId));
    const changing = pool.filter((w) => right.has(w.id) && canInflect(w));
    const forms: SessionItem[] = drillWords(shuffle(changing, mulberry32(Math.floor(now / 60000))), formStats(words, attempts)).map((w) => ({ wordId: w.id, skill: 'forms', kind: 'review', reason: 'Verb and adjective forms', promote: false }));
    return { size: pool.length, forms, anyForms: pool.some(canInflect), plan, weak: asExtra(weakWordItems(wordForms(pool, attempts), attempts, 15, true)), mistakes: asExtra(mine(planMistakes(attempts, day - DAY)).slice(0, 15)), free };
  }, [words, states, attempts, schedule, settings.newLimit, settings.readingMode, topics, units]);
  const today = [...d.plan.reviews, ...d.plan.news];
  const picked = [...topics, ...units];
  const kanjiCount = useMemo(() => { const met = new Set(states.filter((s) => s.skill === 'recognition').map((s) => s.wordId)); return new Set(words.filter((w) => !w.deletedAt && met.has(w.id)).flatMap((w) => kanjiIn(w.text))).size; }, [words, states]);
  // look-alike kana: hear it, pick the right one of ぬ and め. Shown for both scripts together, weakest first
  const lookalikes = useMemo(() => (['hiragana', 'katakana'] as const).flatMap((sc) => lookalikeIds(kana.form, REVIEW_SESSION, sc)).slice(0, REVIEW_SESSION).map((kanaId) => ({ kanaId, skill: 'listening' as const, reason: 'This one looks like another kana you know', promote: false })), [kana]);

  const canWrite = useMemo(() => writable(kana.levels).length, [kana]);

  const tile = (glyph: string, title: string, sub: string, n: number | null, run: () => void, name?: string) => (
    <button key={title} class="drill" name={name} disabled={n === 0} onClick={run}>
      <span class="drill-top"><span class="glyph" lang="ja" aria-hidden="true">{glyph}</span>{n !== null && <span class="m">{n}</span>}</span>
      <span><b>{title}</b><small>{sub}</small></span>
    </button>
  );
  const wordTile = (glyph: string, title: string, sub: string, items: SessionItem[], name?: string) => tile(glyph, title, sub, items.length, () => onStart(title, items), name);
  // a closed drill says what opens it
  const skill = (glyph: string, s: Skill, title: string, sub: string, opens: string) => { const items = d.free(s); return wordTile(glyph, title, items.length ? sub : picked.length ? 'Nothing here for this topic yet' : opens, items, `skill-${s}`); };
  const audio = speechSupported();
  return (
    <div class="screen" ref={scroll}>
      <div class="head"><h1>Practise</h1><button class="icon-btn ring" aria-label="Settings" onClick={onSettings}><Icon name="gear" size={20} /></button></div>
      <WordFormStrip onStart={onStart} />
      <MixUpList pairs={pairs} onOpen={setPair} />

      <button class="scope" name="choose-topics" onClick={() => setChoosing(true)}><span><small>Words from</small><b>{picked.length ? picked.join(', ') : 'All topics'}</b></span><span class="m">{d.size} {d.size === 1 ? 'word' : 'words'}<span class="chev" aria-hidden="true">›</span></span></button>
      <div class="drills">
        {wordTile('今', 'Today', today.length ? 'Due reviews, then new words' : 'Done for today', wrap(today), 'practise-today')}
        {wordTile('直', 'Mistakes', d.mistakes.length ? 'Missed yesterday and today' : 'Nothing missed lately', d.mistakes, 'practise-mistakes')}
      </div>

      <h2 class="drill-h">Listen</h2>
      <div class="drills">
        {skill('聞', 'listening', 'Listening', 'Hear it, pick the meaning', 'Opens after Recognition')}
        {skill('音', 'sound', 'Sound to word', 'Hear it, pick the Japanese', 'Opens after Listening')}
        {audio && tile('文', 'Whole sentences', 'Catch what it says', null, () => setDrill('listen'), 'listen-sentences')}
        {tile('耳', 'Ear training', 'Long or short sound?', null, () => setDrill('ear'), 'long-or-short')}
        {audio && tile('似', 'Look-alike kana', lookalikes.length ? 'Hear it, pick the right one' : 'Opens once you know two that look alike', lookalikes.length, () => onKana({ kind: 'review', items: lookalikes, title: 'Look-alikes' }), 'lookalike-drill')}
      </div>

      <h2 class="drill-h">Write</h2>
      <div class="drills">
        {skill('打', 'spelling', 'Spelling', 'Type the Japanese', 'Opens after Recall')}
        {skill('写', 'dictation', 'Dictation', 'Hear it, type it', 'Opens after Sound to word')}
        {wordTile('変', 'Change the ending', d.forms.length ? 'Not, past, want to …' : d.anyForms ? 'Opens once you know a verb or an adjective' : 'Add a verb or an adjective first', d.forms, 'practise-forms')}
        {tile('筆', 'Write from memory', canWrite ? 'Kana, with your finger' : 'Opens with your first kana', canWrite ? Math.min(WRITE_ROUND, canWrite) : 0, () => setDrill('write'), 'write-kana')}
        {tile('作', 'Build sentences', 'Put the words in order', null, () => setDrill('build'), 'build-sentences')}
      </div>

      <h2 class="drill-h">Read</h2>
      <div class="drills">
        {skill('読', 'recognition', 'Recognition', 'See it, pick the meaning', 'Opens with your first word')}
        {skill('思', 'recall', 'Recall', 'Meaning first, pick the Japanese', 'Opens after Recognition')}
        {skill('仮', 'reading', 'Reading', 'See the word, give its reading', 'Opens after Recognition')}
        {skill('穴', 'gap', 'Fill the gap', 'Finish the sentence', 'Opens after Recall')}
        {tile('漢', 'Kanji in your words', kanjiCount < MIN_KANJI ? 'Opens with your first kanji words' : 'What each one means', kanjiCount < MIN_KANJI ? 0 : Math.min(10, kanjiCount), () => setDrill('kanji'), 'kanji-practice')}
        {skill('飯', 'kanji', 'Look-alike kanji', 'Find the right spelling', 'Opens after Reading and Recall')}
      </div>
      <p class="m" style="margin-top:16px">Extra practice never moves a word forward on a day it is not due. A wrong answer still counts.</p>

      {choosing && <Sheet label="Words from" onClose={() => setChoosing(false)}>
        <div style="display:flex;align-items:center"><h2 style="flex:1;font-size:22px">Words from</h2><button class="link" onClick={() => setChoosing(false)}>Done</button></div>
        <div class="chips wrap" role="group" aria-label="Topics" style="margin-top:10px">
          <button class="chip" aria-pressed={!picked.length} onClick={() => { setTopics([]); setUnits([]); }}>All topics</button>
          {allTopics.map(([t, n]) => <button key={t} class="chip" aria-pressed={topics.includes(t)} onClick={() => toggle(topics, setTopics, t)}>{t}<small>{n}</small></button>)}
        </div>
        {allUnits.length > 0 && <><h2 style="margin:16px 0 8px">Lesson or unit</h2>
          <div class="chips wrap" role="group" aria-label="Units">{allUnits.map(([u, n]) => <button key={u} class="chip" aria-pressed={units.includes(u)} onClick={() => toggle(units, setUnits, u)}>{u}<small>{n}</small></button>)}</div></>}
        <p class="m" style="margin:14px 0 0">{picked.length ? `${d.size} ${d.size === 1 ? 'word' : 'words'} in your selection` : `All ${d.size} words`}</p>
      </Sheet>}
      {pair && <MixUpDrill pair={pair} onClose={() => setPair(null)} />}
      {drill === 'build' && <BuildPractice onClose={() => setDrill(null)} />}
      {drill === 'listen' && <ListenSentences onClose={() => setDrill(null)} />}
      {drill === 'kanji' && <KanjiPractice onClose={() => setDrill(null)} />}
      {drill === 'write' && <WriteKana onClose={() => setDrill(null)} />}
      {drill === 'ear' && <ListenClosely onClose={() => setDrill(null)} />}
    </div>
  );
}
