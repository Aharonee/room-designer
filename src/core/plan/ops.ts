/**
 * Mutating operations on a Plan. Designed to run inside an immer `produce` recipe,
 * so they freely mutate the draft they receive.
 */
import { newId } from '../id';
import { add, dist, norm, projectOnSegment, scale, sub, type Vec2 } from '../math/vec';
import type { Plan, Wall, WallFeature } from '../model/schema';
import { computePlanGeometry } from './geometry';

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
): string | null {
  if (a === b) return null;
  // Avoid duplicate walls between the same nodes.
  for (const w of Object.values(plan.walls))
    if ((w.a === a && w.b === b) || (w.a === b && w.b === a)) return null;
  const id = newId('w');
  plan.walls[id] = { a, b, thickness: d.thickness, height: d.height, features };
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

/** Splits a wall at point p (projected onto it). Returns the new node id. Features are redistributed. */
export function splitWall(plan: Plan, wallId: string, p: Vec2): string {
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
  addWall(plan, w.a, nodeId, d, first);
  addWall(plan, nodeId, w.b, d, second);
  return nodeId;
}

export function moveNode(plan: Plan, nodeId: string, p: Vec2): void {
  const n = plan.nodes[nodeId];
  if (!n) return;
  n.x = Math.round(p.x);
  n.y = Math.round(p.y);
}

export function translateNodes(plan: Plan, nodeIds: Iterable<string>, delta: Vec2): void {
  for (const id of new Set(nodeIds)) {
    const n = plan.nodes[id];
    if (n) {
      n.x = Math.round(n.x + delta.x);
      n.y = Math.round(n.y + delta.y);
    }
  }
}

/**
 * Changes the centre-line length of a wall by moving one end along the wall direction.
 * If exactly one other wall joins at the moving end, that wall is slid along in parallel
 * (so rectangular rooms stay rectangular instead of the neighbour tilting).
 */
export function setWallLength(plan: Plan, wallId: string, length: number, anchor: 'a' | 'b' = 'a'): void {
  const w = plan.walls[wallId];
  if (!w || length < 1) return;
  const [a, b] = wallEnds(plan, w);
  const dir = norm(sub(b, a));
  const fixedId = anchor === 'a' ? w.a : w.b;
  const movingId = anchor === 'a' ? w.b : w.a;
  const current = dist(a, b);
  const delta = scale(dir, anchor === 'a' ? length - current : current - length);
  const others = Object.entries(plan.walls).filter(
    ([id, o]) => id !== wallId && (o.a === movingId || o.b === movingId),
  );
  const toMove = [movingId];
  if (others.length === 1) {
    const o = others[0]![1];
    const far = o.a === movingId ? o.b : o.a;
    const od = norm(sub(plan.nodes[far]!, plan.nodes[movingId]!));
    const collinear = Math.abs(od.x * dir.y - od.y * dir.x) < 1e-3;
    if (!collinear && far !== fixedId) toMove.push(far);
  }
  translateNodes(plan, toMove, delta);
  clampFeatures(plan, wallId);
}

/** Sets the length of one face (inside length) exactly, iterating over the mitre geometry. */
export function setFaceLength(
  plan: Plan,
  wallId: string,
  side: 'left' | 'right' | 'center',
  target: number,
  anchor: 'a' | 'b' = 'a',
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

function removeOrphanNodes(plan: Plan): void {
  const used = new Set<string>();
  for (const w of Object.values(plan.walls)) {
    used.add(w.a);
    used.add(w.b);
  }
  for (const id of Object.keys(plan.nodes)) if (!used.has(id)) delete plan.nodes[id];
}

export function deleteWall(plan: Plan, wallId: string): void {
  delete plan.walls[wallId];
  removeOrphanNodes(plan);
}

/** Deletes a node. A node joining exactly two walls is dissolved and the walls merged. */
export function deleteNode(plan: Plan, nodeId: string): void {
  const attached = Object.entries(plan.walls).filter(([, w]) => w.a === nodeId || w.b === nodeId);
  if (attached.length === 2) {
    const [[id1, w1], [id2, w2]] = attached as [[string, Wall], [string, Wall]];
    const start = w1.a === nodeId ? w1.b : w1.a;
    const end = w2.a === nodeId ? w2.b : w2.a;
    delete plan.walls[id1];
    delete plan.walls[id2];
    delete plan.nodes[nodeId];
    if (start !== end) addWall(plan, start, end, { thickness: w1.thickness, height: w1.height });
  } else {
    for (const [id] of attached) delete plan.walls[id];
    delete plan.nodes[nodeId];
  }
  removeOrphanNodes(plan);
}

/** Replace node `from` with node `into` (used when a dragged corner is dropped on another corner). */
export function mergeNodes(plan: Plan, from: string, into: string): void {
  if (from === into) return;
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
  addWall(plan, w.a, i1, d, before);
  addWall(plan, i1, i2, d);
  addWall(plan, i2, i3, d);
  addWall(plan, i3, i4, d);
  addWall(plan, i4, w.b, d, after);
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
