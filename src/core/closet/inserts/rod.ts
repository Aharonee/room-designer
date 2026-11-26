import type { InsertType } from '../types';

export const rodInsert: InsertType = {
  id: 'rod',
  label: 'Hanging rod',
  description: 'Clothes rail near the top of the section',
  params: [{ key: 'drop', label: 'Distance from top', kind: 'length', min: 30, max: 200, default: 60 }],
  build({ box, params }) {
    const y = box.y + box.h - (params.drop as number);
    const z = box.z + box.d / 2;
    const issues = [];
    if (box.h < 900)
      issues.push({
        level: 'warning' as const,
        message: `Hanging space ${Math.round(box.h)} mm — under 900 mm is too low for most garments`,
      });
    else if (box.h < 1500)
      issues.push({
        level: 'warning' as const,
        message: 'Hanging space under 1500 mm fits shirts/jackets only',
      });
    if (box.d < 500)
      issues.push({
        level: 'warning' as const,
        message: `Depth ${Math.round(box.d)} mm — hangers need about 500 mm`,
      });
    if (box.w > 1200) issues.push({ level: 'warning' as const, message: 'Rod span over 1200 mm may sag' });
    return {
      solids: [
        {
          shape: 'cylinder',
          from: [box.x, y, z],
          to: [box.x + box.w, y, z],
          radius: 12,
          color: '#b9bcc0',
          tag: 'rod',
        },
      ],
      hardware: [
        { id: 'rod', qty: box.w / 1000 },
        { id: 'rod-support', qty: 2 },
      ],
      issues,
    };
  },
};
