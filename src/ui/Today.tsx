import { BackupNudge } from './BackupNudge';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Blossom, Icon } from '../app/icons';
import { useKept, useKeptScroll } from '../app/kept';
import { kanaReviewedToday, planProgress, wordsReviewedToday } from '../domain/dayPlan';
import { DAY, startOfDay } from '../domain/scheduler';
import { BUSY, ROUND, minutesFor, planToday, roundOf, wordsIntroducedToday } from '../domain/session';
import { REVIEW_SESSION } from '../domain/kanaPlan';
import { weakWordItems } from '../domain/wordForm';
import { isWordDue } from '../domain/wordSchedule';
import { speechSupported } from '../app/speech';
import { MixUpDrill, useMixUps } from './MixUps';
import { useWordForms } from './WordForm';
import { useKanaPlan, type StartKana } from './Kana';
import type { LearnView } from './Learn';
import { LevelCard } from './Level';
import { Scene } from './Scene';
import { Journey } from './Stages';
import { useWordPath, type StartWordLesson } from './WordPath';
import { streak } from '../domain/stats';
import { grammarItem, type SessionItem } from './Session';
import { loadGrammar } from '../app/grammarProgress';
import { dueGrammar, mixGrammar } from '../domain/grammarReview';

interface PlanRow { key: string; icon: string; title: string; sub: string; jp?: boolean; note?: string; done: boolean; /** 0 to 1, for the sun */ part: number; run: () => void; first?: boolean }
const asSession = (items: { wordId: string; skill: any; kind: 'new' | 'review'; reason: string }[]): SessionItem[] => items.map((i) => ({ ...i, promote: true }));
const greeting = () => { const h = new Date().getHours(); return h < 5 || h >= 18 ? 'こんばんは' : h < 11 ? 'おはよう' : 'こんにちは'; };

/** The sun moves only when it can be seen: a moment after whatever covered Today has closed. */
function useSun(done: number, covered: boolean): { shown: number; petals: boolean } {
  const [shown, setShown] = useKept('today.sun', done);
  const [petals, setPetals] = useState(false);
  useEffect(() => {
    if (covered || shown === done) return;
    const t = window.setTimeout(() => { if (done >= 1 && shown < 1) setPetals(true); setShown(done); }, 350);
    return () => window.clearTimeout(t);
  }, [done, covered, shown]);
  return { shown, petals };
}

export function Today({ covered, onStart, onLesson, onKana, onLearn, onPractise, onProgress, onSettings }: { covered: boolean; onStart: (title: string, items: SessionItem[]) => void; onLesson: StartWordLesson; onKana: StartKana; onLearn: (view: LearnView, chart?: boolean) => void; onPractise: () => void; onProgress: () => void; onSettings: () => void }) {
  const { words, states, attempts, settings, profile, hiraganaDone, schedule } = useApp();
  const forms = useWordForms();
  const pairs = useMixUps();
  const [side, setSide] = useState(false);
  const kanaPlan = useKanaPlan();
  const kanaFirst = !hiraganaDone;
  const path = useWordPath();
  const nextLesson = path.next;
  const now = Date.now();
  const d = useMemo(() => {
    const day = startOfDay(now);
    const introducedToday = wordsIntroducedToday(states, day);
    const studied = states.map((s) => s.introducedAt);
    const plan = planToday(words, states, schedule, { now, newLimit: settings.newLimit, introducedToday, romaji: settings.readingMode === 'romaji', audio: speechSupported() });
    const week = Array.from({ length: 7 }, (_, i) => { const t = startOfDay(now - (6 - i) * DAY); return { t, on: attempts.some((a) => startOfDay(a.ts) === t) || studied.some((x) => startOfDay(x) === t) }; });
    const weak: SessionItem[] = weakWordItems(forms, attempts, 15, true).map((i) => ({ ...i, promote: isWordDue(schedule.get(i.wordId), now) }));
    return { plan, weak, wordsDone: wordsReviewedToday(states, attempts, now), kanaDone: kanaReviewedToday(states, attempts, now), streak: streak(attempts, now, studied), week };
  }, [words, states, attempts, schedule, forms, settings.newLimit, settings.readingMode]);
  const { plan, weak } = d;
  const next = pairs[0] ? { text: <>You mix up <span lang="ja">{pairs[0].a.text}</span> and <span lang="ja">{pairs[0].b.text}</span>. One minute side by side helps more than another review.</>, run: () => setSide(true) } : weak.length > 0 ? { text: `${weak.length} ${weak.length === 1 ? 'word keeps' : 'words keep'} slipping. A short weak-words session will help.`, run: () => onStart('Weak words', weak) } : null;
  // Today's plan: a short list, in the order that helps most. Words and kana are both always open.
  const wordRev = plan.reviews.length, kanaRev = kanaPlan.reviews.length;
  const kl = kanaPlan.lesson;
  const wordsToday = wordsIntroducedToday(states, startOfDay(now));
  const rowsAll: PlanRow[] = [];
  const grammar = dueGrammar(loadGrammar(profile.id), now).map((l) => grammarItem(l.id));
  const [round, later] = roundOf(mixGrammar(asSession(plan.reviews), grammar));
  const pace = `${later.length ? `${ROUND} at a time, about` : 'about'} ${minutesFor(round)} min`;
  if (kanaRev > 0) rowsAll.push({ key: 'kr', icon: '↻', title: 'Review kana', sub: `${kanaRev} due`, note: kanaPlan.held ? `Several were missed recently. Do these first${kanaRev > REVIEW_SESSION ? `, ${REVIEW_SESSION} at a time` : ''}.` : kanaRev > REVIEW_SESSION ? `${REVIEW_SESSION} at a time, about 1 min` : undefined, done: false, part: d.kanaDone / (d.kanaDone + kanaRev), run: () => onKana({ kind: 'review', items: kanaPlan.reviews, title: 'Kana review' }), first: kanaPlan.held });
  else if (d.kanaDone > 0) rowsAll.push({ key: 'kr', icon: '↻', title: 'Kana reviewed', sub: `${d.kanaDone} answered`, done: true, part: 1, run: () => { onLearn('kana', true); } });
  if (kl) rowsAll.push({ key: 'kl', icon: 'あ', title: kanaPlan.lessonsToday > 0 && !kl.started ? 'Kana lesson done' : kl.started && kl.done < kl.row.chars.length ? 'Continue kana lesson' : `Kana lesson ${kl.index + 1}`, sub: kl.row.label, jp: true, note: kanaPlan.lessonsToday > 0 && !kl.started ? `Want more? Lesson ${kl.index + 1} is next` : kl.started && kl.done > 0 && kl.done < kl.row.chars.length ? `${kl.done} of ${kl.row.chars.length} done · about 2 min` : `${kl.row.chars.length} ${kl.row.script} · about 2 min`, done: kanaPlan.lessonsToday > 0, part: kanaPlan.lessonsToday > 0 ? 1 : kl.done / kl.row.chars.length, run: () => onKana({ kind: 'lesson', row: kl.row, index: kl.index }) });
  if (nextLesson) rowsAll.push({ key: 'wl', icon: '単', title: wordsToday >= 3 && nextLesson.done === 0 ? 'Word lesson done' : nextLesson.done > 0 ? 'Continue word lesson' : 'Word lesson', sub: nextLesson.lesson.words.map((w) => w.text).join('  '), jp: true, note: wordsToday >= 3 && nextLesson.done === 0 ? `Want more? ${nextLesson.lesson.unit} is next` : nextLesson.done > 0 ? `${nextLesson.done} of ${nextLesson.lesson.words.length} done · ${nextLesson.lesson.unit}` : `${nextLesson.lesson.unit} · about 2 min`, done: wordsToday >= 3, part: wordsToday >= 3 ? 1 : nextLesson.done / nextLesson.lesson.words.length, run: () => onLesson(nextLesson.lesson) });
  if (wordRev > 0) rowsAll.push({ key: 'wr', icon: '↻', title: 'Review words', sub: `${wordRev} due${plan.overdue > 0 ? `, ${plan.overdue === wordRev ? 'all' : plan.overdue} overdue` : ''}${grammar.length ? ` + ${grammar.length} grammar` : ''}`, note: wordRev > BUSY ? `Do these first: ${pace}` : pace, done: false, part: d.wordsDone / (d.wordsDone + wordRev), run: () => onStart('Review', mixGrammar(asSession(plan.reviews), grammar)), first: plan.overdue > 0 || wordRev > BUSY });
  else if (grammar.length) rowsAll.push({ key: 'gr', icon: 'は', title: 'Review grammar', sub: grammar.length === 1 ? '1 question' : `${grammar.length} questions`, note: 'about 1 min', done: false, part: 0, run: () => onStart('Review', grammar) });
  else if (d.wordsDone > 0) rowsAll.push({ key: 'wr', icon: '↻', title: 'Words reviewed', sub: `${d.wordsDone} ${d.wordsDone === 1 ? 'word' : 'words'}`, done: true, part: 1, run: onPractise });
  // order: urgent reviews first, then the track you are on (kana until hiragana is learned, then words), then the rest
  const rank = (r: PlanRow) => (r.first ? 0 : r.key === 'kl' ? (kanaFirst ? 1 : 3) : r.key === 'wl' ? (kanaFirst ? 3 : 1) : 2);
  const rows = rowsAll.sort((x, y) => rank(x) - rank(y));
  const doneCount = rows.filter((r) => r.done).length;
  const firstOpen = rows.find((r) => !r.done);
  const allDone = rows.length > 0 && !firstOpen;
  const sun = useSun(allDone ? 1 : planProgress(rows.map((r) => r.part)), covered);
  const scroll = useKeptScroll('today');
  return (
    <div class="screen" style="padding-top:0" ref={scroll}>
      <Scene done={sun.shown} petals={sun.petals}>
        <div class="hero-top"><button class="icon-btn ring" aria-label="Settings" onClick={onSettings}><Icon name="gear" size={20} /></button></div>
        <div class="greet"><div class="j" lang="ja">{greeting()}{profile.name ? `、${profile.name}` : ''}</div><div class="m">{new Date().toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}</div></div>
      </Scene>

      <div class="card pull plan">
        <div class="plan-head">
          <div><div class="eyebrow" style="margin:0">Today's plan</div><div class="plan-title">{allDone ? 'All done. Nice work.' : `${doneCount} of ${rows.length} done`}</div></div>
          <div class="plan-dots" aria-hidden="true">{rows.map((r) => <span key={r.key} class={r.done ? 'on' : ''}><Blossom size={22} /></span>)}</div>
        </div>
        {rows.map((r) => {
          const lead = r === firstOpen;
          return (
            <button key={r.key} data-plan={r.key} class={`plan-row${r.done ? ' done' : ''}${lead ? ' lead' : ''}`} onClick={r.run}>
              <span class="plan-mark" aria-hidden="true">{r.done ? '✓' : r.icon}</span>
              <span class="plan-text">
                <b>{r.title}</b>
                <span class={r.jp ? 'j' : 'm'} lang={r.jp ? 'ja' : undefined}>{r.sub}</span>
                {r.note && <small>{r.note}</small>}
              </span>
              <span class={`plan-go${lead ? ' on' : ''}`}>{lead ? 'Start' : r.done ? 'More' : 'Open'}</span>
            </button>
          );
        })}
        {rows.length === 0 && <div class="m" style="margin-top:10px">Nothing is due. Add words with the + below.</div>}
      </div>

      <BackupNudge />

      {next && (
        <div class="section"><h2>Needs attention</h2>
          <div class="row" style="gap:12px"><div>{next.text}</div><button class="btn" onClick={next.run}>Start</button></div>
        </div>
      )}

      <div class="section"><LevelCard onOpen={onProgress} /></div>

      <div class="section">
        <div style="display:flex;justify-content:space-between;align-items:baseline"><h2>This week</h2><span class="m">{d.streak > 0 ? `${d.streak}-day streak` : 'Practise today to start a streak'}</span></div>
        <div class="blossoms" style="margin-top:8px">{d.week.map((x, i) => <div key={x.t} class={`${x.on ? 'on' : 'off'}${i === 6 ? ' today' : ''}`}><Blossom size={30} /><span>{new Date(x.t).toLocaleDateString('en', { weekday: 'narrow' })}</span></div>)}</div>
      </div>

      <div class="section"><h2>Your journey</h2>
        <Journey onKana={() => onLearn('kana', true)} onWords={() => onLearn('words')} />
      </div>
      {side && pairs[0] && <MixUpDrill pair={pairs[0]} onClose={() => setSide(false)} />}
    </div>
  );
}
