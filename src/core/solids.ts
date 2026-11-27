/** Simple solids shared by closets (rods, handles) and built-in furniture. Local coordinates, mm, y up. */
export type Vec3 = [number, number, number];

interface SolidBase {
  color?: string;
  tag?: string;
  /** Id of a closet panel this solid moves with (e.g. a handle on a door that swings open). */
  attach?: string;
}

export type Solid =
  | (SolidBase & { shape: 'box'; min: Vec3; size: Vec3 })
  | (SolidBase & { shape: 'cylinder'; from: Vec3; to: Vec3; radius: number });

export const box = (min: Vec3, size: Vec3, color?: string, tag?: string): Solid => ({
  shape: 'box',
  min,
  size,
  color,
  tag,
});
export const cyl = (from: Vec3, to: Vec3, radius: number, color?: string): Solid => ({
  shape: 'cylinder',
  from,
  to,
  radius,
  color,
});
