/**
 * Built-in furniture. Add a new piece by appending a `FurnitureType` here.
 */
import { box, cyl } from '../solids';
import type { ParamDef } from '../params';
import { APPLIANCES } from './appliances';
import { FIXTURES } from './fixtures';
import type { FurnitureType } from './types';

const dims = (w: number, d: number, h: number, minH = 100): ParamDef[] => [
  { key: 'width', label: 'Width', kind: 'length', min: 200, max: 4000, default: w },
  { key: 'depth', label: 'Depth', kind: 'length', min: 200, max: 4000, default: d },
  { key: 'height', label: 'Height', kind: 'length', min: minH, max: 2500, default: h },
];
const elevDims = (w: number, d: number, h: number, elevation: number): ParamDef[] => [
  ...dims(w, d, h),
  { key: 'elevation', label: 'Height above floor', kind: 'length', min: 0, max: 2500, default: elevation },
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
    params: dims(1600, 2050, 950),
    presets: [
      { label: 'Single', params: { width: 900, depth: 2000 } },
      { label: 'Double', params: { width: 1400, depth: 2000 } },
      { label: 'Queen', params: { width: 1600, depth: 2050 } },
      { label: 'King', params: { width: 1800, depth: 2050 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const mattressTop = Math.min(480, Math.max(2, Math.round(h * 0.47)));
      const baseH = Math.max(1, Math.round(mattressTop * 0.55));
      const mattH = Math.max(1, mattressTop - baseH);
      const headD = Math.min(80, d * 0.15);
      const pillowD = Math.min(450, Math.max(40, (d - headD) * 0.28));
      const pillowH = Math.min(110, Math.max(1, h - mattressTop));
      const blanketZ = headD + pillowD + 40;
      const blanketD = Math.max(20, d - blanketZ - 20);
      const solids = [
        box([-w / 2, 0, -d / 2], [w, baseH, d], c),
        box([-w / 2 + 15, baseH, -d / 2 + headD], [Math.max(20, w - 30), mattH, Math.max(40, d - headD - 15)], '#f4f2ee'),
        box([-w / 2, 0, -d / 2], [w, h, headD], shade(c, 0.85)),
      ];
      if (w >= 1100) {
        const pw = Math.max(40, w / 2 - 100);
        solids.push(
          box([-w / 2 + 60, mattressTop, -d / 2 + headD + 30], [pw, pillowH, pillowD], '#ffffff'),
          box([40, mattressTop, -d / 2 + headD + 30], [pw, pillowH, pillowD], '#ffffff'),
        );
      } else {
        solids.push(
          box([-w / 2 + 60, mattressTop, -d / 2 + headD + 30], [Math.max(40, w - 120), pillowH, pillowD], '#ffffff'),
        );
      }
      if (d > blanketZ + 40) {
        const blanketY = Math.max(0, mattressTop - Math.min(5, mattressTop));
        solids.push(
          box(
            [-w / 2 + 12, blanketY, -d / 2 + blanketZ],
            [Math.max(20, w - 24), Math.min(35, Math.max(1, h - blanketY)), blanketD],
            '#b8c4d6',
          ),
        );
      }
      return solids;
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
        box([-w / 2 + 20, h * 0.45, d / 2], [Math.max(20, w - 40), h * 0.4, 5], shade(c, 1.1)),
      ];
    },
  },
  {
    id: 'dresser',
    label: 'Dresser',
    category: 'Bedroom',
    color: '#c2ab90',
    params: dims(1200, 480, 850),
    clearance: 500,
    presets: [
      { label: '80 cm', params: { width: 800, depth: 480, height: 850 } },
      { label: '120 cm', params: { width: 1200, depth: 480, height: 850 } },
      { label: '160 cm', params: { width: 1600, depth: 480, height: 850 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const rows = 3;
      const rowH = (h - 60) / rows;
      return [
        box([-w / 2, 0, -d / 2], [w, h, Math.max(20, d - 16)], c),
        ...Array.from({ length: rows }, (_, i) =>
          box(
            [-w / 2 + 10, 40 + i * rowH + 4, d / 2 - 16],
            [Math.max(20, w - 20), Math.max(12, rowH - 8), 16],
            shade(c, 1.07),
          ),
        ),
      ];
    },
  },
  {
    id: 'sofa',
    label: 'Sofa',
    category: 'Living',
    color: '#6b7b8c',
    params: dims(2000, 900, 800),
    presets: [
      { label: '2-seat', params: { width: 1600, depth: 900, height: 800 } },
      { label: '3-seat', params: { width: 2000, depth: 900, height: 800 } },
      { label: '4-seat', params: { width: 2400, depth: 950, height: 820 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const arm = Math.min(180, Math.round(w * 0.14));
      const backD = Math.min(200, Math.round(d * 0.26));
      const seatH = Math.min(420, Math.round(h * 0.52));
      const armH = Math.min(620, Math.round(h * 0.78));
      const cushionH = Math.min(60, Math.max(10, h - seatH));
      return [
        box([-w / 2, 0, -d / 2], [w, seatH, d], shade(c, 0.9)),
        box([-w / 2 + arm, seatH, -d / 2 + backD], [Math.max(20, w - 2 * arm), cushionH, Math.max(20, d - backD)], c),
        box([-w / 2, 0, -d / 2], [w, h, backD], c),
        box([-w / 2, 0, -d / 2], [arm, armH, d], shade(c, 0.95)),
        box([w / 2 - arm, 0, -d / 2], [arm, armH, d], shade(c, 0.95)),
      ];
    },
  },
  {
    id: 'sectional',
    label: 'L-shaped sofa',
    category: 'Living',
    color: '#6b7b8c',
    params: dims(2400, 1600, 820),
    presets: [
      { label: 'Compact', params: { width: 2200, depth: 1500, height: 800 } },
      { label: 'Standard', params: { width: 2400, depth: 1600, height: 820 } },
      { label: 'Large', params: { width: 2800, depth: 1800, height: 820 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const arm = Math.min(180, w * 0.1);
      const backD = Math.min(200, d * 0.18);
      const mainD = Math.min(900, Math.max(40, Math.round(d * 0.56)));
      const chaiseW = Math.min(950, Math.max(40, Math.round(w * 0.4)));
      const seatH = Math.min(420, h * 0.52);
      const armH = Math.min(620, h * 0.78);
      const cushionH = Math.min(60, Math.max(10, h - seatH));
      return [
        box([-w / 2, 0, -d / 2], [w, seatH, mainD], shade(c, 0.9)),
        box([-w / 2, 0, -d / 2 + mainD], [chaiseW, seatH, d - mainD], shade(c, 0.9)),
        box([-w / 2 + arm, seatH, -d / 2 + backD], [Math.max(20, w - 2 * arm), cushionH, Math.max(20, mainD - backD)], c),
        box([-w / 2 + arm, seatH, -d / 2 + mainD], [Math.max(20, chaiseW - arm), cushionH, d - mainD], c),
        box([-w / 2, 0, -d / 2], [w, h, backD], c),
        box([-w / 2, 0, -d / 2], [arm, armH, d], shade(c, 0.95)),
        box([w / 2 - arm, 0, -d / 2], [arm, armH, mainD], shade(c, 0.95)),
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
      const arm = Math.min(150, Math.round(w * 0.2));
      const backD = Math.min(180, Math.round(d * 0.25));
      const seatH = Math.min(440, Math.round(h * 0.52));
      const armH = Math.min(620, Math.round(h * 0.73));
      return [
        box([-w / 2, 0, -d / 2], [w, seatH, d], shade(c, 0.9)),
        box([-w / 2, 0, -d / 2], [w, h, backD], c),
        box([-w / 2, 0, -d / 2], [arm, armH, d], c),
        box([w / 2 - arm, 0, -d / 2], [arm, armH, d], c),
      ];
    },
  },
  {
    id: 'ottoman',
    label: 'Ottoman',
    category: 'Living',
    color: '#9e8e7e',
    params: dims(700, 700, 420),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const legH = Math.min(60, h * 0.2);
      return [
        box([-w / 2 + 20, 0, -d / 2 + 20], [Math.max(20, w - 40), legH, Math.max(20, d - 40)], shade(c, 0.65)),
        box([-w / 2, legH, -d / 2], [w, h - legH, d], c),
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
      const topT = Math.min(40, h * 0.2);
      return [
        box([-w / 2, h - topT, -d / 2], [w, topT, d], c),
        box([-w / 2 + 30, 0, -d / 2 + 30], [Math.max(20, w - 60), Math.max(5, h - topT), Math.max(20, d - 60)], shade(c, 0.75)),
      ];
    },
  },
  {
    id: 'tv-stand',
    label: 'TV stand',
    category: 'Living',
    color: '#7d6a58',
    params: dims(1800, 400, 500),
    presets: [
      { label: '140 cm', params: { width: 1400, depth: 400, height: 500 } },
      { label: '180 cm', params: { width: 1800, depth: 400, height: 500 } },
      { label: '220 cm', params: { width: 2200, depth: 420, height: 500 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const base = Math.min(60, h * 0.15);
      const doorH = Math.max(10, h - base - 40);
      return [
        box([-w / 2, base, -d / 2], [w, h - base, d], c),
        box([-w / 2 + 30, 0, -d / 2 + 30], [Math.max(20, w - 60), base, Math.max(20, d - 60)], shade(c, 0.7)),
        box([-w / 2 + 15, base + 20, d / 2], [Math.max(10, w / 2 - 25), doorH, 4], shade(c, 1.1)),
        box([10, base + 20, d / 2], [Math.max(10, w / 2 - 25), doorH, 4], shade(c, 1.1)),
      ];
    },
  },
  {
    id: 'bookshelf',
    label: 'Bookshelf',
    category: 'Living',
    color: '#b5936b',
    params: dims(900, 320, 2000),
    presets: [
      { label: '80 cm', params: { width: 800, depth: 320, height: 2000 } },
      { label: '120 cm', params: { width: 1200, depth: 320, height: 2000 } },
      { label: 'Low', params: { width: 1200, depth: 340, height: 850 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const t = Math.min(20, w * 0.08, h * 0.08);
      const rows = Math.max(2, Math.round(h / 380));
      const shelves = Array.from({ length: rows + 1 }, (_, i) =>
        box([-w / 2 + t, ((h - t) * i) / rows, -d / 2], [Math.max(20, w - 2 * t), t, d], shade(c, 1.04)),
      );
      return [
        box([-w / 2, 0, -d / 2], [t, h, d], c),
        box([w / 2 - t, 0, -d / 2], [t, h, d], c),
        box([-w / 2 + t, 0, -d / 2], [Math.max(20, w - 2 * t), h, Math.min(10, d * 0.1)], shade(c, 0.9)),
        ...shelves,
      ];
    },
  },
  {
    id: 'table',
    label: 'Dining table',
    category: 'Dining',
    color: '#a98258',
    params: dims(1600, 900, 750),
    clearance: 700,
    seatingClearance: true,
    presets: [
      { label: '4-seat', params: { width: 1200, depth: 800, height: 750 } },
      { label: '6-seat', params: { width: 1600, depth: 900, height: 750 } },
      { label: '8-seat', params: { width: 2100, depth: 1000, height: 750 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const leg = Math.min(60, w * 0.15, d * 0.15);
      const topT = Math.min(30, h * 0.15);
      const inset = Math.min(40, w * 0.1, d * 0.1);
      const legs = [
        [-w / 2 + inset, -d / 2 + inset],
        [w / 2 - inset - leg, -d / 2 + inset],
        [-w / 2 + inset, d / 2 - inset - leg],
        [w / 2 - inset - leg, d / 2 - inset - leg],
      ].map(([x, z]) => box([x!, 0, z!], [leg, Math.max(10, h - topT), leg], shade(c, 0.8)));
      return [box([-w / 2, h - topT, -d / 2], [w, topT, d], c), ...legs];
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
      const leg = Math.min(30, w * 0.15, d * 0.15);
      const seatH = Math.min(430, Math.round(h * 0.52));
      const seatT = Math.min(30, Math.max(8, h - seatH));
      return [
        box([-w / 2, seatH, -d / 2], [w, seatT, d], c),
        box([-w / 2, seatH + seatT, -d / 2], [w, Math.max(10, h - seatH - seatT), Math.min(25, d * 0.12)], c),
        ...[
          [-w / 2, -d / 2],
          [w / 2 - leg, -d / 2],
          [-w / 2, d / 2 - leg],
          [w / 2 - leg, d / 2 - leg],
        ].map(([x, z]) => box([x!, 0, z!], [leg, seatH, leg], shade(c, 0.7))),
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
    seatingClearance: true,
    presets: [
      { label: 'Compact', params: { width: 1100, depth: 600, height: 740 } },
      { label: 'Standard', params: { width: 1400, depth: 700, height: 740 } },
      { label: 'Wide', params: { width: 1800, depth: 800, height: 740 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const topT = Math.min(25, h * 0.12);
      const legT = Math.min(25, w * 0.08);
      const modH = Math.min(275, Math.max(20, h - topT - 30));
      return [
        box([-w / 2, h - topT, -d / 2], [w, topT, d], c),
        box([-w / 2, 0, -d / 2], [legT, h - topT, d], shade(c, 0.8)),
        box([w / 2 - legT, 0, -d / 2], [legT, h - topT, d], shade(c, 0.8)),
        box([-w / 2 + legT, h - topT - modH, -d / 2], [Math.max(20, w - 2 * legT), modH, Math.min(18, d * 0.1)], shade(c, 0.9)),
      ];
    },
  },
  {
    id: 'office-chair',
    label: 'Office chair',
    category: 'Office',
    color: '#3f454d',
    params: dims(600, 600, 980),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const baseH = Math.min(60, h * 0.15);
      const seatH = Math.min(450, Math.round(h * 0.48));
      const seatT = Math.min(55, Math.max(10, Math.round((h - seatH) * 0.25)));
      const backH = Math.max(10, h - seatH - seatT);
      const seatW = Math.min(w * 0.8, w - 40);
      const seatD = Math.min(d * 0.8, d - 40);
      return [
        cyl([0, 0, 0], [0, baseH, 0], Math.min(w, d) * 0.42, '#4f555e'),
        cyl([0, baseH, 0], [0, seatH, 0], 25, '#8f959e'),
        box([-seatW / 2, seatH, -seatD / 2], [seatW, seatT, seatD], c),
        box([-seatW * 0.44, seatH + seatT, -seatD / 2], [seatW * 0.88, backH, 45], c),
      ];
    },
  },
  {
    id: 'rug',
    label: 'Rug',
    category: 'Decor',
    color: '#c9b9a3',
    params: dims(2000, 1400, 10, 5),
    presets: [
      { label: '160 × 230', params: { width: 2300, depth: 1600 } },
      { label: '200 × 300', params: { width: 3000, depth: 2000 } },
    ],
    build(p, c) {
      return [box([-n(p.width) / 2, 0, -n(p.depth) / 2], [n(p.width), n(p.height), n(p.depth)], c)];
    },
  },
  {
    id: 'plant',
    label: 'Plant',
    category: 'Decor',
    color: '#4f7f4a',
    params: dims(400, 400, 1200),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const r = Math.min(w, d) / 2;
      return [
        cyl([0, 0, 0], [0, h * 0.3, 0], r * 0.7, '#b5653f'),
        cyl([0, h * 0.3, 0], [0, h, 0], r, c),
      ];
    },
  },
  {
    id: 'floor-lamp',
    label: 'Floor lamp',
    category: 'Decor',
    color: '#e8dfc8',
    params: dims(360, 360, 1650),
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const r = Math.min(w, d) / 2;
      const shadeH = Math.min(320, h * 0.3);
      return [
        cyl([0, 0, 0], [0, 30, 0], r * 0.75, '#3b3e42'),
        cyl([0, 30, 0], [0, h - shadeH, 0], 14, '#3b3e42'),
        cyl([0, h - shadeH, 0], [0, h, 0], r, c),
      ];
    },
  },
  {
    id: 'radiator',
    label: 'Radiator',
    category: 'Decor',
    color: '#f2f3f5',
    params: elevDims(1000, 120, 600, 120),
    presets: [
      { label: '80 cm', params: { width: 800, depth: 120, height: 600 } },
      { label: '100 cm', params: { width: 1000, depth: 120, height: 600 } },
      { label: '140 cm', params: { width: 1400, depth: 120, height: 600 } },
    ],
    build(p, c) {
      const [w, d, h, e] = [n(p.width), n(p.depth), n(p.height), n(p.elevation)];
      const ribs = Math.max(3, Math.min(18, Math.round(w / 80)));
      const out = [box([-w / 2, e, -d / 2], [w, h, d * 0.65], shade(c, 0.94))];
      const step = (w - 20) / ribs;
      for (let i = 0; i < ribs; i++) {
        out.push(box([-w / 2 + 12 + i * step, e + 10, -d / 2 + d * 0.5], [Math.max(8, step * 0.55), Math.max(20, h - 20), d * 0.5], c));
      }
      return out;
    },
  },
  {
    id: 'pillar',
    label: 'Column / pillar',
    category: 'Decor',
    color: '#e5e3de',
    params: [
      { key: 'width', label: 'Width', kind: 'length', min: 100, max: 2000, default: 300 },
      { key: 'depth', label: 'Depth', kind: 'length', min: 100, max: 2000, default: 300 },
      { key: 'height', label: 'Height', kind: 'length', min: 100, max: 5000, default: 2500 },
    ],
    build(p, c) {
      return [box([-n(p.width) / 2, 0, -n(p.depth) / 2], [n(p.width), n(p.height), n(p.depth)], c)];
    },
  },
];

FURNITURE_TYPES.push(...FIXTURES, ...APPLIANCES);

const byId = new Map(FURNITURE_TYPES.map((t) => [t.id, t]));
export const getFurnitureType = (id: string): FurnitureType | undefined => byId.get(id);
