/**
 * Built-in furniture. Add a new piece by appending a `FurnitureType` here.
 */
import { box, cyl } from '../solids';
import type { ParamDef } from '../params';
import { APPLIANCES } from './appliances';
import type { FurnitureType } from './types';

const dims = (w: number, d: number, h: number): ParamDef[] => [
  { key: 'width', label: 'Width', kind: 'length', min: 200, max: 4000, default: w },
  { key: 'depth', label: 'Depth', kind: 'length', min: 200, max: 4000, default: d },
  { key: 'height', label: 'Height', kind: 'length', min: 5, max: 2500, default: h },
];
const n = (v: unknown) => v as number;

const shade = (hex: string, f: number) => {
  const c = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

export const FURNITURE_TYPES: FurnitureType[] = [
  {
    id: 'bed',
    label: 'Bed',
    category: 'Bedroom',
    color: '#8a7560',
    params: dims(1600, 2050, 450),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      return [
        box([-w / 2, 0, -d / 2], [w, h - 200, d], c),
        box([-w / 2 + 20, h - 200, -d / 2 + 80], [w - 40, 200, d - 100], '#f4f2ee'),
        box([-w / 2, 0, -d / 2], [w, h + 500, 80], shade(c, 0.85)),
        box([-w / 2 + 80, h, -d / 2 + 120], [w / 2 - 120, 120, 450], '#ffffff'),
        box([40, h, -d / 2 + 120], [w / 2 - 120, 120, 450], '#ffffff'),
        box([-w / 2 + 15, h - 10, -d / 2 + 700], [w - 30, 40, d - 720], '#b8c4d6'),
      ];
    },
  },
  {
    id: 'nightstand',
    label: 'Nightstand',
    category: 'Bedroom',
    color: '#c8a27a',
    params: dims(450, 400, 550),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      return [
        box([-w / 2, 0, -d / 2], [w, h, d], c),
        box([-w / 2 + 20, h * 0.45, d / 2], [w - 40, h * 0.4, 5], shade(c, 1.1)),
      ];
    },
  },
  {
    id: 'sofa',
    label: 'Sofa',
    category: 'Living',
    color: '#6b7b8c',
    params: dims(2000, 900, 800),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const arm = 180;
      return [
        box([-w / 2, 0, -d / 2], [w, 420, d], shade(c, 0.9)),
        box([-w / 2 + arm, 420, -d / 2 + 200], [w - 2 * arm, 60, d - 200], c),
        box([-w / 2, 0, -d / 2], [w, h, 200], c),
        box([-w / 2, 0, -d / 2], [arm, 620, d], shade(c, 0.95)),
        box([w / 2 - arm, 0, -d / 2], [arm, 620, d], shade(c, 0.95)),
      ];
    },
  },
  {
    id: 'armchair',
    label: 'Armchair',
    category: 'Living',
    color: '#9a6b4f',
    params: dims(850, 850, 850),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      return [
        box([-w / 2, 0, -d / 2], [w, 440, d], shade(c, 0.9)),
        box([-w / 2, 0, -d / 2], [w, h, 180], c),
        box([-w / 2, 0, -d / 2], [150, 620, d], c),
        box([w / 2 - 150, 0, -d / 2], [150, 620, d], c),
      ];
    },
  },
  {
    id: 'coffee-table',
    label: 'Coffee table',
    category: 'Living',
    color: '#b08b62',
    params: dims(1100, 600, 420),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      return [
        box([-w / 2, h - 40, -d / 2], [w, 40, d], c),
        box([-w / 2 + 40, 0, -d / 2 + 40], [w - 80, h - 40, d - 80], shade(c, 0.75)),
      ];
    },
  },
  {
    id: 'tv-stand',
    label: 'TV stand',
    category: 'Living',
    color: '#7d6a58',
    params: dims(1800, 400, 500),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      return [
        box([-w / 2, 60, -d / 2], [w, h - 60, d], c),
        box([-w / 2 + 40, 0, -d / 2 + 40], [w - 80, 60, d - 80], shade(c, 0.7)),
        box([-w / 2 + 20, 90, d / 2], [w / 2 - 30, h - 120, 4], shade(c, 1.1)),
        box([10, 90, d / 2], [w / 2 - 30, h - 120, 4], shade(c, 1.1)),
      ];
    },
  },
  {
    id: 'rug',
    label: 'Rug',
    category: 'Decor',
    color: '#c9b9a3',
    params: dims(2000, 1400, 10),
    build(p, c) {
      return [box([-n(p.width) / 2, 0, -n(p.depth) / 2], [n(p.width), n(p.height), n(p.depth)], c)];
    },
  },
  {
    id: 'table',
    label: 'Dining table',
    category: 'Dining',
    color: '#a98258',
    params: dims(1600, 900, 750),
    clearance: 700,
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const leg = 60;
      const legs = [
        [-w / 2 + 40, -d / 2 + 40],
        [w / 2 - 40 - leg, -d / 2 + 40],
        [-w / 2 + 40, d / 2 - 40 - leg],
        [w / 2 - 40 - leg, d / 2 - 40 - leg],
      ].map(([x, z]) => box([x!, 0, z!], [leg, h - 30, leg], shade(c, 0.8)));
      return [box([-w / 2, h - 30, -d / 2], [w, 30, d], c), ...legs];
    },
  },
  {
    id: 'chair',
    label: 'Chair',
    category: 'Dining',
    color: '#5f5f5f',
    params: dims(450, 500, 850),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const leg = 30;
      return [
        box([-w / 2, 430, -d / 2], [w, 30, d], c),
        box([-w / 2, 460, -d / 2], [w, h - 460, 25], c),
        ...[
          [-w / 2, -d / 2],
          [w / 2 - leg, -d / 2],
          [-w / 2, d / 2 - leg],
          [w / 2 - leg, d / 2 - leg],
        ].map(([x, z]) => box([x!, 0, z!], [leg, 430, leg], shade(c, 0.7))),
      ];
    },
  },
  {
    id: 'desk',
    label: 'Desk',
    category: 'Office',
    color: '#d9d4cc',
    params: dims(1400, 700, 740),
    clearance: 700,
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      return [
        box([-w / 2, h - 25, -d / 2], [w, 25, d], c),
        box([-w / 2, 0, -d / 2], [25, h - 25, d], shade(c, 0.8)),
        box([w / 2 - 25, 0, -d / 2], [25, h - 25, d], shade(c, 0.8)),
        box([-w / 2 + 25, h - 300, -d / 2], [w - 50, 275, 18], shade(c, 0.9)),
      ];
    },
  },
  {
    id: 'plant',
    label: 'Plant',
    category: 'Decor',
    color: '#4f7f4a',
    params: dims(400, 400, 1200),
    build(p, c) {
      const [w, h] = [n(p.width), n(p.height)];
      return [
        cyl([0, 0, 0], [0, h * 0.3, 0], w * 0.35, '#b5653f'),
        cyl([0, h * 0.3, 0], [0, h, 0], w / 2, c),
      ];
    },
  },
];

FURNITURE_TYPES.push(...APPLIANCES);

const byId = new Map(FURNITURE_TYPES.map((t) => [t.id, t]));
export const getFurnitureType = (id: string): FurnitureType | undefined => byId.get(id);
