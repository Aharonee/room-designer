import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '../model/defaults';
import type { ClosetDef } from '../model/schema';
import { buildCloset, doorHandleSpan } from './generate';
import { doorBlocker, findSection, removeSection, setDoor, setInsert, splitSection } from './ops';
import { CLOSET_TEMPLATES } from './templates';

const materials = createEmptyProject().materials;

/** 1200 wide closet, root split into 2 columns, each column split into 2 rows. */
function twoByTwo(): ClosetDef {
  const def = CLOSET_TEMPLATES.find((t) => t.id === 'single')!.create();
  def.width = 1200;
  def.root = {
    ...def.root,
    split: 'none',
    children: [],
    door: 'none',
    insert: { type: 'empty', params: {} },
  };
  splitSection(def.root, def.root.id, 'columns', 2);
  for (const c of def.root.children) splitSection(def.root, c.section.id, 'rows', 2);
  return def;
}
const doors = (def: ClosetDef) =>
  buildCloset(structuredClone(def), materials).panels.filter((p) => p.role === 'door');

describe('closet doors', () => {
  it('ignores a door nested inside another door', () => {
    const def = twoByTwo();
    const col = def.root.children[0]!.section;
    col.door = 'left';
    col.children[0]!.section.door = 'right'; // e.g. from an older file
    const b = buildCloset(def, materials);
    expect(b.panels.filter((p) => p.role === 'door')).toHaveLength(1);
    expect(b.issues.some((i) => i.message.startsWith('Door ignored'))).toBe(true);
  });

  it('refuses a door on a section behind another door', () => {
    const def = twoByTwo();
    const col = def.root.children[0]!.section;
    setDoor(def.root, col.id, 'left');
    const inner = col.children[1]!.section;
    expect(doorBlocker(def.root, inner.id)?.id).toBe(col.id);
    expect(setDoor(def.root, inner.id, 'right')).toBe(-1);
    expect(inner.door).toBe('none');
  });

  it('giving an outer section a door replaces the doors inside it', () => {
    const def = twoByTwo();
    for (const c of def.root.children)
      for (const r of c.section.children) setDoor(def.root, r.section.id, 'left');
    expect(doors(def)).toHaveLength(4);
    expect(setDoor(def.root, def.root.id, 'pair')).toBe(4);
    expect(doors(def)).toHaveLength(2);
  });

  it('merging sections never leaves a door inside a door', () => {
    const def = twoByTwo();
    const col = def.root.children[0]!.section;
    setDoor(def.root, col.children[0]!.section.id, 'left');
    setDoor(def.root, def.root.children[1]!.section.id, 'right');
    // Removing the second column collapses the root into the first column.
    removeSection(def.root, def.root.children[1]!.section.id);
    const b = buildCloset(def, materials);
    expect(b.issues.filter((i) => i.message.startsWith('Door ignored'))).toEqual([]);
  });

  it('attaches each handle to its door and keeps it on the door', () => {
    const def = CLOSET_TEMPLATES.find((t) => t.id === 'double')!.create();
    const b = buildCloset(def, materials);
    const doorPanels = b.panels.filter((p) => p.role === 'door');
    const handles = b.solids.filter((s) => s.tag === 'door-handle');
    expect(handles).toHaveLength(doorPanels.length);
    for (const h of handles) {
      const door = doorPanels.find((p) => p.id === h.attach)!;
      expect(door).toBeDefined();
      if (h.shape !== 'cylinder') throw new Error('handle shape');
      expect(h.from[0]).toBeGreaterThan(door.box.x);
      expect(h.from[0]).toBeLessThan(door.box.x + door.box.w);
      expect(Math.min(h.from[1], h.to[1])).toBeGreaterThanOrEqual(door.box.y);
      expect(Math.max(h.from[1], h.to[1])).toBeLessThanOrEqual(door.box.y + door.box.h);
    }
  });

  it('keeps handles on short wall-cupboard doors', () => {
    const [a, b] = doorHandleSpan(1800, 2150);
    expect(a).toBeGreaterThanOrEqual(1800);
    expect(b).toBeLessThanOrEqual(2150);
    expect(a - 1800).toBeLessThan(150); // near the bottom edge, where you reach it
    const [c, d] = doorHandleSpan(100, 250);
    expect(c).toBeGreaterThanOrEqual(100);
    expect(d).toBeLessThanOrEqual(250);
  });

  it('drawer handles behind a door stay clear of the closed door', () => {
    const def = twoByTwo();
    const col = def.root.children[1]!.section;
    setDoor(def.root, col.id, 'right');
    setInsert(def.root, col.children[1]!.section.id, 'drawers');
    const b = buildCloset(def, materials);
    const doorFront = Math.min(...b.panels.filter((p) => p.role === 'door').map((p) => p.box.z));
    const drawerHandles = b.solids.filter((s) => s.tag === 'handle');
    expect(drawerHandles.length).toBeGreaterThan(0);
    for (const h of drawerHandles) {
      if (h.shape !== 'cylinder') continue;
      expect(h.from[2] + h.radius).toBeLessThan(doorFront);
    }
    expect(findSection(def.root, col.id)!.section.door).toBe('right');
  });
});
