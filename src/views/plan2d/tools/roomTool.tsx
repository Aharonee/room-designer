import { create } from 'zustand';
import { v, type Vec2 } from '@/core/math/vec';
import { addRectRoom } from '@/core/plan/ops';
import { snapPoint } from '@/core/plan/snap';
import { formatArea, formatLength } from '@/core/units';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Field, LengthInput } from '@/ui/fields';
import { SNAP_PX, type PlanTool, type ToolContext } from './types';

const useRoomState = create<{
  start: Vec2 | null;
  end: Vec2 | null;
  presetW: number;
  presetD: number;
}>(() => ({
  start: null,
  end: null,
  presetW: 4000,
  presetD: 3000,
}));

const snap = (ctx: ToolContext) => {
  const p = projectStore.get();
  const disabled = useUiStore.getState().snapEnabled ? ctx.alt : !ctx.alt;
  return snapPoint(p.plan, ctx.point, {
    grid: p.settings.grid,
    tol: SNAP_PX * ctx.mmPerPx,
    disabled,
  }).point;
};

function addRoomExact() {
  const { presetW, presetD } = useRoomState.getState();
  const p = projectStore.get();
  const t = p.settings.wallThickness;
  const ns = Object.values(p.plan.nodes);
  const origin = ns.length
    ? v(Math.round(Math.max(...ns.map((n) => n.x)) + 600), Math.round(Math.min(...ns.map((n) => n.y))))
    : v(0, 0);
  projectStore.update((d) =>
    addRectRoom(d.plan, origin, presetW + t, presetD + t, {
      thickness: t,
      height: p.settings.wallHeight,
    }),
  );
  useUiStore.getState().setTool('select');
}

function Options() {
  const { presetW, presetD } = useRoomState();
  return (
    <>
      <Field label="Inside width">
        <LengthInput
          value={presetW}
          min={500}
          max={25000}
          onChange={(presetW) => useRoomState.setState({ presetW })}
        />
      </Field>
      <Field label="Inside depth">
        <LengthInput
          value={presetD}
          min={500}
          max={25000}
          onChange={(presetD) => useRoomState.setState({ presetD })}
        />
      </Field>
      <button className="btn small primary" onClick={addRoomExact}>
        Add room
      </button>
    </>
  );
}

export const roomTool: PlanTool = {
  id: 'room',
  label: 'Rectangle room',
  icon: 'room',
  shortcut: 'R',
  hint: 'Drag to draw a rectangular room, or type inside dimensions above and click Add room.',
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
  Options,
  Overlay({ mmPerPx }) {
    const { start, end } = useRoomState();
    if (!start || !end) return null;
    const settings = projectStore.get().settings;
    const unit = settings.unit;
    const t = settings.wallThickness;
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    const iw = Math.max(0, w - t);
    const ih = Math.max(0, h - t);
    const fs = 12 * mmPerPx;
    return (
      <g className="tool-overlay">
        <rect className="room-preview" x={x} y={y} width={w} height={h} strokeWidth={t} />
        <text className="preview-label" x={x + w / 2} y={y - fs * 0.8} fontSize={fs} textAnchor="middle">
          {formatLength(iw, unit)} inside
        </text>
        <text className="preview-label" x={x + w + fs} y={y + h / 2} fontSize={fs}>
          {formatLength(ih, unit)} inside
        </text>
        {iw >= 300 && ih >= 300 && (
          <text
            className="preview-label"
            x={x + w / 2}
            y={y + h / 2}
            fontSize={fs}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {formatArea(iw * ih)}
          </text>
        )}
      </g>
    );
  },
};
