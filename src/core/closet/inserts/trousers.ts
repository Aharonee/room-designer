import type { Solid } from '../../solids';
import type { InsertType } from '../types';

/** Pull-out trouser rack: a frame with bars running front to back. */
export const trouserRackInsert: InsertType = {
  id: 'trousers',
  label: 'Trouser rack',
  description: 'Pull-out frame with hanging bars',
  params: [{ key: 'drop', label: 'Distance from top', kind: 'length', min: 30, max: 300, default: 80 }],
  build({ box, params }) {
    const y = box.y + box.h - (params.drop as number);
    const depth = Math.max(300, Math.floor((box.d - 30) / 50) * 50);
    const z0 = box.z + box.d - depth - 10;
    const x0 = box.x + 13;
    const x1 = box.x + box.w - 13;
    const bars = Math.max(2, Math.floor((x1 - x0) / 45));
    const solids: Solid[] = [
      { shape: 'box', min: [x0, y - 10, z0], size: [x1 - x0, 20, 20], color: '#9a9da1', tag: 'rack' },
      {
        shape: 'box',
        min: [x0, y - 10, z0 + depth - 20],
        size: [x1 - x0, 20, 20],
        color: '#9a9da1',
        tag: 'rack',
      },
    ];
    for (let i = 0; i < bars; i++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / bars;
      solids.push({
        shape: 'cylinder',
        from: [x, y, z0],
        to: [x, y, z0 + depth],
        radius: 5,
        color: '#b9bcc0',
        tag: 'rod',
      });
    }
    const issues = [];
    if (box.h < 650)
      issues.push({
        level: 'warning' as const,
        message: `Only ${Math.round(box.h)} mm high — folded trousers need about 650 mm`,
      });
    if (box.w < 300)
      issues.push({ level: 'error' as const, message: 'Too narrow for a trouser rack (min 300 mm)' });
    return { solids, hardware: [{ id: 'trouser-rack', qty: 1 }], issues, pullOut: depth };
  },
};
