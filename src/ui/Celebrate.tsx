import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Blossom, Icon } from '../app/icons';
import { levelFor } from '../domain/levels';
import { startOfDay } from '../domain/scheduler';
import { streak } from '../domain/stats';
import { useWordPath } from './WordPath';
import { StageBar } from './Stages';

/** Everything learned so far (words and kana), the number the level is based on. */
export function useOverall(): number {
  const { kana } = useApp();
  const { sum } = useWordPath();
  return kana.learned.hiragana + kana.learned.katakana + sum.learned;
}

/** Counts up from 0 so numbers feel earned. Respects reduced motion. */
function useCountUp(target: number, ms = 800): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || target === 0) { setV(target); return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => { const p = Math.min(1, (t - t0) / ms); setV(Math.round(target * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

const Num = ({ n, suffix = '' }: { n: number; suffix?: string }) => <>{useCountUp(n)}{suffix}</>;

export interface Chip { main: string; sub: string; emoji?: string }
export interface CompleteProps {
  title: string; subtitle?: string;
  chips: Chip[]; chipsTitle: string;
  pct: number; learned: number; learnedLabel: string; mins: number;
  missed: Chip[];
  track: { label: string; learned: number; mastered: number; total: number };
  overallBefore: number;
  next?: { text: string; start: () => void };
  onDone: () => void; onClose: () => void;
}

/**
 * The end of a lesson or review: a big bloom, a headline that matches how it went, the numbers counting up,
 * what was just learned (with its picture), the level bar (with a LEVEL UP when it was crossed), the streak,
 * and what comes next.
 */
export function LessonComplete(p: CompleteProps) {
  const { attempts, states } = useApp();
  const overall = useOverall();
  const stars = p.pct === 100 ? 3 : p.pct >= 80 ? 2 : 1;
  const head = p.pct === 100 ? ['Perfect!', 'Every answer right first time.'] : p.pct >= 80 ? ['Great work!', 'The ones you missed come back soon.'] : ['Nice effort!', 'Missed ones come back tomorrow. That is how they stick.'];
  const before = levelFor(p.overallBefore), after = levelFor(overall);
  const up = after.n > before.n;
  const frac = after.to === null ? 1 : (overall - after.from) / (after.to - after.from);
  const days = streak(attempts, Date.now(), states.map((s) => s.introducedAt));
  const sparks = useRef(Array.from({ length: up ? 34 : 22 }, (_, i) => i));
  return (
    <>
      <div class="petals" aria-hidden="true">{sparks.current.map((i) => <i key={i} class="petal" style={`--x:${(i * 37) % 100}%;--s:${9 + (i % 4) * 3}px;--d:${(i % 7) * 0.35}s;--t:${5 + (i % 5)}s`} />)}</div>
      <div class="topbar" style="justify-content:flex-end;position:relative"><button class="icon-btn ring" aria-label="Close" onClick={p.onClose}><Icon name="close" /></button></div>
      <div class="q"><div class="stage done-stage" style="text-align:center">
        <div class="hero-bloom" aria-hidden="true"><Blossom size={96} /></div>
        <div class="stars" aria-label={`${stars} of 3 blossoms`}>{[1, 2, 3].map((n) => <span key={n} class={n <= stars ? 'on' : ''} style={`--i:${n + 1}`}><Blossom size={n === 2 ? 40 : 30} /></span>)}</div>
        <div class="j done-head">{head[0]}</div>
        <div class="m">{p.title}{p.subtitle ? ` · ${p.subtitle}` : ''}</div>

        {p.chips.length > 0 && <>
          <div class="eyebrow" style="margin:14px 0 6px">{p.chipsTitle}</div>
          <div class="word-chips">{p.chips.map((c) => <span key={c.main}>{c.emoji && <em aria-hidden="true">{c.emoji}</em>}<b class="j" lang="ja">{c.main}</b><small>{c.sub}</small></span>)}</div>
        </>}
        <div class="m" style="margin-top:10px">{head[1]}</div>

        <div class="card done-card">
          <div class="stat" style="justify-content:space-around;gap:8px">
            {p.learned > 0 && <div><div class="big"><Num n={p.learned} /></div><div class="m">new {p.learnedLabel}</div></div>}
            <div><div class="big"><Num n={p.pct} suffix="%" /></div><div class="m">first try</div></div>
            <div><div class="big"><Num n={p.mins} /></div><div class="m">{p.mins === 1 ? 'minute' : 'minutes'}</div></div>
          </div>
        </div>

        <div class={`card level-up${up ? ' up' : ''}`}>
          {up && <div class="levelup-tag">Level up!</div>}
          <div class="lu-top"><span class="eyebrow" style="margin:0">Level {after.n}</span><b class="j">{after.name}</b></div>
          <div class="bar" style="margin:8px 0 4px"><i class="grow" style={`width:${Math.max(3, frac * 100)}%`} /></div>
          <div class="m" style="font-size:13px">{after.to === null ? 'Top level reached.' : up ? `Next: ${after.nextName}, ${after.to - overall} more to learn` : `${after.to - overall} more to reach ${after.nextName}`}</div>
        </div>

        <div class="card done-card">
          <div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:8px"><b>{p.track.label}</b><span class="m"><b style="color:var(--ink)">{p.track.learned}</b> / {p.track.total}</span></div>
          <StageBar learned={p.track.learned} mastered={p.track.mastered} total={p.track.total} />
        </div>

        {days > 0 && <div class="streak-chip"><Blossom size={20} /> {days === 1 ? 'Streak started. Come back tomorrow!' : `${days}-day streak`}</div>}

        {p.missed.length > 0 && <div class="missed-row">{p.missed.map((m) => <span key={m.main}><b lang="ja">{m.main}</b> {m.sub}</span>)}</div>}
        {p.next && <div class="m" style="margin-top:14px">{p.next.text}</div>}
      </div></div>
      <div class="foot" style="display:flex;gap:10px">
        {p.next
          ? <><button class="btn" style="flex:1;min-height:54px" onClick={p.onDone}>Done</button><button class="btn primary" style="flex:2" onClick={p.next.start}>Next lesson</button></>
          : <button class="btn primary" onClick={p.onDone}>Done</button>}
      </div>
    </>
  );
}
