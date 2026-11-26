import { create } from 'zustand';
import { buildCloset } from '@/core/closet/generate';
import { getFurnitureType } from '@/core/furniture/catalog';
import { newId } from '@/core/id';
import { rectCorners, type Vec2 } from '@/core/math/vec';
import { defaultParams } from '@/core/params';
import { snapToWall } from '@/core/placement/fit';
import { planGeometry } from '@/core/plan/geometry';
import type { Instance } from '@/core/model/schema';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { SNAP_PX, type PlanTool, type ToolContext } from './types';

const usePlaceState = create<{ pos: Vec2 | null; rotation: number; snapped: boolean }>(() => ({
  pos: null,
  rotation: 0,
  snapped: false,
}));

function ghostSize(): { w: number; d: number } | null {
  const placing = useUiStore.getState().placing;
  const project = projectStore.get();
  if (!placing) return null;
  if (placing.kind === 'closet') {
    const def = project.closets[placing.defId];
    return def ? { w: def.width, d: buildCloset(def, project.materials).totalDepth } : null;
  }
  const t = getFurnitureType(placing.type);
  if (!t) return null;
  const p = defaultParams(t.params);
  return { w: p.width as number, d: p.depth as number };
}

function update(ctx: ToolContext) {
  const size = ghostSize();
  if (!size) return;
  const { rotation } = usePlaceState.getState();
  const s = ctx.alt
    ? null
    : snapToWall(
        planGeometry(projectStore.get().plan),
        ctx.point,
        size.w,
        size.d,
        Math.max(200, SNAP_PX * 3 * ctx.mmPerPx),
      );
  usePlaceState.setState(
    s
      ? { pos: { x: s.x, y: s.y }, rotation: s.rotation, snapped: true }
      : { pos: ctx.point, rotation: usePlaceState.getState().snapped ? 0 : rotation, snapped: false },
  );
}

export const placeTool: PlanTool = {
  id: 'place',
  label: 'Place object',
  icon: 'plus',
  hint: 'Click to place. It snaps against walls; Q/E rotates, Alt disables snapping, Esc cancels.',
  onMove: update,
  onDown(ctx) {
    update(ctx);
    const { pos, rotation } = usePlaceState.getState();
    const placing = useUiStore.getState().placing;
    if (!pos || !placing) return;
    const id = newId('i');
    let inst: Instance;
    if (placing.kind === 'closet')
      inst = {
        id,
        kind: 'closet',
        defId: placing.defId,
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        rotation,
      };
    else {
      const t = getFurnitureType(placing.type)!;
      inst = {
        id,
        kind: 'furniture',
        type: t.id,
        params: defaultParams(t.params) as Record<string, number>,
        color: t.color,
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        rotation,
      };
    }
    projectStore.update((d) => {
      d.instances[id] = inst;
    });
    useUiStore.getState().set({ tool: 'select', placing: null, selection: { kind: 'instance', id } });
    usePlaceState.setState({ pos: null, rotation: 0 });
  },
  onKey(e) {
    if (e.key === 'q' || e.key === 'e') {
      usePlaceState.setState((s) => ({
        rotation: s.rotation + (e.key === 'e' ? 1 : -1) * (Math.PI / 2),
        snapped: false,
      }));
      return true;
    }
    return false;
  },
  reset() {
    usePlaceState.setState({ pos: null, rotation: 0 });
  },
  Overlay({ mmPerPx }) {
    const { pos, rotation } = usePlaceState();
    useUiStore((s) => s.placing);
    const size = ghostSize();
    if (!pos || !size) return null;
    const c = rectCorners(pos, size.w, size.d, rotation);
    const front = [c[2]!, c[3]!];
    return (
      <g className="tool-overlay">
        <polygon
          className="ghost"
          points={c.map((p) => `${p.x},${p.y}`).join(' ')}
          strokeWidth={1.5 * mmPerPx}
        />
        <line
          className="ghost-front"
          x1={front[0]!.x}
          y1={front[0]!.y}
          x2={front[1]!.x}
          y2={front[1]!.y}
          strokeWidth={3 * mmPerPx}
        />
      </g>
    );
  },
};
