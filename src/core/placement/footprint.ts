import { buildCloset, type ClosetBuild } from '../closet/generate';
import { getFurnitureType } from '../furniture/catalog';
import { rectCorners, v, type Vec2 } from '../math/vec';
import type { Instance, Project } from '../model/schema';

export interface Footprint {
  w: number;
  d: number;
  /** Top of the object above the floor (elevation + its own height). */
  h: number;
  /** Underside above the floor: 0 for things that stand on it, more for wall-mounted ones. */
  bottom: number;
  /** Depth of free space needed in front to open doors/drawers. */
  clearance: number;
  label: string;
  build?: ClosetBuild;
}

export function instanceFootprint(project: Project, inst: Instance): Footprint | null {
  if (inst.kind === 'closet') {
    const def = project.closets[inst.defId];
    if (!def) return null;
    const build = buildCloset(def, project.materials);
    return {
      w: def.width,
      d: build.totalDepth,
      h: def.height,
      bottom: 0,
      clearance: build.clearance,
      label: def.name,
      build,
    };
  }
  const type = getFurnitureType(inst.type);
  const bottom = inst.params.elevation ?? 0;
  return {
    w: inst.params.width ?? 500,
    d: inst.params.depth ?? 500,
    h: bottom + (inst.params.height ?? 500),
    bottom,
    clearance: type?.clearance ?? 0,
    label: type?.label ?? inst.type,
  };
}

export const instanceCorners = (inst: Instance, fp: Footprint): Vec2[] =>
  rectCorners(v(inst.x, inst.y), fp.w, fp.d, inst.rotation);

/** Unit vectors of the instance frame: `ux` along its width, `uy` toward its front. */
export function instanceAxes(rotation: number): { ux: Vec2; uy: Vec2 } {
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  return { ux: v(c, s), uy: v(-s, c) };
}

/** Rectangle in front of the instance that must stay free to open it. */
export function clearanceCorners(inst: Instance, fp: Footprint): Vec2[] | null {
  if (fp.clearance <= 0) return null;
  const { uy } = instanceAxes(inst.rotation);
  const off = (fp.d + fp.clearance) / 2;
  return rectCorners(v(inst.x + uy.x * off, inst.y + uy.y * off), fp.w, fp.clearance, inst.rotation);
}
