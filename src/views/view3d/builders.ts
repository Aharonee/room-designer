/** Builds three.js geometry from plan geometry. Plan (x, y) maps to world (x, height, y), all in mm. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { add, dot, perp, polygonArea, scale, sub, type Vec2 } from '@/core/math/vec';
import type { Plan } from '@/core/model/schema';
import { ceilingAboveZone } from '@/core/plan/ceilings';
import { BARN_GAP, doorOperation } from '@/core/plan/doors';
import { DEFAULT_WALL_COLOR, getFloorFinish } from '@/core/plan/finishes';
import type { PlanGeometry, WallGeom } from '@/core/plan/geometry';

/** Vertical prism over a 2D polygon, from y0 to y1, with outward-facing triangles and metre UVs. */
export function prism(poly: Vec2[], y0: number, y1: number): THREE.BufferGeometry | null {
  if (poly.length < 3 || y1 - y0 < 0.5) return null;
  const area = polygonArea(poly);
  if (Math.abs(area) < 1) return null;
  const P = area > 0 ? poly : [...poly].reverse(); // counter-clockwise in math orientation
  const pos: number[] = [];
  const uv: number[] = [];
  const tri = (a: number[], b: number[], c: number[], uva: [number, number], uvb: [number, number], uvc: [number, number]) => {
    pos.push(...a, ...b, ...c);
    uv.push(...uva, ...uvb, ...uvc);
  };
  const faces = THREE.ShapeUtils.triangulateShape(
    P.map((p) => new THREE.Vector2(p.x, p.y)),
    [],
  );
  for (const [i, j, k] of faces) {
    const a = P[i!]!;
    let [b, c] = [P[j!]!, P[k!]!];
    if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0) [b, c] = [c, b];
    const ua: [number, number] = [a.x / 1000, a.y / 1000];
    const ub: [number, number] = [b.x / 1000, b.y / 1000];
    const uc: [number, number] = [c.x / 1000, c.y / 1000];
    tri([a.x, y1, a.y], [c.x, y1, c.y], [b.x, y1, b.y], ua, uc, ub); // top (+y)
    tri([a.x, y0, a.y], [b.x, y0, b.y], [c.x, y0, c.y], ua, ub, uc); // bottom (-y)
  }
  for (let i = 0; i < P.length; i++) {
    const a = P[i]!;
    const b = P[(i + 1) % P.length]!;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y) / 1000;
    const h0 = y0 / 1000;
    const h1 = y1 / 1000;
    tri([a.x, y0, a.y], [b.x, y1, b.y], [b.x, y0, b.y], [0, h0], [segLen, h1], [segLen, h0]);
    tri([a.x, y0, a.y], [a.x, y1, a.y], [b.x, y1, b.y], [0, h0], [0, h1], [segLen, h1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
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
  wallGroups: { color: string; geometry: THREE.BufferGeometry }[];
  frames: THREE.BufferGeometry | null;
  doors: THREE.BufferGeometry | null;
  handles: THREE.BufferGeometry | null;
  glass: THREE.BufferGeometry | null;
}

function orientedBox(origin: Vec2, dir: Vec2, len: number, thick: number): Vec2[] {
  const n = perp(dir);
  const p0 = origin;
  const p1 = add(origin, scale(dir, len));
  return [
    add(p0, scale(n, -thick / 2)),
    add(p1, scale(n, -thick / 2)),
    add(p1, scale(n, thick / 2)),
    add(p0, scale(n, thick / 2)),
  ];
}

/** Wall solids with openings cut out, plus architectural frames, door leaves, handles and glazing. */
export function buildWalls(
  plan: Plan,
  geom: PlanGeometry,
  maxHeight = Infinity,
  loweredWalls?: Set<string>,
): WallMeshes {
  const wallsByColor = new Map<string, THREE.BufferGeometry[]>();
  const frames: THREE.BufferGeometry[] = [];
  const doors: THREE.BufferGeometry[] = [];
  const handles: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry | null, list: THREE.BufferGeometry[]) => g && list.push(g);

  for (const g of Object.values(geom.walls)) {
    const w = plan.walls[g.id];
    if (!w) continue;
    const isLowered = loweredWalls?.has(g.id) ?? false;
    const H = isLowered ? Math.min(g.height, 950) : Math.min(g.height, maxHeight);
    const wallColor =
      w.color ??
      (g.leftRoom && plan.roomMeta[g.leftRoom]?.wallColor) ??
      (g.rightRoom && plan.roomMeta[g.rightRoom]?.wallColor) ??
      DEFAULT_WALL_COLOR;
    let colorList = wallsByColor.get(wallColor);
    if (!colorList) {
      colorList = [];
      wallsByColor.set(wallColor, colorList);
    }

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
      push(prism(poly, y0, Math.min(y1, H)), colorList!);
    };
    const t = g.thickness;
    for (const f of features) {
      band(cursor, f.offset, 0, H);
      const s0 = f.offset;
      const s1 = f.offset + f.width;
      if (f.type === 'door') {
        band(s0, s1, f.height, H);
        const op = doorOperation(f);
        const topH = Math.min(H, f.height);
        // Architectural door jambs & header casing
        if (topH > 20) {
          push(prism(rect(g, s0, s0 + 35, -t / 2 - 6, t / 2 + 6), 0, topH), frames);
          push(prism(rect(g, s1 - 35, s1, -t / 2 - 6, t / 2 + 6), 0, topH), frames);
          if (topH >= f.height - 40) {
            push(prism(rect(g, s0, s1, -t / 2 - 6, t / 2 + 6), f.height - 40, topH), frames);
          }
        }
        if (op === 'sliding' && topH > 40) {
          push(prism(rect(g, s0 + 35, s1 - 35, -4, 4), 20, topH - 30), glass);
          const midS = (s0 + s1) / 2;
          push(prism(rect(g, midS - 18, midS + 18, -14, 14), 20, topH - 30), frames);
        } else if (op === 'hinged' && !isLowered && maxHeight === Infinity && topH > 100) {
          // Swung open ~32 deg so doorways read naturally in 3D without blocking walkthroughs.
          const hingeS = f.hinge === 'start' ? s0 + 38 : s1 - 38;
          const dirSign = f.hinge === 'start' ? 1 : -1;
          const swingSign = f.swing === 'left' ? 1 : -1;
          const theta = 0.55;
          const uLeaf = add(
            scale(g.dir, dirSign * Math.cos(theta)),
            scale(g.normal, swingSign * Math.sin(theta)),
          );
          const hingePt = add(add(g.a, scale(g.dir, hingeS)), scale(g.normal, swingSign * (t / 2 - 20)));
          const leafLen = Math.max(80, f.width - 76);
          const leafTop = topH - 42;
          push(prism(orientedBox(hingePt, uLeaf, leafLen, 36), 5, leafTop), doors);
          // Door handle near the free edge
          const handlePt = add(hingePt, scale(uLeaf, Math.max(40, leafLen - 70)));
          push(prism(orientedBox(handlePt, uLeaf, 95, 58), Math.min(980, leafTop - 60), Math.min(1020, leafTop - 20)), handles);
        } else if (op === 'barn' && !isLowered && maxHeight === Infinity && topH > 100) {
          const swingSign = f.swing === 'left' ? 1 : -1;
          const trackS0 = f.hinge === 'start' ? s0 - f.width : s0;
          const trackS1 = f.hinge === 'start' ? s1 : s1 + f.width;
          push(
            prism(
              rect(g, trackS0, trackS1, swingSign * (t / 2 + 4), swingSign * (t / 2 + 24)),
              Math.min(H - 10, f.height + 20),
              Math.min(H, f.height + 55),
            ),
            handles,
          );
          const leafS0 = f.hinge === 'start' ? s0 - f.width * 0.25 : s0 + f.width * 0.25;
          const leafS1 = leafS0 + f.width;
          push(
            prism(
              rect(g, leafS0, leafS1, swingSign * (t / 2 + 10), swingSign * (t / 2 + BARN_GAP - 12)),
              5,
              topH,
            ),
            doors,
          );
        }
      } else if (f.type === 'window') {
        band(s0, s1, 0, f.sill);
        band(s0, s1, f.sill + f.height, H);
        const sillY = f.sill;
        const topY = Math.min(H, f.sill + f.height);
        if (sillY < H && topY > sillY) {
          // Window sill + frame
          push(prism(rect(g, s0 - 15, s1 + 15, -t / 2 - 14, t / 2 + 14), Math.max(0, sillY), Math.min(topY, sillY + 32)), frames);
          push(prism(rect(g, s0, s0 + 36, -t / 2 - 4, t / 2 + 4), sillY, topY), frames);
          push(prism(rect(g, s1 - 36, s1, -t / 2 - 4, t / 2 + 4), sillY, topY), frames);
          if (topY >= f.sill + f.height - 36) {
            push(prism(rect(g, s0, s1, -t / 2 - 4, t / 2 + 4), Math.max(sillY, topY - 36), topY), frames);
          }
          push(prism(rect(g, s0 + 36, s1 - 36, -4, 4), sillY + 32, Math.max(sillY + 33, topY - 36)), glass);
        }
      } else {
        band(s0, s1, 0, f.sill);
        band(s0, s1, f.sill + f.height, H);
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

  const wallGroups = [...wallsByColor.entries()]
    .filter(([, list]) => list.length > 0)
    .map(([color, list]) => ({ color, geometry: mergeGeometries(list) }));

  return {
    wallGroups,
    frames: frames.length ? mergeGeometries(frames) : null,
    doors: doors.length ? mergeGeometries(doors) : null,
    handles: handles.length ? mergeGeometries(handles) : null,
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

export interface FloorMeshPart {
  finishId: string;
  geometry: THREE.BufferGeometry;
}

/** Floors grouped by each room's chosen floor finish. */
export function buildFloors(plan: Plan, geom: PlanGeometry): FloorMeshPart[] {
  const byFinish = new Map<string, THREE.BufferGeometry[]>();
  for (const r of geom.rooms) {
    const finishId = getFloorFinish(plan.roomMeta[r.key]?.floor).id;
    const g = prism(r.polygon, -20, 0);
    if (!g) continue;
    const list = byFinish.get(finishId) ?? [];
    list.push(g);
    byFinish.set(finishId, list);
  }
  return [...byFinish.entries()].map(([finishId, parts]) => ({
    finishId,
    geometry: mergeGeometries(parts),
  }));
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
