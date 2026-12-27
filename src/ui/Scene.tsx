import type { ComponentChildren } from 'preact';

/**
 * The picture at the top of Today and at the end of a round: a red sun behind Mount Fuji under a sakura branch.
 * `done` (0 to 1) is how much of today's plan is finished: the sun climbs, the night lifts and the blossoms open.
 * Drawn as layers (not one image), so only transform and opacity change.
 */
const FLOWERS: [x: number, y: number, size: number, opensAt: number][] = [
  [30, 30, 1.1, 0], [112, 20, 0.95, 0], [78, 48, 1.15, 0.3], [134, 85, 0.9, 0.3], [168, 58, 1, 0.6], [56, 66, 0.8, 0.6], [140, 50, 0.85, 1], [20, 58, 0.8, 1],
];

export function Petals({ n = 14 }: { n?: number }) {
  return <div class="petals" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} class="petal" style={`--x:${(i * 37) % 100}%;--s:${9 + (i % 4) * 3}px;--d:${(i % 7) * 0.35}s;--t:${4 + (i % 4)}s`} />)}</div>;
}

export function Scene({ done, petals = false, end = false, children }: { done: number; petals?: boolean; /** the lower one at the end of a round */ end?: boolean; children?: ComponentChildren }) {
  const p = Math.max(0, Math.min(1, done));
  return (
    <div class={`scene${end ? ' scene-end' : ''}`} data-sun={Math.round(p * 100)}>
      <svg viewBox="0 0 390 216" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs><linearGradient id="sky" x2="0" y2="1"><stop class="sky-a" /><stop offset="1" class="sky-b" /></linearGradient></defs>
        <rect width="390" height="216" fill="url(#sky)" />
        <rect class="night" width="390" height="216" style={`opacity:${(0.82 * (1 - p) ** 1.6).toFixed(2)}`} />
        <g class="sun" style={`transform:translateY(${Math.round(92 - 106 * p)}px)`}><circle cx="284" cy="92" r="66" /></g>
        <g class="cloud"><rect x="300" y="118" width="150" height="12" rx="6" /><rect x="336" y="133" width="100" height="11" rx="5.5" /><rect x="176" y="70" width="84" height="11" rx="5.5" /></g>
        <g transform="translate(17 -32.4) scale(1.15)">
        <path class="fuji" d="M70 216Q170 170 206 122Q216 114 232 116Q246 113 258 122Q296 172 400 216Z" />
        <path class="snow" d="M206 122Q216 114 232 116Q246 113 258 122L277 146L262 140L250 152L238 139L226 151L213 139L190 147Z" />
        <path class="shade" d="M232 116Q246 113 258 122Q296 172 400 216H262Q250 160 232 116Z" />
        </g>
        <path class="ground" d="M0 217V198Q60 182 130 200T280 202T390 193V217Z" />
        <path class="branch" d="M-6 26Q50 30 86 50T170 58M60 38Q82 24 112 20M96 53Q112 74 134 84" />
        {FLOWERS.map(([x, y, s, open]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${s})`}><g class={`bud${p >= open ? ' open' : ''}`}>
            {[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cy="-9" rx="6.4" ry="9.5" transform={`rotate(${r})`} />)}<circle r="3.6" />
          </g></g>
        ))}
      </svg>
      {petals && <Petals />}
      {children}
    </div>
  );
}
