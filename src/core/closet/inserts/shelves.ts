import type { InsertType } from '../types';

export const shelvesInsert: InsertType = {
  id: 'shelves',
  label: 'Shelves',
  description: 'Evenly spaced adjustable shelves',
  params: [
    { key: 'count', label: 'Shelves', kind: 'int', min: 1, max: 20, default: 3 },
    { key: 'setback', label: 'Front setback', kind: 'length', min: 0, max: 200, default: 20 },
  ],
  build({ box, params, t, boardMaterial }) {
    const n = params.count as number;
    const setback = params.setback as number;
    const gap = (box.h - n * t) / (n + 1);
    const issues = [];
    if (gap < 150)
      issues.push({
        level: 'warning' as const,
        message: `Shelf spacing ${Math.round(gap)} mm is under 150 mm`,
      });
    if (box.w > 1000)
      issues.push({ level: 'warning' as const, message: 'Shelves wider than 1000 mm may sag' });
    const panels = Array.from({ length: n }, (_, i) => ({
      name: 'Shelf',
      role: 'shelf' as const,
      material: boardMaterial,
      box: {
        x: box.x,
        y: box.y + gap * (i + 1) + t * i,
        z: box.z,
        w: box.w,
        h: t,
        d: Math.max(50, box.d - setback),
      },
    }));
    return { panels, hardware: [{ id: 'shelf-pin', qty: 4 * n }], issues };
  },
};
