/**
 * Derives drawable geometry from the wall graph: mitred wall outlines, face segments and rooms.
 * Pure and memoised by plan identity (immer keeps unchanged plans referentially equal).
 */
import type { Plan } from '../model/schema';
import {
  add,
  angle,
  dist,
  lineIntersect,
  norm,
  perp,
  polygonArea,
  polygonCentroid,
  scale,
  sub,
  type Vec2,
} from '../math/vec';

export interface WallGeom {
  id: string;
  a: Vec2;
  b: Vec2;
  /** Unit direction a→b. */
  dir: Vec2;
  /** Unit normal pointing to the wall's left side (perp(dir)). */
  normal: Vec2;
  length: number;
  thickness: number;
  height: number;
  /** Footprint polygon including mitred joints. */
  poly: Vec2[];
  /** Face segments, both ordered from the a-end to the b-end. */
  left: [Vec2, Vec2];
  right: [Vec2, Vec2];
  leftRoom?: string;
  rightRoom?: string;
}

export interface Room {
  key: string;
  name: string;
  polygon: Vec2[];
  area: number;
  centroid: Vec2;
  wallIds: string[];
}

export interface PlanGeometry {
  walls: Record<string, WallGeom>;
  rooms: Room[];
  roomByKey: Record<string, Room>;
}

interface Incident {
  wallId: string;
  dir: Vec2;
  half: number;
  ang: number;
}

const MIN_ROOM_AREA = 100_000; // 0.1 m²

const cache = new WeakMap<Plan, PlanGeometry>();

export function planGeometry(plan: Plan): PlanGeometry {
  let g = cache.get(plan);
  if (!g) {
    g = computePlanGeometry(plan);
    cache.set(plan, g);
  }
  return g;
}

export function computePlanGeometry(plan: Plan): PlanGeometry {
  // 1. Incident walls per node, sorted by outgoing angle.
  const incident = new Map<string, Incident[]>();
  for (const [wallId, w] of Object.entries(plan.walls)) {
    const a = plan.nodes[w.a];
    const b = plan.nodes[w.b];
    if (!a || !b || dist(a, b) < 1e-6) continue;
    const d = norm(sub(b, a));
    const half = w.thickness / 2;
    const push = (nodeId: string, dir: Vec2) => {
      const list = incident.get(nodeId) ?? [];
      list.push({ wallId, dir, half, ang: angle(dir) });
      incident.set(nodeId, list);
    };
    push(w.a, d);
    push(w.b, scale(d, -1));
  }
  for (const list of incident.values()) list.sort((p, q) => p.ang - q.ang);

  // 2. Corner points. cornerL/R[node|wall] = corner on the left/right side of the wall, looking outward from node.
  const cornerL = new Map<string, Vec2>();
  const cornerR = new Map<string, Vec2>();
  const key = (n: string, w: string) => `${n}|${w}`;
  for (const [nodeId, list] of incident) {
    const n = plan.nodes[nodeId]!;
    if (list.length === 1) {
      const it = list[0]!;
      cornerL.set(key(nodeId, it.wallId), add(n, scale(perp(it.dir), it.half)));
      cornerR.set(key(nodeId, it.wallId), sub(n, scale(perp(it.dir), it.half)));
      continue;
    }
    for (let i = 0; i < list.length; i++) {
      const wi = list[i]!;
      const wj = list[(i + 1) % list.length]!;
      const pi = add(n, scale(perp(wi.dir), wi.half));
      const pj = sub(n, scale(perp(wj.dir), wj.half));
      let c = lineIntersect(pi, wi.dir, pj, wj.dir);
      const maxMiter = 4 * Math.max(wi.half, wj.half) + 1;
      if (!c || dist(c, n) > maxMiter) c = pi;
      cornerL.set(key(nodeId, wi.wallId), c);
      cornerR.set(key(nodeId, wj.wallId), c);
    }
  }

  // 3. Wall outlines.
  const walls: Record<string, WallGeom> = {};
  for (const [wallId, w] of Object.entries(plan.walls)) {
    const a = plan.nodes[w.a];
    const b = plan.nodes[w.b];
    if (!a || !b || dist(a, b) < 1e-6) continue;
    const dir = norm(sub(b, a));
    const leftA = cornerL.get(key(w.a, wallId))!;
    const rightA = cornerR.get(key(w.a, wallId))!;
    const rightB = cornerL.get(key(w.b, wallId))!;
    const leftB = cornerR.get(key(w.b, wallId))!;
    const poly: Vec2[] = [rightA, rightB];
    if ((incident.get(w.b)?.length ?? 0) >= 3) poly.push({ ...b });
    poly.push(leftB, leftA);
    if ((incident.get(w.a)?.length ?? 0) >= 3) poly.push({ ...a });
    walls[wallId] = {
      id: wallId,
      a: { ...a },
      b: { ...b },
      dir,
      normal: perp(dir),
      length: dist(a, b),
      thickness: w.thickness,
      height: w.height,
      poly,
      left: [leftA, leftB],
      right: [rightA, rightB],
    };
  }

  // 4. Faces of the planar graph (each half-edge keeps its face on the left).
  const visited = new Set<string>();
  const rooms: Room[] = [];
  for (const wallId of Object.keys(plan.walls)) {
    if (!walls[wallId]) continue;
    for (const forward of [true, false]) {
      const startKey = `${wallId}:${forward}`;
      if (visited.has(startKey)) continue;
      const polygon: Vec2[] = [];
      const sides: { wallId: string; side: 'left' | 'right' }[] = [];
      let cur = { wallId, forward };
      let guard = 0;
      let ok = true;
      while (guard++ < 10_000) {
        const hk = `${cur.wallId}:${cur.forward}`;
        if (visited.has(hk)) {
          ok = hk === startKey;
          break;
        }
        visited.add(hk);
        const cw = plan.walls[cur.wallId]!;
        const to = cur.forward ? cw.b : cw.a;
        polygon.push(cornerR.get(key(to, cur.wallId))!);
        sides.push({ wallId: cur.wallId, side: cur.forward ? 'left' : 'right' });
        const list = incident.get(to)!;
        const idx = list.findIndex((it) => it.wallId === cur.wallId);
        // The next half-edge is the one immediately clockwise of the reverse edge.
        const next = list[(idx - 1 + list.length) % list.length]!;
        const nw = plan.walls[next.wallId]!;
        cur = { wallId: next.wallId, forward: nw.a === to };
      }
      if (!ok || polygon.length < 3) continue;
      const area = polygonArea(polygon);
      const wallIds = [...new Set(sides.map((s) => s.wallId))].sort();
      if (area < MIN_ROOM_AREA || wallIds.length < 3) continue;
      const roomKey = wallIds.join(',');
      for (const s of sides) {
        const g = walls[s.wallId]!;
        if (s.side === 'left') g.leftRoom = roomKey;
        else g.rightRoom = roomKey;
      }
      rooms.push({
        key: roomKey,
        name: plan.roomMeta[roomKey]?.name ?? '',
        polygon,
        area,
        centroid: polygonCentroid(polygon),
        wallIds,
      });
    }
  }
  rooms.forEach((r, i) => {
    if (!r.name) r.name = `Room ${i + 1}`;
  });
  return { walls, rooms, roomByKey: Object.fromEntries(rooms.map((r) => [r.key, r])) };
}

/** Length of a face segment. */
export const faceLength = (f: [Vec2, Vec2]): number => dist(f[0], f[1]);
