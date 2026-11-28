/**
 * Ceiling heights: each room has one (its own setting, else its lowest wall), and lowered-ceiling
 * zones (bulkheads, dropped ceilings) override it where they are.
 */
import { newId } from '../id';
import { add, pointInPolygon, polygonArea, polygonCentroid, polygonsOverlap, type Vec2 } from '../math/vec';
import type { CeilingZone, Plan, Project } from '../model/schema';
import type { PlanGeometry, Room } from './geometry';

export const DEFAULT_ZONE_HEIGHT = 2300;

/** The room's ceiling: its own setting, else its lowest wall. */
export function roomCeiling(plan: Plan, room: Room): number {
  const set = plan.roomMeta[room.key]?.ceiling;
  if (set) return set;
  const heights = room.wallIds.map((id) => plan.walls[id]?.height ?? Infinity);
  return heights.length ? Math.min(...heights) : Infinity;
}

export interface CeilingLimit {
  height: number;
  /** What sets the limit, for messages. */
  source: { kind: 'room'; name: string } | { kind: 'zone'; name: string } | { kind: 'walls' };
}

/**
 * Lowest ceiling over an outline (an object's footprint): the room its centre is in, lowered by
 * any ceiling zone the outline overlaps. Outside every room it is the tallest wall.
 */
export function ceilingOver(
  project: Project,
  geom: PlanGeometry,
  outline: Vec2[],
  center: Vec2,
): CeilingLimit {
  const plan = project.plan;
  const room = geom.rooms.find((r) => pointInPolygon(center, r.polygon));
  let best: CeilingLimit;
  if (room) best = { height: roomCeiling(plan, room), source: { kind: 'room', name: room.name } };
  else {
    const hs = Object.values(plan.walls).map((w) => w.height);
    best = { height: hs.length ? Math.max(...hs) : project.settings.wallHeight, source: { kind: 'walls' } };
  }
  for (const z of Object.values(plan.ceilings ?? {}))
    if (z.height < best.height && polygonsOverlap(outline, z.points))
      best = { height: z.height, source: { kind: 'zone', name: z.name } };
  return best;
}

/** Height of the ceiling above a zone (where its bulkhead hangs from), for drawing it in 3D. */
export function ceilingAboveZone(plan: Plan, geom: PlanGeometry, z: CeilingZone): number {
  const c = polygonCentroid(z.points);
  const room = geom.rooms.find((r) => pointInPolygon(c, r.polygon));
  if (room) return roomCeiling(plan, room);
  const hs = Object.values(plan.walls).map((w) => w.height);
  return hs.length ? Math.max(...hs) : z.height;
}

export const zoneArea = (z: CeilingZone): number => Math.abs(polygonArea(z.points));

export function addCeilingZone(plan: Plan, points: Vec2[], height: number, name = 'Lowered ceiling'): string {
  const id = newId('c');
  plan.ceilings ??= {};
  plan.ceilings[id] = {
    name,
    height,
    points: points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
  };
  return id;
}

/** Axis-aligned rectangle from two opposite corners. */
export function rectPoints(a: Vec2, b: Vec2): Vec2[] {
  return [
    { x: a.x, y: a.y },
    { x: b.x, y: a.y },
    { x: b.x, y: b.y },
    { x: a.x, y: b.y },
  ];
}

export function moveCeilingZone(plan: Plan, id: string, from: Vec2[], delta: Vec2): void {
  const z = plan.ceilings?.[id];
  if (!z) return;
  z.points = from.map((p) => {
    const q = add(p, delta);
    return { x: Math.round(q.x), y: Math.round(q.y) };
  });
}

/**
 * Moves one corner. On a rectangle-like zone the two neighbouring corners follow along their
 * shared edges, so a rectangle stays a rectangle.
 */
export function moveCeilingCorner(plan: Plan, id: string, index: number, from: Vec2[], p: Vec2): void {
  const z = plan.ceilings?.[id];
  if (!z || !from[index]) return;
  const n = from.length;
  const pts = from.map((q) => ({ ...q }));
  const old = from[index]!;
  pts[index] = { x: Math.round(p.x), y: Math.round(p.y) };
  for (const j of [(index + n - 1) % n, (index + 1) % n]) {
    const q = from[j]!;
    if (Math.abs(q.x - old.x) < 1) pts[j] = { x: pts[index]!.x, y: q.y };
    else if (Math.abs(q.y - old.y) < 1) pts[j] = { x: q.x, y: pts[index]!.y };
  }
  z.points = pts;
}
