import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '@/core/model/defaults';
import { addRectRoom } from '@/core/plan/ops';
import { computePlanGeometry } from '@/core/plan/geometry';
import { instanceFootprint } from './footprint';
import { checkAllProjectIssues, checkFit, findSnappedWall, measureWallDistances, snapToWall } from './fit';

function boxRoom(w = 4000, d = 3500) {
  const p = createEmptyProject('Room');
  addRectRoom(p.plan, { x: 0, y: 0 }, w, d, { thickness: 150, height: 2700 });
  const geom = computePlanGeometry(p.plan);
  return { p, geom };
}

describe('fit extended rules', () => {
  it('snaps flush to the interior wall face and detects findSnappedWall', () => {
    const { p, geom } = boxRoom();
    const snapped = snapToWall(geom, { x: 800, y: 420 }, 1200, 600, 120);
    expect(snapped).not.toBeNull();
    p.instances.i1 = {
      id: 'i1',
      kind: 'furniture',
      type: 'dresser',
      x: snapped!.x,
      y: snapped!.y,
      rotation: snapped!.rotation,
      params: { width: 1200, depth: 600, height: 850 },
      color: '#c2ab90',
    };
    const fp = instanceFootprint(p, p.instances.i1)!;
    const found = findSnappedWall(geom, p.instances.i1, fp);
    expect(found?.wallId).toBe(snapped!.wallId);
  });

  it('respects door height and elevated clearance vertically', () => {
    const { p } = boxRoom();
    const topWallId = Object.keys(p.plan.walls).find((id) => {
      const w = p.plan.walls[id]!;
      return p.plan.nodes[w.a]!.y === 0 && p.plan.nodes[w.b]!.y === 0;
    })!;
    p.plan.walls[topWallId]!.features.push({
      id: 'd1',
      type: 'door',
      offset: 400,
      width: 900,
      height: 2050,
      hinge: 'start',
      swing: 'right',
    });
    const geom = computePlanGeometry(p.plan);

    // Wall cabinet mounted above the door leaf should not block the door swing.
    p.instances.cab = {
      id: 'cab',
      kind: 'furniture',
      type: 'wall-cabinet',
      x: 850,
      y: 350,
      rotation: 0,
      params: { width: 800, depth: 350, height: 500, elevation: 2100 },
      color: '#d8d3c8',
    };
    expect(checkFit(p, geom, p.instances.cab).some((i) => i.message.includes('door'))).toBe(false);

    // Kitchen base cabinet + chair do not trigger elevated wall-cabinet drawer clearance warning either.
    p.instances.desk = {
      id: 'desk',
      kind: 'furniture',
      type: 'desk',
      x: 2800,
      y: 800,
      rotation: 0,
      params: { width: 1200, depth: 650, height: 750 },
      color: '#b88f64',
    };
    p.instances.highCab = {
      id: 'highCab',
      kind: 'furniture',
      type: 'wall-cabinet',
      x: 2800,
      y: 800,
      rotation: 0,
      params: { width: 800, depth: 350, height: 600, elevation: 1500 },
      color: '#d8d3c8',
    };
    expect(checkFit(p, geom, p.instances.highCab).some((i) => i.message.includes('Overlaps'))).toBe(false);
  });

  it('ignores dining chairs inside seating clearance zone of a table', () => {
    const { p, geom } = boxRoom(5000, 4000);
    p.instances.tbl = {
      id: 'tbl',
      kind: 'furniture',
      type: 'table',
      x: 2500,
      y: 2000,
      rotation: 0,
      params: { width: 1600, depth: 900, height: 750 },
      color: '#a87f54',
    };
    p.instances.chr = {
      id: 'chr',
      kind: 'furniture',
      type: 'chair',
      x: 2500,
      y: 2650,
      rotation: Math.PI,
      params: { width: 460, depth: 480, height: 820 },
      color: '#6b7b8c',
    };
    const issues = checkFit(p, geom, p.instances.tbl);
    expect(issues.some((i) => i.message.includes('seating'))).toBe(false);
  });

  it('measures straight wall distance guides from all four object edges', () => {
    const { p, geom } = boxRoom(4000, 3000);
    p.instances.sofa = {
      id: 'sofa',
      kind: 'furniture',
      type: 'sofa',
      x: 2000,
      y: 1500,
      rotation: 0,
      params: { width: 2000, depth: 900, height: 800 },
      color: '#6b7b8c',
    };
    const fp = instanceFootprint(p, p.instances.sofa)!;
    const guides = measureWallDistances(geom, p.instances.sofa, fp);
    expect(guides).toHaveLength(4);
    for (const g of guides) expect(g.dist).toBeGreaterThan(100);
  });

  it('collects tall opening issues formatted in project units via checkAllProjectIssues', () => {
    const { p } = boxRoom();
    p.settings.unit = 'cm';
    const wid = Object.keys(p.plan.walls)[0]!;
    p.plan.walls[wid]!.features.push({
      id: 'win1',
      type: 'window',
      offset: 500,
      width: 1000,
      height: 1500,
      sill: 1400,
    });
    const geom = computePlanGeometry(p.plan);
    const all = checkAllProjectIssues(p, geom);
    expect(all).toHaveLength(1);
    expect(all[0]!.issues[0]!.message).toContain('290 cm');
  });
});
