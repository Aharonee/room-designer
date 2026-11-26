import { create } from 'zustand';
import { angle, dist, mid, projectOnSegment, type Vec2 } from '@/core/math/vec';
import { planGeometry } from '@/core/plan/geometry';
import { snapPoint } from '@/core/plan/snap';
import { formatLength } from '@/core/units';
import { projectStore } from '@/store/projectStore';
import { SNAP_PX, type PlanTool, type ToolContext } from './types';

const useMeasure = create<{ a: Vec2 | null; b: Vec2 | null; dragging: boolean }>(() => ({
  a: null,
  b: null,
  dragging: false,
}));

/** Snap to corners first, then to the nearest wall face (so you measure inside dimensions), then the grid. */
function snap(ctx: ToolContext): Vec2 {
  const project = projectStore.get();
  const tol = SNAP_PX * ctx.mmPerPx;
  const s = snapPoint(project.plan, ctx.point, { grid: 1, tol, disabled: ctx.alt });
  if (s.nodeId || ctx.alt) return s.point;
  let best: { p: Vec2; d: number } | null = null;
  for (const g of Object.values(planGeometry(project.plan).walls)) {
    for (const f of [g.left, g.right]) {
      const pr = projectOnSegment(ctx.point, f[0], f[1]);
      if (pr.dist < tol && (!best || pr.dist < best.d)) best = { p: pr.point, d: pr.dist };
    }
  }
  return best?.p ?? ctx.point;
}

export const measureTool: PlanTool = {
  id: 'measure',
  label: 'Measure',
  icon: 'ruler',
  shortcut: 'M',
  hint: 'Drag to measure. Snaps to corners and wall faces; Shift keeps it horizontal/vertical, Alt disables snapping.',
  onDown(ctx) {
    const p = snap(ctx);
    useMeasure.setState({ a: p, b: p, dragging: true });
  },
  onMove(ctx) {
    const { a, dragging } = useMeasure.getState();
    if (!dragging || !a) return;
    let b = snap(ctx);
    if (ctx.shift) b = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
    useMeasure.setState({ b });
  },
  onUp() {
    useMeasure.setState({ dragging: false });
  },
  reset: () => useMeasure.setState({ a: null, b: null, dragging: false }),
  Overlay({ mmPerPx }) {
    const { a, b } = useMeasure();
    if (!a || !b || dist(a, b) < 1) return null;
    const unit = projectStore.get().settings.unit;
    const m = mid(a, b);
    const deg = (angle({ x: b.x - a.x, y: b.y - a.y }) * 180) / Math.PI;
    const readable = deg > 90 || deg <= -90 ? deg + 180 : deg;
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    const fs = 12 * mmPerPx;
    const tick = 6 * mmPerPx;
    return (
      <g className="measure">
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={1.5 * mmPerPx} />
        <circle cx={a.x} cy={a.y} r={tick / 2} />
        <circle cx={b.x} cy={b.y} r={tick / 2} />
        <text
          className="preview-label"
          fontSize={fs}
          textAnchor="middle"
          transform={`translate(${m.x} ${m.y}) rotate(${readable}) translate(0 ${-fs * 0.6})`}
        >
          {formatLength(dist(a, b), unit)}
          {dx > 1 && dy > 1 ? `  (${formatLength(dx, unit, false)} × ${formatLength(dy, unit, false)})` : ''}
        </text>
      </g>
    );
  },
};
