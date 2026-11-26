/** Simple solids shared by closets (rods, handles) and built-in furniture. Local coordinates, mm, y up. */
export type Vec3 = [number, number, number];

export type Solid =
  | { shape: 'box'; min: Vec3; size: Vec3; color?: string; tag?: string }
  | { shape: 'cylinder'; from: Vec3; to: Vec3; radius: number; color?: string; tag?: string };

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
