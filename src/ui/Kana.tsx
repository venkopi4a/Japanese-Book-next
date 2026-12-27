import { Sheet } from './Layer';
import { useKept } from '../app/kept';
import { lookalikesOf } from '../domain/lookalikes';
import { Seg } from './Seg';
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
import { Fold, StageBar } from './Stages';

const TONE_WORD = { none: 'not answered yet', red: 'needs work', yellow: 'getting there', green: 'going well' } as const;

/** Counts of red / yellow / green for one script, and a one-tap review of the weak ones. */
function FormStrip({ script, form, onStart }: { script: Script; form: Map<string, KanaForm>; onStart: StartKana }) {
  const mine = kanaOf(script);
  const count = (t: string) => mine.filter((k) => form.get(k.id)?.tone === t).length;
  const red = count('red'), yellow = count('yellow'), green = count('green');
  const weak = mine.filter((k) => ['red', 'yellow'].includes(form.get(k.id)?.tone ?? 'none'))
    .sort((a, b) => (form.get(a.id)!.tone === 'red' ? 0 : 1) - (form.get(b.id)!.tone === 'red' ? 0 : 1));
  const items: KanaItem[] = weak.map((k) => ({ kanaId: k.id, skill: 'recognition', reason: form.get(k.id)!.tone === 'red' ? 'You have been missing this one lately' : 'Still getting this one steady', promote: false }));
  return (
    <div class="formstrip">
      <div class="counts" role="group" aria-label={`${red} need work, ${yellow} getting there, ${green} going well`}>
        <span class="t-red"><i />{red} need work</span><span class="t-yellow"><i />{yellow} getting there</span><span class="t-green"><i />{green} good</span>
      </div>
      {items.length > 0 && <button class="btn" onClick={() => onStart({ kind: 'review', items, title: red ? 'Weak kana' : 'Kana practice' })}>Practise the {red ? 'weak' : 'unsteady'} ones ({Math.min(items.length, REVIEW_SESSION)})</button>}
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
    <Sheet class="kana-detail" label={`${k.char} ${k.romaji}`} onClose={onClose}>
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
    </Sheet>
  );
}

/**
 * The course as a path: one stop per lesson, in order. It opens at the current lesson: the finished ones before it are folded
 * into one line and can be unfolded to practise them.
 */
function Path({ script, onStart }: { script: Script; onStart: StartKana }) {
  const { states, kana } = useApp();
  const all = useMemo(() => lessonStatuses(states, kana.levels).map((x, index) => ({ ...x, index })).filter((x) => x.row.script === script), [states, kana, script]);
  const [unfolded, setUnfolded] = useKept(`kana.unfolded.${script}`, false);
  const finished = all.filter((x) => x.status === 'done').length, fold = finished > 1 && finished < all.length;
  const shown = fold && !unfolded ? all.filter((x) => x.status !== 'done') : all;
  return (
    <div class="path">
      {fold && <Fold n={finished} open={unfolded} onToggle={() => setUnfolded(!unfolded)} />}
      {(['basic', 'voiced', 'combo'] as KanaStage[]).map((stage) => ({ stage, list: shown.filter((x) => x.row.stage === stage) })).filter((g) => g.list.length).map(({ stage, list }) => (
        <div key={stage}>
          <div class="eyebrow">{STAGE_NAMES[stage]}</div>
          {list.map((x) => (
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

/** Learn > Kana: today's lesson, one script at a time, as a path of lessons or as the chart. The kana drills are in Practise. */
export function KanaView({ onStart }: { onStart: StartKana }) {
  const { kana } = useApp();
  const plan = useKanaPlan();
  const [script, setScript] = useKept<Script>('kana.script', () => plan.lesson?.row.script ?? 'hiragana');
  const [view, setView] = useKept<'path' | 'chart'>('kana.view', 'path');
  const [open, setOpen] = useState<KanaChar | null>(null);
  const learned = kana.learned[script], mastered = kana.mastered[script], total = kana.total[script];
  const pending = useMemo(() => notLearned(kana.levels, script), [kana, script]);

  return (
    <>
      {view === 'path' && <KanaToday plan={plan} onStart={onStart} compact />}
      <Seg label="Script" value={script} onChange={setScript} style={view === 'path' ? '' : 'margin-top:0'} options={[['hiragana', 'Hiragana ひらがな'], ['katakana', 'Katakana カタカナ']]} />
      <div style="margin:12px 0 6px"><StageBar learned={learned} mastered={mastered} total={total} /></div>
      <div class="kana-count"><span class="m">{learned} of {total} learned, {mastered} mastered{mastered === total ? '. Complete' : ''}</span>
        <button class="link" name={view === 'path' ? 'open-chart' : 'open-path'} onClick={() => setView(view === 'path' ? 'chart' : 'path')}>{view === 'path' ? 'See the chart' : 'Back to lessons'}</button></div>
      {pending.length > 0 && pending.length <= 10 && (
        <div class="m not-learned" data-not-learned="">Not learned yet (answer each one right once):{' '}
          {pending.map((k) => <button key={k.id} class="link j" lang="ja" style="font-size:18px" onClick={() => setOpen(k)}>{k.char}</button>)}
        </div>
      )}
      {view === 'path' ? <Path script={script} onStart={onStart} /> : <>
        <FormStrip script={script} form={kana.form} onStart={onStart} />
        <div class="legend m"><span><i class="kcell t-none" />not yet</span><span><i class="kcell t-red" />needs work</span><span><i class="kcell t-yellow" />getting there</span><span><i class="kcell t-green" />good</span></div>
        <div class="m" style="margin-top:4px">Colours show your last 6 first-try answers. Tap a kana to hear it and see details.</div>
        {(['basic', 'voiced', 'combo'] as KanaStage[]).map((stage) => (
          <div class="section" key={stage}><h2>{STAGE_NAMES[stage]}</h2>
            <Grid rows={KANA_ROWS.filter((r) => r.script === script && r.stage === stage)} stage={stage} form={kana.form} onPick={setOpen} />
          </div>
        ))}
        <details class="why"><summary>Where {script} comes from</summary><p>{script === 'hiragana' ? HIRAGANA_INTRO : KATAKANA_INTRO}</p></details>
      </>}
      {open && <KanaDetail k={open} onClose={() => setOpen(null)} />}
    </>
  );
}
