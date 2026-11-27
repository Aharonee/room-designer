import type { InsertType, Panel } from '../types';

export const drawersInsert: InsertType = {
  id: 'drawers',
  label: 'Drawers',
  description: 'Stack of equal-height drawers',
  params: [
    { key: 'count', label: 'Drawers', kind: 'int', min: 1, max: 10, default: 3 },
    { key: 'handles', label: 'Handles', kind: 'bool', default: true },
  ],
  build({ box, params, t, boardMaterial, frontMaterial, backMaterial, frontZ, carcass, behindDoor }) {
    const n = params.count as number;
    const gap = 3;
    const panels: Omit<Panel, 'id'>[] = [];
    const solids = [];
    // Front area: full overlay on the front plane, or inset behind a door.
    const fx0 = behindDoor
      ? box.x + 2
      : Math.max(carcass.x - t, box.x - (box.x <= carcass.x + 0.5 ? t : t / 2));
    const fx1 = behindDoor
      ? box.x + box.w - 2
      : Math.min(
          carcass.x + carcass.w + t,
          box.x + box.w + (box.x + box.w >= carcass.x + carcass.w - 0.5 ? t : t / 2),
        );
    const fy0 = behindDoor ? box.y : box.y - (box.y <= carcass.y + 0.5 ? t : t / 2);
    const fy1 = behindDoor
      ? box.y + box.h
      : box.y + box.h + (box.y + box.h >= carcass.y + carcass.h - 0.5 ? t : t / 2);
    const INSET_GAP = 25; // free space between inset drawer fronts and the door
    const fz = behindDoor ? frontZ - t - INSET_GAP : frontZ;
    // Behind a door the handle has to stay clear of the closed door.
    const handleOut = behindDoor ? INSET_GAP - 6 - 5 : 25;
    const fh = (fy1 - fy0) / n;
    const bodyDepth = Math.max(250, Math.floor((box.d - (behindDoor ? t + 35 : 10)) / 50) * 50);
    for (let i = 0; i < n; i++) {
      const y0 = fy0 + fh * i + gap / 2;
      const h = fh - gap;
      panels.push({
        name: 'Drawer front',
        role: 'drawer-front',
        material: frontMaterial,
        box: { x: fx0 + gap / 2, y: y0, z: fz, w: fx1 - fx0 - gap, h, d: t },
      });
      // The body sits inside the section even when the overlay front extends past it.
      const by = Math.max(box.y + 3, y0 + 15);
      const bh = Math.max(60, Math.min(h - 50, box.y + box.h - by - 5));
      const bz = fz - bodyDepth;
      const bw = box.w - 26; // 13 mm runner clearance each side
      const bx = box.x + 13;
      panels.push(
        {
          name: 'Drawer side',
          role: 'drawer-body',
          material: boardMaterial,
          box: { x: bx, y: by, z: bz, w: t, h: bh, d: bodyDepth },
        },
        {
          name: 'Drawer side',
          role: 'drawer-body',
          material: boardMaterial,
          box: { x: bx + bw - t, y: by, z: bz, w: t, h: bh, d: bodyDepth },
        },
        {
          name: 'Drawer back',
          role: 'drawer-body',
          material: boardMaterial,
          box: { x: bx + t, y: by, z: bz, w: bw - 2 * t, h: bh, d: t },
        },
        {
          name: 'Drawer bottom',
          role: 'drawer-body',
          material: backMaterial,
          box: { x: bx, y: by - 3, z: bz, w: bw, h: 3, d: bodyDepth },
        },
      );
      if (params.handles) {
        const hx = fx0 + (fx1 - fx0) / 2;
        const hy = y0 + h / 2;
        solids.push({
          shape: 'cylinder' as const,
          from: [hx - 64, hy, fz + t + handleOut] as [number, number, number],
          to: [hx + 64, hy, fz + t + handleOut] as [number, number, number],
          radius: 6,
          color: '#9a9da1',
          tag: 'handle',
        });
      }
    }
    const issues = [];
    if (box.w > 1000)
      issues.push({ level: 'warning' as const, message: 'Drawers wider than 1000 mm are not recommended' });
    if (fh < 100)
      issues.push({
        level: 'warning' as const,
        message: `Drawer fronts ${Math.round(fh)} mm high are very low`,
      });
    if (box.d < 300)
      issues.push({ level: 'error' as const, message: 'Too shallow for drawers (min 300 mm)' });
    return {
      panels,
      solids,
      hardware: [
        { id: 'drawer-runner', qty: n },
        ...(params.handles ? [{ id: 'handle' as const, qty: n }] : []),
      ],
      issues,
      pullOut: bodyDepth,
    };
  },
};
