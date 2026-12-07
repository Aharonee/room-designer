/**
 * Mutating operations on a Plan. Designed to run inside an immer `produce` recipe,
 * so they freely mutate the draft they receive.
 */
import { newId } from '../id';
import {
  add,
  dist,
  dot,
  norm,
  pointInPolygon,
  projectOnSegment,
  scale,
  sub,
  type Vec2,
} from '../math/vec';
import type { Instance, Plan, Wall, WallFeature } from '../model/schema';
import { computePlanGeometry, type PlanGeometry } from './geometry';

export interface WallDefaults {
  thickness: number;
  height: number;
}

export function addNode(plan: Plan, p: Vec2): string {
  const id = newId('n');
  plan.nodes[id] = { x: Math.round(p.x), y: Math.round(p.y) };
  return id;
}

export function addWall(
  plan: Plan,
  a: string,
  b: string,
  d: WallDefaults,
  features: WallFeature[] = [],
  color?: string,
): string | null {
  if (a === b) return null;
  // Avoid duplicate walls between the same nodes.
  for (const w of Object.values(plan.walls))
    if ((w.a === a && w.b === b) || (w.a === b && w.b === a)) return null;
  const id = newId('w');
  plan.walls[id] = { a, b, thickness: d.thickness, height: d.height, ...(color ? { color } : {}), features };
  return id;
}

export function findNodeNear(plan: Plan, p: Vec2, tol: number, exclude?: string): string | null {
  let best: string | null = null;
  let bestD = tol;
  for (const [id, n] of Object.entries(plan.nodes)) {
    if (id === exclude) continue;
    const d = dist(n, p);
    if (d <= bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

export function findWallNear(
  plan: Plan,
  p: Vec2,
  tol: number,
  excludeNode?: string,
): { wallId: string; point: Vec2; t: number } | null {
  let best: { wallId: string; point: Vec2; t: number } | null = null;
  let bestD = tol;
  for (const [id, w] of Object.entries(plan.walls)) {
    if (excludeNode && (w.a === excludeNode || w.b === excludeNode)) continue;
    const a = plan.nodes[w.a]!;
    const b = plan.nodes[w.b]!;
    const pr = projectOnSegment(p, a, b);
    if (pr.dist <= bestD && pr.t > 0.001 && pr.t < 0.999) {
      bestD = pr.dist;
      best = { wallId: id, point: pr.point, t: pr.t };
    }
  }
  return best;
}

export const wallEnds = (plan: Plan, w: Wall): [Vec2, Vec2] => [plan.nodes[w.a]!, plan.nodes[w.b]!];
export const wallLength = (plan: Plan, w: Wall): number => dist(plan.nodes[w.a]!, plan.nodes[w.b]!);

/** Preserve room names, floor finishes, wall colors and ceiling overrides across wall splits/merges. */
export function preserveRoomMeta(plan: Plan, prevGeom: PlanGeometry): void {
  const prevKeys = Object.keys(prevGeom.roomByKey);
  if (!prevKeys.length) return;
  const nextGeom = computePlanGeometry(plan);
  for (const r of nextGeom.rooms) {
    if (plan.roomMeta[r.key]) continue;
    const match =
      prevGeom.rooms.find((p) => plan.roomMeta[p.key] && pointInPolygon(r.centroid, p.polygon)) ??
      prevGeom.rooms.find((p) => plan.roomMeta[p.key] && pointInPolygon(p.centroid, r.polygon)) ??
      prevGeom.rooms.find(
        (p) => plan.roomMeta[p.key] && p.wallIds.some((wid) => r.wallIds.includes(wid)),
      );
    if (match && plan.roomMeta[match.key]) {
      plan.roomMeta[r.key] = { ...plan.roomMeta[match.key]! };
    }
  }
  for (const oldKey of prevKeys) {
    if (!nextGeom.roomByKey[oldKey]) delete plan.roomMeta[oldKey];
  }
}

export function featureOverlaps(
  wall: Wall,
  offset: number,
  width: number,
  excludeId?: string,
): boolean {
  return wall.features.some(
    (x) => x.id !== excludeId && offset < x.offset + x.width && x.offset < offset + width,
  );
}

/** Usable interior span [sMin, sMax] along wall centre line avoiding perpendicular corner walls. */
export function wallInnerSpan(geom: PlanGeometry, wallId: string): [number, number] {
  const g = geom.walls[wallId];
  if (!g) return [0, 0];
  const proj = (p: Vec2) => dot(sub(p, g.a), g.dir);
  let lo = 0;
  let hi = g.length;
  if (g.leftRoom) {
    lo = Math.max(lo, proj(g.left[0]));
    hi = Math.min(hi, proj(g.left[1]));
  }
  if (g.rightRoom) {
    lo = Math.max(lo, proj(g.right[0]));
    hi = Math.min(hi, proj(g.right[1]));
  }
  if (hi - lo < 200) return [0, g.length];
  return [Math.max(0, lo), Math.min(g.length, hi)];
}

/** Splits a wall at point p (projected onto it). Returns the new node id. Features are redistributed. */
export function splitWall(plan: Plan, wallId: string, p: Vec2): string {
  const prevGeom = computePlanGeometry(plan);
  const w = plan.walls[wallId]!;
  const [a, b] = wallEnds(plan, w);
  const pr = projectOnSegment(p, a, b);
  const at = pr.t * dist(a, b);
  const nodeId = addNode(plan, pr.point);
  const first: WallFeature[] = [];
  const second: WallFeature[] = [];
  for (const f of w.features) {
    if (f.offset + f.width <= at) first.push(f);
    else if (f.offset >= at) second.push({ ...f, offset: f.offset - at });
    // Features straddling the split point are dropped.
  }
  delete plan.walls[wallId];
  const d = { thickness: w.thickness, height: w.height };
  addWall(plan, w.a, nodeId, d, first, w.color);
  addWall(plan, nodeId, w.b, d, second, w.color);
  preserveRoomMeta(plan, prevGeom);
  return nodeId;
}

export function clampAttachedFeatures(plan: Plan, nodeIds: Iterable<string>): void {
  const touched = new Set(nodeIds);
  for (const [id, w] of Object.entries(plan.walls)) {
    if (touched.has(w.a) || touched.has(w.b)) clampFeatures(plan, id);
  }
}

export function moveNode(plan: Plan, nodeId: string, p: Vec2): void {
  const n = plan.nodes[nodeId];
  if (!n) return;
  n.x = Math.round(p.x);
  n.y = Math.round(p.y);
  clampAttachedFeatures(plan, [nodeId]);
}

export function translateNodes(plan: Plan, nodeIds: Iterable<string>, delta: Vec2): void {
  const ids = new Set(nodeIds);
  for (const id of ids) {
    const n = plan.nodes[id];
    if (n) {
      n.x = Math.round(n.x + delta.x);
      n.y = Math.round(n.y + delta.y);
    }
  }
  clampAttachedFeatures(plan, ids);
}

function singleConnectedNeighbor(
  plan: Plan,
  wallId: string,
  movingId: string,
  fixedId: string,
  dir: Vec2,
): string | null {
  const others = Object.entries(plan.walls).filter(
    ([id, o]) => id !== wallId && (o.a === movingId || o.b === movingId),
  );
  if (others.length !== 1) return null;
  const o = others[0]![1];
  const far = o.a === movingId ? o.b : o.a;
  const od = norm(sub(plan.nodes[far]!, plan.nodes[movingId]!));
  const collinear = Math.abs(od.x * dir.y - od.y * dir.x) < 1e-3;
  return !collinear && far !== fixedId ? far : null;
}

/**
 * Changes the centre-line length of a wall by moving one or both ends along the wall direction.
 * If exactly one other wall joins at a moving end, that wall is slid along in parallel
 * (so rectangular rooms stay rectangular instead of the neighbour tilting).
 */
export function setWallLength(
  plan: Plan,
  wallId: string,
  length: number,
  anchor: 'a' | 'b' | 'both' = 'a',
): void {
  const w = plan.walls[wallId];
  if (!w || length < 1) return;
  const [a, b] = wallEnds(plan, w);
  const dir = norm(sub(b, a));
  const current = dist(a, b);
  if (anchor === 'both') {
    const half = (length - current) / 2;
    const toMoveA = [w.a];
    const farA = singleConnectedNeighbor(plan, wallId, w.a, w.b, dir);
    if (farA) toMoveA.push(farA);
    const toMoveB = [w.b];
    const farB = singleConnectedNeighbor(plan, wallId, w.b, w.a, dir);
    if (farB && farB !== farA) toMoveB.push(farB);
    translateNodes(plan, toMoveA, scale(dir, -half));
    translateNodes(plan, toMoveB, scale(dir, half));
    clampFeatures(plan, wallId);
    return;
  }
  const fixedId = anchor === 'a' ? w.a : w.b;
  const movingId = anchor === 'a' ? w.b : w.a;
  const delta = scale(dir, anchor === 'a' ? length - current : current - length);
  const toMove = [movingId];
  const far = singleConnectedNeighbor(plan, wallId, movingId, fixedId, dir);
  if (far) toMove.push(far);
  translateNodes(plan, toMove, delta);
  clampFeatures(plan, wallId);
}

/** Sets the length of one face (inside length) exactly, iterating over the mitre geometry. */
export function setFaceLength(
  plan: Plan,
  wallId: string,
  side: 'left' | 'right' | 'center',
  target: number,
  anchor: 'a' | 'b' | 'both' = 'a',
): void {
  for (let i = 0; i < 4; i++) {
    const g = computePlanGeometry(plan).walls[wallId];
    if (!g) return;
    const current = side === 'center' ? g.length : dist(g[side][0], g[side][1]);
    const diff = target - current;
    if (Math.abs(diff) < 0.5) return;
    setWallLength(plan, wallId, g.length + diff, anchor);
  }
}

/** Keep openings inside the wall after it got shorter. */
export function clampFeatures(plan: Plan, wallId: string): void {
  const w = plan.walls[wallId];
  if (!w) return;
  const L = wallLength(plan, w);
  w.features = w.features.filter((f) => f.width <= L);
  for (const f of w.features) f.offset = Math.max(0, Math.min(f.offset, L - f.width));
}

/** Clamp feature heights/sills when a wall becomes shorter or thinner. */
export function clampFeatureHeights(w: Wall): void {
  for (const f of w.features) {
    if (f.height > w.height) f.height = Math.max(100, w.height);
    if (f.type === 'window' || f.type === 'recess') {
      if (f.sill + f.height > w.height) f.sill = Math.max(0, w.height - f.height);
      if (f.type === 'recess' && f.depth >= w.thickness) f.depth = Math.max(10, w.thickness - 10);
    }
  }
}

function removeOrphanNodes(plan: Plan): void {
  const used = new Set<string>();
  for (const w of Object.values(plan.walls)) {
    used.add(w.a);
    used.add(w.b);
  }
  for (const id of Object.keys(plan.nodes)) if (!used.has(id)) delete plan.nodes[id];
}

export function deleteWall(plan: Plan, wallId: string): void {
  const prevGeom = computePlanGeometry(plan);
  delete plan.walls[wallId];
  removeOrphanNodes(plan);
  preserveRoomMeta(plan, prevGeom);
}

/** Deletes a node. A node joining exactly two walls is dissolved and the walls merged (migrating features). */
export function deleteNode(plan: Plan, nodeId: string): void {
  const prevGeom = computePlanGeometry(plan);
  const attached = Object.entries(plan.walls).filter(([, w]) => w.a === nodeId || w.b === nodeId);
  if (attached.length === 2) {
    const [[id1, w1], [id2, w2]] = attached as [[string, Wall], [string, Wall]];
    const start = w1.a === nodeId ? w1.b : w1.a;
    const end = w2.a === nodeId ? w2.b : w2.a;
    const startPt = plan.nodes[start];
    const endPt = plan.nodes[end];
    const migrated: WallFeature[] = [];
    if (start !== end && startPt && endPt && dist(startPt, endPt) >= 1) {
      const mDir = norm(sub(endPt, startPt));
      const mLen = dist(startPt, endPt);
      const collect = (w: Wall) => {
        const wa = plan.nodes[w.a];
        const wb = plan.nodes[w.b];
        if (!wa || !wb) return;
        const wDir = norm(sub(wb, wa));
        const sameDir = dot(wDir, mDir) >= 0;
        for (const f of w.features) {
          const midPt = add(wa, scale(wDir, f.offset + f.width / 2));
          const offset = Math.round(dot(sub(midPt, startPt), mDir) - f.width / 2);
          if (offset < 0 || offset + f.width > mLen) continue;
          if (migrated.some((m) => offset < m.offset + m.width && m.offset < offset + f.width)) continue;
          if (sameDir) {
            migrated.push({ ...f, offset });
          } else if (f.type === 'door') {
            migrated.push({
              ...f,
              offset,
              hinge: f.hinge === 'start' ? 'end' : 'start',
              swing: f.swing === 'left' ? 'right' : 'left',
            });
          } else if (f.type === 'recess') {
            migrated.push({
              ...f,
              offset,
              side: f.side === 'left' ? 'right' : 'left',
            });
          } else {
            migrated.push({ ...f, offset });
          }
        }
      };
      collect(w1);
      collect(w2);
    }
    delete plan.walls[id1];
    delete plan.walls[id2];
    delete plan.nodes[nodeId];
    if (start !== end) {
      addWall(
        plan,
        start,
        end,
        { thickness: w1.thickness, height: w1.height },
        migrated,
        w1.color ?? w2.color,
      );
    }
  } else {
    for (const [id] of attached) delete plan.walls[id];
    delete plan.nodes[nodeId];
  }
  removeOrphanNodes(plan);
  preserveRoomMeta(plan, prevGeom);
}

/** Replace node `from` with node `into` (used when a dragged corner is dropped on another corner). */
export function mergeNodes(plan: Plan, from: string, into: string): void {
  if (from === into) return;
  const prevGeom = computePlanGeometry(plan);
  for (const [id, w] of Object.entries(plan.walls)) {
    if (w.a === from) w.a = into;
    if (w.b === from) w.b = into;
    if (w.a === w.b) delete plan.walls[id];
  }
  // Remove duplicates created by the merge.
  const seen = new Set<string>();
  for (const [id, w] of Object.entries(plan.walls)) {
    const k = [w.a, w.b].sort().join('|');
    if (seen.has(k)) delete plan.walls[id];
    else seen.add(k);
  }
  delete plan.nodes[from];
  clampAttachedFeatures(plan, [into]);
  preserveRoomMeta(plan, prevGeom);
}

/**
 * Turns a section of a wall into a full-height niche (alcove) by inserting four corners
 * and pushing the middle part back by `depth`. `side` is +1 to push toward the wall's left
 * normal, -1 toward its right. `center` is measured along the centre line from node a.
 */
export function insertNiche(
  plan: Plan,
  wallId: string,
  center: number,
  width: number,
  depth: number,
  side: 1 | -1,
): string[] | null {
  const w = plan.walls[wallId];
  if (!w) return null;
  const [a, b] = wallEnds(plan, w);
  const L = dist(a, b);
  const s0 = center - width / 2;
  const s1 = center + width / 2;
  if (s0 < 1 || s1 > L - 1 || depth <= 0) return null;
  if (featureOverlaps(w, s0, width)) return null;
  const prevGeom = computePlanGeometry(plan);
  const dir = norm(sub(b, a));
  const n = { x: -dir.y * side, y: dir.x * side };
  const p1 = add(a, scale(dir, s0));
  const p2 = add(a, scale(dir, s1));
  const ids = [p1, add(p1, scale(n, depth)), add(p2, scale(n, depth)), p2].map((p) => addNode(plan, p));
  const before = w.features.filter((f) => f.offset + f.width <= s0);
  const after = w.features.filter((f) => f.offset >= s1).map((f) => ({ ...f, offset: f.offset - s1 }));
  delete plan.walls[wallId];
  const d = { thickness: w.thickness, height: w.height };
  const [i1, i2, i3, i4] = ids as [string, string, string, string];
  addWall(plan, w.a, i1, d, before, w.color);
  addWall(plan, i1, i2, d, [], w.color);
  addWall(plan, i2, i3, d, [], w.color);
  addWall(plan, i3, i4, d, [], w.color);
  addWall(plan, i4, w.b, d, after, w.color);
  preserveRoomMeta(plan, prevGeom);
  return ids;
}

/** Adds a rectangular room with its top-left corner at `p` (plan y grows downward). */
export function addRectRoom(plan: Plan, p: Vec2, w: number, h: number, d: WallDefaults): string[] {
  const pts = [p, add(p, { x: w, y: 0 }), add(p, { x: w, y: h }), add(p, { x: 0, y: h })];
  const ids = pts.map((pt) => findNodeNear(plan, pt, 1) ?? addNode(plan, pt));
  for (let i = 0; i < 4; i++) addWall(plan, ids[i]!, ids[(i + 1) % 4]!, d);
  return ids;
}

/** Clamp a feature offset so the opening stays on the wall. */
export function clampOffset(plan: Plan, wallId: string, offset: number, width: number): number {
  const w = plan.walls[wallId];
  if (!w) return offset;
  return Math.max(0, Math.min(offset, wallLength(plan, w) - width));
}

/** Mirror the entire floor plan (walls, openings, ceiling zones, placed items) horizontally or vertically. */
export function flipPlan(
  plan: Plan,
  instances: Record<string, Instance>,
  axis: 'horizontal' | 'vertical',
): void {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const n of Object.values(plan.nodes)) {
    xs.push(n.x);
    ys.push(n.y);
  }
  for (const inst of Object.values(instances)) {
    xs.push(inst.x);
    ys.push(inst.y);
  }
  if (!xs.length) return;
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const flipPt = (p: Vec2) => {
    if (axis === 'horizontal') p.x = Math.round(2 * cx - p.x);
    else p.y = Math.round(2 * cy - p.y);
  };
  for (const n of Object.values(plan.nodes)) flipPt(n);
  for (const z of Object.values(plan.ceilings ?? {})) {
    for (const p of z.points) flipPt(p);
  }
  for (const w of Object.values(plan.walls)) {
    for (const f of w.features) {
      if (f.type === 'door') f.swing = f.swing === 'left' ? 'right' : 'left';
      else if (f.type === 'recess') f.side = f.side === 'left' ? 'right' : 'left';
    }
  }
  const normAngle = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  for (const inst of Object.values(instances)) {
    if (axis === 'horizontal') {
      inst.x = Math.round(2 * cx - inst.x);
      inst.rotation = normAngle(-inst.rotation);
    } else {
      inst.y = Math.round(2 * cy - inst.y);
      inst.rotation = normAngle(Math.PI - inst.rotation);
    }
  }
}
