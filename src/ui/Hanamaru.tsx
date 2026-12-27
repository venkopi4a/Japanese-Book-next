/**
 * 花丸: the flower a Japanese teacher draws on good work, a spiral that ends in petals, in one red stroke.
 * It is drawn over a right answer and, big, at the end of a perfect round. Decoration only: the words next to it say the same.
 */
const at = (a: number, r: number) => `${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
export const FLOWER = (() => {
  const turns = Math.PI * 4.6, petals = 8, step = (2 * Math.PI) / petals;
  let d = '';
  for (let i = 0; i <= 46; i++) d += (i ? 'L' : 'M') + at((i / 46) * turns, 3 + (i / 46) * 20);
  d += `L${at(turns, 30)}`;
  for (let i = 0; i < petals; i++) { const a = turns + i * step, b = a + step; d += `C${at(a - 0.12, 50)} ${at(b + 0.12, 50)} ${at(b, 30)}`; }
  return d;
})();

export function Hanamaru({ big = false }: { big?: boolean }) {
  return <svg class={`hanamaru${big ? ' big-one' : ''}`} viewBox="-3 -3 106 106" aria-hidden="true"><path d={FLOWER} pathLength={1} /></svg>;
}
