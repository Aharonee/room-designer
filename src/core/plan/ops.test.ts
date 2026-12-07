import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { createEmptyProject } from '@/core/model/defaults';
import { dist, mid } from '@/core/math/vec';
import { addNode, addRectRoom, addWall, clampFeatureHeights, deleteNode, flipPlan, insertNiche, preserveRoomMeta, setFaceLength, splitWall } from './ops';
import { computePlanGeometry } from './geometry';

function singleRoomProject(w = 4000, d = 3000) {
  const p = createEmptyProject('Test');
  const ids = addRectRoom(p.plan, { x: 0, y: 0 }, w, d, { thickness: 150, height: 2700 });
  const geom = computePlanGeometry(p.plan);
  const room = geom.rooms[0]!;
  p.plan.roomMeta[room.key] = { name: 'Living', floor: 'oak', wallColor: '#ffffff', ceiling: 2600 };
  return { p, ids, wallIds: Object.keys(p.plan.walls) };
}

describe('plan/ops extended', () => {
  it('preserves room metadata when splitting a wall', () => {
    const { p, wallIds } = singleRoomProject();
    const firstWall = wallIds[0]!;
    const w = p.plan.walls[firstWall]!;
    const prevGeom = computePlanGeometry(p.plan);
    splitWall(p.plan, firstWall, mid(p.plan.nodes[w.a]!, p.plan.nodes[w.b]!));
    preserveRoomMeta(p.plan, prevGeom);

    const nextGeom = computePlanGeometry(p.plan);
    expect(nextGeom.rooms).toHaveLength(1);
    const meta = p.plan.roomMeta[nextGeom.rooms[0]!.key];
    expect(meta?.name).toBe('Living');
    expect(meta?.floor).toBe('oak');
    expect(meta?.ceiling).toBe(2600);
  });

  it('migrates doors and windows when deleting a degree-2 node along a straight wall', () => {
    const p = createEmptyProject('Merge');
    const n1 = addNode(p.plan, { x: 0, y: 0 });
    const n2 = addNode(p.plan, { x: 2000, y: 0 });
    const n3 = addNode(p.plan, { x: 4000, y: 0 });
    addWall(p.plan, n1, n2, { thickness: 150, height: 2700 }, [
      { id: 'd1', type: 'door', offset: 300, width: 900, height: 2050, hinge: 'start', swing: 'left' },
    ]);
    addWall(p.plan, n2, n3, { thickness: 150, height: 2700 }, [
      { id: 'w1', type: 'window', offset: 400, width: 1000, height: 1200, sill: 900 },
    ]);

    deleteNode(p.plan, n2);
    const mergedWalls = Object.values(p.plan.walls);
    expect(mergedWalls).toHaveLength(1);
    expect(mergedWalls[0]!.features).toHaveLength(2);
    expect(mergedWalls[0]!.features.some((f) => f.id === 'd1')).toBe(true);
    expect(mergedWalls[0]!.features.some((f) => f.id === 'w1')).toBe(true);
  });

  it('sets inside face length symmetrically with anchor="both"', () => {
    const { p, wallIds } = singleRoomProject(4000, 3000);
    const topWall = wallIds.find((id) => {
      const w = p.plan.walls[id]!;
      return p.plan.nodes[w.a]!.y === 0 && p.plan.nodes[w.b]!.y === 0;
    })!;
    const aBefore = p.plan.nodes[p.plan.walls[topWall]!.a]!.x;
    const bBefore = p.plan.nodes[p.plan.walls[topWall]!.b]!.x;

    setFaceLength(p.plan, topWall, 'left', 4600, 'both');
    const geom = computePlanGeometry(p.plan);
    const g = geom.walls[topWall]!;
    expect(Math.round(dist(g.left[0], g.left[1]))).toBe(4600);
    expect(p.plan.nodes[p.plan.walls[topWall]!.a]!.x).toBeLessThan(aBefore);
    expect(p.plan.nodes[p.plan.walls[topWall]!.b]!.x).toBeGreaterThan(bBefore);
  });

  it('rejects insertNiche when an existing opening overlaps the niche span', () => {
    const { p, wallIds } = singleRoomProject(4000, 3000);
    const wid = wallIds[0]!;
    p.plan.walls[wid]!.features.push({
      id: 'd1',
      type: 'door',
      offset: 1200,
      width: 900,
      height: 2050,
      hinge: 'start',
      swing: 'left',
    });
    expect(insertNiche(p.plan, wid, 1600, 1000, 400, 1)).toBeNull();
  });

  it('clamps feature heights and window sill when wall height shrinks', () => {
    const { p, wallIds } = singleRoomProject();
    const wid = wallIds[0]!;
    const w = p.plan.walls[wid]!;
    w.features.push(
      { id: 'd1', type: 'door', offset: 200, width: 900, height: 2200, hinge: 'start', swing: 'left' },
      { id: 'win1', type: 'window', offset: 1500, width: 1000, height: 1200, sill: 1100 },
    );
    w.height = 1900;
    clampFeatureHeights(w);
    expect(w.features[0]!.height).toBe(1900);
    expect((w.features[1] as { sill: number; height: number }).sill).toBe(700);
  });

  it('mirrors walls, doors, ceilings, and instances horizontally and vertically', () => {
    const { p, wallIds } = singleRoomProject(4000, 3000);
    const wid = wallIds[0]!;
    p.plan.walls[wid]!.features.push({
      id: 'd1',
      type: 'door',
      offset: 500,
      width: 900,
      height: 2050,
      hinge: 'start',
      swing: 'left',
    });
    p.plan.ceilings = {
      z1: {
        name: 'Bulkhead',
        points: [
          { x: 0, y: 0 },
          { x: 1000, y: 0 },
          { x: 1000, y: 1000 },
        ],
        height: 2300,
      },
    };
    p.instances.i1 = {
      id: 'i1',
      kind: 'furniture',
      type: 'sofa',
      x: 1000,
      y: 800,
      rotation: Math.PI / 2,
      params: { width: 2000, depth: 900, height: 800 },
      color: '#6b7b8c',
    };

    const flipped = produce(p, (d) => {
      flipPlan(d.plan, d.instances, 'horizontal');
    });
    expect(flipped.instances.i1!.x).toBe(3000);
    expect(flipped.plan.walls[wid]!.features[0]!.type === 'door' && flipped.plan.walls[wid]!.features[0]!.swing).toBe('right');
    expect(flipped.plan.ceilings!.z1!.points[1]!.x).toBe(3000);

    const flippedTwice = produce(flipped, (d) => {
      flipPlan(d.plan, d.instances, 'vertical');
    });
    expect(flippedTwice.instances.i1!.y).toBe(2200);
  });
});
