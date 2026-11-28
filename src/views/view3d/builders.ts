/** Builds three.js geometry from plan geometry. Plan (x, y) maps to world (x, height, y), all in mm. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { add, dot, polygonArea, scale, sub, type Vec2 } from '@/core/math/vec';
import type { Plan } from '@/core/model/schema';
import { ceilingAboveZone } from '@/core/plan/ceilings';
import type { PlanGeometry, WallGeom } from '@/core/plan/geometry';

/** Vertical prism over a 2D polygon, from y0 to y1, with outward-facing triangles. */
export function prism(poly: Vec2[], y0: number, y1: number): THREE.BufferGeometry | null {
  if (poly.length < 3 || y1 - y0 < 0.5) return null;
  const area = polygonArea(poly);
  if (Math.abs(area) < 1) return null;
  const P = area > 0 ? poly : [...poly].reverse(); // counter-clockwise in math orientation
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  const faces = THREE.ShapeUtils.triangulateShape(
    P.map((p) => new THREE.Vector2(p.x, p.y)),
    [],
  );
  for (const [i, j, k] of faces) {
    const a = P[i!]!;
    let [b, c] = [P[j!]!, P[k!]!];
    // Ensure CCW for each triangle, then emit with the winding that faces up/down.
    if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) [b, c] = [c, b];
    tri([a.x, y1, a.y], [c.x, y1, c.y], [b.x, y1, b.y]); // top (+y)
    tri([a.x, y0, a.y], [b.x, y0, b.y], [c.x, y0, c.y]); // bottom (-y)
  }
  for (let i = 0; i < P.length; i++) {
    const a = P[i]!;
    const b = P[(i + 1) % P.length]!;
    tri([a.x, y0, a.y], [b.x, y1, b.y], [b.x, y0, b.y]);
    tri([a.x, y0, a.y], [a.x, y1, a.y], [b.x, y1, b.y]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Clip a polygon to the band lo <= dot(p - o, u) <= hi (Sutherland–Hodgman, two half-planes). */
function clipBand(poly: Vec2[], o: Vec2, u: Vec2, lo: number, hi: number): Vec2[] {
  const clip = (pts: Vec2[], f: (p: Vec2) => number) => {
    const out: Vec2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      const fa = f(a);
      const fb = f(b);
      if (fa >= 0) out.push(a);
      if (fa >= 0 !== fb >= 0) out.push(add(a, scale(sub(b, a), fa / (fa - fb))));
    }
    return out;
  };
  const s = (p: Vec2) => dot(sub(p, o), u);
  let r = poly;
  if (Number.isFinite(lo)) r = clip(r, (p) => s(p) - lo);
  if (Number.isFinite(hi) && r.length) r = clip(r, (p) => hi - s(p));
  return r;
}

export interface WallMeshes {
  walls: THREE.BufferGeometry | null;
  glass: THREE.BufferGeometry | null;
}

/** Wall solids with openings cut out by splitting each wall along its length. */
export function buildWalls(plan: Plan, geom: PlanGeometry, maxHeight = Infinity): WallMeshes {
  const parts: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry | null, list = parts) => g && list.push(g);
  for (const g of Object.values(geom.walls)) {
    const w = plan.walls[g.id];
    if (!w) continue;
    const H = Math.min(g.height, maxHeight);
    const features = [...w.features].sort((a, b) => a.offset - b.offset);
    let cursor = -Infinity;
    const band = (
      lo: number,
      hi: number,
      y0: number,
      y1: number,
      v0 = -g.thickness / 2,
      v1 = g.thickness / 2,
    ) => {
      const full = v0 <= -g.thickness / 2 + 0.01 && v1 >= g.thickness / 2 - 0.01;
      const poly = full ? clipBand(g.poly, g.a, g.dir, lo, hi) : rect(g, lo, hi, v0, v1);
      push(prism(poly, y0, Math.min(y1, H)));
    };
    for (const f of features) {
      band(cursor, f.offset, 0, H);
      const s0 = f.offset;
      const s1 = f.offset + f.width;
      if (f.type === 'door') {
        band(s0, s1, f.height, H);
        // Glazed sliding (patio) doors show their glass; other doors are drawn open.
        if (f.operation === 'sliding') push(prism(rect(g, s0, s1, -4, 4), 0, Math.min(H, f.height)), glass);
      } else if (f.type === 'window') {
        band(s0, s1, 0, f.sill);
        band(s0, s1, f.sill + f.height, H);
        if (f.sill < H) push(prism(rect(g, s0, s1, -4, 4), f.sill, Math.min(H, f.sill + f.height)), glass);
      } else {
        band(s0, s1, 0, f.sill);
        band(s0, s1, f.sill + f.height, H);
        const t = g.thickness;
        const remaining = t - f.depth;
        if (remaining > 1) {
          const [v0, v1] = f.side === 'left' ? [-t / 2, t / 2 - f.depth] : [-t / 2 + f.depth, t / 2];
          band(s0, s1, f.sill, f.sill + f.height, v0, v1);
        }
      }
      cursor = s1;
    }
    band(cursor, Infinity, 0, H);
  }
  return {
    walls: parts.length ? mergeGeometries(parts) : null,
    glass: glass.length ? mergeGeometries(glass) : null,
  };
}

function rect(g: WallGeom, s0: number, s1: number, v0: number, v1: number): Vec2[] {
  const at = (s: number, v: number) => add(add(g.a, scale(g.dir, s)), scale(g.normal, v));
  return [at(s0, v0), at(s1, v0), at(s1, v1), at(s0, v1)];
}

/** Bulkheads: the part of each lowered-ceiling zone between its height and the ceiling above. */
export function buildCeilingZones(plan: Plan, geom: PlanGeometry): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of Object.values(plan.ceilings ?? {})) {
    const g = prism(z.points, z.height, ceilingAboveZone(plan, geom, z));
    if (g) parts.push(g);
  }
  return parts.length ? mergeGeometries(parts) : null;
}

export function buildFloors(geom: PlanGeometry): THREE.BufferGeometry | null {
  const parts = geom.rooms.map((r) => prism(r.polygon, -20, 0)).filter((g): g is THREE.BufferGeometry => !!g);
  return parts.length ? mergeGeometries(parts) : null;
}

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
export function colorMaterial(color: string, roughness = 0.75): THREE.MeshStandardMaterial {
  const key = `${color}|${roughness}`;
  let m = materialCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
    materialCache.set(key, m);
  }
  return m;
}
