import type { ParamDef, ParamValues } from '../params';
import type { Solid } from '../solids';

/**
 * A built-in furniture type. Local coordinates: origin at the centre of the footprint on the
 * floor, x = width, z = depth (front is +z), y up. Every type has `width` and `depth` params,
 * which define its footprint in the plan.
 */
export interface FurnitureType {
  id: string;
  label: string;
  category: 'Bedroom' | 'Living' | 'Dining' | 'Office' | 'Decor' | 'Appliances';
  color: string;
  params: ParamDef[];
  build(p: ParamValues, color: string): Solid[];
  /** Free space needed in front (e.g. to pull out a chair). */
  clearance?: number;
}
