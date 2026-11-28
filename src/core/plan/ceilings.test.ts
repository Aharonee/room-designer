import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '../model/defaults';
import type { Instance } from '../model/schema';
import { polygonsOverlap, rectCorners } from '../math/vec';
import { checkFit } from '../placement/fit';
import {
  addCeilingZone,
  ceilingAboveZone,
  ceilingOver,
  moveCeilingCorner,
  rectPoints,
  roomCeiling,
} from './ceilings';
import { computePlanGeometry } from './geometry';
import { addRectRoom } from './ops';

function setup() {
  const project = createEmptyProject();
  // 4 m × 3 m room, walls 2.6 m; inside faces at x 50..3950, y 50..2950.
  addRectRoom(project.plan, { x: 0, y: 0 }, 4000, 3000, { thickness: 100, height: 2600 });
  return project;
}
const tall = (x: number, y: number, h: number): Instance => ({
  id: 'i',
  kind: 'furniture',
  type: 'plant',
  params: { width: 400, depth: 400, height: h },
  color: '#000',
  x,
  y,
  rotation: 0,
});

describe('polygonsOverlap', () => {
  const L = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 40 },
    { x: 40, y: 40 },
    { x: 40, y: 100 },
    { x: 0, y: 100 },
  ];
  it('handles a concave polygon: the notch of an L does not overlap', () => {
    expect(polygonsOverlap(L, rectPoints({ x: 60, y: 60 }, { x: 90, y: 90 }))).toBe(false);
    expect(polygonsOverlap(L, rectPoints({ x: 10, y: 60 }, { x: 30, y: 90 }))).toBe(true);
  });
  it('counts containment but not edges that only touch', () => {
    expect(
      polygonsOverlap(
        rectPoints({ x: 0, y: 0 }, { x: 100, y: 100 }),
        rectPoints({ x: 10, y: 10 }, { x: 20, y: 20 }),
      ),
    ).toBe(true);
    expect(
      polygonsOverlap(
        rectPoints({ x: 0, y: 0 }, { x: 10, y: 10 }),
        rectPoints({ x: 10, y: 0 }, { x: 20, y: 10 }),
      ),
    ).toBe(false);
  });
});

describe('ceiling heights', () => {
  it('uses the room setting, else the lowest wall', () => {
    const p = setup();
    const room = computePlanGeometry(p.plan).rooms[0]!;
    expect(roomCeiling(p.plan, room)).toBe(2600);
    p.plan.roomMeta[room.key] = { name: 'Bedroom', ceiling: 2450 };
    expect(roomCeiling(p.plan, room)).toBe(2450);
  });

  it('a lowered-ceiling zone limits anything that overlaps it, even partly', () => {
    const p = setup();
    addCeilingZone(p.plan, rectPoints({ x: 50, y: 50 }, { x: 1050, y: 2950 }), 2300, 'Corridor');
    const geom = computePlanGeometry(p.plan);
    const under = rectCorners({ x: 1100, y: 1500 }, 400, 400, 0); // 900..1300 overlaps the zone edge
    expect(ceilingOver(p, geom, under, { x: 1100, y: 1500 })).toMatchObject({
      height: 2300,
      source: { kind: 'zone', name: 'Corridor' },
    });
    const clear = rectCorners({ x: 2000, y: 1500 }, 400, 400, 0);
    expect(ceilingOver(p, geom, clear, { x: 2000, y: 1500 }).height).toBe(2600);

    const issues = checkFit(p, geom, tall(1100, 1500, 2400));
    expect(issues.some((i) => i.message.includes('lowered ceiling “Corridor” (2300 mm) by 100 mm'))).toBe(
      true,
    );
    expect(checkFit(p, geom, tall(2000, 1500, 2400)).some((i) => i.message.includes('ceiling'))).toBe(false);
  });

  it('hangs the bulkhead from the room ceiling above it', () => {
    const p = setup();
    const id = addCeilingZone(p.plan, rectPoints({ x: 50, y: 50 }, { x: 1050, y: 2950 }), 2300);
    expect(ceilingAboveZone(p.plan, computePlanGeometry(p.plan), p.plan.ceilings![id]!)).toBe(2600);
  });

  it('dragging a corner keeps a rectangle rectangular', () => {
    const p = setup();
    const id = addCeilingZone(p.plan, rectPoints({ x: 0, y: 0 }, { x: 1000, y: 500 }), 2300);
    const from = p.plan.ceilings![id]!.points.map((q) => ({ ...q }));
    moveCeilingCorner(p.plan, id, 2, from, { x: 1200, y: 800 });
    expect(p.plan.ceilings![id]!.points).toEqual([
      { x: 0, y: 0 },
      { x: 1200, y: 0 },
      { x: 1200, y: 800 },
      { x: 0, y: 800 },
    ]);
  });
});
