/** Curated floor finishes and wall paint colors for rooms and accent walls. */
export interface FloorFinish {
  id: string;
  label: string;
  planColor: string;
  color3d: string;
  accent3d: string;
  pattern: 'plank' | 'tile' | 'carpet' | 'solid';
  roughness: number;
}

export const FLOOR_FINISHES: FloorFinish[] = [
  {
    id: 'oak',
    label: 'Warm oak',
    planColor: '#f3ece3',
    color3d: '#cdb497',
    accent3d: '#b89c7b',
    pattern: 'plank',
    roughness: 0.85,
  },
  {
    id: 'birch',
    label: 'Pale birch',
    planColor: '#f6f1e7',
    color3d: '#e3d3bc',
    accent3d: '#d2bf9f',
    pattern: 'plank',
    roughness: 0.8,
  },
  {
    id: 'walnut',
    label: 'Rich walnut',
    planColor: '#dfd1c2',
    color3d: '#8b6240',
    accent3d: '#724d30',
    pattern: 'plank',
    roughness: 0.78,
  },
  {
    id: 'tile-light',
    label: 'Light tile',
    planColor: '#eef1f2',
    color3d: '#e2e6e8',
    accent3d: '#cbd1d6',
    pattern: 'tile',
    roughness: 0.55,
  },
  {
    id: 'tile-slate',
    label: 'Slate tile',
    planColor: '#dde2e6',
    color3d: '#7b838c',
    accent3d: '#646c75',
    pattern: 'tile',
    roughness: 0.65,
  },
  {
    id: 'carpet-warm',
    label: 'Warm carpet',
    planColor: '#eee7dc',
    color3d: '#d8cfc2',
    accent3d: '#cbc1b2',
    pattern: 'carpet',
    roughness: 0.98,
  },
  {
    id: 'carpet-grey',
    label: 'Grey carpet',
    planColor: '#e7e9ec',
    color3d: '#b8bdc4',
    accent3d: '#a9aeb6',
    pattern: 'carpet',
    roughness: 0.98,
  },
  {
    id: 'concrete',
    label: 'Concrete',
    planColor: '#e4e5e6',
    color3d: '#b4b7ba',
    accent3d: '#a2a5a9',
    pattern: 'solid',
    roughness: 0.7,
  },
  {
    id: 'marble',
    label: 'Marble tile',
    planColor: '#f4f5f6',
    color3d: '#edeff1',
    accent3d: '#d5d9de',
    pattern: 'tile',
    roughness: 0.35,
  },
];

const byId = new Map(FLOOR_FINISHES.map((f) => [f.id, f]));
export const getFloorFinish = (id?: string): FloorFinish =>
  (id ? byId.get(id) : undefined) ?? FLOOR_FINISHES[0]!;

export const DEFAULT_WALL_COLOR = '#f3f1ec';

export const WALL_COLORS: { id: string; label: string; color: string }[] = [
  { id: 'warm-white', label: 'Warm white', color: '#f3f1ec' },
  { id: 'pure-white', label: 'Pure white', color: '#fafafa' },
  { id: 'linen', label: 'Linen', color: '#ebe4d6' },
  { id: 'sage', label: 'Sage', color: '#d7e0d4' },
  { id: 'mist-blue', label: 'Mist blue', color: '#d8e2ec' },
  { id: 'soft-grey', label: 'Soft grey', color: '#dfe3e8' },
  { id: 'terracotta', label: 'Terracotta', color: '#d9a68e' },
  { id: 'slate', label: 'Slate accent', color: '#4e5661' },
];
