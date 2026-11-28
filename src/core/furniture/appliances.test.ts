import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '../model/defaults';
import type { Instance, Project } from '../model/schema';
import { defaultParams } from '../params';
import { checkFit } from '../placement/fit';
import { instanceFootprint } from '../placement/footprint';
import { computePlanGeometry } from '../plan/geometry';
import { addRectRoom } from '../plan/ops';
import { APPLIANCES } from './appliances';
import { getFurnitureType } from './catalog';

function place(
  p: Project,
  id: string,
  type: string,
  x: number,
  y: number,
  over: Record<string, number> = {},
) {
  const t = getFurnitureType(type)!;
  const inst: Instance = {
    id,
    kind: 'furniture',
    type,
    params: { ...(defaultParams(t.params) as Record<string, number>), ...over },
    color: t.color,
    x,
    y,
    rotation: 0,
  };
  p.instances[id] = inst;
  return inst;
}
function room() {
  const p = createEmptyProject();
  addRectRoom(p.plan, { x: 0, y: 0 }, 4000, 3000, { thickness: 100, height: 2600 });
  return p;
}
const messages = (p: Project, inst: Instance) =>
  checkFit(p, computePlanGeometry(p.plan), inst).map((i) => i.message);

describe('appliances', () => {
  it('are all in the catalog and build solids at their default size', () => {
    for (const a of APPLIANCES) {
      const t = getFurnitureType(a.id)!;
      expect(t.category).toBe('Appliances');
      expect(t.build(defaultParams(t.params), t.color).length).toBeGreaterThan(0);
    }
  });

  it('a wall-mounted TV above a TV stand is not an overlap', () => {
    const p = room();
    const stand = place(p, 's', 'tv-stand', 2000, 50 + 200);
    const tv = place(p, 't', 'tv', 2000, 50 + 30);
    expect(instanceFootprint(p, tv)).toMatchObject({ bottom: 1000, h: 1710 });
    expect(messages(p, tv)).toEqual([]);
    expect(messages(p, stand)).toEqual([]);
    // Lowered to the stand's height, it collides.
    p.instances.t = { ...tv, params: { ...tv.params, elevation: 300 } } as Instance;
    expect(messages(p, p.instances.t!)).toContain('Overlaps TV stand');
  });

  it('a dryer stacked on a washer fits, and its top counts against the ceiling', () => {
    const p = room();
    place(p, 'w', 'washing-machine', 1000, 50 + 300);
    const dryer = place(p, 'd', 'dryer', 1000, 50 + 300, { elevation: 850 });
    expect(messages(p, dryer)).toEqual([]);
    const high = place(p, 'd', 'dryer', 1000, 50 + 300, { elevation: 1900 });
    expect(messages(p, high).some((m) => m.startsWith('Taller than the ceiling (2600 mm) by 150 mm'))).toBe(
      true,
    );
  });

  it('a refrigerator needs room to open its door', () => {
    const p = room();
    const fridge = place(p, 'f', 'refrigerator', 1000, 50 + 350);
    place(p, 'c', 'chair', 1000, 50 + 700 + 300);
    expect(messages(p, fridge)).toContain('Not enough space in front to open doors/drawers');
  });
});
