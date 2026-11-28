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
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const split = h * 0.62;
      return [
        box([-w / 2, 0, -d / 2], [w, h, d], c),
        box([-w / 2 + 5, split, d / 2], [w - 10, 8, 4], STEEL), // gap between fridge and freezer doors
        box([w / 2 - 70, split + 120, d / 2], [25, 450, 35], STEEL),
        box([w / 2 - 70, split - 520, d / 2], [25, 400, 35], STEEL),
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
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, d], c),
          box([-w / 2 + 20, h - 110, d / 2], [w - 40, 80, 4], '#d4d7db'),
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
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, d], c),
          box([-w / 2 + 20, h - 110, d / 2], [w - 40, 80, 4], '#d4d7db'),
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
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      return [
        box([-w / 2, 0, -d / 2], [w, h, d], c),
        box([-w / 2 + 10, h - 100, d / 2], [w - 20, 70, 4], DARK),
        box([-w / 2 + 80, h - 160, d / 2], [w - 160, 20, 30], STEEL),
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
    build(p, c) {
      const [w, d, h] = [n(p.width), n(p.depth), n(p.height)];
      const burners = [
        [-w / 4, -d / 4],
        [w / 4, -d / 4],
        [-w / 4, d / 4],
        [w / 4, d / 4],
      ].map(([x, z]) => cyl([x!, h, z!], [x!, h + 12, z!], Math.min(w, d) * 0.12, DARK));
      return [
        box([-w / 2, 0, -d / 2], [w, h, d], c),
        box([-w / 2 + 40, h * 0.2, d / 2], [w - 80, h * 0.5, 4], DARK), // oven glass
        box([-w / 2 + 60, h * 0.75, d / 2], [w - 120, 20, 30], STEEL),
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
      return lift(
        [box([-w / 2, 0, -d / 2], [w, h, d], c), box([-w / 2 + 25, 30, d / 2], [w * 0.65, h - 60, 4], DARK)],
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
      return lift(
        [
          box([-w / 2, 0, -d / 2], [w, h, d], c),
          box([-w / 2 + 30, 25, d / 2], [w - 60, 40, 4], '#c3c7cc'), // air outlet
        ],
        e,
      );
    },
  },
];
