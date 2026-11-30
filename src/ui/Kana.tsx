import { ListenClosely } from './ListenClosely';
import { lookalikeIds, lookalikesOf } from '../domain/lookalikes';
import { useMemo, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Blossom, Icon } from '../app/icons';
import { speak } from '../app/speech';
import { speakKana } from '../app/speakKana';
import { toRomaji } from 'wanakana';
import { KANA_EXAMPLES } from '../domain/kanaExamples';
import { HIRAGANA_INTRO, Hint, KATAKANA_INTRO, Origin, TraceButton, Writing } from './KanaWriting';
import { KANA_ROWS, STAGE_NAMES, isKanaId, kanaOf, type KanaChar, type KanaRow, type KanaStage, type Script } from '../domain/kanaCourse';
import { REVIEW_SESSION, lessonStatuses, notLearned, planKana, type KanaForm, type KanaItem, type KanaPlan } from '../domain/kanaPlan';
import type { SkillState } from '../domain/types';
import type { KanaMode } from './KanaSession';

const TONE_WORD = { none: 'not answered yet', red: 'needs work', yellow: 'getting there', green: 'going well' } as const;

/** Counts of red / yellow / green for one script, and a one-tap review of the weak ones. */
function FormStrip({ script, form, onStart, onChart }: { script: Script; form: Map<string, KanaForm>; onStart: StartKana; onChart?: () => void }) {
  const mine = kanaOf(script);
  const count = (t: string) => mine.filter((k) => form.get(k.id)?.tone === t).length;
  const red = count('red'), yellow = count('yellow'), green = count('green');
  const weak = mine.filter((k) => ['red', 'yellow'].includes(form.get(k.id)?.tone ?? 'none'))
    .sort((a, b) => (form.get(a.id)!.tone === 'red' ? 0 : 1) - (form.get(b.id)!.tone === 'red' ? 0 : 1));
  const items: KanaItem[] = weak.map((k) => ({ kanaId: k.id, skill: 'recognition', reason: form.get(k.id)!.tone === 'red' ? 'You have been missing this one lately' : 'Still getting this one steady', promote: false }));
  const drill = lookalikeIds(form, REVIEW_SESSION, script);
  const drillItems: KanaItem[] = drill.map((kanaId) => ({ kanaId, skill: 'listening', reason: 'This one looks like another kana you know', promote: false }));
  return (
    <div class="formstrip">
      <button class="counts" onClick={onChart} disabled={!onChart} aria-label={`${red} need work, ${yellow} getting there, ${green} going well`}>
        <span class="t-red"><i />{red} need work</span><span class="t-yellow"><i />{yellow} getting there</span><span class="t-green"><i />{green} good</span>
      </button>
      {items.length > 0 && <button class="btn" onClick={() => onStart({ kind: 'review', items, title: red ? 'Weak kana' : 'Kana practice' })}>Practise the {red ? 'weak' : 'unsteady'} ones ({Math.min(items.length, REVIEW_SESSION)})</button>}
      {drillItems.length > 0 && <button class="btn" name="lookalike-drill" onClick={() => onStart({ kind: 'review', items: drillItems, title: 'Look-alikes' })}>Look-alike drill: hear it, pick the right one ({drillItems.length})</button>}
    </div>
  );
}

export type StartKana = (mode: KanaMode) => void;

export function useKanaPlan(): KanaPlan {
  const { states, settings } = useApp();
  return useMemo(() => planKana(states, { now: Date.now(), newLimit: settings.kanaLimit }), [states, settings.kanaLimit]);
}

/** Steps take about 10 seconds each: 5 kana = 11 steps ≈ 2 minutes. */
const minutes = (steps: number) => `about ${Math.max(1, Math.round(steps / 6))} min`;

/** Today's kana: the next lesson (continued if it was left halfway), the daily goal and due reviews. */
export function KanaToday({ plan, onStart, compact = false }: { plan: KanaPlan; onStart: StartKana; compact?: boolean }) {
  const l = plan.lesson, n = plan.reviews.length;
  const startLesson = () => l && onStart({ kind: 'lesson', row: l.row, index: l.index });
  const startReview = () => onStart({ kind: 'review', items: plan.reviews, title: 'Kana review' });
  const reviewFirst = n > 0 && (plan.held || plan.goalReached);
  return (
    <div class={compact ? 'card kana-today' : 'card pull kana-today'}>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
        <div class="eyebrow" style="margin:0">Today's kana</div>
        <div class="goal" aria-label={`${Math.min(plan.lessonsToday, plan.goal)} of ${plan.goal} lessons today`}>
          {Array.from({ length: plan.goal }, (_, i) => <span key={i} class={i < plan.lessonsToday ? 'on' : ''}><Blossom size={18} /></span>)}
          <small>{Math.min(plan.lessonsToday, plan.goal)}/{plan.goal}</small>
        </div>
      </div>
      {l ? <>
        <div class="m" style="margin-top:8px">{l.started && l.done < l.row.chars.length ? 'Continue where you left off' : plan.goalReached ? 'Daily goal done. One more if you like:' : `Lesson ${l.index + 1} of ${l.total}`}</div>
        <div class="lesson-preview j" lang="ja"><span>{l.row.label}</span></div>
        <div class="m" style="margin:2px 0 14px">{l.row.chars.length} {l.row.script} · {minutes(l.row.chars.length * 2 + 1)} · {l.row.chars.length * 2 + 1} steps{l.started && l.done ? ` · ${l.done} of ${l.row.chars.length} done` : ''}</div>
        {reviewFirst
          ? <><button class="btn primary" onClick={startReview}>Review {Math.min(n, REVIEW_SESSION)} kana first</button>
            <button class="btn" style="width:100%;margin-top:8px" onClick={startLesson}>{l.started ? 'Continue lesson' : 'Start lesson'}</button></>
          : <><button class="btn primary" onClick={startLesson}>{l.started ? 'Continue lesson' : plan.goalReached ? 'One more lesson' : 'Start lesson'}</button>
            {n > 0 && <button class="btn" style="width:100%;margin-top:8px" onClick={startReview}>Review · {n} due</button>}</>}
        {plan.held && <div class="m" style="margin-top:8px">Several kana were missed recently. A short review first makes the next lesson easier.</div>}
      </> : <>
        <div class="big" style="font-size:30px;margin-top:6px">Course complete</div>
        <div class="m" style="margin:4px 0 12px">Every hiragana and katakana is learned. Reviews keep them fresh.</div>
        {n > 0 && <button class="btn primary" onClick={startReview}>Review · {n} due</button>}
      </>}
    </div>
  );
}

/** Chart colours show how each kana is going lately: red needs work, yellow is getting there, green is good, grey is untouched. */
const POS: Record<string, number[]> = { y: [0, 2, 4], w: [0, 4, 5] }; // や row and わ row have gaps; ん sits on its own line

function Grid({ rows, stage, form, onPick }: { rows: KanaRow[]; stage: KanaStage; form: Map<string, KanaForm>; onPick: (k: KanaChar) => void }) {
  const cols = stage === 'combo' ? 3 : 5;
  const cells: (KanaChar | null)[] = [];
  for (const r of rows) {
    const key = r.id.split('-')[2]!;
    const pos = stage === 'basic' ? POS[key] : undefined;
    const line: (KanaChar | null)[] = Array(pos ? Math.max(...pos) + 1 : r.chars.length).fill(null);
    r.chars.forEach((c, i) => { line[pos ? pos[i]! : i] = c; });
    while (line.length % cols) line.push(null);
    cells.push(...line);
  }
  return (
    <div class="kgrid" style={`grid-template-columns:repeat(${cols},1fr)`}>
      {cells.map((c, i) => c
        ? <button key={c.id} class={`kcell t-${form.get(c.id)?.tone ?? 'none'}`} onClick={() => onPick(c)} aria-label={`${c.char} ${c.romaji}, ${TONE_WORD[form.get(c.id)?.tone ?? 'none']}`}><span class="j" lang="ja">{c.char}</span><small>{c.romaji}</small></button>
        : <span key={i} />)}
    </div>
  );
}


/** One kana in detail: its sound, how to write it, why it looks that way, and a memory hint. Opened from the chart. */
function KanaDetail({ k, onClose }: { k: KanaChar; onClose: () => void }) {
  const { settings, kana } = useApp();
  const f = kana.form.get(k.id);
  const mix = lookalikesOf(k.char);
  const ex = KANA_EXAMPLES[k.char];
  return (
    <div class="sheet-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="sheet kana-detail" role="dialog" aria-modal="true" aria-label={`${k.char} ${k.romaji}`}>
        <div style="display:flex;align-items:center;gap:12px">
          <button class={`kana-disc small${k.char.length > 1 ? ' two' : ''}`} lang="ja" aria-label={`${k.char}, play the sound`} onClick={() => speakKana(k.char, settings.speechRate)}>{k.char}</button>
          <div style="flex:1"><div class="roma-big">{k.romaji}</div><div class="m">{k.script}{k.stage === 'voiced' ? ' · with ゛ or ゜' : k.stage === 'combo' ? ' · combination' : ''}</div>{mix.length > 0 && <div class="m" data-lookalikes="" lang="ja">Easily mixed up with {mix.join(' ')}</div>}{f && <div class={`lately t-${f.tone}`}><i />{f.n ? `Lately: right ${f.right} of ${f.n}` : 'Not answered yet'}</div>}</div>
          <button class="icon-btn ring" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:14px">
          <Writing k={k} size={190} />
          <TraceButton k={k} />
          <Origin k={k} />
          <Hint k={k} />
          {ex && <button class="example" onClick={() => speak(ex[0], settings.speechRate)}><span class="j" lang="ja">{ex[0]}</span><span class="m">{toRomaji(ex[0])} · {ex[1]}</span><Icon name="speaker" size={18} /></button>}
        </div>
      </div>
    </div>
  );
}

/** The course as a path: one stop per lesson, in order. Finished stops show how strong they are and can be practised. */
function Path({ script, onStart }: { script: Script; onStart: StartKana }) {
  const { states, kana } = useApp();
  const all = useMemo(() => lessonStatuses(states, kana.levels), [states, kana]);
  return (
    <div class="path">
      {(['basic', 'voiced', 'combo'] as KanaStage[]).map((stage) => (
        <div key={stage}>
          <div class="eyebrow">{STAGE_NAMES[stage]}</div>
          {all.map((x, index) => ({ ...x, index })).filter((x) => x.row.script === script && x.row.stage === stage).map((x) => (
            <button key={x.row.id} class={`stop ${x.status === 'locked' ? 'locked open-lesson' : x.status}`} onClick={() => onStart({ kind: 'lesson', row: x.row, index: x.index })}>
              <span class="node" lang="ja">{x.status === 'done' ? '✓' : x.row.chars[0]!.char}</span>
              <span class="stop-text">
                <b>Lesson {x.index + 1}</b> <span class="j" lang="ja">{x.row.label}</span>
                <small>{x.status === 'done' ? 'Tap to practise' : x.status === 'current' ? (x.done ? `${x.done} of ${x.row.chars.length} done · continue` : 'Next up') : 'Start any time'}</small>
              </span>
              {x.status === 'done' && <span class="strength" aria-label={`strength ${x.strength} of 3`}>{[1, 2, 3].map((n) => <span key={n} class={n <= x.strength ? 'on' : ''}><Blossom size={14} /></span>)}</span>}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export function Kana({ onStart, onSettings }: { onStart: StartKana; onSettings: () => void }) {
  const { states, kana } = useApp();
  const plan = useKanaPlan();
  const [script, setScript] = useState<Script>(() => (plan.lesson?.row.script ?? 'hiragana'));
  const [view, setView] = useState<'path' | 'chart'>('path');
  const [open, setOpen] = useState<KanaChar | null>(null);
  const [ear, setEar] = useState(false);
  const rec = useMemo(() => new Map(states.filter((s) => s.skill === 'recognition' && isKanaId(s.wordId)).map((s) => [s.wordId, s])), [states]);
  const learned = kana.learned[script], mastered = kana.mastered[script], total = kana.total[script];
  const pending = useMemo(() => notLearned(kana.levels, script), [kana, script]);

  return (
    <div class="screen">
      <div class="head"><h1>Kana</h1><button class="icon-btn ring" aria-label="Settings" onClick={onSettings}><Icon name="gear" size={20} /></button></div>
      {view === 'path' && <KanaToday plan={plan} onStart={onStart} compact />}

      <div class="chips" role="group" aria-label="Script" style="margin-top:20px">
        {(['hiragana', 'katakana'] as Script[]).map((s) => <button key={s} class="chip" aria-pressed={script === s} onClick={() => setScript(s)}>{s === 'hiragana' ? 'Hiragana ひらがな' : 'Katakana カタカナ'}</button>)}
      </div>
      <div class="bar duo" style="margin:6px 0 6px" role="progressbar" aria-valuenow={learned} aria-valuemin={0} aria-valuemax={total}><i class="learned" style={`width:${(learned / total) * 100}%`} /><i class="mastered" style={`width:${(mastered / total) * 100}%`} /></div>
      <div class="m">{learned} of {total} learned · {mastered} mastered{mastered === total ? ' · complete' : ''}</div>
      {pending.length > 0 && pending.length <= 10 && (
        <div class="m not-learned" data-not-learned="" style="margin-top:4px">Not learned yet (answer each one right once):{' '}
          {pending.map((k) => <button key={k.id} class="link j" lang="ja" style="font-size:18px;margin-right:8px" onClick={() => setOpen(k)}>{k.char}</button>)}
        </div>
      )}
      <FormStrip script={script} form={kana.form} onStart={onStart} onChart={view === 'path' ? () => setView('chart') : undefined} />
      <button class="btn" name="long-or-short" style="width:100%;margin-top:8px" onClick={() => setEar(true)}>Ear training: long or short?</button>

      <div class="seg-toggle" role="group" aria-label="View">
        <button aria-pressed={view === 'path'} onClick={() => setView('path')}>Lessons</button>
        <button aria-pressed={view === 'chart'} onClick={() => setView('chart')}>Review chart</button>
      </div>

      {view === 'path' ? <Path script={script} onStart={onStart} /> : <>
        <div class="legend m"><span><i class="kcell t-none" />not yet</span><span><i class="kcell t-red" />needs work</span><span><i class="kcell t-yellow" />getting there</span><span><i class="kcell t-green" />good</span></div>
        <div class="m" style="margin-top:4px">Colours = your last 6 first-try answers. Tap a kana to hear it and see details.</div>
        {(['basic', 'voiced', 'combo'] as KanaStage[]).map((stage) => (
          <div class="section" key={stage}><h2>{STAGE_NAMES[stage]}</h2>
            <Grid rows={KANA_ROWS.filter((r) => r.script === script && r.stage === stage)} stage={stage} form={kana.form} onPick={setOpen} />
          </div>
        ))}
        <details class="why"><summary>Where {script} comes from</summary><p>{script === 'hiragana' ? HIRAGANA_INTRO : KATAKANA_INTRO}</p></details>
      </>}
      {open && <KanaDetail k={open} onClose={() => setOpen(null)} />}
      {ear && <ListenClosely onClose={() => setEar(false)} />}
    </div>
  );
}
