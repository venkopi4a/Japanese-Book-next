import { GrammarList } from './Grammar';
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
import { WordLessonCard, WordPath, useWordPath, type StartWordLesson } from './WordPath';

const SKILLS: [Skill, string, string][] = [
  ['recognition', 'Recognition', 'See the Japanese, choose the meaning'],
  ['recall', 'Recall', 'See the meaning, choose the Japanese'],
  ['reading', 'Reading', 'See the word, give its reading'],
  ['listening', 'Listening', 'Hear it, choose the meaning'],
  ['sound', 'Sound to word', 'Hear it, choose the Japanese'],
  ['gap', 'Fill the gap', 'Finish the sentence'],
  ['spelling', 'Spelling', 'Type the Japanese yourself'],
  ['dictation', 'Dictation', 'Hear it, type the Japanese'],
];
const wrap = (items: { wordId: string; skill: Skill; kind: 'new' | 'review'; reason: string }[]): SessionItem[] => items.map((i) => ({ ...i, promote: true }));

export function Practice({ onStart, onLesson, onAdd, onSettings, initialTopics }: { onStart: (title: string, items: SessionItem[]) => void; onLesson: StartWordLesson; onAdd: () => void; onSettings: () => void; initialTopics: string[] }) {
  const [view, setView] = useState<'lessons' | 'practise' | 'grammar'>(initialTopics.length ? 'practise' : 'lessons');
  const [building, setBuilding] = useState(false);
  const [listening, setListening] = useState(false);
  const [kanji, setKanji] = useState(false);
  const [pair, setPair] = useState<MixUp | null>(null);
  const pairs = useMixUps();
  const path = useWordPath();
  const { words, states, attempts, settings, schedule } = useApp();
  const [topics, setTopics] = useState<string[]>(initialTopics);
  const [units, setUnits] = useState<string[]>([]);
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
  const picked = topics.length + units.length > 0;

  const kanjiCount = useMemo(() => { const met = new Set(states.filter((s) => s.skill === 'recognition').map((s) => s.wordId)); return new Set(words.filter((w) => !w.deletedAt && met.has(w.id)).flatMap((w) => kanjiIn(w.text))).size; }, [words, states]);
  const mode = (title: string, sub: string, items: SessionItem[]) => (
    <button class="row tap" disabled={items.length === 0} style={items.length === 0 ? 'opacity:.5' : ''} onClick={() => onStart(title, items)}>
      <span><b style="font-weight:700">{title}</b><br /><span class="m">{sub}</span></span><span class="m">{items.length}</span>
    </button>
  );
  return (
    <div class="screen">
      <div class="head"><h1>Words</h1>
        <button class="btn accent" onClick={onAdd} aria-label="Add or import words"><Icon name="plus" size={18} /> Add</button>
        <button class="icon-btn ring" aria-label="Settings" onClick={onSettings}><Icon name="gear" size={20} /></button>
      </div>
      <div class="seg-toggle" role="group" aria-label="View" style="margin:0 0 14px">
        <button aria-pressed={view === 'lessons'} onClick={() => setView('lessons')}>Lessons</button>
        <button aria-pressed={view === 'practise'} onClick={() => setView('practise')}>Practise</button>
        <button aria-pressed={view === 'grammar'} onClick={() => setView('grammar')}>Grammar</button>
      </div>
      {view === 'lessons' ? <>
        <WordLessonCard next={path.next} onStart={onLesson} />
        <div class="section" style="margin-top:18px"><h2>Your units</h2><WordPath onStart={onLesson} /></div>
      </> : view === 'grammar' ? <GrammarList /> : <>
      <WordFormStrip onStart={onStart} />
      <MixUpList pairs={pairs} onOpen={setPair} />
      {pair && <MixUpDrill pair={pair} onClose={() => setPair(null)} />}
      {kanji && <KanjiPractice onClose={() => setKanji(false)} />}
      <div class="eyebrow" style="margin-top:6px">Topic</div>
      <div class="chips" role="group" aria-label="Topics">
        <button class="chip" aria-pressed={topics.length === 0} onClick={() => setTopics([])}>All topics</button>
        {allTopics.map(([t, n]) => <button key={t} class="chip" aria-pressed={topics.includes(t)} onClick={() => toggle(topics, setTopics, t)}>{t}<small>{n}</small></button>)}
      </div>
      {allUnits.length > 0 && <>
        <div class="eyebrow">Lesson or unit</div>
        <div class="chips" role="group" aria-label="Units">
          <button class="chip" aria-pressed={units.length === 0} onClick={() => setUnits([])}>All</button>
          {allUnits.map(([u, n]) => <button key={u} class="chip" aria-pressed={units.includes(u)} onClick={() => toggle(units, setUnits, u)}>{u}<small>{n}</small></button>)}
        </div>
      </>}
      <div class="m" style="margin:8px 0 6px">{picked ? `${d.size} ${d.size === 1 ? 'word' : 'words'} in your selection` : `All ${d.size} words`}</div>
      <div class="list">
        {mode('Today', 'Reviews that are due, plus new words', wrap(today))}
        {mode('Weak words', 'Words that keep slipping', d.weak)}
        {mode('Mistakes', 'What you missed yesterday and today', d.mistakes)}
      </div>
      <div class="eyebrow" style="margin-top:26px">Sentences</div>
      <div class="list">
        <button class="row tap" name="build-sentences" onClick={() => setBuilding(true)}><span><b style="font-weight:700">Build sentences</b><br /><span class="m">Put a sentence together from word tiles</span></span><span class="m">8</span></button>
        {speechSupported() && <button class="row tap" name="listen-sentences" onClick={() => setListening(true)}><span><b style="font-weight:700">Listen to sentences</b><br /><span class="m">Hear a whole sentence, catch what it says</span></span><span class="m">8</span></button>}
      </div>
      {listening && <ListenSentences onClose={() => setListening(false)} />}
      {building && <BuildPractice onClose={() => setBuilding(false)} />}
      <div class="eyebrow" style="margin-top:26px">Verbs and adjectives</div>
      <div class="list">
        {mode('Change the ending', d.forms.length ? 'Not, past, let’s, want to … typed by you' : d.anyForms ? 'Opens once you know a verb or an adjective' : 'Add a verb or an adjective first', d.forms)}
      </div>
      <div class="eyebrow" style="margin-top:26px">Kanji</div>
      <div class="list">
        <button class="row tap" name="kanji-practice" disabled={kanjiCount < MIN_KANJI} style={kanjiCount < MIN_KANJI ? 'opacity:.5' : ''} onClick={() => setKanji(true)}><span><b style="font-weight:700">Kanji in your words</b><br /><span class="m">{kanjiCount < MIN_KANJI ? 'Opens with the first few kanji words you learn' : 'What each one means, and which word uses it'}</span></span><span class="m">{Math.min(10, kanjiCount)}</span></button>
        {mode('Look-alike kanji', 'Find the right way to write a word', d.free('kanji'))}
      </div>
      <div class="eyebrow" style="margin-top:26px">Practise a skill</div>
      <div class="list">
        {SKILLS.map(([skill, name, sub]) => mode(name, sub, d.free(skill)))}
      </div>
      <p class="m" style="margin-top:14px">Extra practice never moves a word’s schedule forward when it is not due. A wrong answer still counts.</p>
      </>}
    </div>
  );
}
