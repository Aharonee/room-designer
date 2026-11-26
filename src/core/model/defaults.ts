import { newId } from '../id';
import { SCHEMA_VERSION, type Material, type Project } from './schema';

export const DEFAULT_MATERIALS: Material[] = [
  { id: 'white-18', name: 'White melamine 18 mm', kind: 'board', thickness: 18, color: '#f2f1ed' },
  { id: 'oak-18', name: 'Oak veneer 18 mm', kind: 'board', thickness: 18, color: '#c89f6e' },
  { id: 'walnut-18', name: 'Walnut 18 mm', kind: 'board', thickness: 18, color: '#7a5434' },
  { id: 'grey-18', name: 'Grey matt 18 mm', kind: 'board', thickness: 18, color: '#8d9196' },
  { id: 'black-18', name: 'Black matt 18 mm', kind: 'board', thickness: 18, color: '#2e2f31' },
  { id: 'hdf-3', name: 'HDF back 3 mm', kind: 'thin', thickness: 3, color: '#e6e2da' },
];

export function createEmptyProject(name = 'Untitled project'): Project {
  const now = Date.now();
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId('p'),
    name,
    created: now,
    modified: now,
    settings: { unit: 'cm', grid: 50, wallThickness: 100, wallHeight: 2500 },
    plan: { nodes: {}, walls: {}, roomMeta: {} },
    materials: Object.fromEntries(DEFAULT_MATERIALS.map((m) => [m.id, { ...m }])),
    closets: {},
    instances: {},
  };
}
