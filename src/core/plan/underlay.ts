/** Pure helpers for the trace image (underlay) under the 2D plan. */
import { dist, type Vec2 } from '../math/vec';
import type { Underlay } from '../model/schema';

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function underlayBounds(u: Underlay): Bounds {
  return { x0: u.x, y0: u.y, x1: u.x + u.width * u.mmPerPx, y1: u.y + u.height * u.mmPerPx };
}

/**
 * Rescales the image so the segment a→b (plan mm, as currently drawn) measures `realLength`.
 * Point `a` stays where it is, so a corner you started the line on keeps its position.
 */
export function calibrateUnderlay(u: Underlay, a: Vec2, b: Vec2, realLength: number): Underlay {
  const measured = dist(a, b);
  if (measured < 1e-6 || !(realLength > 0)) return u;
  const k = realLength / measured;
  return {
    ...u,
    mmPerPx: u.mmPerPx * k,
    x: a.x - (a.x - u.x) * k,
    y: a.y - (a.y - u.y) * k,
  };
}

/** Initial scale for a freshly imported image: about 12 m across, or as wide as the existing plan. */
export function initialUnderlayScale(widthPx: number, planWidthMm: number | null): number {
  const target = planWidthMm && planWidthMm > 2000 ? planWidthMm * 1.2 : 12_000;
  return target / Math.max(1, widthPx);
}
