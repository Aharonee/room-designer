import { create } from 'zustand';
import { add, dist, mid, norm, scale, sub, type Vec2 } from '@/core/math/vec';
import type { Plan } from '@/core/model/schema';
import { addNode, addWall, findNodeNear, splitWall } from '@/core/plan/ops';
import { snapPoint, type SnapResult } from '@/core/plan/snap';
import { formatLength, parseLength } from '@/core/units';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { SNAP_PX, type PlanTool, type ToolContext } from './types';

interface WallState {
  /** Snap of the very first point before any wall has been committed (prevents orphan nodes on Esc). */
  startSnap: SnapResult | null;
  lastNode: string | null;
  hover: SnapResult | null;
  typed: string;
}
const useWallState = create<WallState>(() => ({
  startSnap: null,
  lastNode: null,
  hover: null,
  typed: '',
}));

function snapDisabled(ctx: ToolContext): boolean {
  return useUiStore.getState().snapEnabled ? ctx.alt : !ctx.alt;
}

function snap(ctx: ToolContext): SnapResult {
  const p = projectStore.get();
  const { lastNode, startSnap } = useWallState.getState();
  const from = lastNode ? p.plan.nodes[lastNode] : startSnap?.point;
  return snapPoint(p.plan, ctx.point, {
    grid: p.settings.grid,
    tol: SNAP_PX * ctx.mmPerPx,
    from,
    ortho: ctx.shift,
    walls: true,
    disabled: snapDisabled(ctx),
  });
}

/** Resolve a snap result to a node id, creating or splitting as needed (inside a draft). */
function nodeFor(plan: Plan, s: SnapResult): string {
  if (s.nodeId && plan.nodes[s.nodeId]) return s.nodeId;
  if (s.wallId && plan.walls[s.wallId]) return splitWall(plan, s.wallId, s.point);
  return addNode(plan, s.point);
}

function commitSegment(s: SnapResult) {
  const { lastNode, startSnap } = useWallState.getState();
  const { settings } = projectStore.get();
  if (!lastNode && !startSnap) {
    useWallState.setState({ startSnap: s, hover: s, typed: '' });
    return;
  }
  let endNode = '';
  const connected = !!(s.nodeId || s.wallId);
  projectStore.update((d) => {
    const startId = lastNode && d.plan.nodes[lastNode] ? lastNode : nodeFor(d.plan, startSnap!);
    endNode = nodeFor(d.plan, s);
    if (startId !== endNode) {
      addWall(d.plan, startId, endNode, {
        thickness: settings.wallThickness,
        height: settings.wallHeight,
      });
    }
  });
  useWallState.setState({
    startSnap: null,
    lastNode: connected ? null : endNode,
    hover: s,
    typed: '',
  });
}

function Options() {
  const { startSnap, lastNode, typed } = useWallState();
  const drawing = !!(startSnap || lastNode);
  if (!drawing) return null;
  return (
    <>
      <span className="muted small">
        {typed ? `Length: ${typed}` : 'Type length + Enter, or click to place'}
      </span>
      <button className="btn small" onClick={() => wallTool.reset?.()}>
        Finish wall
      </button>
    </>
  );
}

export const wallTool: PlanTool = {
  id: 'wall',
  label: 'Draw walls',
  icon: 'wall',
  shortcut: 'W',
  hint: 'Click to place corners, or type a length and press Enter. Click an existing corner or double-click to finish. Shift = 90°, Alt = toggle snap.',

  onMove(ctx) {
    useWallState.setState({ hover: snap(ctx) });
  },

  onDown(ctx, e) {
    if (e.button === 2) return wallTool.reset?.();
    const s = snap(ctx);
    commitSegment(s);
  },

  onDoubleClick() {
    useWallState.setState({ startSnap: null, lastNode: null, typed: '' });
  },

  onKey(e) {
    const { startSnap, lastNode, hover, typed } = useWallState.getState();
    const p = projectStore.get();
    const from = lastNode ? p.plan.nodes[lastNode] : startSnap?.point;
    if (!from) return false;
    const k = e.key.toLowerCase();
    if (k === 'escape') {
      if (typed) {
        useWallState.setState({ typed: '' });
        return true;
      }
      wallTool.reset?.();
      return false;
    }
    if (k === 'backspace') {
      if (!typed) return false;
      useWallState.setState({ typed: typed.slice(0, -1) });
      return true;
    }
    if (k === 'enter') {
      e.preventDefault();
      if (typed) {
        const mm = parseLength(typed, p.settings.unit);
        if (mm !== null && mm >= 10) {
          const dir =
            hover && dist(from, hover.point) >= 1 ? norm(sub(hover.point, from)) : { x: 1, y: 0 };
          const targetPt = add(from, scale(dir, mm));
          const existing = findNodeNear(p.plan, targetPt, 5, lastNode ?? undefined);
          commitSegment(
            existing
              ? { point: { ...p.plan.nodes[existing]! }, nodeId: existing, guides: [] }
              : { point: { x: Math.round(targetPt.x), y: Math.round(targetPt.y) }, guides: [] },
          );
          return true;
        }
        useUiStore.getState().showToast('Invalid length', 'error');
        return true;
      }
      wallTool.reset?.();
      return true;
    }
    if (/^[0-9.,+\-*/()]$/.test(k) || (typed.length > 0 && (k === 'm' || k === 'c'))) {
      e.preventDefault();
      useWallState.setState({ typed: typed + k });
      return true;
    }
    return false;
  },

  reset() {
    useWallState.setState({ startSnap: null, lastNode: null, hover: null, typed: '' });
  },

  Options,

  Overlay({ mmPerPx }) {
    const { startSnap, lastNode, hover, typed } = useWallState();
    const project = projectStore.get();
    const from = lastNode ? project.plan.nodes[lastNode] : startSnap?.point;
    const t = project.settings.wallThickness;
    const fs = 12 * mmPerPx;
    let target = hover?.point;
    if (from && typed) {
      const mm = parseLength(typed, project.settings.unit);
      if (mm !== null && mm > 0) {
        const dir =
          hover && dist(from, hover.point) >= 1 ? norm(sub(hover.point, from)) : { x: 1, y: 0 };
        target = add(from, scale(dir, mm));
      }
    }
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
        {from && target && (
          <>
            <line
              className="wall-preview"
              x1={from.x}
              y1={from.y}
              x2={target.x}
              y2={target.y}
              strokeWidth={t}
            />
            <PreviewLabel a={from} b={target} fs={fs} typed={typed} />
          </>
        )}
        {hover && (
          <circle
            className={`snap-dot ${hover.nodeId ? 'node' : hover.wallId ? 'wall' : ''}`}
            cx={(target ?? hover.point).x}
            cy={(target ?? hover.point).y}
            r={5 * mmPerPx}
          />
        )}
      </g>
    );
  },
};

function PreviewLabel({ a, b, fs, typed }: { a: Vec2; b: Vec2; fs: number; typed: string }) {
  const unit = projectStore.get().settings.unit;
  const m = mid(a, b);
  return (
    <text className="preview-label" x={m.x} y={m.y - fs} fontSize={fs} textAnchor="middle">
      {typed ? `${typed} (${formatLength(dist(a, b), unit)})` : formatLength(dist(a, b), unit)}
    </text>
  );
}

export function useWallDrawing() {
  return useWallState((s) => s.lastNode !== null || s.startSnap !== null);
}
