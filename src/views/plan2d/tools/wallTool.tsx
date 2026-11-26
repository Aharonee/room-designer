import { create } from 'zustand';
import { dist, mid, type Vec2 } from '@/core/math/vec';
import { addNode, addWall, splitWall } from '@/core/plan/ops';
import { snapPoint, type SnapResult } from '@/core/plan/snap';
import { formatLength } from '@/core/units';
import type { Plan } from '@/core/model/schema';
import { projectStore } from '@/store/projectStore';
import { SNAP_PX, type PlanTool, type ToolContext } from './types';

interface WallState {
  lastNode: string | null;
  hover: SnapResult | null;
}
const useWallState = create<WallState>(() => ({ lastNode: null, hover: null }));

function snap(ctx: ToolContext): SnapResult {
  const p = projectStore.get();
  const last = useWallState.getState().lastNode;
  const from = last ? p.plan.nodes[last] : undefined;
  return snapPoint(p.plan, ctx.point, {
    grid: p.settings.grid,
    tol: SNAP_PX * ctx.mmPerPx,
    from,
    ortho: ctx.shift,
    walls: true,
    disabled: ctx.alt,
  });
}

/** Resolve a snap result to a node id, creating or splitting as needed (inside a draft). */
function nodeFor(plan: Plan, s: SnapResult): string {
  if (s.nodeId && plan.nodes[s.nodeId]) return s.nodeId;
  if (s.wallId && plan.walls[s.wallId]) return splitWall(plan, s.wallId, s.point);
  return addNode(plan, s.point);
}

export const wallTool: PlanTool = {
  id: 'wall',
  label: 'Draw walls',
  icon: 'wall',
  shortcut: 'W',
  hint: 'Click to place corners. Click an existing corner or double-click to finish. Shift = 90°, Alt = no snapping.',

  onMove(ctx) {
    useWallState.setState({ hover: snap(ctx) });
  },

  onDown(ctx, e) {
    if (e.button === 2) return wallTool.reset?.();
    const s = snap(ctx);
    const { lastNode } = useWallState.getState();
    const { settings } = projectStore.get();
    let endNode = '';
    const existing = !!s.nodeId;
    projectStore.update((d) => {
      endNode = nodeFor(d.plan, s);
      if (lastNode && d.plan.nodes[lastNode] && lastNode !== endNode) {
        addWall(d.plan, lastNode, endNode, {
          thickness: settings.wallThickness,
          height: settings.wallHeight,
        });
      }
    });
    // Finish when connecting to an existing corner (e.g. closing a room).
    useWallState.setState({ lastNode: lastNode && existing ? null : endNode, hover: s });
  },

  onDoubleClick() {
    useWallState.setState({ lastNode: null });
  },

  reset() {
    useWallState.setState({ lastNode: null, hover: null });
  },

  Overlay({ mmPerPx }) {
    const { lastNode, hover } = useWallState();
    const project = projectStore.get();
    const from = lastNode ? project.plan.nodes[lastNode] : undefined;
    const t = project.settings.wallThickness;
    const fs = 12 * mmPerPx;
    return (
      <g className="tool-overlay">
        {hover?.guides.map(([a, b], i) => (
          <line
            key={i}
            className="guide"
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            strokeWidth={mmPerPx}
            strokeDasharray={`${4 * mmPerPx} ${4 * mmPerPx}`}
          />
        ))}
        {from && hover && (
          <>
            <line
              className="wall-preview"
              x1={from.x}
              y1={from.y}
              x2={hover.point.x}
              y2={hover.point.y}
              strokeWidth={t}
            />
            <PreviewLabel a={from} b={hover.point} fs={fs} />
          </>
        )}
        {hover && (
          <circle
            className={`snap-dot ${hover.nodeId ? 'node' : hover.wallId ? 'wall' : ''}`}
            cx={hover.point.x}
            cy={hover.point.y}
            r={5 * mmPerPx}
          />
        )}
      </g>
    );
  },
};

function PreviewLabel({ a, b, fs }: { a: Vec2; b: Vec2; fs: number }) {
  const unit = projectStore.get().settings.unit;
  const m = mid(a, b);
  return (
    <text className="preview-label" x={m.x} y={m.y - fs} fontSize={fs} textAnchor="middle">
      {formatLength(dist(a, b), unit)}
    </text>
  );
}

export function useWallDrawing() {
  return useWallState((s) => s.lastNode !== null);
}
