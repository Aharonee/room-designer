import type { Solid } from '../../solids';
import type { InsertType } from '../types';

const WIRE = '#c3c7cc';

/** Pull-out wire baskets on runners. Bought in, so they appear as hardware, not in the cut list. */
export const basketsInsert: InsertType = {
  id: 'baskets',
  label: 'Pull-out baskets',
  description: 'Wire baskets on runners',
  params: [
    { key: 'count', label: 'Baskets', kind: 'int', min: 1, max: 8, default: 3 },
    { key: 'basketHeight', label: 'Basket height', kind: 'length', min: 80, max: 400, default: 180 },
  ],
  build({ box, params }) {
    const n = params.count as number;
    const bh = params.basketHeight as number;
    const pitch = box.h / n;
    const depth = Math.max(250, Math.floor((box.d - 30) / 50) * 50);
    const w = box.w - 26;
    const x = box.x + 13;
    const z = box.z + box.d - depth - 10;
    const wall = 4;
    const solids: Solid[] = [];
    for (let i = 0; i < n; i++) {
      const y = box.y + pitch * i + Math.max(20, (pitch - bh) / 2);
      solids.push(
        { shape: 'box', min: [x, y, z], size: [w, wall, depth], color: WIRE, tag: 'basket' },
        { shape: 'box', min: [x, y, z], size: [wall, bh, depth], color: WIRE, tag: 'basket' },
        { shape: 'box', min: [x + w - wall, y, z], size: [wall, bh, depth], color: WIRE, tag: 'basket' },
        { shape: 'box', min: [x, y, z], size: [w, bh, wall], color: WIRE, tag: 'basket' },
        { shape: 'box', min: [x, y, z + depth - wall], size: [w, bh, wall], color: WIRE, tag: 'basket' },
      );
    }
    const issues = [];
    if (pitch < bh + 40)
      issues.push({
        level: 'warning' as const,
        message: `Baskets need ${Math.round(bh + 40)} mm each; only ${Math.round(pitch)} mm available`,
      });
    if (box.d < 350)
      issues.push({ level: 'warning' as const, message: 'Under 350 mm deep — few basket sizes will fit' });
    return { solids, hardware: [{ id: 'pull-out-basket', qty: n }], issues, pullOut: depth };
  },
};
