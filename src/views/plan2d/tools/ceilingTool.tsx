/** Draws a lowered-ceiling area (bulkhead) as a rectangle snapped to wall faces. */
import { create } from 'zustand';
import type { Vec2 } from '@/core/math/vec';
import { addCeilingZone, rectPoints } from '@/core/plan/ceilings';
import { formatLength } from '@/core/units';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Field, LengthInput } from '@/ui/fields';
import { faceSnap } from './faceSnap';
import type { PlanTool } from './types';

const useCeilingDraw = create<{ start: Vec2 | null; end: Vec2 | null }>(() => ({ start: null, end: null }));

function Options() {
  const height = useUiStore((s) => s.toolOptions.ceilingHeight);
  return (
    <Field label="Ceiling height">
      <LengthInput
        value={height}
        min={1000}
        max={6000}
        onChange={(mm) =>
          useUiStore.setState((s) => ({ toolOptions: { ...s.toolOptions, ceilingHeight: mm } }))
        }
      />
    </Field>
  );
}

export const ceilingTool: PlanTool = {
  id: 'ceiling',
  label: 'Lowered ceiling area',
  icon: 'ceiling',
  shortcut: 'C',
  hint: 'Drag over the area that has a lower ceiling (e.g. a corridor bulkhead). Snaps to wall faces.',
  onDown(ctx) {
    const p = faceSnap(ctx);
    useCeilingDraw.setState({ start: p, end: p });
  },
  onMove(ctx) {
    if (useCeilingDraw.getState().start) useCeilingDraw.setState({ end: faceSnap(ctx) });
  },
  onUp() {
    const { start, end } = useCeilingDraw.getState();
    useCeilingDraw.setState({ start: null, end: null });
    if (!start || !end || Math.abs(end.x - start.x) < 200 || Math.abs(end.y - start.y) < 200) return;
    const height = useUiStore.getState().toolOptions.ceilingHeight;
    let id = '';
    projectStore.update((d) => void (id = addCeilingZone(d.plan, rectPoints(start, end), height)));
    const ui = useUiStore.getState();
    ui.setTool('select');
    ui.select({ kind: 'ceiling', id });
  },
  reset: () => useCeilingDraw.setState({ start: null, end: null }),
  Options,
  Overlay({ mmPerPx }) {
    const { start, end } = useCeilingDraw();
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
          className="ceiling-preview"
          x={x}
          y={y}
          width={w}
          height={h}
          strokeWidth={1.5 * mmPerPx}
          strokeDasharray={`${6 * mmPerPx} ${4 * mmPerPx}`}
        />
        <text className="preview-label" x={x + w / 2} y={y - fs * 0.6} fontSize={fs} textAnchor="middle">
          {formatLength(w, unit)}
        </text>
        <text className="preview-label" x={x + w + fs * 0.5} y={y + h / 2} fontSize={fs}>
          {formatLength(h, unit)}
        </text>
      </g>
    );
  },
};
