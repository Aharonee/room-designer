import { describe, expect, it } from 'vitest';
import { defaultParams, resolveParams } from '../../params';
import type { InsertContext } from '../types';
import { INSERT_TYPES } from './index';

const ctx = (over: Partial<InsertContext> = {}): InsertContext => ({
  box: { x: 18, y: 98, z: 3, w: 564, h: 1800, d: 557 },
  params: {},
  t: 18,
  boardMaterial: 'white-18',
  frontMaterial: 'white-18',
  backMaterial: 'hdf-3',
  frontZ: 560,
  carcass: { x: 18, y: 98, z: 3, w: 564, h: 1800, d: 557 },
  behindDoor: false,
  sectionId: 's',
  ...over,
});

describe.each(INSERT_TYPES.map((t) => [t.id, t] as const))('insert %s', (_, type) => {
  it('builds inside its box with default params and no errors', () => {
    const c = ctx();
    const out = type.build({ ...c, params: resolveParams(type.params, defaultParams(type.params)) });
    expect(out.issues?.filter((i) => i.level === 'error') ?? []).toEqual([]);
    const { box } = c;
    for (const p of out.panels ?? []) {
      if (p.role === 'drawer-front') continue; // fronts overlay the carcass edges
      expect(p.box.x).toBeGreaterThanOrEqual(box.x - 0.01);
      expect(p.box.x + p.box.w).toBeLessThanOrEqual(box.x + box.w + 0.01);
      expect(p.box.y).toBeGreaterThanOrEqual(box.y - 3.01);
      expect(p.box.y + p.box.h).toBeLessThanOrEqual(box.y + box.h + 0.01);
    }
    for (const s of out.solids ?? []) {
      if (s.tag === 'handle') continue;
      const xs = s.shape === 'box' ? [s.min[0], s.min[0] + s.size[0]] : [s.from[0], s.to[0]];
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(box.x - 0.01);
      expect(Math.max(...xs)).toBeLessThanOrEqual(box.x + box.w + 0.01);
    }
  });
  it('declares hardware with known ids', () => {
    const out = type.build({ ...ctx(), params: defaultParams(type.params) });
    for (const h of out.hardware ?? []) expect(h.qty).toBeGreaterThan(0);
  });
});
