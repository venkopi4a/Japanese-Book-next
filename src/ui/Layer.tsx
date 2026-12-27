import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { dragCloses, dragIntent, type Axis } from '../domain/drag';

/**
 * Everything that opens on top of a tab: a page that slides in from the right and can be swiped back, a session that comes up
 * from below, and a sheet that can be pulled down. One place, so they all move the same way.
 *
 * Closing: the parent simply stops rendering the layer. What is on the screen at that moment is copied, the copy slides away,
 * and the app underneath is usable at once. With "reduce motion" on, nothing moves.
 */
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE_IN = 'cubic-bezier(.5, 0, .9, .4)';

let leaving: { el: HTMLElement; kind: string } | null = null; // a layer that closed in this very moment

/** Slides a copy of a closing layer away. When another layer of the same kind takes its place at once, the copy only fades. */
function slideAway(node: HTMLElement, kind: 'page' | 'up' | 'sheet') {
  if (calm() || document.visibilityState !== 'visible') return;
  const scrolled = [node, ...node.querySelectorAll<HTMLElement>('.screen, .q, .sheet')].map((e) => e.scrollTop);
  const copy = node.cloneNode(true) as HTMLElement;
  copy.classList.add('ghost'); copy.setAttribute('aria-hidden', 'true'); copy.setAttribute('inert', '');
  for (const e of [copy, ...copy.querySelectorAll('[id], [role], [name]')]) for (const a of ['id', 'role', 'name', 'aria-modal']) e.removeAttribute(a);
  document.body.appendChild(copy);
  [copy, ...copy.querySelectorAll<HTMLElement>('.screen, .q, .sheet')].forEach((e, i) => { e.scrollTop = scrolled[i] ?? 0; });
  const mover = kind === 'sheet' ? copy.querySelector<HTMLElement>('.sheet')! : copy;
  const from = mover.style.transform || 'none', to = kind === 'page' ? 'translateX(100%)' : 'translateY(100%)';
  const mine = { el: copy, kind }; leaving = mine;
  window.setTimeout(() => { if (leaving === mine) leaving = null; }, 0);
  const t = { duration: 200, easing: EASE_IN, fill: 'forwards' as const };
  const anim = mover.animate([{ transform: from }, { transform: to }], t);
  if (kind === 'sheet') copy.animate([{ backgroundColor: getComputedStyle(node).backgroundColor }, { backgroundColor: 'transparent' }], t);
  const end = () => copy.remove();
  anim.onfinish = end; anim.oncancel = end;
  window.setTimeout(end, 400); // if the phone was locked in the middle of it
}

/** A finger takes the layer along; letting go far enough closes it. Lists still scroll, and fields and drawing areas keep their own touches. */
function followFinger(node: HTMLElement, mover: HTMLElement, axis: Axis, onClose: () => void) {
  let s: { x: number; y: number; t: number; on: boolean; moved: number; scroller: HTMLElement | null } | null = null;
  const put = (d: number) => { mover.style.transform = d ? (axis === 'x' ? `translateX(${d}px)` : `translateY(${d}px)`) : ''; };
  const start = (e: TouchEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest('.overlay, .sheet-bg') !== node) { s = null; return; } // a layer opened on top of this one has its own touches
    if (e.touches.length !== 1 || el.closest('input, textarea, select, .trace-box, .crop-stage, [data-no-drag]') || (axis === 'x' && el.closest('.chips, .thumbs'))) { s = null; return; }
    const t = e.touches[0]!;
    s = { x: t.clientX, y: t.clientY, t: e.timeStamp, on: false, moved: 0, scroller: axis === 'y' ? mover : null };
  };
  const move = (e: TouchEvent) => {
    if (!s) return;
    const t = e.touches[0]!, dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.on) {
      if (axis === 'y' && !e.cancelable) { s = null; return; } // the list is already scrolling: it keeps the finger. A swipe back also works while the page is still gliding.
      const what = dragIntent(axis, dx, dy);
      if (what === 'leave' || (what === 'drag' && s.scroller && s.scroller.scrollTop > 0)) { s = null; return; }
      if (what === 'wait') { if (axis === 'y' && dy > Math.abs(dx) && s.scroller!.scrollTop <= 0) e.preventDefault(); return; } // pulling a list that is at its top: do not let it bounce first
      s.on = true; mover.classList.add('dragging');
    }
    if (e.cancelable) e.preventDefault(); // the page stays put while the layer moves
    s.moved = Math.max(0, axis === 'x' ? dx : dy); put(s.moved);
  };
  const end = (e: TouchEvent) => {
    const g = s; s = null;
    if (!g?.on) return;
    mover.classList.remove('dragging');
    const size = axis === 'x' ? mover.offsetWidth : mover.offsetHeight;
    if (e.type === 'touchend' && dragCloses(g.moved, size, g.moved / Math.max(1, e.timeStamp - g.t))) {
      onClose();
      window.setTimeout(() => { if (mover.isConnected) put(0); }, 600); // the owner decided to stay open
    } else put(0);
  };
  node.addEventListener('touchstart', start, { passive: true });
  node.addEventListener('touchmove', move, { passive: false });
  node.addEventListener('touchend', end); node.addEventListener('touchcancel', end);
  return () => { node.removeEventListener('touchstart', start); node.removeEventListener('touchmove', move); node.removeEventListener('touchend', end); node.removeEventListener('touchcancel', end); };
}

/** Joins a new layer to the way it opens, follows the finger, and leaves. */
function useLayer(kind: 'page' | 'up' | 'sheet', onClose?: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useLayoutEffect(() => {
    const node = ref.current!;
    if (leaving?.kind === kind) { leaving.el.remove(); leaving = null; node.classList.add('swap'); } // one replaced the other: no sliding back and forth
    const mover = kind === 'sheet' ? node.querySelector<HTMLElement>('.sheet')! : node;
    const free = kind !== 'up' && close.current ? followFinger(node, mover, kind === 'page' ? 'x' : 'y', () => close.current?.()) : undefined;
    return () => { free?.(); slideAway(node, kind); };
  }, []);
  return ref;
}

/** A page you go into and come back from (a word, Progress, a grammar lesson). Give onBack to let a swipe to the right close it. */
export function Page({ label, onBack, class: cls = '', style, children }: { label?: string; onBack?: () => void; class?: string; style?: string; children: ComponentChildren }) {
  const ref = useLayer('page', onBack);
  return <div ref={ref} class={`overlay page ${cls}`} style={style} role="dialog" aria-modal="true" aria-label={label}><div class="inner">{children}</div></div>;
}

/** A lesson, a review, a form: comes up from below and is closed with its own button, never by accident. */
export function Focus({ label, class: cls = '', style, children }: { label?: string; class?: string; style?: string; children: ComponentChildren }) {
  const ref = useLayer('up');
  return <div ref={ref} class={`overlay up ${cls}`} style={style} role="dialog" aria-modal="true" aria-label={label}><div class="inner">{children}</div></div>;
}

/** A sheet from the bottom edge: pull it down, or tap outside, to close. Without onClose it has to be answered.
 *  soft: comes up only a little, for a sheet with a field that is typed in at once (an iPhone jumps when a field far off screen gets the focus). */
export function Sheet({ label, onClose, class: cls = '', soft = false, children }: { label: string; onClose?: () => void; class?: string; soft?: boolean; children: ComponentChildren }) {
  const ref = useLayer('sheet', onClose);
  return (
    <div ref={ref} class={`sheet-bg${soft ? ' soft' : ''}`} onClick={(e) => { if (onClose && e.target === e.currentTarget) onClose(); }}>
      <div class={`sheet ${cls}`} role="dialog" aria-modal="true" aria-label={label}>{onClose && <div class="grab" aria-hidden="true" />}{children}</div>
    </div>
  );
}
