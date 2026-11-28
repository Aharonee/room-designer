/** Sets the trace image's scale: drag along a length you know on the image, then type its real length. */
import { create } from 'zustand';
import { angle, dist, mid, type Vec2 } from '@/core/math/vec';
import { calibrateUnderlay } from '@/core/plan/underlay';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { LengthInput } from '@/ui/fields';
import type { PlanTool } from './types';

const useCalibrate = create<{ a: Vec2 | null; b: Vec2 | null; dragging: boolean }>(() => ({
  a: null,
  b: null,
  dragging: false,
}));

const reset = () => useCalibrate.setState({ a: null, b: null, dragging: false });

function apply(realLength: number) {
  const { a, b } = useCalibrate.getState();
  const u = projectStore.get().underlay;
  if (!a || !b || !u) return;
  projectStore.update((d) => {
    d.underlay = calibrateUnderlay(u, a, b, realLength);
  });
  reset();
  const ui = useUiStore.getState();
  ui.setTool('select');
  ui.showToast('Scale set. Drag the image to line it up, then lock it from the image panel.');
}

function Options() {
  const { a, b, dragging } = useCalibrate();
  const measured = a && b ? dist(a, b) : 0;
  if (!projectStore.get().underlay) return <span className="muted">Import an image first.</span>;
  if (!a || !b || dragging || measured < 1)
    return <span className="muted">Drag along a length you know on the image.</span>;
  return (
    <>
      <span>Real length of this line</span>
      <LengthInput key={`${a.x},${a.y},${b.x},${b.y}`} autoFocus value={measured} min={10} onChange={apply} />
      <button className="btn small" onClick={reset}>
        Redo line
      </button>
    </>
  );
}

export const calibrateTool: PlanTool = {
  id: 'calibrate',
  label: 'Set image scale',
  icon: 'ruler',
  hint: 'Drag along a dimension you know on the image (e.g. a wall with a written length), then type its real length above. Shift keeps the line straight.',
  onDown(ctx) {
    useCalibrate.setState({ a: ctx.point, b: ctx.point, dragging: true });
  },
  onMove(ctx) {
    const { a, dragging } = useCalibrate.getState();
    if (!dragging || !a) return;
    let b = ctx.point;
    if (ctx.shift) b = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
    useCalibrate.setState({ b });
  },
  onUp() {
    useCalibrate.setState({ dragging: false });
  },
  reset,
  Options,
  Overlay({ mmPerPx }) {
    const { a, b } = useCalibrate();
    if (!a || !b || dist(a, b) < 1) return null;
    const m = mid(a, b);
    const deg = (angle({ x: b.x - a.x, y: b.y - a.y }) * 180) / Math.PI;
    const readable = deg > 90 || deg <= -90 ? deg + 180 : deg;
    const fs = 12 * mmPerPx;
    return (
      <g className="measure calibrate">
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={1.5 * mmPerPx} />
        <circle cx={a.x} cy={a.y} r={3 * mmPerPx} />
        <circle cx={b.x} cy={b.y} r={3 * mmPerPx} />
        <text
          className="preview-label"
          fontSize={fs}
          textAnchor="middle"
          transform={`translate(${m.x} ${m.y}) rotate(${readable}) translate(0 ${-fs * 0.6})`}
        >
          ?
        </text>
      </g>
    );
  },
};
