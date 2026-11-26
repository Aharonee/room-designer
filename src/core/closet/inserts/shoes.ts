import type { Solid } from '../../solids';
import type { InsertType } from '../types';

/** Shelves with a heel rail along the front so shoes don't slide off. */
export const shoeShelvesInsert: InsertType = {
  id: 'shoes',
  label: 'Shoe shelves',
  description: 'Shelves with a front heel rail',
  params: [
    { key: 'count', label: 'Shelves', kind: 'int', min: 1, max: 12, default: 4 },
    { key: 'setback', label: 'Front setback', kind: 'length', min: 0, max: 200, default: 30 },
  ],
  build({ box, params, t, boardMaterial }) {
    const n = params.count as number;
    const setback = params.setback as number;
    const gap = (box.h - n * t) / (n + 1);
    const depth = Math.max(50, box.d - setback);
    const panels = [];
    const solids: Solid[] = [];
    for (let i = 0; i < n; i++) {
      const y = box.y + gap * (i + 1) + t * i;
      panels.push({
        name: 'Shoe shelf',
        role: 'shelf' as const,
        material: boardMaterial,
        box: { x: box.x, y, z: box.z, w: box.w, h: t, d: depth },
      });
      const ry = y + t + 45;
      const rz = box.z + depth - 15;
      solids.push({
        shape: 'cylinder',
        from: [box.x, ry, rz],
        to: [box.x + box.w, ry, rz],
        radius: 6,
        color: '#b9bcc0',
        tag: 'rod',
      });
    }
    const issues = [];
    if (gap < 140)
      issues.push({
        level: 'warning' as const,
        message: `Shoe shelf spacing ${Math.round(gap)} mm — under 140 mm fits only flat shoes`,
      });
    if (box.d < 300)
      issues.push({ level: 'warning' as const, message: 'Under 300 mm deep — most shoes need 300 mm' });
    return {
      panels,
      solids,
      hardware: [
        { id: 'shelf-pin', qty: 4 * n },
        { id: 'rod', qty: (n * box.w) / 1000 },
        { id: 'rod-support', qty: 2 * n },
      ],
      issues,
    };
  },
};
