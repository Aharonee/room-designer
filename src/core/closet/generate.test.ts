import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '../model/defaults';
import { cutList } from './cutlist';
import { buildCloset, resolveSizes } from './generate';
import { moveDivider, splitSection } from './ops';
import { CLOSET_TEMPLATES } from './templates';

const materials = createEmptyProject().materials;

describe('resolveSizes', () => {
  it('distributes flex space after fixed sizes', () => {
    expect(
      resolveSizes(
        [
          { mode: 'fixed', value: 400 },
          { mode: 'flex', value: 1 },
          { mode: 'flex', value: 1 },
        ],
        1000,
      ).sizes,
    ).toEqual([400, 300, 300]);
  });
  it('reports overflow', () => {
    const r = resolveSizes(
      [
        { mode: 'fixed', value: 800 },
        { mode: 'fixed', value: 400 },
      ],
      1000,
    );
    expect(r.overflow).toBe(200);
    expect(r.sizes.reduce((a, b) => a + b)).toBeCloseTo(1000);
  });
});

describe('closet generator', () => {
  it.each(CLOSET_TEMPLATES.map((t) => [t.id, t] as const))('template %s builds without errors', (_, t) => {
    const def = t.create();
    const b = buildCloset(def, materials);
    expect(b.issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(b.panels.length).toBeGreaterThan(5);
    for (const p of b.panels) {
      expect(p.box.x).toBeGreaterThanOrEqual(-0.01);
      expect(p.box.x + p.box.w).toBeLessThanOrEqual(def.width + 0.01);
      expect(p.box.y + p.box.h).toBeLessThanOrEqual(def.height + 0.01);
    }
  });

  it('lays out columns separated by dividers', () => {
    const def = CLOSET_TEMPLATES[0]!.create();
    def.width = 1036;
    def.root = { ...def.root, split: 'none', children: [], insert: { type: 'empty', params: {} } };
    splitSection(def.root, def.root.id, 'columns', 2);
    const b = buildCloset(def, materials);
    const cols = def.root.children.map((c) => b.sections[c.section.id]!.box.w);
    expect(cols).toEqual([491, 491]); // (1036 - 2*18 - 18) / 2
    expect(b.panels.filter((p) => p.role === 'divider')).toHaveLength(1);
  });

  it('moving a divider fixes the left column width', () => {
    const def = CLOSET_TEMPLATES[0]!.create();
    def.width = 1036;
    def.root = { ...def.root, split: 'none', children: [], insert: { type: 'empty', params: {} } };
    splitSection(def.root, def.root.id, 'columns', 2);
    const b = buildCloset(def, materials);
    moveDivider(def, b, def.root.id, 0, 18 + 300 + 9);
    expect(def.root.children[0]!.size).toEqual({ mode: 'fixed', value: 300 });
    const b2 = buildCloset(structuredClone(def), materials);
    expect(b2.sections[def.root.children[1]!.section.id]!.box.w).toBe(1000 - 18 - 300);
  });

  it('produces a grouped cut list', () => {
    const def = CLOSET_TEMPLATES[1]!.create();
    const rows = cutList(buildCloset(def, materials).panels, materials);
    const sides = rows.find((r) => r.name === 'Side')!;
    expect(sides.qty).toBe(2);
    expect(sides.length).toBe(2200);
    expect(sides.width).toBe(580);
  });
});
