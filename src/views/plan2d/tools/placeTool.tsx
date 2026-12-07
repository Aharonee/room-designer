import { create } from 'zustand';
import { buildCloset } from '@/core/closet/generate';
import { getFurnitureType } from '@/core/furniture/catalog';
import { newId } from '@/core/id';
import { rectCorners, type Vec2 } from '@/core/math/vec';
import type { Instance } from '@/core/model/schema';
import { defaultParams } from '@/core/params';
import { snapToWall } from '@/core/placement/fit';
import { planGeometry } from '@/core/plan/geometry';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { SNAP_PX, type PlanTool, type ToolContext } from './types';

const usePlaceState = create<{
  pos: Vec2 | null;
  rotation: number;
  manualRotation: number;
  snapped: boolean;
}>(() => ({
  pos: null,
  rotation: 0,
  manualRotation: 0,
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
  const { manualRotation } = usePlaceState.getState();
  const snapDisabled = useUiStore.getState().snapEnabled ? ctx.alt : !ctx.alt;
  const s = snapDisabled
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
      : { pos: ctx.point, rotation: manualRotation, snapped: false },
  );
}

export function createPlacingInstance(
  placing: NonNullable<ReturnType<typeof useUiStore.getState>['placing']>,
  x: number,
  y: number,
  rotation: number,
): Instance {
  const id = newId('i');
  if (placing.kind === 'closet') {
    return {
      id,
      kind: 'closet',
      defId: placing.defId,
      x: Math.round(x),
      y: Math.round(y),
      rotation,
    };
  }
  const t = getFurnitureType(placing.type)!;
  return {
    id,
    kind: 'furniture',
    type: t.id,
    params: defaultParams(t.params) as Record<string, number>,
    color: t.color,
    x: Math.round(x),
    y: Math.round(y),
    rotation,
  };
}

export const placeTool: PlanTool = {
  id: 'place',
  label: 'Place object',
  icon: 'plus',
  hint: 'Click to place (Shift+click to place several). Q/E rotates, Alt toggles wall snapping, Esc cancels.',
  onMove: update,
  onDown(ctx, e) {
    update(ctx);
    const { pos, rotation } = usePlaceState.getState();
    const placing = useUiStore.getState().placing;
    if (!pos || !placing) return;
    const inst = createPlacingInstance(placing, pos.x, pos.y, rotation);
    projectStore.update((d) => {
      d.instances[inst.id] = inst;
    });
    if (e.shiftKey) {
      useUiStore.getState().select({ kind: 'instance', id: inst.id });
    } else {
      useUiStore.getState().set({ tool: 'select', placing: null, selection: { kind: 'instance', id: inst.id } });
      usePlaceState.setState({ pos: null, rotation: 0, manualRotation: 0, snapped: false });
    }
  },
  onKey(e) {
    const k = e.key.toLowerCase();
    if (k === 'q' || k === 'e') {
      usePlaceState.setState((s) => {
        const nextRot = s.rotation + (k === 'e' ? 1 : -1) * (Math.PI / 2);
        return {
          rotation: nextRot,
          manualRotation: nextRot,
          snapped: false,
        };
      });
      return true;
    }
    return false;
  },
  reset() {
    usePlaceState.setState({ pos: null, rotation: 0, manualRotation: 0, snapped: false });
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
