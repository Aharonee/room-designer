/** Snapping and "does it fit?" checks for placed closets and furniture. */
import type { Issue } from '../closet/types';
import { getFurnitureType } from '../furniture/catalog';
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
import { ceilingOver } from '../plan/ceilings';
import { BARN_GAP, isHinged, slidingDoorProblem } from '../plan/doors';
import type { PlanGeometry } from '../plan/geometry';
import { formatLength } from '../units';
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

const SEATING_ITEMS = new Set(['chair', 'office-chair']);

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
        if (Math.abs(a - w / 2) <= tol) a = w / 2;
        else if (Math.abs(a - (faceLen - w / 2)) <= tol) a = faceLen - w / 2;
        else a = Math.max(w / 2, Math.min(faceLen - w / 2, a));
      }
      const c = add(add(p, scale(u, a)), scale(n, d / 2));
      if (!best || err < best.err) best = { x: c.x, y: c.y, rotation: rotationFacing(n), wallId: g.id, err };
    }
  }
  return best && { x: best.x, y: best.y, rotation: best.rotation, wallId: best.wallId };
}

export interface SnappedWall {
  wallId: string;
  side: 'left' | 'right';
  p: Vec2;
  q: Vec2;
  n: Vec2;
  u: Vec2;
  faceLen: number;
}

/** Find the wall face an instance's back currently sits against, if any. */
export function findSnappedWall(
  geom: PlanGeometry,
  inst: Instance,
  fp: Footprint,
  tol = 25,
): SnappedWall | null {
  let best: { sw: SnappedWall; err: number } | null = null;
  const pos = v(inst.x, inst.y);
  for (const g of Object.values(geom.walls)) {
    for (const side of ['left', 'right'] as const) {
      const [p, q] = g[side];
      const n = side === 'left' ? g.normal : scale(g.normal, -1);
      const expected = rotationFacing(n);
      const angDiff = Math.abs(Math.atan2(Math.sin(inst.rotation - expected), Math.cos(inst.rotation - expected)));
      if (angDiff > 0.05) continue;
      const faceLen = dist(p, q);
      const u = scale(sub(q, p), 1 / Math.max(faceLen, 1e-9));
      const rel = sub(pos, p);
      const off = dot(rel, n);
      const along = dot(rel, u);
      const err = Math.abs(off - fp.d / 2);
      if (err <= tol && along >= -tol && along <= faceLen + tol && (!best || err < best.err)) {
        best = { sw: { wallId: g.id, side, p, q, n, u, faceLen }, err };
      }
    }
  }
  return best?.sw ?? null;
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

/** Door openings kept clear on both sides of the wall (for "fit to gap"). */
function doorPassages(project: Project, geom: PlanGeometry): Vec2[][] {
  const out: Vec2[][] = [];
  for (const [id, w] of Object.entries(project.plan.walls)) {
    const g = geom.walls[id];
    if (!g) continue;
    for (const f of w.features) {
      if (f.type !== 'door') continue;
      // Hinged doors need room for the leaf; any door needs a walkway through it.
      const reach = g.thickness / 2 + (isHinged(f) ? f.width : Math.min(f.width, 600));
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

/** Strip along the wall face where an open barn door's leaf hangs (it must stay clear). */
function barnDoorTracks(project: Project, geom: PlanGeometry): { poly: Vec2[]; height: number }[] {
  const out: { poly: Vec2[]; height: number }[] = [];
  for (const [id, w] of Object.entries(project.plan.walls)) {
    const g = geom.walls[id];
    if (!g) continue;
    for (const f of w.features) {
      if (f.type !== 'door' || f.operation !== 'barn') continue;
      const n = f.swing === 'left' ? g.normal : scale(g.normal, -1);
      const s0 = f.hinge === 'start' ? f.offset - f.width : f.offset + f.width;
      const a = add(add(g.a, scale(g.dir, s0)), scale(n, g.thickness / 2));
      const b = add(a, scale(g.dir, f.width));
      out.push({ poly: [a, b, add(b, scale(n, BARN_GAP)), add(a, scale(n, BARN_GAP))], height: f.height });
    }
  }
  return out;
}

function doorSwingRects(
  project: Project,
  geom: PlanGeometry,
): { poly: Vec2[]; wallId: string; height: number }[] {
  const out: { poly: Vec2[]; wallId: string; height: number }[] = [];
  for (const [id, w] of Object.entries(project.plan.walls)) {
    const g = geom.walls[id];
    if (!g) continue;
    for (const f of w.features) {
      if (f.type !== 'door' || !isHinged(f)) continue;
      const n = f.swing === 'left' ? g.normal : scale(g.normal, -1);
      const s0 = add(add(g.a, scale(g.dir, f.offset)), scale(n, g.thickness / 2));
      const s1 = add(s0, scale(g.dir, f.width));
      out.push({
        poly: [s0, s1, add(s1, scale(n, f.width)), add(s0, scale(n, f.width))],
        wallId: id,
        height: f.height,
      });
    }
  }
  return out;
}

export function checkFit(project: Project, geom: PlanGeometry, inst: Instance): Issue[] {
  const fp = instanceFootprint(project, inst);
  if (!fp) return [{ level: 'error', message: 'Missing design' }];
  const issues: Issue[] = [];
  const unit = project.settings.unit;
  const shrunk = rectCorners(v(inst.x, inst.y), fp.w - 2, fp.d - 2, inst.rotation);
  const corners = instanceCorners(inst, fp);
  const isRug = inst.kind === 'furniture' && fp.h - fp.bottom < 30;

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
      if (!ofp || (other.kind === 'furniture' && ofp.h - ofp.bottom < 30)) continue;
      if (ofp.bottom >= fp.h || fp.bottom >= ofp.h) continue; // one is above the other
      if (convexOverlap(shrunk, instanceCorners(other, ofp))) {
        issues.push({ level: 'error', message: `Overlaps ${ofp.label}` });
      }
    }
    for (const door of doorSwingRects(project, geom)) {
      if (fp.bottom < door.height && convexOverlap(shrunk, door.poly)) {
        issues.push({ level: 'warning', message: 'Blocks a door swing' });
        break;
      }
    }
    for (const strip of barnDoorTracks(project, geom)) {
      if (fp.bottom < strip.height && convexOverlap(shrunk, strip.poly)) {
        issues.push({ level: 'warning', message: 'Blocks a sliding door (it slides along this wall)' });
        break;
      }
    }
  }

  const limit = ceilingOver(project, geom, shrunk, v(inst.x, inst.y));
  if (fp.h > limit.height)
    issues.push({
      level: 'error',
      message:
        limit.source.kind === 'zone'
          ? `Taller than the lowered ceiling “${limit.source.name}” (${formatLength(limit.height, unit)}) by ${formatLength(fp.h - limit.height, unit)}`
          : `Taller than the ceiling (${formatLength(limit.height, unit)}) by ${formatLength(fp.h - limit.height, unit)}`,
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
  const seating = inst.kind === 'furniture' && !!getFurnitureType(inst.type)?.seatingClearance;
  if (clr) {
    const blocked =
      Object.values(geom.walls).some((g) => convexOverlap(clr, g.poly)) ||
      Object.values(project.instances).some((o) => {
        if (o.id === inst.id) return false;
        if (seating && o.kind === 'furniture' && SEATING_ITEMS.has(o.type)) return false;
        const ofp = instanceFootprint(project, o);
        return (
          !!ofp &&
          ofp.h - ofp.bottom >= 30 &&
          ofp.bottom < fp.h &&
          fp.bottom < ofp.h &&
          convexOverlap(clr, instanceCorners(o, ofp))
        );
      });
    if (blocked)
      issues.push({
        level: 'warning',
        message: seating
          ? 'Not enough space in front for seating'
          : 'Not enough space in front to open doors/drawers',
      });
  }
  return issues;
}

function nearPolygon(p: Vec2, poly: Vec2[], tol: number): boolean {
  for (let i = 0; i < poly.length; i++) {
    if (projectOnSegment(p, poly[i]!, poly[(i + 1) % poly.length]!).dist <= tol) return true;
  }
  return false;
}

export interface WallDistanceGuide {
  from: Vec2;
  to: Vec2;
  dist: number;
}

/** Measure straight distances from the four edges of an instance to the nearest walls. */
export function measureWallDistances(
  geom: PlanGeometry,
  inst: Instance,
  fp: Footprint,
): WallDistanceGuide[] {
  const { ux, uy } = instanceAxes(inst.rotation);
  const c = v(inst.x, inst.y);
  const wallPolys = Object.values(geom.walls).map((g) => g.poly);
  if (!wallPolys.length) return [];
  const rays: { origin: Vec2; dir: Vec2 }[] = [
    { origin: add(c, scale(ux, fp.w / 2)), dir: ux },
    { origin: add(c, scale(ux, -fp.w / 2)), dir: scale(ux, -1) },
    { origin: add(c, scale(uy, fp.d / 2)), dir: uy },
    { origin: add(c, scale(uy, -fp.d / 2)), dir: scale(uy, -1) },
  ];
  const out: WallDistanceGuide[] = [];
  for (const r of rays) {
    let best = Infinity;
    for (const poly of wallPolys) {
      for (let i = 0; i < poly.length; i++) {
        const t = raySegment(r.origin, r.dir, poly[i]!, poly[(i + 1) % poly.length]!);
        if (t !== null && t < best) best = t;
      }
    }
    if (Number.isFinite(best) && best >= 15 && best <= 6000) {
      out.push({ from: r.origin, to: add(r.origin, scale(r.dir, best)), dist: best });
    }
  }
  return out;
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
    if (ofp && ofp.h - ofp.bottom >= 30 && ofp.bottom < fp.h && fp.bottom < ofp.h)
      obstacles.push(instanceCorners(o, ofp));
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

export interface ProjectIssue {
  target: { kind: 'instance'; id: string } | { kind: 'feature'; wallId: string; id: string };
  label: string;
  issues: Issue[];
}

/** Collect all placement, ceiling, sliding door and opening height issues across the project. */
export function checkAllProjectIssues(project: Project, geom: PlanGeometry): ProjectIssue[] {
  const result: ProjectIssue[] = [];
  const unit = project.settings.unit;
  for (const inst of Object.values(project.instances)) {
    const issues = checkFit(project, geom, inst);
    if (issues.length) {
      const fp = instanceFootprint(project, inst);
      result.push({ target: { kind: 'instance', id: inst.id }, label: fp?.label ?? 'Object', issues });
    }
  }
  for (const [wallId, w] of Object.entries(project.plan.walls)) {
    const g = geom.walls[wallId];
    if (!g) continue;
    for (const f of w.features) {
      const issues: Issue[] = [];
      if (f.type === 'door') {
        const p = slidingDoorProblem(w, g.length, f, unit);
        if (p) issues.push({ level: 'warning', message: p });
        if (f.height > w.height)
          issues.push({
            level: 'error',
            message: `Door (${formatLength(f.height, unit)}) is taller than the wall (${formatLength(w.height, unit)})`,
          });
      } else if (f.sill + f.height > w.height) {
        issues.push({
          level: 'error',
          message: `${f.type === 'window' ? 'Window' : 'Recess'} top (${formatLength(f.sill + f.height, unit)}) exceeds wall height (${formatLength(w.height, unit)})`,
        });
      }
      if (issues.length) {
        const label = f.type === 'door' ? 'Door' : f.type === 'window' ? 'Window' : 'Recess';
        result.push({ target: { kind: 'feature', wallId, id: f.id }, label, issues });
      }
    }
  }
  return result;
}
