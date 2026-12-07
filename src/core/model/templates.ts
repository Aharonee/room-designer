/** Ready-to-use room and apartment starter templates. */
import { CLOSET_TEMPLATES } from '../closet/templates';
import { getFurnitureType } from '../furniture/catalog';
import { newId } from '../id';
import { defaultParams } from '../params';
import { addCeilingZone, rectPoints } from '../plan/ceilings';
import { computePlanGeometry } from '../plan/geometry';
import { addNode, addRectRoom, addWall } from '../plan/ops';
import { createEmptyProject } from './defaults';
import { createSampleProject } from './sample';
import type { DoorOperation, Project } from './schema';

export interface ProjectTemplate {
  id: string;
  label: string;
  subtitle: string;
  create(): Project;
}

const D = { thickness: 100, height: 2600 };

function placeFurniture(
  p: Project,
  type: string,
  x: number,
  y: number,
  rotation: number,
  paramOver: Record<string, number> = {},
  color?: string,
) {
  const t = getFurnitureType(type)!;
  const id = newId('i');
  p.instances[id] = {
    id,
    kind: 'furniture',
    type,
    params: { ...(defaultParams(t.params) as Record<string, number>), ...paramOver },
    color: color ?? t.color,
    x: Math.round(x),
    y: Math.round(y),
    rotation,
  };
}

function addDoor(
  p: Project,
  wallId: string,
  offset: number,
  width: number,
  hinge: 'start' | 'end',
  swing: 'left' | 'right',
  operation?: DoorOperation,
) {
  p.plan.walls[wallId]!.features.push({
    id: newId('f'),
    type: 'door',
    offset,
    width,
    height: 2050,
    hinge,
    swing,
    ...(operation && operation !== 'hinged' ? { operation } : {}),
  });
}

function addWindow(p: Project, wallId: string, offset: number, width: number, sill = 850, height = 1300) {
  p.plan.walls[wallId]!.features.push({
    id: newId('f'),
    type: 'window',
    offset,
    width,
    height,
    sill,
  });
}

function setRoomMeta(
  p: Project,
  pt: { x: number; y: number },
  meta: { name: string; floor?: string; wallColor?: string },
) {
  const g = computePlanGeometry(p.plan);
  // Point-in-polygon via ray casting.
  const hit = g.rooms.find((r) => {
    let inside = false;
    const poly = r.polygon;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]!;
      const b = poly[j]!;
      if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x)
        inside = !inside;
    }
    return inside;
  });
  if (hit) p.plan.roomMeta[hit.key] = { ...p.plan.roomMeta[hit.key], ...meta };
}

function createLLiving(): Project {
  const p = createEmptyProject('L-shaped Living & Dining');
  p.settings.wallHeight = D.height;
  const pts = [
    { x: 0, y: 0 },
    { x: 7000, y: 0 },
    { x: 7000, y: 4000 },
    { x: 3600, y: 4000 },
    { x: 3600, y: 6600 },
    { x: 0, y: 6600 },
  ];
  const ids = pts.map((pt) => addNode(p.plan, pt));
  const walls = ids.map((id, i) => addWall(p.plan, id, ids[(i + 1) % ids.length]!, D)!);
  const [wTop, wRight, , wInnerV, , wLeft] = walls as [string, string, string, string, string, string];

  addWindow(p, wTop, 4400, 1600);
  addDoor(p, wRight, 900, 2200, 'start', 'left', 'sliding');
  addWindow(p, wInnerV, 600, 1400);
  addDoor(p, wLeft, 900, 900, 'start', 'left');

  placeFurniture(p, 'tv-stand', 1900, 250, 0);
  placeFurniture(p, 'tv', 1900, 80, 0);
  placeFurniture(p, 'rug', 1900, 1850, 0, { width: 3000, depth: 2000 });
  placeFurniture(p, 'coffee-table', 1900, 1300, 0);
  placeFurniture(p, 'sectional', 1900, 2650, Math.PI);
  placeFurniture(p, 'bookshelf', 210, 1400, -Math.PI / 2, { width: 1200, depth: 320, height: 2000 });
  placeFurniture(p, 'plant', 420, 340, 0);
  placeFurniture(p, 'floor-lamp', 3400, 3100, 0);

  placeFurniture(p, 'table', 1900, 5050, 0);
  placeFurniture(p, 'chair', 1500, 4350, 0);
  placeFurniture(p, 'chair', 2300, 4350, 0);
  placeFurniture(p, 'chair', 1500, 5750, Math.PI);
  placeFurniture(p, 'chair', 2300, 5750, Math.PI);

  setRoomMeta(p, { x: 2000, y: 2000 }, { name: 'Living & Dining', floor: 'oak', wallColor: '#f3f1ec' });
  return p;
}

function createStudio(): Project {
  const p = createEmptyProject('Studio Apartment');
  p.settings.wallHeight = D.height;
  // Outer 6400 x 5200
  const n0 = addNode(p.plan, { x: 0, y: 0 });
  const n4 = addNode(p.plan, { x: 4200, y: 0 });
  const n1 = addNode(p.plan, { x: 6400, y: 0 });
  const n5 = addNode(p.plan, { x: 6400, y: 2200 });
  const n2 = addNode(p.plan, { x: 6400, y: 5200 });
  const n3 = addNode(p.plan, { x: 0, y: 5200 });
  const n6 = addNode(p.plan, { x: 4200, y: 2200 });

  addWall(p.plan, n0, n4, D);
  addWall(p.plan, n4, n1, D);
  addWall(p.plan, n1, n5, D);
  const wRightLow = addWall(p.plan, n5, n2, D)!;
  const wBottom = addWall(p.plan, n2, n3, D)!;
  const wLeft = addWall(p.plan, n3, n0, D)!;
  const wBathV = addWall(p.plan, n4, n6, D)!;
  addWall(p.plan, n6, n5, D);

  // Openings
  addWindow(p, wLeft, 1200, 1200);
  addWindow(p, wLeft, 3100, 1200);
  addWindow(p, wRightLow, 700, 1200);
  addDoor(p, wBottom, 450, 850, 'start', 'left');
  addDoor(p, wBathV, 1200, 750, 'start', 'right');

  // Bathroom (x=4250..6350, y=50..2150)
  placeFurniture(p, 'shower', 5900, 500, 0);
  placeFurniture(p, 'toilet', 5050, 380, 0);
  placeFurniture(p, 'vanity', 6110, 1650, Math.PI / 2, { width: 700, depth: 480, height: 850 });

  // Sleeping & living area
  placeFurniture(p, 'bed', 1100, 1050, 0, { width: 1400, depth: 2000, height: 950 });
  placeFurniture(p, 'nightstand', 2080, 250, 0);
  placeFurniture(p, 'sofa', 3200, 500, 0, { width: 1600, depth: 900, height: 800 });
  placeFurniture(p, 'coffee-table', 3200, 1450, 0);
  placeFurniture(p, 'desk', 6050, 3200, Math.PI / 2, { width: 1100, depth: 600, height: 740 });
  placeFurniture(p, 'office-chair', 5400, 3200, Math.PI / 2);

  // Kitchenette along bottom wall (facing up)
  placeFurniture(p, 'refrigerator', 450, 4800, Math.PI);
  placeFurniture(p, 'kitchen-sink', 1200, 4850, Math.PI);
  placeFurniture(p, 'cooker', 1900, 4850, Math.PI);
  placeFurniture(p, 'kitchen-base', 2500, 4850, Math.PI);

  // Wardrobe
  const wardrobe = CLOSET_TEMPLATES.find((t) => t.id === 'double')!.create();
  wardrobe.width = 1200;
  p.closets[wardrobe.id] = wardrobe;
  const cid = newId('i');
  p.instances[cid] = {
    id: cid,
    kind: 'closet',
    defId: wardrobe.id,
    x: 4000,
    y: 5150 - (wardrobe.depth + 18) / 2,
    rotation: Math.PI,
  };

  setRoomMeta(p, { x: 5200, y: 1200 }, { name: 'Bathroom', floor: 'tile-light', wallColor: '#d8e2ec' });
  setRoomMeta(p, { x: 2500, y: 2800 }, { name: 'Studio', floor: 'oak', wallColor: '#f3f1ec' });
  return p;
}

function createOneBed(): Project {
  const p = createEmptyProject('1-Bedroom Apartment');
  p.settings.wallHeight = D.height;
  // Outer 8800 x 6200
  const tl = addNode(p.plan, { x: 0, y: 0 });
  const tm = addNode(p.plan, { x: 5000, y: 0 });
  const tr = addNode(p.plan, { x: 8800, y: 0 });
  const rm = addNode(p.plan, { x: 8800, y: 3800 });
  const br = addNode(p.plan, { x: 8800, y: 6200 });
  const bm2 = addNode(p.plan, { x: 6300, y: 6200 });
  const bm1 = addNode(p.plan, { x: 5000, y: 6200 });
  const bl = addNode(p.plan, { x: 0, y: 6200 });
  const midL = addNode(p.plan, { x: 5000, y: 3800 });
  const midR = addNode(p.plan, { x: 6300, y: 3800 });

  const wTopL = addWall(p.plan, tl, tm, D)!;
  const wTopR = addWall(p.plan, tm, tr, D)!;
  const wBedR = addWall(p.plan, tr, rm, D)!;
  addWall(p.plan, rm, br, D);
  addWall(p.plan, br, bm2, D);
  const wHallB = addWall(p.plan, bm2, bm1, D)!;
  addWall(p.plan, bm1, bl, D);
  const wLeft = addWall(p.plan, bl, tl, D)!;

  addWall(p.plan, tm, midL, D);
  const wLivHall = addWall(p.plan, midL, bm1, D)!;
  const wHallBed = addWall(p.plan, midL, midR, D)!;
  addWall(p.plan, midR, rm, D);
  const wHallBath = addWall(p.plan, midR, bm2, D)!;

  // Openings
  addWindow(p, wTopL, 1200, 1800);
  addWindow(p, wLeft, 1000, 1400);
  addWindow(p, wTopR, 1200, 1400);
  addWindow(p, wBedR, 1200, 1200);
  addDoor(p, wHallB, 225, 850, 'end', 'left');
  addDoor(p, wLivHall, 550, 1100, 'start', 'left', 'opening');
  addDoor(p, wHallBed, 250, 800, 'start', 'right');
  addDoor(p, wHallBath, 800, 750, 'start', 'right');

  // Lowered ceiling bulkhead in hallway
  addCeilingZone(
    p.plan,
    rectPoints({ x: 5050, y: 3850 }, { x: 6250, y: 6150 }),
    2300,
    'Hall bulkhead',
  );

  // Living + Kitchen (left wing)
  placeFurniture(p, 'tv-stand', 250, 1650, -Math.PI / 2);
  placeFurniture(p, 'tv', 80, 1650, -Math.PI / 2);
  placeFurniture(p, 'rug', 2000, 1650, 0, { width: 2200, depth: 2800 });
  placeFurniture(p, 'coffee-table', 1450, 1650, Math.PI / 2);
  placeFurniture(p, 'sofa', 2500, 1650, Math.PI / 2);
  placeFurniture(p, 'plant', 320, 320, 0);

  placeFurniture(p, 'table', 3600, 3850, 0, { width: 1500, depth: 850, height: 750 });
  placeFurniture(p, 'chair', 3250, 3150, 0);
  placeFurniture(p, 'chair', 3950, 3150, 0);
  placeFurniture(p, 'chair', 3250, 4550, Math.PI);
  placeFurniture(p, 'chair', 3950, 4550, Math.PI);

  placeFurniture(p, 'refrigerator', 450, 5800, Math.PI);
  placeFurniture(p, 'kitchen-sink', 1200, 5850, Math.PI);
  placeFurniture(p, 'dishwasher', 1900, 5850, Math.PI);
  placeFurniture(p, 'cooker', 2500, 5850, Math.PI);
  placeFurniture(p, 'kitchen-base', 3100, 5850, Math.PI);
  placeFurniture(p, 'wall-cabinet', 1200, 5975, Math.PI);

  // Bedroom (top-right)
  placeFurniture(p, 'bed', 7725, 1950, Math.PI / 2);
  placeFurniture(p, 'nightstand', 8550, 820, Math.PI / 2);
  placeFurniture(p, 'nightstand', 8550, 3080, Math.PI / 2);
  const closet = CLOSET_TEMPLATES.find((t) => t.id === 'sliding')!.create();
  closet.width = 1600;
  closet.height = 2300;
  p.closets[closet.id] = closet;
  const cid = newId('i');
  p.instances[cid] = {
    id: cid,
    kind: 'closet',
    defId: closet.id,
    x: 6050,
    y: 50 + (closet.depth + 51) / 2,
    rotation: 0,
  };

  // Bathroom (bottom-right)
  placeFurniture(p, 'bathtub', 7900, 5775, Math.PI);
  placeFurniture(p, 'vanity', 7050, 4090, 0);
  placeFurniture(p, 'toilet', 8250, 4180, 0);

  setRoomMeta(p, { x: 2500, y: 2500 }, { name: 'Living & Kitchen', floor: 'oak', wallColor: '#f3f1ec' });
  setRoomMeta(p, { x: 7000, y: 1800 }, { name: 'Bedroom', floor: 'oak', wallColor: '#ebe4d6' });
  setRoomMeta(p, { x: 5600, y: 5000 }, { name: 'Hallway', floor: 'birch', wallColor: '#f3f1ec' });
  setRoomMeta(p, { x: 7500, y: 5000 }, { name: 'Bathroom', floor: 'tile-light', wallColor: '#d8e2ec' });
  return p;
}

function createTwoBed(): Project {
  const p = createEmptyProject('2-Bedroom Apartment');
  p.settings.wallHeight = D.height;
  // Outer 10800 x 7200
  const tl = addNode(p.plan, { x: 0, y: 0 });
  const tm = addNode(p.plan, { x: 6200, y: 0 });
  const tr = addNode(p.plan, { x: 10800, y: 0 });
  const rm1 = addNode(p.plan, { x: 10800, y: 3400 });
  const rm2 = addNode(p.plan, { x: 10800, y: 5100 });
  const br = addNode(p.plan, { x: 10800, y: 7200 });
  const bm2 = addNode(p.plan, { x: 7700, y: 7200 });
  const bm1 = addNode(p.plan, { x: 6200, y: 7200 });
  const bl = addNode(p.plan, { x: 0, y: 7200 });

  const htl = addNode(p.plan, { x: 6200, y: 3400 });
  const htr = addNode(p.plan, { x: 7700, y: 3400 });
  const hbr = addNode(p.plan, { x: 7700, y: 5100 });

  const wTopL = addWall(p.plan, tl, tm, D)!;
  const wTopR = addWall(p.plan, tm, tr, D)!;
  const wBed1R = addWall(p.plan, tr, rm1, D)!;
  addWall(p.plan, rm1, rm2, D);
  const wBed2R = addWall(p.plan, rm2, br, D)!;
  const wBed2B = addWall(p.plan, br, bm2, D)!;
  const wHallB = addWall(p.plan, bm2, bm1, D)!;
  const wBotL = addWall(p.plan, bm1, bl, D)!;
  const wLeft = addWall(p.plan, bl, tl, D)!;

  addWall(p.plan, tm, htl, D);
  const wLivHall = addWall(p.plan, htl, bm1, D)!;
  const wHallBed1 = addWall(p.plan, htl, htr, D)!;
  addWall(p.plan, htr, rm1, D);
  const wHallBath = addWall(p.plan, htr, hbr, D)!;
  addWall(p.plan, hbr, rm2, D);
  const wHallBed2 = addWall(p.plan, hbr, bm2, D)!;

  // Openings
  addWindow(p, wTopL, 3800, 1600);
  addDoor(p, wLeft, 1200, 2200, 'start', 'left', 'sliding');
  addWindow(p, wBotL, 2600, 1800);
  addWindow(p, wTopR, 1400, 1400);
  addWindow(p, wBed1R, 1000, 1200);
  addWindow(p, wBed2R, 500, 1100);
  addWindow(p, wBed2B, 900, 1200);
  addDoor(p, wHallB, 325, 850, 'end', 'left');
  addDoor(p, wLivHall, 500, 1200, 'start', 'left', 'opening');
  addDoor(p, wHallBed1, 350, 800, 'start', 'right');
  addDoor(p, wHallBath, 450, 750, 'start', 'right');
  addDoor(p, wHallBed2, 600, 800, 'start', 'right');

  // Kitchen (top-left)
  placeFurniture(p, 'refrigerator', 450, 400, 0);
  placeFurniture(p, 'kitchen-sink', 1250, 350, 0);
  placeFurniture(p, 'dishwasher', 1950, 350, 0);
  placeFurniture(p, 'cooker', 2550, 350, 0);
  placeFurniture(p, 'kitchen-base', 3150, 350, 0);
  placeFurniture(p, 'kitchen-island', 2000, 1900, 0);

  // Dining & Living (left wing)
  placeFurniture(p, 'table', 4750, 1750, 0, { width: 1600, depth: 900, height: 750 });
  placeFurniture(p, 'chair', 4350, 1050, 0);
  placeFurniture(p, 'chair', 5150, 1050, 0);
  placeFurniture(p, 'chair', 4350, 2450, Math.PI);
  placeFurniture(p, 'chair', 5150, 2450, Math.PI);

  placeFurniture(p, 'tv-stand', 3100, 6950, Math.PI);
  placeFurniture(p, 'tv', 3100, 7120, Math.PI);
  placeFurniture(p, 'rug', 3100, 5350, 0, { width: 2800, depth: 2000 });
  placeFurniture(p, 'coffee-table', 3100, 5850, Math.PI);
  placeFurniture(p, 'sectional', 3100, 4550, 0);

  // Master Bedroom (top-right)
  placeFurniture(p, 'bed', 9725, 1700, Math.PI / 2);
  placeFurniture(p, 'nightstand', 10550, 580, Math.PI / 2);
  placeFurniture(p, 'nightstand', 10550, 2820, Math.PI / 2);
  const masterCloset = CLOSET_TEMPLATES.find((t) => t.id === 'sliding')!.create();
  masterCloset.width = 1800;
  p.closets[masterCloset.id] = masterCloset;
  const cid = newId('i');
  p.instances[cid] = {
    id: cid,
    kind: 'closet',
    defId: masterCloset.id,
    x: 7400,
    y: 50 + (masterCloset.depth + 51) / 2,
    rotation: 0,
  };

  // Bathroom (middle-right)
  placeFurniture(p, 'shower', 10300, 3900, 0);
  placeFurniture(p, 'vanity', 9100, 3690, 0);
  placeFurniture(p, 'toilet', 8100, 3780, 0);

  // Study / Bedroom 2 (bottom-right)
  placeFurniture(p, 'desk', 9050, 5500, 0);
  placeFurniture(p, 'office-chair', 9050, 6180, Math.PI);
  placeFurniture(p, 'bookshelf', 10590, 6150, Math.PI / 2, { width: 1000, depth: 320, height: 2000 });

  setRoomMeta(p, { x: 3000, y: 3500 }, { name: 'Living & Kitchen', floor: 'oak', wallColor: '#f3f1ec' });
  setRoomMeta(p, { x: 8500, y: 1800 }, { name: 'Master bedroom', floor: 'carpet-warm', wallColor: '#ebe4d6' });
  setRoomMeta(p, { x: 6900, y: 5000 }, { name: 'Hallway', floor: 'birch', wallColor: '#f3f1ec' });
  setRoomMeta(p, { x: 9200, y: 4200 }, { name: 'Bathroom', floor: 'tile-slate', wallColor: '#d8e2ec' });
  setRoomMeta(p, { x: 9200, y: 6100 }, { name: 'Study', floor: 'birch', wallColor: '#d7e0d4' });
  return p;
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: 'blank', label: 'Blank canvas', subtitle: 'Start from an empty plan', create: () => createEmptyProject('Untitled project') },
  {
    id: 'bedroom',
    label: 'Bedroom with niche',
    subtitle: '15 m² · starter layout',
    create: () => {
      const p = createSampleProject();
      setRoomMeta(p, { x: 2000, y: 1800 }, { name: 'Bedroom', floor: 'oak' });
      return p;
    },
  },
  { id: 'l-living', label: 'L-shaped living', subtitle: '38 m² · lounge & dining', create: createLLiving },
  { id: 'studio', label: 'Studio apartment', subtitle: '32 m² · open plan + bath', create: createStudio },
  { id: 'one-bed', label: '1-Bedroom apartment', subtitle: '52 m² · bulkhead + suite', create: createOneBed },
  { id: 'two-bed', label: '2-Bedroom apartment', subtitle: '76 m² · full home layout', create: createTwoBed },
];

// Keep helper referenced to satisfy unused-local checks even if all templates create custom shapes.
export { addRectRoom };
