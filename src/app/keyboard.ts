/**
 * Keeps the screen above the on-screen keyboard. An iPhone does not shrink the page when the keyboard opens: it covers the
 * bottom of it, so a button at the bottom (Next, Add 12 words) cannot be reached. The part that is really visible is the
 * "visual viewport". While the keyboard is open its height and top go into CSS (--vvh, --vvt, class "kb" on <html>), and
 * full-screen overlays and sheets use them (see "keyboard open" in styles.css).
 */
const KEYBOARD_MIN = 140; // a browser bar sliding in or out is smaller than any keyboard

export function keyboardFit(viewport: { height: number; offsetTop: number; scale: number }, pageHeight: number, typing: boolean): { height: number; top: number } | null {
  if (!typing || viewport.scale > 1.05) return null; // zoomed in by hand: leave the page alone
  return pageHeight - viewport.height > KEYBOARD_MIN ? { height: Math.round(viewport.height), top: Math.round(viewport.offsetTop) } : null;
}

const isField = (el: Element | null) => !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);

export function watchKeyboard(): void {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  const fit = () => {
    const f = keyboardFit(vv, root.clientHeight, isField(document.activeElement));
    root.classList.toggle('kb', !!f);
    if (f) { root.style.setProperty('--vvh', `${f.height}px`); root.style.setProperty('--vvt', `${f.top}px`); }
    else { root.style.removeProperty('--vvh'); root.style.removeProperty('--vvt'); }
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
}

/**
 * An iPhone opens the keyboard only for a field that gets the focus during the tap itself, and the "add a word" sheet does not
 * exist yet at that moment. So an invisible field takes the focus first; the sheet's own field takes over from it.
 */
export function wakeKeyboard(): void {
  const f = document.createElement('input');
  f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
  f.style.cssText = 'position:fixed;top:40%;left:0;width:1px;height:1px;opacity:0;border:0;font-size:16px';
  document.body.appendChild(f); f.focus({ preventScroll: true });
  window.setTimeout(() => f.remove(), 700);
}
