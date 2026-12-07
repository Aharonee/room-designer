/** Kitchen cabinetry and bathroom fixtures. */
import type { ParamDef } from '../params';
import { box, cyl, type Solid } from '../solids';
import type { FurnitureType } from './types';

const len = (key: string, label: string, min: number, max: number, value: number): ParamDef => ({
  key,
  label,
  kind: 'length',
  min,
  max,
  default: value,
});
const size = (w: number, d: number, h: number, elevation?: number): ParamDef[] => [
  len('width', 'Width', 200, 4000, w),
  len('depth', 'Depth', 200, 2000, d),
  len('height', 'Height', 100, 2600, h),
  ...(elevation === undefined ? [] : [len('elevation', 'Height above floor', 0, 2500, elevation)]),
];
const n = (v: unknown) => v as number;

const lift = (solids: Solid[], e: number): Solid[] =>
  e
    ? solids.map((s) =>
        s.shape === 'box'
          ? { ...s, min: [s.min[0], s.min[1] + e, s.min[2]] }
          : { ...s, from: [s.from[0], s.from[1] + e, s.from[2]], to: [s.to[0], s.to[1] + e, s.to[2]] },
      )
    : solids;

const shade = (hex: string, f: number) => {
  const c = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * f)));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
};

const COUNTER = '#e8e4dc';
const CERAMIC = '#f8f9fa';
const CHROME = '#b9bec5';
const WATER = '#d7e6f2';
const GLASS = '#b7d4e8';

export const FIXTURES: FurnitureType[] = [
  {
    id: 'kitchen-base',
    label: 'Base cabinet',
    category: 'Kitchen',
    color: '#d8d3c8',
    params: size(600, 600, 900),
    clearance: 600,
    presets: [
      { label: '40 cm', params: { width: 400, depth: 600, height: 900 } },
      { label: '60 cm', params: { width: 600, depth: 600, height: 900 } },
      { label: '80 cm', params: { width: 800, depth: 600, height: 900 } },
      { label: '120 cm', params: { width: 1200, depth: 600, height: 900 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const topT = Math.min(40, h * 0.1);
      const plinth = Math.min(100, h * 0.14);
      const bodyH = Math.max(20, h - topT - plinth);
      return [
        box([-w / 2 + 10, 0, -d / 2], [Math.max(20, w - 20), plinth, Math.max(20, d - 30)], shade(c, 0.72)),
        box([-w / 2, plinth, -d / 2], [w, bodyH, d - 15], c),
        box([-w / 2, h - topT, -d / 2], [w, topT, d], COUNTER),
        box([-w / 2 + 4, plinth + 4, d / 2 - 15], [Math.max(10, w - 8), Math.max(10, bodyH - 8), 15], shade(c, 1.05)),
      ];
    },
  },
  {
    id: 'kitchen-sink',
    label: 'Kitchen sink cabinet',
    category: 'Kitchen',
    color: '#d8d3c8',
    params: size(800, 600, 900),
    clearance: 600,
    presets: [
      { label: '60 cm', params: { width: 600, depth: 600, height: 900 } },
      { label: '80 cm', params: { width: 800, depth: 600, height: 900 } },
      { label: '100 cm', params: { width: 1000, depth: 600, height: 900 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const topT = Math.min(40, h * 0.1);
      const plinth = Math.min(100, h * 0.14);
      const bodyH = Math.max(20, h - topT - plinth);
      const basinW = Math.min(w * 0.68, w - 80);
      const basinD = Math.min(d * 0.65, d - 120);
      return [
        box([-w / 2 + 10, 0, -d / 2], [Math.max(20, w - 20), plinth, Math.max(20, d - 30)], shade(c, 0.72)),
        box([-w / 2, plinth, -d / 2], [w, bodyH, d - 15], c),
        box([-w / 2, h - topT, -d / 2], [w, topT, d], COUNTER),
        box([-basinW / 2, h - 8, -basinD / 2 + 15], [Math.max(40, basinW), 10, Math.max(40, basinD)], '#aeb5bd'),
        cyl([0, h, -d / 2 + 55], [0, h + 160, -d / 2 + 55], 12, CHROME),
        cyl([0, h + 150, -d / 2 + 55], [0, h + 150, -d / 2 + 155], 8, CHROME),
      ];
    },
  },
  {
    id: 'kitchen-island',
    label: 'Kitchen island',
    category: 'Kitchen',
    color: '#c9c1b4',
    params: size(1600, 900, 900),
    clearance: 800,
    presets: [
      { label: '140 × 80', params: { width: 1400, depth: 800, height: 900 } },
      { label: '160 × 90', params: { width: 1600, depth: 900, height: 900 } },
      { label: '200 × 100', params: { width: 2000, depth: 1000, height: 900 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const topT = Math.min(45, h * 0.1);
      const overhang = Math.min(260, d * 0.3);
      return [
        box([-w / 2, 0, -d / 2], [w, h - topT, d - overhang], c),
        box([-w / 2, h - topT, -d / 2], [w, topT, d], COUNTER),
      ];
    },
  },
  {
    id: 'wall-cabinet',
    label: 'Upper cabinet',
    category: 'Kitchen',
    color: '#ece9e2',
    params: size(800, 350, 700, 1450),
    presets: [
      { label: '60 cm', params: { width: 600, depth: 350, height: 700, elevation: 1450 } },
      { label: '80 cm', params: { width: 800, depth: 350, height: 700, elevation: 1450 } },
      { label: '100 cm', params: { width: 1000, depth: 350, height: 700, elevation: 1450 } },
    ],
    build(p, c) {
      const [w, d, h, e] = [n(p.width), n(p.depth), n(p.height), n(p.elevation)];
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, Math.max(20, d - 18)], c),
          box([-w / 2 + 2, 2, d / 2 - 18], [Math.max(10, w / 2 - 4), Math.max(10, h - 4), 18], shade(c, 1.03)),
          box([2, 2, d / 2 - 18], [Math.max(10, w / 2 - 4), Math.max(10, h - 4), 18], shade(c, 1.03)),
        ],
        e,
      );
    },
  },
  {
    id: 'range-hood',
    label: 'Range hood',
    category: 'Kitchen',
    color: '#b9bec5',
    params: size(600, 500, 450, 1550),
    build(p, c) {
      const [w, d, h, e] = [n(p.width), n(p.depth), n(p.height), n(p.elevation)];
      const canopyH = Math.min(90, h * 0.35);
      const flueW = Math.min(260, w * 0.45);
      const flueD = Math.min(240, d * 0.55);
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, canopyH, d], c),
          box([-flueW / 2, canopyH, -d / 2], [flueW, Math.max(20, h - canopyH), flueD], shade(c, 0.92)),
        ],
        e,
      );
    },
  },
  {
    id: 'bathtub',
    label: 'Bathtub',
    category: 'Bathroom',
    color: CERAMIC,
    params: size(1700, 750, 560),
    clearance: 600,
    presets: [
      { label: '150 × 70', params: { width: 1500, depth: 700, height: 560 } },
      { label: '170 × 75', params: { width: 1700, depth: 750, height: 560 } },
      { label: '180 × 80', params: { width: 1800, depth: 800, height: 580 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const rim = Math.min(75, Math.min(w, d) * 0.14);
      return [
        box([-w / 2, 0, -d / 2], [w, h, d], c),
        box([-w / 2 + rim, h * 0.32, -d / 2 + rim], [w - 2 * rim, h * 0.68, d - 2 * rim], WATER),
        cyl([-w / 2 + rim * 2.2, h * 0.32, 0], [-w / 2 + rim * 2.2, h * 0.34, 0], 28, CHROME),
      ];
    },
  },
  {
    id: 'shower',
    label: 'Walk-in shower',
    category: 'Bathroom',
    color: '#e9eff4',
    params: size(900, 900, 2000),
    presets: [
      { label: '80 × 80', params: { width: 800, depth: 800, height: 2000 } },
      { label: '90 × 90', params: { width: 900, depth: 900, height: 2000 } },
      { label: '120 × 90', params: { width: 1200, depth: 900, height: 2000 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const trayH = Math.min(50, h * 0.1);
      return [
        box([-w / 2, 0, -d / 2], [w, trayH, d], c),
        box([-w / 2, trayH, d / 2 - 12], [w * 0.65, Math.max(40, h - trayH), 12], GLASS),
        box([w / 2 - 12, trayH, -d / 2], [12, Math.max(40, h - trayH), d], GLASS),
        cyl([0, h - 120, -d / 2 + 120], [0, h - 90, -d / 2 + 120], Math.min(85, w * 0.15), CHROME),
      ];
    },
  },
  {
    id: 'toilet',
    label: 'Toilet',
    category: 'Bathroom',
    color: CERAMIC,
    params: size(380, 660, 780),
    clearance: 600,
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const seatH = Math.min(410, h * 0.55);
      const tankD = Math.min(180, d * 0.3);
      return [
        box([-w / 2, 0, -d / 2], [w, h, tankD], c),
        cyl([0, 0, d * 0.08], [0, seatH, d * 0.08], Math.min(w * 0.48, d * 0.38), shade(c, 0.97)),
        cyl([0, seatH, d * 0.08], [0, seatH + 18, d * 0.08], Math.min(w * 0.46, d * 0.36), '#ffffff'),
      ];
    },
  },
  {
    id: 'vanity',
    label: 'Bathroom vanity',
    category: 'Bathroom',
    color: '#d8c9b4',
    params: size(800, 480, 850),
    clearance: 600,
    presets: [
      { label: '60 cm', params: { width: 600, depth: 460, height: 850 } },
      { label: '80 cm', params: { width: 800, depth: 480, height: 850 } },
      { label: '100 cm', params: { width: 1000, depth: 480, height: 850 } },
      { label: '120 cm', params: { width: 1200, depth: 480, height: 850 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const topT = Math.min(40, h * 0.1);
      const sinkW = Math.min(w * 0.58, w - 80);
      const sinkD = Math.min(d * 0.6, d - 100);
      return [
        box([-w / 2, 0, -d / 2], [w, h - topT, d - 10], c),
        box([-w / 2, h - topT, -d / 2], [w, topT, d], CERAMIC),
        box([-sinkW / 2, h - 8, -sinkD / 2 + 15], [Math.max(40, sinkW), 10, Math.max(40, sinkD)], '#d5dce2'),
        cyl([0, h, -d / 2 + 50], [0, h + 130, -d / 2 + 50], 10, CHROME),
      ];
    },
  },
];
