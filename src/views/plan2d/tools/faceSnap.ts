/** Snapping to the inside of rooms: wall-face corners, then wall faces, then nothing. */
import { dist, projectOnSegment, type Vec2 } from '@/core/math/vec';
import { planGeometry } from '@/core/plan/geometry';
import { snapPoint } from '@/core/plan/snap';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { SNAP_PX, type ToolContext } from './types';

export function faceSnap(ctx: ToolContext, opts: { nodes?: boolean } = {}): Vec2 {
  const disabled = useUiStore.getState().snapEnabled ? ctx.alt : !ctx.alt;
  if (disabled) return ctx.point;
  const project = projectStore.get();
  const tol = SNAP_PX * ctx.mmPerPx;
  if (opts.nodes) {
    const s = snapPoint(project.plan, ctx.point, { grid: 1, tol, disabled: false });
    if (s.nodeId) return s.point;
  }
  const faces: [Vec2, Vec2][] = [];
  for (const g of Object.values(planGeometry(project.plan).walls)) faces.push(g.left, g.right);
  let corner: { p: Vec2; d: number } | null = null;
  for (const f of faces)
    for (const p of f) {
      const d = dist(p, ctx.point);
      if (d < tol && (!corner || d < corner.d)) corner = { p, d };
    }
  if (corner) return corner.p;
  let best: { p: Vec2; d: number } | null = null;
  for (const f of faces) {
    const pr = projectOnSegment(ctx.point, f[0], f[1]);
    if (pr.dist < tol && (!best || pr.dist < best.d)) best = { p: pr.point, d: pr.dist };
  }
  return best?.p ?? ctx.point;
}
