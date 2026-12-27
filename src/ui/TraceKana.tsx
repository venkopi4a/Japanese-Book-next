import { Sheet } from './Layer';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Blossom, Icon } from '../app/icons';
import { inkPath, settle, type InkPoint } from '../domain/brush';
import { judgeStroke, WHY_FROM_MEMORY, WHY_TEXT, type Pt } from '../domain/trace';
import { loadStrokes } from './StrokeOrder';

type Stroke = { p: string[]; n: [number, number][] };

/** Points along an SVG path, in the path's own 109 x 109 units. Needs a browser. */
function samplePath(d: string, n = 40): Pt[] {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d); svg.appendChild(p); document.body.appendChild(svg);
  const len = p.getTotalLength();
  const out: Pt[] = Array.from({ length: n }, (_, i) => { const q = p.getPointAtLength((len * i) / (n - 1)); return [q.x, q.y] as Pt; });
  svg.remove();
  return out;
}

const MISSES_BEFORE_HELP = 2;

/**
 * The square a kana is written in, with a finger that leaves ink like a brush. Each stroke is checked for where it starts, which
 * way it goes and roughly where it travels. Practice only: nothing is graded or saved.
 * guide: show the kana underneath to follow. memory: nothing to follow, more room, and help only after two misses on a stroke.
 */
export function TracePad({ char, guide, memory = false, onFinish }: { char: string; guide: boolean; memory?: boolean; onFinish: (helped: boolean) => void }) {
  const [data, setData] = useState<Stroke | null>(null);
  const [ink, setInk] = useState<string[]>([]);
  const [live, setLive] = useState('');
  const [msg, setMsg] = useState('');
  const [misses, setMisses] = useState(0);
  const [shake, setShake] = useState(0);
  const helped = useRef(false);
  const svg = useRef<SVGSVGElement>(null);
  const drawing = useRef<InkPoint[] | null>(null);

  useEffect(() => { let on = true; loadStrokes().then((all) => { if (on) setData(all[char] ?? null); }); return () => { on = false; }; }, [char]);
  const model = useMemo(() => (data ? data.p.map((d) => samplePath(d)) : []), [data]);
  const total = data?.p.length ?? 0, done = ink.length, finished = total > 0 && done >= total;
  const help = misses >= MISSES_BEFORE_HELP && !finished; // after two tries, show the stroke itself

  const at = (e: PointerEvent): InkPoint => {
    const r = svg.current!.getBoundingClientRect();
    return { p: [((e.clientX - r.left) / r.width) * 109, ((e.clientY - r.top) / r.height) * 109], t: e.timeStamp };
  };
  const down = (e: PointerEvent) => {
    if (finished || !data) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drawing.current = [at(e)]; setLive(inkPath(drawing.current)); setMsg('');
  };
  const move = (e: PointerEvent) => {
    if (!drawing.current) return;
    drawing.current.push(at(e)); setLive(inkPath(drawing.current));
  };
  const up = () => {
    const pts = drawing.current; drawing.current = null; setLive('');
    if (!pts || !data) return;
    const v = judgeStroke(pts.map((x) => x.p), model[done]!, memory ? 1.6 : 1);
    if (v.ok) {
      setInk([...ink, inkPath(settle(pts, model[done]!))]); setMisses(0);
      const last = done + 1 >= total;
      setMsg(last ? '' : 'Good. Next stroke.');
      if (last) onFinish(helped.current);
    } else {
      if (misses + 1 >= MISSES_BEFORE_HELP) helped.current = true;
      setMisses(misses + 1); setShake((s) => s + 1); setMsg((memory ? WHY_FROM_MEMORY : WHY_TEXT)[v.why!]);
    }
  };
  if (!data) return <div class="m" style="padding:40px 0;text-align:center">Loading…</div>;
  const cur = !finished && (!memory || help) ? data.n[done] : null;
  return <>
    <svg ref={svg} class={`trace-box${shake ? ' shake' : ''}`} key={shake} viewBox="0 0 109 109" role="img" aria-label={`Drawing area. Stroke ${Math.min(done + 1, total)} of ${total}`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <path class="guide" d="M54.5 6V103M6 54.5H103" />
      {guide && data.p.map((d, i) => (i >= done ? <path key={`g${i}`} d={d} class="tr-guide" pathLength={1} /> : null))}
      {ink.map((d, i) => <path key={`d${i}`} d={d} class="ink fresh" />)}
      {help && <path d={data.p[done]} class="tr-help" />}
      {live && <path d={live} class="ink wet" />}
      {cur && <g class="tr-start"><circle cx={cur[0] + 4} cy={cur[1] - 3} r="6" /><text x={cur[0] + 4} y={cur[1] - 0.5}>{done + 1}</text></g>}
    </svg>
    <div class="tr-msg" role="status" aria-live="polite">
      {finished
        ? <span class="tr-done"><Blossom size={22} /> Well done! All {total} {total === 1 ? 'stroke' : 'strokes'}.</span>
        : help && memory ? 'Follow the red line, then go on from memory.' : msg || (memory ? `${total} ${total === 1 ? 'stroke' : 'strokes'}. Start with the first.` : `Stroke ${done + 1} of ${total}. Start at the number.`)}
    </div>
  </>;
}

/** Trace one kana, opened from its lesson card or the chart. */
export function TraceKana({ char, onClose }: { char: string; onClose: () => void }) {
  const [guide, setGuide] = useState(true);
  const [round, setRound] = useState(1);
  const [finished, setFinished] = useState(false);
  const again = () => { setFinished(false); setRound((r) => r + 1); };
  return (
    <Sheet class="trace-sheet" label={`Trace ${char}`} onClose={onClose}>
        <div style="display:flex;align-items:center;gap:10px">
          <div style="flex:1"><div class="j" lang="ja" style="font-size:28px;line-height:1">{char}</div><div class="m">Trace it with your finger. Not graded.</div></div>
          <button class="icon-btn ring" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <TracePad key={round} char={char} guide={guide} onFinish={() => setFinished(true)} />
        <div class="tr-actions">
          <button class="chip" aria-pressed={!guide} onClick={() => setGuide(!guide)}>{guide ? 'Hide guide' : 'Show guide'}</button>
          <button class="chip" onClick={again}>Start over</button>
          <span style="flex:1" />
          {finished && <button class="btn primary" onClick={() => { setGuide(false); again(); }}>Again, from memory</button>}
        </div>
    </Sheet>
  );
}
