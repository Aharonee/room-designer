/**
 * Built-in appliances. Wall-mounted ones (TV, air conditioner) and ones that sit on a counter or
 * on another appliance have a "Height above floor" param (`elevation`), which the fit checks use
 * so a TV above a TV stand is not an overlap.
 */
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
  len('width', 'Width', 100, 4000, w),
  len('depth', 'Depth', 30, 1500, d),
  len('height', 'Height', 50, 2600, h),
  ...(elevation === undefined ? [] : [len('elevation', 'Height above floor', 0, 2500, elevation)]),
];
const n = (v: unknown) => v as number;

/** Raise solids built at floor level to the item's elevation. */
const lift = (solids: Solid[], e: number): Solid[] =>
  e
    ? solids.map((s) =>
        s.shape === 'box'
          ? { ...s, min: [s.min[0], s.min[1] + e, s.min[2]] }
          : { ...s, from: [s.from[0], s.from[1] + e, s.from[2]], to: [s.to[0], s.to[1] + e, s.to[2]] },
      )
    : solids;

const DARK = '#2b2e33';
const STEEL = '#b9bec5';

export const APPLIANCES: FurnitureType[] = [
  {
    id: 'refrigerator',
    label: 'Refrigerator',
    category: 'Appliances',
    color: '#e6e8eb',
    params: size(700, 700, 1850),
    clearance: 700,
    presets: [
      { label: 'Compact', params: { width: 550, depth: 580, height: 1450 } },
      { label: 'Standard', params: { width: 700, depth: 700, height: 1850 } },
      { label: 'American', params: { width: 910, depth: 740, height: 1800 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const split = h * 0.62;
      const hx = w / 2 - Math.min(70, w * 0.15);
      const upperSpan = Math.max(10, h - split);
      const upperH = Math.min(450, Math.max(6, upperSpan * 0.64));
      const upperY = split + Math.max(2, (upperSpan - upperH) * 0.4);
      const lowerH = Math.min(400, Math.max(6, split * 0.6));
      const lowerY = Math.max(2, split - lowerH - Math.min(120, split * 0.15));
      return [
        box([-w / 2, 0, -d / 2], [w, h, d], c),
        box([-w / 2 + 5, split, d / 2], [Math.max(10, w - 10), Math.min(6, h * 0.1), 4], STEEL), // gap between fridge and freezer doors
        box([hx, upperY, d / 2], [Math.min(25, w * 0.08), upperH, 30], STEEL),
        box([hx, lowerY, d / 2], [Math.min(25, w * 0.08), lowerH, 30], STEEL),
      ];
    },
  },
  {
    id: 'washing-machine',
    label: 'Washing machine',
    category: 'Appliances',
    color: '#f1f2f3',
    params: size(600, 600, 850, 0),
    clearance: 600,
    build(p, c) {
      const [w, d, h, e] = [n(p.width), n(p.depth), n(p.height), n(p.elevation)];
      const panelH = Math.min(80, h * 0.15);
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, d], c),
          box([-w / 2 + 15, h - panelH - 20, d / 2], [Math.max(20, w - 30), panelH, 4], '#d4d7db'),
          cyl([0, h * 0.45, d / 2], [0, h * 0.45, d / 2 + 25], Math.min(w, h) * 0.3, STEEL),
          cyl([0, h * 0.45, d / 2 + 25], [0, h * 0.45, d / 2 + 30], Math.min(w, h) * 0.22, DARK),
        ],
        e,
      );
    },
  },
  {
    id: 'dryer',
    label: 'Dryer',
    category: 'Appliances',
    color: '#f1f2f3',
    // Set "Height above floor" to the washer's height to stack it.
    params: size(600, 600, 850, 0),
    clearance: 600,
    build(p, c) {
      const [w, d, h, e] = [n(p.width), n(p.depth), n(p.height), n(p.elevation)];
      const panelH = Math.min(80, h * 0.15);
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, d], c),
          box([-w / 2 + 15, h - panelH - 20, d / 2], [Math.max(20, w - 30), panelH, 4], '#d4d7db'),
          cyl([0, h * 0.45, d / 2], [0, h * 0.45, d / 2 + 25], Math.min(w, h) * 0.3, '#c9ccd1'),
        ],
        e,
      );
    },
  },
  {
    id: 'dishwasher',
    label: 'Dishwasher',
    category: 'Appliances',
    color: '#e3e5e8',
    params: size(600, 600, 820),
    clearance: 600,
    presets: [
      { label: 'Slim 45', params: { width: 450, depth: 600, height: 820 } },
      { label: 'Full 60', params: { width: 600, depth: 600, height: 820 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const panelH = Math.min(70, h * 0.14);
      const handleY = Math.max(20, h - panelH - 60);
      return [
        box([-w / 2, 0, -d / 2], [w, h, d], c),
        box([-w / 2 + 10, h - panelH - 20, d / 2], [Math.max(20, w - 20), panelH, 4], DARK),
        box([-w / 2 + 40, handleY, d / 2], [Math.max(20, w - 80), Math.min(20, h * 0.08), 30], STEEL),
      ];
    },
  },
  {
    id: 'cooker',
    label: 'Cooker (oven + hob)',
    category: 'Appliances',
    color: '#d9dce0',
    params: size(600, 600, 900),
    clearance: 700,
    presets: [
      { label: '60 cm', params: { width: 600, depth: 600, height: 900 } },
      { label: '90 cm', params: { width: 900, depth: 600, height: 900 } },
    ],
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const bodyH = Math.max(30, h - 12);
      const burners = [
        [-w / 4, -d / 4],
        [w / 4, -d / 4],
        [-w / 4, d / 4],
        [w / 4, d / 4],
      ].map(([x, z]) => cyl([x!, bodyH, z!], [x!, h, z!], Math.min(w, d) * 0.12, DARK));
      return [
        box([-w / 2, 0, -d / 2], [w, bodyH, d], c),
        box([-w / 2 + 30, bodyH * 0.2, d / 2], [Math.max(20, w - 60), bodyH * 0.5, 4], DARK), // oven glass
        box([-w / 2 + 40, bodyH * 0.75, d / 2], [Math.max(20, w - 80), Math.min(20, bodyH * 0.1), 30], STEEL),
        ...burners,
      ];
    },
  },
  {
    id: 'microwave',
    label: 'Microwave',
    category: 'Appliances',
    color: '#e8e9eb',
    // Default: standing on a 90 cm counter.
    params: size(500, 380, 290, 900),
    build(p, c) {
      const [w, d, h, e] = [n(p.width), n(p.depth), n(p.height), n(p.elevation)];
      const winH = Math.max(20, h - 50);
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, d], c),
          box([-w / 2 + 20, (h - winH) / 2, d / 2], [w * 0.65, winH, 4], DARK),
        ],
        e,
      );
    },
  },
  {
    id: 'tv',
    label: 'TV (wall-mounted)',
    category: 'Appliances',
    color: '#1d1f23',
    // A 55" screen; the centre of the screen at about 1.35 m.
    params: size(1230, 60, 710, 1000),
    presets: [
      { label: '43"', params: { width: 960, depth: 60, height: 560 } },
      { label: '55"', params: { width: 1230, depth: 60, height: 710 } },
      { label: '65"', params: { width: 1450, depth: 60, height: 830 } },
      { label: '75"', params: { width: 1670, depth: 60, height: 960 } },
    ],
    build(p, c) {
      const [w, d, h, e] = [n(p.width), n(p.depth), n(p.height), n(p.elevation)];
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, d * 0.6], '#3a3d42'), // bracket and back
          box([-w / 2, 0, -d / 2 + d * 0.6], [w, h, d * 0.4], c),
        ],
        e,
      );
    },
  },
  {
    id: 'air-conditioner',
    label: 'Air conditioner (wall unit)',
    category: 'Appliances',
    color: '#f5f6f7',
    params: size(900, 230, 300, 2050),
    build(p, c) {
      const [w, d, h, e] = [n(p.width), n(p.depth), n(p.height), n(p.elevation)];
      const ventH = Math.min(40, h * 0.25);
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, d], c),
          box([-w / 2 + 25, Math.min(25, h * 0.12), d / 2], [Math.max(20, w - 50), ventH, 4], '#c3c7cc'),
        ],
        e,
      );
    },
  },
];
