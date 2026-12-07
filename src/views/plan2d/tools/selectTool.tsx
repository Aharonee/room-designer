import { create } from 'zustand';
import { add, dot, scale, sub, type Vec2 } from '@/core/math/vec';
import { snapToNeighbours, snapToWall } from '@/core/placement/fit';
import { instanceFootprint } from '@/core/placement/footprint';
import { moveCeilingCorner, moveCeilingZone } from '@/core/plan/ceilings';
import { planGeometry } from '@/core/plan/geometry';
import { clampOffset, featureOverlaps, mergeNodes, moveNode } from '@/core/plan/ops';
import { snapPoint } from '@/core/plan/snap';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { faceSnap } from './faceSnap';
import { SNAP_PX, type PlanTool } from './types';

type Drag =
  | { kind: 'node'; id: string; start: Vec2; moved: boolean; snapNode?: string }
  | { kind: 'wall'; id: string; start: Vec2; a: Vec2; b: Vec2; normal: Vec2; moved: boolean }
  | { kind: 'feature'; wallId: string; id: string; start: Vec2; offset: number; moved: boolean }
  | { kind: 'instance'; id: string; start: Vec2; pos: Vec2; rotation: number; moved: boolean }
  | { kind: 'rotate'; id: string; start: Vec2; center: Vec2; angle: number; moved: boolean }
  | { kind: 'underlay'; start: Vec2; pos: Vec2; moved: boolean }
  | { kind: 'ceiling'; id: string; start: Vec2; from: Vec2[]; moved: boolean }
  | { kind: 'ceiling-corner'; id: string; index: number; start: Vec2; from: Vec2[]; moved: boolean };

const useSelectState = create<{ drag: Drag | null; guides: [Vec2, Vec2][]; angleLabel?: { pos: Vec2; deg: number } }>(
  () => ({
    drag: null,
    guides: [],
    angleLabel: undefined,
  }),
);

const MOVE_THRESHOLD_PX = 3;

export const selectTool: PlanTool = {
  id: 'select',
  label: 'Select & move',
  icon: 'select',
  shortcut: 'V',
  hint: 'Drag corners, walls, openings or objects. Drag the handle in front of an item to rotate. Click a length to type an exact value.',

  onDown(ctx) {
    const { hit, point } = ctx;
    const ui = useUiStore.getState();
    const p = projectStore.get();
    switch (hit.kind) {
      case 'node':
        ui.select({ kind: 'node', id: hit.id! });
        useSelectState.setState({ drag: { kind: 'node', id: hit.id!, start: point, moved: false } });
        break;
      case 'wall': {
        ui.select({ kind: 'wall', id: hit.id! });
        const w = p.plan.walls[hit.id!]!;
        const g = planGeometry(p.plan).walls[hit.id!];
        if (!g) break;
        useSelectState.setState({
          drag: {
            kind: 'wall',
            id: hit.id!,
            start: point,
            a: { ...p.plan.nodes[w.a]! },
            b: { ...p.plan.nodes[w.b]! },
            normal: g.normal,
            moved: false,
          },
        });
        break;
      }
      case 'feature': {
        ui.select({ kind: 'feature', wallId: hit.wallId!, id: hit.id! });
        const f = p.plan.walls[hit.wallId!]?.features.find((x) => x.id === hit.id);
        if (f)
          useSelectState.setState({
            drag: {
              kind: 'feature',
              wallId: hit.wallId!,
              id: hit.id!,
              start: point,
              offset: f.offset,
              moved: false,
            },
          });
        break;
      }
      case 'instance': {
        ui.select({ kind: 'instance', id: hit.id! });
        const inst = p.instances[hit.id!]!;
        useSelectState.setState({
          drag: {
            kind: 'instance',
            id: hit.id!,
            start: point,
            pos: { x: inst.x, y: inst.y },
            rotation: inst.rotation,
            moved: false,
          },
        });
        break;
      }
      case 'rotate-handle': {
        const inst = p.instances[hit.id!];
        if (!inst) break;
        ui.select({ kind: 'instance', id: hit.id! });
        useSelectState.setState({
          drag: {
            kind: 'rotate',
            id: hit.id!,
            start: point,
            center: { x: inst.x, y: inst.y },
            angle: inst.rotation,
            moved: false,
          },
        });
        break;
      }
      case 'label':
        ctx.editLabel(hit.wallId!, hit.side ?? 'center');
        break;
      case 'underlay': {
        ui.select(null);
        const u = p.underlay;
        if (u)
          useSelectState.setState({
            drag: { kind: 'underlay', start: point, pos: { x: u.x, y: u.y }, moved: false },
          });
        break;
      }
      case 'ceiling':
      case 'ceiling-corner': {
        const z = p.plan.ceilings?.[hit.id!];
        if (!z) break;
        ui.select({ kind: 'ceiling', id: hit.id! });
        const from = z.points.map((q) => ({ ...q }));
        useSelectState.setState({
          drag:
            hit.kind === 'ceiling'
              ? { kind: 'ceiling', id: hit.id!, start: point, from, moved: false }
              : {
                  kind: 'ceiling-corner',
                  id: hit.id!,
                  index: hit.index ?? 0,
                  start: point,
                  from,
                  moved: false,
                },
        });
        break;
      }
      case 'room':
        ui.select({ kind: 'room', key: hit.id! });
        ctx.startPan();
        break;
      default:
        ui.select(null);
        ctx.startPan();
    }
  },

  onMove(ctx) {
    const { drag } = useSelectState.getState();
    if (!drag) return;
    const delta = sub(ctx.point, drag.start);
    if (!drag.moved) {
      if (Math.hypot(delta.x, delta.y) / ctx.mmPerPx < MOVE_THRESHOLD_PX) return;
      drag.moved = true;
      projectStore.begin();
    }
    const project = projectStore.get();
    const snapDisabled = useUiStore.getState().snapEnabled ? ctx.alt : !ctx.alt;
    const tol = SNAP_PX * ctx.mmPerPx;
    switch (drag.kind) {
      case 'node': {
        const s = snapPoint(project.plan, ctx.point, {
          grid: ctx.shift ? 1 : 10,
          tol,
          excludeNode: drag.id,
          disabled: snapDisabled,
        });
        drag.snapNode = s.nodeId;
        useSelectState.setState({ guides: s.guides });
        projectStore.update((d) => moveNode(d.plan, drag.id, s.point));
        break;
      }
      case 'wall': {
        const n = drag.normal;
        const step = ctx.shift ? 1 : 10;
        const along = Math.round(dot(delta, n) / step) * step;
        const off = scale(n, along);
        const w = project.plan.walls[drag.id]!;
        projectStore.update((d) => {
          moveNode(d.plan, w.a, add(drag.a, off));
          moveNode(d.plan, w.b, add(drag.b, off));
        });
        break;
      }
      case 'feature': {
        const g = planGeometry(project.plan).walls[drag.wallId];
        const w = project.plan.walls[drag.wallId];
        const f = w?.features.find((x) => x.id === drag.id);
        if (!g || !w || !f) return;
        const offset = clampOffset(project.plan, drag.wallId, Math.round((drag.offset + dot(delta, g.dir)) / 10) * 10, f.width);
        if (featureOverlaps(w, offset, f.width, f.id)) return;
        projectStore.update((d) => {
          const df = d.plan.walls[drag.wallId]!.features.find((x) => x.id === drag.id)!;
          df.offset = offset;
        });
        break;
      }
      case 'instance': {
        const inst = project.instances[drag.id];
        if (!inst) return;
        const fp = instanceFootprint(project, inst);
        if (!fp) return;
        let pos = add(drag.pos, delta);
        let rotation = inst.rotation;
        if (!snapDisabled) {
          const snapTol = Math.max(150, tol * 2);
          const s = snapToWall(planGeometry(project.plan), pos, fp.w, fp.d, snapTol);
          if (s) {
            pos = { x: s.x, y: s.y };
            rotation = s.rotation;
          }
          const n = snapToNeighbours(project, { ...inst, x: pos.x, y: pos.y, rotation }, fp, snapTol / 2);
          if (n) pos = n;
        }
        projectStore.update((d) => {
          const di = d.instances[drag.id]!;
          di.x = Math.round(pos.x);
          di.y = Math.round(pos.y);
          di.rotation = rotation;
        });
        break;
      }
      case 'rotate': {
        const dx = ctx.point.x - drag.center.x;
        const dy = ctx.point.y - drag.center.y;
        if (Math.hypot(dx, dy) < 10) break;
        let ang = Math.atan2(-dx, dy);
        if (!snapDisabled) {
          const step = Math.PI / 12; // 15° increments
          ang = Math.round(ang / step) * step;
        }
        const deg = Math.round(((((ang * 180) / Math.PI) % 360) + 360) % 360);
        useSelectState.setState({ angleLabel: { pos: ctx.point, deg } });
        projectStore.update((d) => {
          const di = d.instances[drag.id];
          if (di) di.rotation = ang;
        });
        break;
      }
      case 'ceiling': {
        const step = ctx.shift ? 1 : 10;
        const snapped = { x: Math.round(delta.x / step) * step, y: Math.round(delta.y / step) * step };
        projectStore.update((d) => moveCeilingZone(d.plan, drag.id, drag.from, snapped));
        break;
      }
      case 'ceiling-corner': {
        const q = snapDisabled ? ctx.point : faceSnap(ctx);
        projectStore.update((d) => moveCeilingCorner(d.plan, drag.id, drag.index, drag.from, q));
        break;
      }
      case 'underlay':
        projectStore.update((d) => {
          if (!d.underlay) return;
          d.underlay.x = Math.round(drag.pos.x + delta.x);
          d.underlay.y = Math.round(drag.pos.y + delta.y);
        });
        break;
    }
  },

  onUp() {
    const { drag } = useSelectState.getState();
    if (drag?.moved) {
      if (drag.kind === 'node' && drag.snapNode) {
        const into = drag.snapNode;
        projectStore.update((d) => mergeNodes(d.plan, drag.id, into));
        useUiStore.getState().select({ kind: 'node', id: into });
      }
      projectStore.end();
    }
    useSelectState.setState({ drag: null, guides: [], angleLabel: undefined });
  },

  reset() {
    if (useSelectState.getState().drag?.moved) projectStore.end();
    useSelectState.setState({ drag: null, guides: [], angleLabel: undefined });
  },

  Overlay({ mmPerPx }) {
    const { guides, angleLabel } = useSelectState();
    return (
      <g className="guides">
        {guides.map(([a, b], i) => (
          <line
            key={i}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            strokeWidth={mmPerPx}
            strokeDasharray={`${4 * mmPerPx} ${4 * mmPerPx}`}
          />
        ))}
        {angleLabel && (
          <text
            className="preview-label"
            x={angleLabel.pos.x}
            y={angleLabel.pos.y - 16 * mmPerPx}
            fontSize={12 * mmPerPx}
            textAnchor="middle"
          >
            {angleLabel.deg}°
          </text>
        )}
      </g>
    );
  },
};
