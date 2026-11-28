import { describe, expect, it } from 'vitest';
import type { Underlay } from '../model/schema';
import { calibrateUnderlay, initialUnderlayScale, underlayBounds } from './underlay';

const base: Underlay = {
  src: 'data:image/png;base64,AA',
  name: 'plan.png',
  width: 1000,
  height: 500,
  x: 100,
  y: 200,
  mmPerPx: 10,
  opacity: 0.5,
  visible: true,
  locked: false,
};

describe('underlay', () => {
  it('computes bounds from position, pixel size and scale', () => {
    expect(underlayBounds(base)).toEqual({ x0: 100, y0: 200, x1: 10_100, y1: 5_200 });
  });

  it('calibrates so the dragged segment gets the real length, keeping the start point fixed', () => {
    const a = { x: 1100, y: 1200 }; // image pixel (100, 100)
    const b = { x: 3100, y: 1200 }; // image pixel (300, 100): 200 px = 2000 mm at the old scale
    const u = calibrateUnderlay(base, a, b, 4250);
    expect(u.mmPerPx).toBeCloseTo(21.25);
    // Pixel (100, 100) still lands on a.
    expect(u.x + 100 * u.mmPerPx).toBeCloseTo(a.x);
    expect(u.y + 100 * u.mmPerPx).toBeCloseTo(a.y);
    // Pixel (300, 100) is now 4250 mm from a.
    expect(u.x + 300 * u.mmPerPx - a.x).toBeCloseTo(4250);
  });

  it('ignores a zero-length segment or invalid length', () => {
    const p = { x: 5, y: 5 };
    expect(calibrateUnderlay(base, p, p, 1000)).toBe(base);
    expect(calibrateUnderlay(base, p, { x: 50, y: 5 }, 0)).toBe(base);
  });

  it('picks a starting scale from the existing plan width when there is one', () => {
    expect(initialUnderlayScale(1200, null)).toBe(10);
    expect(initialUnderlayScale(1000, 10_000)).toBe(12);
  });
});
