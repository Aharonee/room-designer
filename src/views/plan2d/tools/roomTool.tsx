import { create } from 'zustand';
import { v, type Vec2 } from '@/core/math/vec';
import { addRectRoom } from '@/core/plan/ops';
import { snapPoint } from '@/core/plan/snap';
import { formatLength } from '@/core/units';
import { projectStore } from '@/store/projectStore';
import { SNAP_PX, type PlanTool, type ToolContext } from './types';

const useRoomState = create<{ start: Vec2 | null; end: Vec2 | null }>(() => ({ start: null, end: null }));

const snap = (ctx: ToolContext) => {
  const p = projectStore.get();
  return snapPoint(p.plan, ctx.point, {
    grid: p.settings.grid,
    tol: SNAP_PX * ctx.mmPerPx,
    disabled: ctx.alt,
  }).point;
};

export const roomTool: PlanTool = {
  id: 'room',
  label: 'Rectangle room',
  icon: 'room',
  shortcut: 'R',
  hint: 'Drag to draw a rectangular room. Edit lengths afterwards by clicking them.',
  onDown(ctx) {
    const p = snap(ctx);
    useRoomState.setState({ start: p, end: p });
  },
  onMove(ctx) {
    if (useRoomState.getState().start) useRoomState.setState({ end: snap(ctx) });
  },
  onUp() {
    const { start, end } = useRoomState.getState();
    useRoomState.setState({ start: null, end: null });
    if (!start || !end) return;
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    if (w < 300 || h < 300) return;
    const { settings } = projectStore.get();
    projectStore.update((d) =>
      addRectRoom(d.plan, v(Math.min(start.x, end.x), Math.min(start.y, end.y)), w, h, {
        thickness: settings.wallThickness,
        height: settings.wallHeight,
      }),
    );
  },
  reset: () => useRoomState.setState({ start: null, end: null }),
  Overlay({ mmPerPx }) {
    const { start, end } = useRoomState();
    if (!start || !end) return null;
    const unit = projectStore.get().settings.unit;
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    const fs = 12 * mmPerPx;
    return (
      <g className="tool-overlay">
        <rect
          className="room-preview"
          x={x}
          y={y}
          width={w}
          height={h}
          strokeWidth={projectStore.get().settings.wallThickness}
        />
        <text className="preview-label" x={x + w / 2} y={y - fs} fontSize={fs} textAnchor="middle">
          {formatLength(w, unit)}
        </text>
        <text className="preview-label" x={x + w + fs} y={y + h / 2} fontSize={fs}>
          {formatLength(h, unit)}
        </text>
      </g>
    );
  },
};
