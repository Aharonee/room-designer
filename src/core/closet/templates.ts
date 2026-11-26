import { newId } from '../id';
import { defaultParams } from '../params';
import type { ClosetDef, DoorKind, Section, SectionSize } from '../model/schema';
import { getInsertType } from './inserts';

const flex = (value = 1): SectionSize => ({ mode: 'flex', value });
const fixed = (value: number): SectionSize => ({ mode: 'fixed', value });

function leaf(
  type = 'empty',
  params: Record<string, number | boolean> = {},
  door: DoorKind = 'none',
): Section {
  return {
    id: newId('s'),
    split: 'none',
    children: [],
    insert: { type, params: { ...defaultParams(getInsertType(type).params), ...params } },
    door,
  };
}
function split(
  kind: 'columns' | 'rows',
  children: [SectionSize, Section][],
  door: DoorKind = 'none',
): Section {
  return {
    id: newId('s'),
    split: kind,
    children: children.map(([size, section]) => ({ size, section })),
    insert: { type: 'empty', params: {} },
    door,
  };
}
const withDoor = (s: Section, door: DoorKind): Section => ({ ...s, door });

const base = (name: string, w: number, h: number, d: number): Omit<ClosetDef, 'root'> => ({
  id: newId('c'),
  name,
  width: w,
  height: h,
  depth: d,
  plinth: 80,
  boardMaterial: 'white-18',
  frontMaterial: 'white-18',
  backMaterial: 'hdf-3',
  frontStyle: 'hinged',
  slidingDoors: 2,
});

export interface ClosetTemplate {
  id: string;
  label: string;
  create(): ClosetDef;
}

export const CLOSET_TEMPLATES: ClosetTemplate[] = [
  {
    id: 'single',
    label: 'Single wardrobe',
    create: () => ({
      ...base('Single wardrobe', 600, 2200, 580),
      root: split(
        'rows',
        [
          [fixed(350), leaf()],
          [flex(), leaf('rod')],
        ],
        'right',
      ),
    }),
  },
  {
    id: 'double',
    label: 'Wardrobe with drawers',
    create: () => ({
      ...base('Wardrobe with drawers', 1200, 2200, 580),
      root: split('columns', [
        [
          flex(),
          withDoor(
            split('rows', [
              [fixed(350), leaf()],
              [flex(), leaf('rod')],
            ]),
            'left',
          ),
        ],
        [
          flex(),
          withDoor(
            split('rows', [
              [flex(), leaf('shelves', { count: 3 })],
              [fixed(600), leaf('drawers', { count: 3 })],
            ]),
            'right',
          ),
        ],
      ]),
    }),
  },
  {
    id: 'sliding',
    label: 'Sliding-door wardrobe',
    create: () => ({
      ...base('Sliding wardrobe', 1800, 2300, 600),
      frontStyle: 'sliding',
      slidingDoors: 2,
      root: split('columns', [
        [
          flex(),
          split('rows', [
            [fixed(350), leaf()],
            [flex(), leaf('rod')],
          ]),
        ],
        [fixed(500), leaf('shelves', { count: 5 })],
        [
          flex(),
          split('rows', [
            [fixed(350), leaf()],
            [flex(), leaf('rod')],
            [fixed(500), leaf('drawers', { count: 2 })],
          ]),
        ],
      ]),
    }),
  },
  {
    id: 'shelving',
    label: 'Open shelving',
    create: () => ({
      ...base('Open shelving', 800, 2000, 350),
      frontStyle: 'none',
      plinth: 60,
      root: leaf('shelves', { count: 5 }),
    }),
  },
  {
    id: 'chest',
    label: 'Chest of drawers',
    create: () => ({
      ...base('Chest of drawers', 800, 900, 500),
      frontStyle: 'none',
      root: leaf('drawers', { count: 4 }),
    }),
  },
];
