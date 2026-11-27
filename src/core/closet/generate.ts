/**
 * Turns a closet definition into panels, solids, hardware and validation issues.
 * This single function feeds the 3D view, the front-view editor, the cut list and pricing.
 */
import { resolveParams } from '../params';
import type { Solid } from '../solids';
import type { ClosetDef, Material, Section, SectionSize } from '../model/schema';
import { hingesForDoorHeight } from './hardware';
import { getInsertType } from './inserts';
import type { Box3, HardwareId, HardwareLine, Issue, Panel } from './types';

export interface SectionLayout {
  id: string;
  box: Box3;
  parentId?: string;
  leaf: boolean;
  level: number;
}

export interface DividerHandle {
  parentId: string;
  /** Divider sits between child `index` and `index + 1`. */
  index: number;
  axis: 'x' | 'y';
  pos: number;
  span: [number, number];
}

export interface ClosetBuild {
  panels: Panel[];
  solids: Solid[];
  hardware: HardwareLine[];
  issues: Issue[];
  sections: Record<string, SectionLayout>;
  dividers: DividerHandle[];
  /** Carcass interior. */
  interior: Box3;
  boardThickness: number;
  /** Extra depth in front of the carcass taken by fronts. */
  frontDepth: number;
  /** Total footprint depth (carcass + fronts). */
  totalDepth: number;
  /** Free floor depth needed in front to open doors/drawers. */
  clearance: number;
}

export const SLIDING_OVERLAP = 30;

/**
 * Vertical extent of a door handle: at a comfortable 1050 mm on tall doors, near the bottom
 * edge of wall-cupboard doors, near the top edge of low doors, and always on the door.
 */
export function doorHandleSpan(y0: number, y1: number): [number, number] {
  const h = y1 - y0;
  const len = Math.max(40, Math.min(160, h - 80));
  const margin = Math.min(100, (h - len) / 2);
  let c = 1050;
  if (y0 > 1200) c = y0 + margin + len / 2;
  else if (y1 < 900) c = y1 - margin - len / 2;
  c = Math.max(y0 + margin + len / 2, Math.min(y1 - margin - len / 2, c));
  return [c - len / 2, c + len / 2];
}
const DOOR_GAP = 2;

export function resolveSizes(sizes: SectionSize[], avail: number): { sizes: number[]; overflow: number } {
  const fixed = sizes.reduce((s, z) => s + (z.mode === 'fixed' ? Math.max(0, z.value) : 0), 0);
  const flexW = sizes.reduce((s, z) => s + (z.mode === 'flex' ? Math.max(0, z.value) : 0), 0);
  let rem = avail - fixed;
  let overflow = 0;
  let scaleFixed = 1;
  if (rem < 0) {
    overflow = -rem;
    scaleFixed = fixed > 0 ? avail / fixed : 1;
    rem = 0;
  }
  const out = sizes.map((z) =>
    z.mode === 'fixed'
      ? Math.max(0, z.value) * scaleFixed
      : flexW > 0
        ? (rem * Math.max(0, z.value)) / flexW
        : 0,
  );
  // Without flexible children the last child absorbs any remainder so the geometry stays closed.
  if (flexW === 0 && out.length && overflow === 0) out[out.length - 1]! += rem;
  return { sizes: out, overflow };
}

const cache = new WeakMap<ClosetDef, WeakMap<object, ClosetBuild>>();

export function buildCloset(def: ClosetDef, materials: Record<string, Material>): ClosetBuild {
  let inner = cache.get(def);
  if (!inner) {
    inner = new WeakMap();
    cache.set(def, inner);
  }
  let b = inner.get(materials);
  if (!b) {
    b = computeCloset(def, materials);
    inner.set(materials, b);
  }
  return b;
}

function computeCloset(def: ClosetDef, materials: Record<string, Material>): ClosetBuild {
  const t = materials[def.boardMaterial]?.thickness ?? 18;
  const bt = materials[def.backMaterial]?.thickness ?? 3;
  const ft = materials[def.frontMaterial]?.thickness ?? 18;
  const { width: W, height: H, depth: D, plinth } = def;
  const panels: Panel[] = [];
  const solids: Solid[] = [];
  const hw = new Map<HardwareId, number>();
  const issues: Issue[] = [];
  const sections: Record<string, SectionLayout> = {};
  const dividers: DividerHandle[] = [];
  let pid = 0;
  const addPanel = (p: Omit<Panel, 'id'>): string => {
    const id = `pn${pid++}`;
    if (p.box.w > 0.5 && p.box.h > 0.5 && p.box.d > 0.5) panels.push({ ...p, id });
    return id;
  };
  const addHw = (id: HardwareId, qty: number) => hw.set(id, (hw.get(id) ?? 0) + qty);

  if (W < 2 * t + 50 || H < plinth + 2 * t + 50 || D < bt + 50) {
    issues.push({ level: 'error', message: 'Closet is too small for its board thickness' });
  }

  // ---- Carcass ----
  const bm = def.boardMaterial;
  addPanel({ name: 'Side', role: 'side', material: bm, box: { x: 0, y: 0, z: 0, w: t, h: H, d: D } });
  addPanel({ name: 'Side', role: 'side', material: bm, box: { x: W - t, y: 0, z: 0, w: t, h: H, d: D } });
  addPanel({
    name: 'Top',
    role: 'top',
    material: bm,
    box: { x: t, y: H - t, z: 0, w: W - 2 * t, h: t, d: D },
  });
  addPanel({
    name: 'Bottom',
    role: 'bottom',
    material: bm,
    box: { x: t, y: plinth, z: 0, w: W - 2 * t, h: t, d: D },
  });
  if (plinth > 0) {
    addPanel({
      name: 'Plinth',
      role: 'plinth',
      material: bm,
      box: { x: t, y: 0, z: D - t - 30, w: W - 2 * t, h: plinth, d: t },
    });
  }
  addPanel({
    name: 'Back',
    role: 'back',
    material: def.backMaterial,
    box: { x: t, y: plinth + t, z: 0, w: W - 2 * t, h: H - plinth - 2 * t, d: bt },
  });

  const interior: Box3 = { x: t, y: plinth + t, z: bt, w: W - 2 * t, h: H - plinth - 2 * t, d: D - bt };
  const hinged = def.frontStyle === 'hinged';
  const sliding = def.frontStyle === 'sliding';
  let clearance = 0;

  // ---- Sections ----
  const layout = (s: Section, box: Box3, parentId: string | undefined, level: number, covered: boolean) => {
    const isLeaf = s.split === 'none' || s.children.length === 0;
    sections[s.id] = { id: s.id, box, parentId, leaf: isLeaf, level };
    // A section already behind a door can't have its own door (it would sit inside the outer one).
    if (hinged && s.door !== 'none' && covered) {
      issues.push({
        level: 'warning',
        message: 'Door ignored: this section is already behind a door',
        sectionId: s.id,
      });
    }
    const hasDoor = hinged && s.door !== 'none' && !covered;
    const behind = covered || hasDoor || sliding;
    if (hasDoor) addDoors(s, box);
    if (isLeaf) {
      const type = getInsertType(s.insert.type);
      const out = type.build({
        box,
        params: resolveParams(type.params, s.insert.params),
        t,
        boardMaterial: bm,
        frontMaterial: def.frontMaterial,
        backMaterial: def.backMaterial,
        frontZ: D,
        carcass: interior,
        behindDoor: behind,
        sectionId: s.id,
      });
      out.panels?.forEach((p) => addPanel({ ...p, sectionId: s.id }));
      out.solids?.forEach((x) => solids.push(x));
      out.hardware?.forEach((h) => addHw(h.id, h.qty));
      out.issues?.forEach((i) => issues.push({ ...i, sectionId: s.id }));
      if (!behind && out.pullOut) clearance = Math.max(clearance, out.pullOut);
      if (box.w < 100 || box.h < 100)
        issues.push({ level: 'warning', message: 'Section smaller than 100 mm', sectionId: s.id });
      return;
    }
    const cols = s.split === 'columns';
    const n = s.children.length;
    const avail = (cols ? box.w : box.h) - (n - 1) * t;
    const { sizes, overflow } = resolveSizes(
      s.children.map((c) => c.size),
      avail,
    );
    if (overflow > 0.5) {
      issues.push({
        level: 'error',
        message: `Fixed sizes exceed the space by ${Math.round(overflow)} mm`,
        sectionId: s.id,
      });
    }
    let cursor = cols ? box.x : box.y + box.h;
    s.children.forEach((c, i) => {
      const size = sizes[i]!;
      const childBox: Box3 = cols ? { ...box, x: cursor, w: size } : { ...box, y: cursor - size, h: size };
      layout(c.section, childBox, s.id, level + 1, behind);
      if (i < n - 1) {
        if (cols) {
          cursor += size;
          addPanel({
            name: 'Divider',
            role: 'divider',
            material: bm,
            box: { x: cursor, y: box.y, z: box.z, w: t, h: box.h, d: box.d },
          });
          dividers.push({
            parentId: s.id,
            index: i,
            axis: 'x',
            pos: cursor + t / 2,
            span: [box.y, box.y + box.h],
          });
          cursor += t;
        } else {
          cursor -= size;
          addPanel({
            name: 'Fixed shelf',
            role: 'shelf',
            material: bm,
            box: { x: box.x, y: cursor - t, z: box.z, w: box.w, h: t, d: box.d },
          });
          dividers.push({
            parentId: s.id,
            index: i,
            axis: 'y',
            pos: cursor - t / 2,
            span: [box.x, box.x + box.w],
          });
          cursor -= t;
        }
      }
    });
  };

  /** Overlay door(s) for a section: covers full board thickness at carcass edges, half at dividers. */
  function addDoors(s: Section, box: Box3) {
    const e = 0.5;
    const x0 = box.x - (box.x <= interior.x + e ? t : t / 2) + DOOR_GAP;
    const x1 = box.x + box.w + (box.x + box.w >= interior.x + interior.w - e ? t : t / 2) - DOOR_GAP;
    const y0 = box.y - (box.y <= interior.y + e ? t : t / 2) + DOOR_GAP;
    const y1 = box.y + box.h + (box.y + box.h >= interior.y + interior.h - e ? t : t / 2) - DOOR_GAP;
    const leaves: { x0: number; x1: number; hinge: 'left' | 'right' }[] =
      s.door === 'pair'
        ? [
            { x0, x1: (x0 + x1) / 2 - DOOR_GAP / 2, hinge: 'left' },
            { x0: (x0 + x1) / 2 + DOOR_GAP / 2, x1, hinge: 'right' },
          ]
        : [{ x0, x1, hinge: s.door === 'right' ? 'right' : 'left' }];
    for (const l of leaves) {
      const w = l.x1 - l.x0;
      const h = y1 - y0;
      const doorId = addPanel({
        name: 'Door',
        role: 'door',
        material: def.frontMaterial,
        hinge: l.hinge,
        sectionId: s.id,
        box: { x: l.x0, y: y0, z: D, w, h, d: ft },
      });
      addHw('hinge', hingesForDoorHeight(h));
      addHw('handle', 1);
      const hx = l.hinge === 'left' ? l.x1 - 40 : l.x0 + 40;
      const [hy0, hy1] = doorHandleSpan(y0, y1);
      solids.push({
        shape: 'cylinder',
        from: [hx, hy0, D + ft + 25],
        to: [hx, hy1, D + ft + 25],
        radius: 6,
        color: '#9a9da1',
        tag: 'door-handle',
        attach: doorId,
      });
      clearance = Math.max(clearance, w);
      if (w > 600)
        issues.push({
          level: 'warning',
          message: `Door ${Math.round(w)} mm wide — over 600 mm, consider a pair`,
          sectionId: s.id,
        });
    }
  }

  layout(def.root, interior, undefined, 0, false);

  let frontDepth: number;
  if (hinged) frontDepth = panels.some((p) => p.role === 'door' || p.role === 'drawer-front') ? ft : 0;
  else if (sliding) {
    const k = def.slidingDoors;
    const dw = (W + (k - 1) * SLIDING_OVERLAP) / k;
    for (let i = 0; i < k; i++) {
      const x = i * (dw - SLIDING_OVERLAP);
      const z = D + 5 + (i % 2 === 0 ? ft + 5 : 0);
      addPanel({
        name: 'Sliding door',
        role: 'door',
        material: def.frontMaterial,
        box: { x, y: plinth, z, w: dw, h: H - plinth, d: ft },
      });
    }
    addHw('sliding-track', (2 * W) / 1000);
    addHw('sliding-kit', k);
    frontDepth = 2 * ft + 15;
    if (dw > 1200)
      issues.push({
        level: 'warning',
        message: `Sliding doors ${Math.round(dw)} mm wide — over 1200 mm is heavy`,
      });
  } else {
    frontDepth = panels.some((p) => p.role === 'drawer-front') ? ft : 0;
  }

  return {
    panels,
    solids,
    hardware: [...hw.entries()].map(([id, qty]) => ({ id, qty: Math.round(qty * 100) / 100 })),
    issues,
    sections,
    dividers,
    interior,
    boardThickness: t,
    frontDepth,
    totalDepth: D + frontDepth,
    clearance,
  };
}
