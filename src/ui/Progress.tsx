import { useMemo } from 'preact/hooks';
import { useApp } from '../app/state';
import { Blossom, Icon } from '../app/icons';
import { kanaOf } from '../domain/kanaCourse';
import { milestones } from '../domain/levels';
import { DAY, startOfDay } from '../domain/scheduler';
import { weakWordItems, wordForms } from '../domain/wordForm';
import { wordSummary } from '../domain/wordPath';
import { isWordDue } from '../domain/wordSchedule';
import { bestStreak, confusionPairs, retention, skillAccuracy, streak } from '../domain/stats';
import { isKanaId } from '../domain/kanaCourse';
import type { Skill } from '../domain/types';
import type { SessionItem } from './Session';
import { Journey } from './Stages';
import { LevelCard } from './Level';
import { Page } from './Layer';

const SKILL_INFO: Record<Skill, [string, string]> = {
  recognition: ['Recognition', 'see Japanese, pick the meaning'],
  recall: ['Recall', 'see English, pick the Japanese'],
  reading: ['Reading', 'see kanji, give the reading'],
  listening: ['Listening', 'hear it, pick the meaning'],
  sound: ['Sound to word', 'hear it, pick the Japanese'],
  gap: ['Fill the gap', 'finish a sentence'],
  spelling: ['Spelling', 'type it in Japanese'],
  dictation: ['Dictation', 'hear it, type the Japanese'],
  forms: ['Changing endings', 'type the form a verb or adjective needs'],
  kanji: ['Look-alike kanji', 'find the right way to write it'],
};

/** How it is going, in full. Opened from the level card on Today. */
export function Progress({ onStart, onBack, onOpen }: { onStart: (title: string, items: SessionItem[]) => void; onBack: () => void; onOpen: (id: string) => void }) {
  const { words, states, attempts, kana, schedule } = useApp();
  const now = Date.now();
  const d = useMemo(() => {
    const vocabAttempts = attempts.filter((a) => !isKanaId(a.wordId));
    const sum = wordSummary(words, states, attempts), learned = sum.learned; // mastered words are learned too
    const started = words.filter((w) => schedule.has(w.id) && !['learned', 'mastered'].includes(sum.levels.get(w.id) ?? '')).length;
    const studied = states.map((s) => s.introducedAt);
    const dayCount = (t: number) => attempts.filter((a) => startOfDay(a.ts) === t).length + studied.filter((x) => startOfDay(x) === t).length;
    const today = startOfDay(now);
    const weekday = (new Date(today).getDay() + 6) % 7; // Monday first
    const firstDay = startOfDay(today - (21 + weekday) * DAY + 3_600_000);
    const calendar = Array.from({ length: 28 }, (_, i) => { const t = startOfDay(firstDay + i * DAY + 3_600_000); return { t, n: t > today ? -1 : dayCount(t) }; });
    const hira = kana.learned.hiragana, kata = kana.learned.katakana;
    const best = bestStreak(attempts, studied);
    return {
      learned, started, hira, kata, calendar, best,
      streak: streak(attempts, now, studied),
      miles: milestones({ words: learned, hiragana: hira, hiraganaTotal: kanaOf('hiragana').length, katakana: kata, katakanaTotal: kanaOf('katakana').length, bestStreak: best, anyStudy: states.length > 0 }),
      ret: retention(vocabAttempts), acc: skillAccuracy(vocabAttempts, now), conf: confusionPairs(vocabAttempts).slice(0, 5), weak: weakWordItems(wordForms(words, attempts), attempts, 15, true).map((i) => ({ ...i, promote: isWordDue(schedule.get(i.wordId), now) })),
    };
  }, [words, states, attempts, kana, schedule]);
  const maxDay = Math.max(1, ...d.calendar.map((x) => x.n));

  return (
    <Page label="Progress" onBack={onBack}>
      <div class="topbar"><button class="link back" onClick={onBack}><Icon name="back" /> Today</button></div>
      <div class="screen" style="padding-top:6px">
      <div class="head"><h1>Progress</h1></div>
      <LevelCard />
      <p class="m" style="margin:8px 2px 0;font-size:13px">Your level grows with every word and kana you learn.</p>

      <div class="section"><h2>Where you are</h2>
        <Journey />
        {d.started > 0 && <p class="m" style="margin:8px 0 0;font-size:13px">{d.started} {d.started === 1 ? 'word was' : 'words were'} just taught and will count once you answer right.</p>}
      </div>

      <div class="section"><h2>Streak</h2>
        <div class="stat" style="margin-top:4px">
          <div><div class="big">{d.streak}</div><div class="m">{d.streak === 1 ? 'day in a row' : 'days in a row'}</div></div>
          <div><div class="big">{d.best}</div><div class="m">best ever</div></div>
        </div>
        <div class="cal" role="img" aria-label="Days studied in the last four weeks">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <span key={'h' + i} class="cal-h">{x}</span>)}
          {d.calendar.map((x) => <span key={x.t} class={`cal-d${x.n < 0 ? ' future' : x.n === 0 ? ' off' : ''}${x.t === startOfDay(now) ? ' today' : ''}`} style={x.n > 0 ? `opacity:${0.45 + 0.55 * (x.n / maxDay)}` : ''} title={new Date(x.t).toLocaleDateString()}>{x.n > 0 ? <Blossom size={18} /> : null}</span>)}
        </div>
      </div>

      <div class="section"><h2>Milestones</h2>
        <div class="miles">{d.miles.map((m) => <div key={m.id} class={`mile${m.done ? ' done' : ''}`}><Blossom size={26} /><b>{m.label}</b><span class="m">{m.done ? 'Done' : m.progress}</span></div>)}</div>
      </div>

      <div class="section"><h2>Words to work on</h2>
        {d.weak.length === 0 ? <div class="m">Nothing is slipping right now.</div> : <>
          {d.weak.slice(0, 5).map((i) => { const w = words.find((x) => x.id === i.wordId); return w ? <button class="row tap" key={i.wordId + i.skill} onClick={() => onOpen(w.id)}><span><span class="j" lang="ja" style="font-size:21px">{w.text}</span> <span class="m" lang="ja">{w.reading}</span></span><span class="m">{SKILL_INFO[i.skill][0]}</span></button> : null; })}
          <button class="btn primary" style="width:100%;margin-top:12px" onClick={() => onStart('Weak words', d.weak)}>Practise these</button>
        </>}
      </div>

      <details class="section more"><summary><h2>More detail</h2></summary>
      <div class="section"><h2>How each skill is going</h2>
        <p class="m" style="margin:0 0 6px;font-size:13px">Right first time, last 2 weeks</p>
        {Object.keys(d.acc).length === 0 ? <div class="m">Shows up after 5 answers in a skill.</div> : (Object.entries(d.acc) as [Skill, number][]).map(([s, v]) => (
          <div key={s} style="margin-top:10px"><div style="display:flex;justify-content:space-between;gap:10px"><span><b>{SKILL_INFO[s][0]}</b> <span class="m">· {SKILL_INFO[s][1]}</span></span><span class="m">{Math.round(v * 100)}%</span></div>
            <div class="bar" style="margin-top:4px"><i style={`width:${v * 100}%;background:${v >= 0.8 ? 'var(--ok)' : v >= 0.6 ? 'var(--sk)' : 'var(--warn)'}`} /></div></div>
        ))}
      </div>

      {d.ret !== null && <div class="section"><h2>Remembered after a break</h2>
        <div class="big" style="font-size:34px">{Math.round(d.ret * 100)}%</div>
        <div class="m">Of words you had not seen for 4 or more days, this is how many you still got right.</div></div>}

      {d.conf.length > 0 && <div class="section"><h2>Kana you mix up</h2>
        {d.conf.map((c) => <div class="row" key={c.expected + c.got}><span class="j" lang="ja" style="font-size:21px">{c.expected} → {c.got}</span><span class="m">{c.count} times in {c.words} words</span></div>)}</div>}
      </details>
      </div>
    </Page>
  );
}
