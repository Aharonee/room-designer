import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '../model/defaults';
import { computePlanGeometry, faceLength } from './geometry';
import {
  addRectRoom,
  addNode,
  addWall,
  deleteNode,
  insertNiche,
  setFaceLength,
  setWallLength,
  splitWall,
} from './ops';

const D = { thickness: 100, height: 2500 };

function squarePlan() {
  const p = createEmptyProject().plan;
  addRectRoom(p, { x: 0, y: 0 }, 4000, 3000, D);
  return p;
}

describe('plan geometry', () => {
  it('detects a rectangular room with its inner area', () => {
    const g = computePlanGeometry(squarePlan());
    expect(g.rooms).toHaveLength(1);
    expect(g.rooms[0]!.area).toBeCloseTo(3900 * 2900, -2);
  });

  it('gives inside faces the inner length', () => {
    const plan = squarePlan();
    const g = computePlanGeometry(plan);
    for (const w of Object.values(g.walls)) {
      const inside = w.leftRoom ? w.left : w.right;
      const outside = w.leftRoom ? w.right : w.left;
      expect(w.leftRoom ?? w.rightRoom).toBeDefined();
      expect(faceLength(outside) - faceLength(inside)).toBeCloseTo(200, 3);
    }
  });

  it('does not create rooms for open chains', () => {
    const p = createEmptyProject().plan;
    const a = addNode(p, { x: 0, y: 0 });
    const b = addNode(p, { x: 3000, y: 0 });
    const c = addNode(p, { x: 3000, y: 2000 });
    addWall(p, a, b, D);
    addWall(p, b, c, D);
    expect(computePlanGeometry(p).rooms).toHaveLength(0);
  });

  it('splits a room into two with an interior wall', () => {
    const plan = squarePlan();
    const g0 = computePlanGeometry(plan);
    const top = Object.entries(g0.walls).find(([, w]) => w.a.y === 0 && w.b.y === 0)![0];
    const bottom = Object.entries(g0.walls).find(([, w]) => w.a.y === 3000 && w.b.y === 3000)![0];
    const n1 = splitWall(plan, top, { x: 2000, y: 0 });
    const n2 = splitWall(plan, bottom, { x: 2000, y: 3000 });
    addWall(plan, n1, n2, D);
    expect(computePlanGeometry(plan).rooms).toHaveLength(2);
  });

  it('inserts a niche that keeps the room closed and enlarges it', () => {
    const plan = squarePlan();
    const g0 = computePlanGeometry(plan);
    const [id, w] = Object.entries(g0.walls).find(([, w]) => w.a.y === 0 && w.b.y === 0)!;
    const side = w.leftRoom ? -1 : 1; // push away from the room
    expect(insertNiche(plan, id, 2000, 800, 300, side as 1 | -1)).not.toBeNull();
    const g = computePlanGeometry(plan);
    expect(Object.keys(plan.walls)).toHaveLength(8);
    expect(g.rooms).toHaveLength(1);
    expect(g.rooms[0]!.area).toBeCloseTo(3900 * 2900 + 700 * 300, -2);
  });

  it('dissolving a corner merges walls', () => {
    const plan = squarePlan();
    const top = Object.entries(computePlanGeometry(plan).walls).find(
      ([, w]) => w.a.y === 0 && w.b.y === 0,
    )![0];
    const n = splitWall(plan, top, { x: 1000, y: 0 });
    expect(Object.keys(plan.walls)).toHaveLength(5);
    deleteNode(plan, n);
    expect(Object.keys(plan.walls)).toHaveLength(4);
  });

  it('sets wall length by moving the far end', () => {
    const plan = squarePlan();
    const [id] = Object.entries(plan.walls)[0]!;
    setWallLength(plan, id, 5000);
    const w = plan.walls[id]!;
    const a = plan.nodes[w.a]!;
    const b = plan.nodes[w.b]!;
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(5000, 0);
  });

  it('typing an inside length keeps the room rectangular', () => {
    const plan = squarePlan();
    const g0 = computePlanGeometry(plan);
    const [id, w] = Object.entries(g0.walls).find(([, w]) => w.a.y === 3000 && w.b.y === 3000)!;
    const side = w.leftRoom ? 'left' : 'right';
    setFaceLength(plan, id, side, 4600);
    const g = computePlanGeometry(plan);
    expect(faceLength(g.walls[id]![side])).toBeCloseTo(4600, 0);
    // Every wall is still axis-aligned and the room is 4600 x 2900 inside.
    for (const wg of Object.values(g.walls)) expect(Math.abs(wg.dir.x * wg.dir.y)).toBeLessThan(1e-9);
    expect(g.rooms[0]!.area).toBeCloseTo(4600 * 2900, -2);
  });
});
