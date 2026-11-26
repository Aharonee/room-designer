import { add, angle, dist, len, rotate, sub, v, type Vec2 } from '../math/vec';
import type { Plan } from '../model/schema';
import { findNodeNear, findWallNear } from './ops';

export interface SnapResult {
  point: Vec2;
  nodeId?: string;
  wallId?: string;
  /** Guide lines to draw (alignment with other corners). */
  guides: [Vec2, Vec2][];
}

export interface SnapOptions {
  grid: number;
  /** Snap tolerance in mm (derived from screen pixels by the caller). */
  tol: number;
  /** Previous point when drawing a wall: enables angle + length snapping. */
  from?: Vec2;
  angleStep?: number;
  /** Shift key: force 0/90°. */
  ortho?: boolean;
  excludeNode?: string;
  /** Allow snapping onto walls (for T-junctions). */
  walls?: boolean;
  disabled?: boolean;
}

const roundTo = (x: number, step: number) => Math.round(x / step) * step;

export function snapPoint(plan: Plan, raw: Vec2, o: SnapOptions): SnapResult {
  if (o.disabled) return { point: raw, guides: [] };
  const node = findNodeNear(plan, raw, o.tol, o.excludeNode);
  if (node) return { point: { ...plan.nodes[node]! }, nodeId: node, guides: [] };

  let p: Vec2;
  if (o.from) {
    const d = sub(raw, o.from);
    const step = o.ortho ? Math.PI / 2 : (o.angleStep ?? Math.PI / 12);
    const a = roundTo(angle(d), step);
    const l = roundTo(len(d), Math.min(o.grid, 10));
    p = add(o.from, rotate(v(l, 0), a));
  } else {
    p = v(roundTo(raw.x, o.grid), roundTo(raw.y, o.grid));
  }

  // Align with other corners on x or y.
  const guides: [Vec2, Vec2][] = [];
  let bestX: Vec2 | null = null;
  let bestY: Vec2 | null = null;
  for (const [id, n] of Object.entries(plan.nodes)) {
    if (id === o.excludeNode) continue;
    if (Math.abs(n.x - p.x) < o.tol && (!bestX || Math.abs(n.x - p.x) < Math.abs(bestX.x - p.x))) bestX = n;
    if (Math.abs(n.y - p.y) < o.tol && (!bestY || Math.abs(n.y - p.y) < Math.abs(bestY.y - p.y))) bestY = n;
  }
  // While drawing, only align along the free axis so the snapped angle is preserved.
  const horizontal = o.from ? Math.abs(p.y - o.from.y) < 0.5 : true;
  const vertical = o.from ? Math.abs(p.x - o.from.x) < 0.5 : true;
  if (bestX && horizontal) {
    p = v(bestX.x, p.y);
    guides.push([{ ...bestX }, p]);
  }
  if (bestY && vertical) {
    p = v(p.x, bestY.y);
    guides.push([{ ...bestY }, p]);
  }

  if (o.walls) {
    const w = findWallNear(plan, p, o.tol, o.excludeNode);
    if (w && dist(w.point, p) < o.tol) return { point: w.point, wallId: w.wallId, guides: [] };
  }
  return { point: p, guides };
}
