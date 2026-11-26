import { describe, expect, it } from 'vitest';
import { CLOSET_TEMPLATES } from '../closet/templates';
import { createEmptyProject } from '../model/defaults';
import type { Instance } from '../model/schema';
import { computePlanGeometry } from '../plan/geometry';
import { addRectRoom } from '../plan/ops';
import { checkFit, measureGap, snapToWall } from './fit';
import { instanceFootprint } from './footprint';

function setup() {
  const project = createEmptyProject();
  addRectRoom(project.plan, { x: 0, y: 0 }, 4000, 3000, { thickness: 100, height: 2500 });
  const def = CLOSET_TEMPLATES[0]!.create();
  project.closets[def.id] = def;
  return { project, def, geom: computePlanGeometry(project.plan) };
}

describe('placement', () => {
  it('snaps a closet against the top wall facing into the room', () => {
    const { project, def, geom } = setup();
    const inst: Instance = { id: 'i', kind: 'closet', defId: def.id, x: 2000, y: 400, rotation: 0 };
    const fp = instanceFootprint(project, inst)!;
    const s = snapToWall(geom, { x: 2000, y: 50 + fp.d / 2 + 30 }, fp.w, fp.d, 100)!;
    expect(s).not.toBeNull();
    expect(s.y).toBeCloseTo(50 + fp.d / 2, 3);
    expect(Math.cos(s.rotation)).toBeCloseTo(1); // facing +y (down into the room)
  });

  it('flags overlap with a wall and passes when placed flush', () => {
    const { project, def, geom } = setup();
    const fp = instanceFootprint(project, {
      id: 'i',
      kind: 'closet',
      defId: def.id,
      x: 0,
      y: 0,
      rotation: 0,
    })!;
    const bad: Instance = { id: 'i', kind: 'closet', defId: def.id, x: 2000, y: fp.d / 2, rotation: 0 };
    expect(checkFit(project, geom, bad).some((i) => i.message.includes('wall'))).toBe(true);
    const good: Instance = { ...bad, y: 50 + fp.d / 2 };
    expect(checkFit(project, geom, good).filter((i) => i.level === 'error')).toEqual([]);
  });

  it('flags a closet taller than the ceiling', () => {
    const { project, def, geom } = setup();
    def.height = 2700;
    const fp = instanceFootprint(project, {
      id: 'i',
      kind: 'closet',
      defId: def.id,
      x: 0,
      y: 0,
      rotation: 0,
    })!;
    const inst: Instance = { id: 'i', kind: 'closet', defId: def.id, x: 2000, y: 50 + fp.d / 2, rotation: 0 };
    expect(checkFit(project, geom, inst).some((i) => i.message.startsWith('Taller'))).toBe(true);
  });

  it('measures the gap between side walls', () => {
    const { project, def, geom } = setup();
    const fp = instanceFootprint(project, {
      id: 'i',
      kind: 'closet',
      defId: def.id,
      x: 0,
      y: 0,
      rotation: 0,
    })!;
    const inst: Instance = { id: 'i', kind: 'closet', defId: def.id, x: 1000, y: 50 + fp.d / 2, rotation: 0 };
    const gap = measureGap(project, geom, inst)!;
    expect(gap.left + gap.right).toBeCloseTo(3900, 0);
  });

  it('stops the gap at a door opening', () => {
    const { project, def, geom } = setup();
    const top = Object.entries(project.plan.walls).find(
      ([, w]) => project.plan.nodes[w.a]!.y === 0 && project.plan.nodes[w.b]!.y === 0,
    )![1];
    top.features.push({
      id: 'd',
      type: 'door',
      offset: 3000,
      width: 800,
      height: 2000,
      hinge: 'start',
      swing: 'left',
    });
    const fp = instanceFootprint(project, {
      id: 'i',
      kind: 'closet',
      defId: def.id,
      x: 0,
      y: 0,
      rotation: 0,
    })!;
    const inst: Instance = { id: 'i', kind: 'closet', defId: def.id, x: 1000, y: 50 + fp.d / 2, rotation: 0 };
    const gap = measureGap(project, geom, inst)!;
    expect(1000 + gap.right).toBeCloseTo(3000, 0);
  });
});
