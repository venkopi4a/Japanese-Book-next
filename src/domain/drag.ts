/**
 * Deciding what a finger is doing on a page or a sheet that can be dragged away. Pure, so it can be tested:
 * the touch events themselves are handled in src/ui/Layer.tsx.
 */
export type Axis = 'x' | 'y';
const START = 10; // a finger is never perfectly still: ignore the first few pixels

/** What this move means: 'drag' = take the layer along, 'leave' = the finger scrolls or does something else, 'wait' = too early to say. */
export function dragIntent(axis: Axis, dx: number, dy: number): 'drag' | 'leave' | 'wait' {
  const along = axis === 'x' ? dx : dy, across = Math.abs(axis === 'x' ? dy : dx);
  if (Math.abs(along) < START && across < START) return 'wait';
  // only to the right (back) or down (close), and clearly in that direction
  return along > 0 && along > across * 1.4 ? 'drag' : 'leave';
}

/** Let go: does the layer close? Past a third of its size, or a quick flick in the right direction. */
export const dragCloses = (moved: number, size: number, pxPerMs: number): boolean => moved > size / 3 || (moved > 24 && pxPerMs > 0.5);
