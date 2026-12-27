import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks';

/** What a tab looked like when it was left: where it was scrolled to, which view and filters were chosen. Lasts for this visit only. */
const kept = new Map<string, unknown>();

/** Another person on this phone starts with a clean slate. */
export const forgetKept = () => kept.clear();

/** Chooses what a tab will show before it is opened. */
export const keep = (key: string, value: unknown) => { kept.set(key, value); };

/** useState that is still there when the tab is opened again. */
export function useKept<T>(key: string, first: T | (() => T)): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : typeof first === 'function' ? (first as () => T)() : first));
  return [v, useCallback((next: T) => { kept.set(key, next); setV(next); }, [key])];
}

/** Put on a scrolling element: it opens where it was left. */
export function useKeptScroll(key: string) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, k = `scroll.${key}`;
    el.scrollTop = (kept.get(k) as number | undefined) ?? 0;
    const save = () => kept.set(k, el.scrollTop);
    el.addEventListener('scroll', save, { passive: true });
    return () => el.removeEventListener('scroll', save);
  }, [key]);
  return ref;
}
