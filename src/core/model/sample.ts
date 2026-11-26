/** The starter project shown on first visit: a bedroom with a wardrobe niche. */
import { CLOSET_TEMPLATES } from '../closet/templates';
import { getFurnitureType } from '../furniture/catalog';
import { newId } from '../id';
import { defaultParams } from '../params';
import { addRectRoom, insertNiche } from '../plan/ops';
import { createEmptyProject } from './defaults';
import type { Project } from './schema';

export function createSampleProject(): Project {
  const p = createEmptyProject('My bedroom');
  const d = { thickness: p.settings.wallThickness, height: p.settings.wallHeight };
  const [n0, n1, n2, n3] = addRectRoom(p.plan, { x: 0, y: 0 }, 4200, 3600, d) as [
    string,
    string,
    string,
    string,
  ];
  const wallBetween = (a: string, b: string) =>
    Object.entries(p.plan.walls).find(([, w]) => w.a === a && w.b === b)![0];
  const top = wallBetween(n0, n1);
  const right = wallBetween(n1, n2);
  const bottom = wallBetween(n2, n3);

  p.plan.walls[right]!.features.push({
    id: newId('f'),
    type: 'window',
    offset: 1200,
    width: 1200,
    height: 1300,
    sill: 850,
  });
  p.plan.walls[bottom]!.features.push({
    id: newId('f'),
    type: 'door',
    offset: 400,
    width: 800,
    height: 2050,
    hinge: 'start',
    swing: 'left',
  });
  // 1300 mm centre-line niche → exactly 1200 mm clear inside, 600 mm deep.
  insertNiche(p.plan, top, 1500, 1300, 600, -1);

  const wardrobe = CLOSET_TEMPLATES.find((t) => t.id === 'double')!.create();
  p.closets[wardrobe.id] = wardrobe;
  const depth = wardrobe.depth + 18;
  const place = (inst: Project['instances'][string]) => (p.instances[inst.id] = inst);
  place({ id: newId('i'), kind: 'closet', defId: wardrobe.id, x: 1500, y: -550 + depth / 2, rotation: 0 });

  const furniture = (type: string, x: number, y: number, rotation: number) => {
    const t = getFurnitureType(type)!;
    place({
      id: newId('i'),
      kind: 'furniture',
      type,
      params: defaultParams(t.params) as Record<string, number>,
      color: t.color,
      x,
      y,
      rotation,
    });
  };
  furniture('bed', 50 + 2050 / 2, 2300, -Math.PI / 2);
  furniture('nightstand', 50 + 200, 1250, -Math.PI / 2);
  furniture('rug', 2300, 2300, 0);
  return p;
}
