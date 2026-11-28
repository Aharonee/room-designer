import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '../model/defaults';
import type { Door, Instance } from '../model/schema';
import { checkFit } from '../placement/fit';
import { slidingDoorProblem } from './doors';
import { computePlanGeometry } from './geometry';
import { addRectRoom } from './ops';

const door = (over: Partial<Door>): Door => ({
  id: 'd',
  type: 'door',
  offset: 1000,
  width: 800,
  height: 2100,
  hinge: 'start',
  swing: 'left',
  ...over,
});

/** 4 m × 3 m room; a door in the top wall (a→b runs +x, so its left side faces into the room). */
function setup(d: Door) {
  const p = createEmptyProject();
  addRectRoom(p.plan, { x: 0, y: 0 }, 4000, 3000, { thickness: 100, height: 2600 });
  const top = Object.values(p.plan.walls).find(
    (w) => p.plan.nodes[w.a]!.y === 0 && p.plan.nodes[w.b]!.y === 0,
  )!;
  top.features.push(d);
  return { p, top };
}
const box = (x: number, y: number, w = 600, d = 600): Instance => ({
  id: 'i',
  kind: 'furniture',
  type: 'nightstand',
  params: { width: w, depth: d, height: 800 },
  color: '#000',
  x,
  y,
  rotation: 0,
});

describe('sliding doors', () => {
  it('only hinged doors need their swing area kept clear', () => {
    const inSwing = box(1400, 50 + 300);
    const hinged = setup(door({}));
    expect(checkFit(hinged.p, computePlanGeometry(hinged.p.plan), inSwing).map((i) => i.message)).toContain(
      'Blocks a door swing',
    );
    for (const operation of ['pocket', 'sliding'] as const) {
      const s = setup(door({ operation }));
      expect(checkFit(s.p, computePlanGeometry(s.p.plan), inSwing).map((i) => i.message)).not.toContain(
        'Blocks a door swing',
      );
    }
  });

  it('a barn door needs the wall it slides along kept clear', () => {
    // Slides toward the wall start: parks over x 200..1000 on the room-side face.
    const s = setup(door({ operation: 'barn', hinge: 'start' }));
    const geom = computePlanGeometry(s.p.plan);
    const msg = 'Blocks a sliding door (it slides along this wall)';
    expect(checkFit(s.p, geom, box(600, 50 + 300)).map((i) => i.message)).toContain(msg);
    expect(checkFit(s.p, geom, box(2800, 50 + 300)).map((i) => i.message)).not.toContain(msg);
  });

  it('warns when a pocket has no room in the wall', () => {
    const { top } = setup(door({ operation: 'pocket', offset: 300 }));
    const d = top.features[0] as Door;
    expect(slidingDoorProblem(top, 4000, d)).toMatch(
      /needs 800 mm of wall beside the opening; there is only 300 mm/,
    );
    expect(slidingDoorProblem(top, 4000, { ...d, hinge: 'end' })).toBeNull();
    top.features.push({ id: 'w', type: 'window', offset: 1300, width: 500, height: 1000, sill: 900 });
    expect(slidingDoorProblem(top, 4000, { ...d, hinge: 'end' })).toMatch(/another opening/);
    expect(slidingDoorProblem(top, 4000, { ...d, operation: undefined })).toBeNull();
  });
});
