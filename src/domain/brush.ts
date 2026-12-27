import { dist, resample, type Pt } from './trace';

/**
 * Turns a finger's path into a brush stroke: thicker where the finger went slowly, thinner where it went fast, rounded where it
 * starts and running out at the end. Coordinates are in the 109 x 109 box of the stroke data. Drawing only, nothing is judged here.
 */
export interface InkPoint { p: Pt; t: number }
const THICK = 8.2, THIN = 3.6, FAST = 0.22; // FAST: box units per millisecond at which the brush is at its thinnest

/** Even points along the way, with a width for each. Without times (a printed model) the width is steady. */
export function inkWidths(points: InkPoint[], n = 28): { p: Pt; w: number }[] {
  if (points.length < 2) return points.map(({ p }) => ({ p, w: THICK * 0.8 }));
  const even = resample(points.map((x) => x.p), n);
  let i = 1, w = THICK * 0.8;
  return even.map((p, k) => {
    while (i < points.length - 1 && dist(points[i]!.p, p) > dist(points[i + 1]!.p, p)) i++;
    const a = points[i - 1]!, b = points[i]!, ms = b.t - a.t;
    const speed = ms > 0 ? dist(a.p, b.p) / ms : FAST / 2;
    w += (THICK - (THICK - THIN) * Math.min(1, speed / FAST) - w) * 0.35; // a brush cannot change its width at once
    const left = (n - 1 - k) / (n - 1);
    return { p, w: w * (left < 0.18 ? 0.45 + (0.55 * left) / 0.18 : 1) };
  });
}

const f = (x: number) => x.toFixed(1);
/** The outline of the stroke as one closed SVG path. */
export function inkPath(points: InkPoint[]): string {
  const s = inkWidths(points);
  if (!s.length) return '';
  const dot = (p: Pt, r: number) => `M${f(p[0] - r)} ${f(p[1])}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
  if (s.length === 1 || dist(s[0]!.p, s[s.length - 1]!.p) + s.length < s.length + 0.5) return dot(s[0]!.p, s[0]!.w / 2);
  const left: Pt[] = [], right: Pt[] = [];
  s.forEach(({ p, w }, i) => {
    const a = s[Math.max(0, i - 1)]!.p, b = s[Math.min(s.length - 1, i + 1)]!.p, len = dist(a, b) || 1;
    const nx = (-(b[1] - a[1]) / len) * (w / 2), ny = ((b[0] - a[0]) / len) * (w / 2);
    left.push([p[0] + nx, p[1] + ny]); right.push([p[0] - nx, p[1] - ny]);
  });
  const smooth = (pts: Pt[]) => pts.slice(1).map((q, i) => { const o = pts[i]!; return `Q${f(o[0])} ${f(o[1])} ${f((o[0] + q[0]) / 2)} ${f((o[1] + q[1]) / 2)}`; }).join('') + `L${f(pts[pts.length - 1]![0])} ${f(pts[pts.length - 1]![1])}`;
  const back = right.reverse(), end = s[s.length - 1]!.w / 2, start = s[0]!.w / 2;
  return `M${f(left[0]![0])} ${f(left[0]![1])}${smooth(left)}A${f(end)} ${f(end)} 0 0 0 ${f(back[0]![0])} ${f(back[0]![1])}${smooth(back)}A${f(start)} ${f(start)} 0 0 0 ${f(left[0]![0])} ${f(left[0]![1])}Z`;
}

/** Nudges a stroke a little towards the model, so a kana written with a fingertip still looks like itself. The times stay. */
export function settle(user: InkPoint[], model: Pt[], pull = 0.4): InkPoint[] {
  if (user.length < 2 || model.length < 2) return user;
  const n = 32, u = resample(user.map((x) => x.p), n), m = resample(model, n), t0 = user[0]!.t, t1 = user[user.length - 1]!.t;
  return u.map((p, i) => ({ p: [p[0] + (m[i]![0] - p[0]) * pull, p[1] + (m[i]![1] - p[1]) * pull] as Pt, t: t0 + ((t1 - t0) * i) / (n - 1) }));
}
