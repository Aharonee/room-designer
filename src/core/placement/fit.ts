/** Snapping and "does it fit?" checks for placed closets and furniture. */
import type { Issue } from '../closet/types';
import {
  add,
  convexOverlap,
  dist,
  dot,
  pointInPolygon,
  projectOnSegment,
  raySegment,
  rectCorners,
  scale,
  sub,
  v,
  type Vec2,
} from '../math/vec';
import type { Instance, Project } from '../model/schema';
import type { PlanGeometry } from '../plan/geometry';
import {
  clearanceCorners,
  instanceAxes,
  instanceCorners,
  instanceFootprint,
  type Footprint,
} from './footprint';

export interface WallSnap {
  x: number;
  y: number;
  rotation: number;
  wallId: string;
}

/** Rotation that makes an instance's front face along `n`. */
export const rotationFacing = (n: Vec2): number => Math.atan2(-n.x, n.y);

/**
 * Snap an instance so its back sits against the nearest wall face within `tol`.
 * Also snaps into corners when the instance is near the end of the face.
 */
export function snapToWall(
  geom: PlanGeometry,
  pos: Vec2,
  w: number,
  d: number,
  tol: number,
): WallSnap | null {
  let best: (WallSnap & { err: number }) | null = null;
  for (const g of Object.values(geom.walls)) {
    for (const side of ['left', 'right'] as const) {
      const [p, q] = g[side];
      const n = side === 'left' ? g.normal : scale(g.normal, -1);
      const faceLen = dist(p, q);
      const u = scale(sub(q, p), 1 / Math.max(faceLen, 1e-9));
      const rel = sub(pos, p);
      const off = dot(rel, n);
      const along = dot(rel, u);
      const err = Math.abs(off - d / 2);
      if (err > tol || off < 0) continue;
      if (along < -tol || along > faceLen + tol) continue;
      let a = along;
      if (faceLen >= w) {
        if (a < w / 2 + tol) a = Math.max(a, w / 2);
        if (a > faceLen - w / 2 - tol) a = Math.min(a, faceLen - w / 2);
        if (a < w / 2 && a >= w / 2 - tol) a = w / 2;
      }
      const c = add(add(p, scale(u, a)), scale(n, d / 2));
      if (!best || err < best.err) best = { x: c.x, y: c.y, rotation: rotationFacing(n), wallId: g.id, err };
    }
  }
  return best && { x: best.x, y: best.y, rotation: best.rotation, wallId: best.wallId };
}

/** Snap flush against the side of another instance with the same orientation. */
export function snapToNeighbours(project: Project, self: Instance, fp: Footprint, tol: number): Vec2 | null {
  const { ux, uy } = instanceAxes(self.rotation);
  let best: { p: Vec2; err: number } | null = null;
  for (const other of Object.values(project.instances)) {
    if (other.id === self.id || Math.abs(Math.sin(other.rotation - self.rotation)) > 1e-3) continue;
    const ofp = instanceFootprint(project, other);
    if (!ofp) continue;
    const rel = sub(v(other.x, other.y), v(self.x, self.y));
    const across = dot(rel, uy);
    if (Math.abs(across) > (fp.d + ofp.d) / 2) continue;
    const along = dot(rel, ux);
    const target = (Math.sign(along || 1) * (fp.w + ofp.w)) / 2;
    const err = Math.abs(along - target);
    if (err < tol && (!best || err < best.err)) {
      const shift = along - target;
      best = { p: add(v(self.x, self.y), scale(ux, shift)), err };
    }
  }
  return best?.p ?? null;
}

/** Height limit: lowest wall of the room the instance sits in, else the tallest wall. */
function ceilingAt(project: Project, geom: PlanGeometry, c: Vec2): number {
  const room = geom.rooms.find((r) => pointInPolygon(c, r.polygon));
  const heights = (room ? room.wallIds : Object.keys(project.plan.walls)).map(
    (id) => project.plan.walls[id]?.height ?? Infinity,
  );
  if (!heights.length) return project.settings.wallHeight;
  return room ? Math.min(...heights) : Math.max(...heights);
}

/** Door openings kept clear on both sides of the wall (for "fit to gap"). */
function doorPassages(project: Project, geom: PlanGeometry): Vec2[][] {
  const out: Vec2[][] = [];
  for (const [id, w] of Object.entries(project.plan.walls)) {
    const g = geom.walls[id];
    if (!g) continue;
    for (const f of w.features) {
      if (f.type !== 'door') continue;
      const reach = g.thickness / 2 + f.width;
      const s0 = add(g.a, scale(g.dir, f.offset));
      const s1 = add(s0, scale(g.dir, f.width));
      out.push([
        add(s0, scale(g.normal, -reach)),
        add(s1, scale(g.normal, -reach)),
        add(s1, scale(g.normal, reach)),
        add(s0, scale(g.normal, reach)),
      ]);
    }
  }
  return out;
}

function doorSwingRects(project: Project, geom: PlanGeometry): { poly: Vec2[]; wallId: string }[] {
  const out: { poly: Vec2[]; wallId: string }[] = [];
  for (const [id, w] of Object.entries(project.plan.walls)) {
    const g = geom.walls[id];
    if (!g) continue;
    for (const f of w.features) {
      if (f.type !== 'door') continue;
      const n = f.swing === 'left' ? g.normal : scale(g.normal, -1);
      const s0 = add(add(g.a, scale(g.dir, f.offset)), scale(n, g.thickness / 2));
      const s1 = add(s0, scale(g.dir, f.width));
      out.push({ poly: [s0, s1, add(s1, scale(n, f.width)), add(s0, scale(n, f.width))], wallId: id });
    }
  }
  return out;
}

export function checkFit(project: Project, geom: PlanGeometry, inst: Instance): Issue[] {
  const fp = instanceFootprint(project, inst);
  if (!fp) return [{ level: 'error', message: 'Missing design' }];
  const issues: Issue[] = [];
  const shrunk = rectCorners(v(inst.x, inst.y), fp.w - 2, fp.d - 2, inst.rotation);
  const corners = instanceCorners(inst, fp);
  const isRug = inst.kind === 'furniture' && fp.h < 30;

  if (!isRug) {
    for (const g of Object.values(geom.walls)) {
      if (convexOverlap(shrunk, g.poly)) {
        issues.push({ level: 'error', message: 'Overlaps a wall' });
        break;
      }
    }
    for (const other of Object.values(project.instances)) {
      if (other.id === inst.id) continue;
      const ofp = instanceFootprint(project, other);
      if (!ofp || (other.kind === 'furniture' && ofp.h < 30)) continue;
      if (convexOverlap(shrunk, instanceCorners(other, ofp))) {
        issues.push({ level: 'error', message: `Overlaps ${ofp.label}` });
      }
    }
    for (const door of doorSwingRects(project, geom)) {
      if (convexOverlap(shrunk, door.poly)) {
        issues.push({ level: 'warning', message: 'Blocks a door swing' });
        break;
      }
    }
  }

  const ceiling = ceilingAt(project, geom, v(inst.x, inst.y));
  if (fp.h > ceiling)
    issues.push({
      level: 'error',
      message: `Taller than the ceiling (${ceiling} mm) by ${Math.round(fp.h - ceiling)} mm`,
    });

  if (
    geom.rooms.length &&
    !geom.rooms.some((r) =>
      corners.every((c) => pointInPolygon(c, r.polygon) || nearPolygon(c, r.polygon, 3)),
    )
  ) {
    issues.push({ level: 'warning', message: 'Not fully inside a room' });
  }

  const clr = clearanceCorners(inst, fp);
  if (clr) {
    const blocked =
      Object.values(geom.walls).some((g) => convexOverlap(clr, g.poly)) ||
      Object.values(project.instances).some((o) => {
        if (o.id === inst.id) return false;
        const ofp = instanceFootprint(project, o);
        return !!ofp && ofp.h >= 30 && convexOverlap(clr, instanceCorners(o, ofp));
      });
    if (blocked)
      issues.push({ level: 'warning', message: 'Not enough space in front to open doors/drawers' });
  }
  return issues;
}

function nearPolygon(p: Vec2, poly: Vec2[], tol: number): boolean {
  for (let i = 0; i < poly.length; i++) {
    if (projectOnSegment(p, poly[i]!, poly[(i + 1) % poly.length]!).dist <= tol) return true;
  }
  return false;
}

/**
 * Measure the free gap to the left and right of the instance (along its width axis, just in
 * front of its back). Used for "Fit to niche".
 */
export function measureGap(
  project: Project,
  geom: PlanGeometry,
  inst: Instance,
): { left: number; right: number; shift: Vec2 } | null {
  const fp = instanceFootprint(project, inst);
  if (!fp) return null;
  const { ux, uy } = instanceAxes(inst.rotation);
  const origin = add(v(inst.x, inst.y), scale(uy, -fp.d / 2 + Math.min(20, fp.d / 4)));
  const obstacles: Vec2[][] = [
    ...Object.values(geom.walls).map((g) => g.poly),
    ...doorPassages(project, geom),
  ];
  for (const o of Object.values(project.instances)) {
    if (o.id === inst.id) continue;
    const ofp = instanceFootprint(project, o);
    if (ofp && ofp.h >= 30) obstacles.push(instanceCorners(o, ofp));
  }
  const cast = (dir: Vec2) => {
    let best = Infinity;
    for (const poly of obstacles) {
      for (let i = 0; i < poly.length; i++) {
        const t = raySegment(origin, dir, poly[i]!, poly[(i + 1) % poly.length]!);
        if (t !== null && t < best) best = t;
      }
    }
    return best;
  };
  const right = cast(ux);
  const left = cast(scale(ux, -1));
  if (!Number.isFinite(left) || !Number.isFinite(right) || left + right > 10_000) return null;
  return { left, right, shift: scale(ux, (right - left) / 2) };
}
