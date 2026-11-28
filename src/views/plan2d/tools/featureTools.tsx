/** Tools that attach something to a wall at the hovered position: niche, door, window, recess. */
import { create } from 'zustand';
import { newId } from '@/core/id';
import { add, dot, projectOnSegment, scale, sub, type Vec2 } from '@/core/math/vec';
import type { DoorOperation, WallFeature } from '@/core/model/schema';
import { DOOR_OPERATIONS } from '@/core/plan/doors';
import { planGeometry, type WallGeom } from '@/core/plan/geometry';
import { insertNiche } from '@/core/plan/ops';
import { projectStore } from '@/store/projectStore';
import { useUiStore, type LengthToolOption, type PlanToolId } from '@/store/uiStore';
import { Field, LengthInput } from '@/ui/fields';
import type { PlanTool, ToolContext } from './types';

interface Hover {
  wallId: string;
  /** Start offset of the feature along the centre line. */
  offset: number;
  width: number;
  /** +1 if the cursor is on the wall's left side, -1 on the right. */
  cursorSide: 1 | -1;
}
const useFeatureHover = create<{ hover: Hover | null }>(() => ({ hover: null }));

type Kind = 'niche' | 'door' | 'window' | 'recess';
const widthKey: Record<Kind, LengthToolOption> = {
  niche: 'nicheWidth',
  door: 'doorWidth',
  window: 'windowWidth',
  recess: 'recessWidth',
};

function findHover(ctx: ToolContext, kind: Kind): Hover | null {
  const plan = projectStore.get().plan;
  const geom = planGeometry(plan);
  const width = useUiStore.getState().toolOptions[widthKey[kind]];
  let best: { g: WallGeom; t: number; d: number } | null = null;
  for (const g of Object.values(geom.walls)) {
    const pr = projectOnSegment(ctx.point, g.a, g.b);
    const tol = g.thickness / 2 + 40 * ctx.mmPerPx;
    if (pr.dist < tol && (!best || pr.dist < best.d)) best = { g, t: pr.t, d: pr.dist };
  }
  if (!best) return null;
  const { g } = best;
  if (g.length < width + 20) return null;
  const minMargin = kind === 'niche' ? g.thickness / 2 + 10 : 0;
  let offset = Math.round((best.t * g.length - width / 2) / 10) * 10;
  offset = Math.max(minMargin, Math.min(g.length - width - minMargin, offset));
  const side = dot(sub(ctx.point, g.a), g.normal) >= 0 ? 1 : -1;
  return { wallId: g.id, offset, width, cursorSide: side };
}

function commit(kind: Kind, h: Hover) {
  const o = useUiStore.getState().toolOptions;
  const project = projectStore.get();
  const wall = project.plan.walls[h.wallId];
  if (!wall) return;
  if (kind === 'niche') {
    projectStore.update((d) => {
      insertNiche(d.plan, h.wallId, h.offset + h.width / 2, h.width, o.nicheDepth, -h.cursorSide as 1 | -1);
    });
    useUiStore.getState().select(null);
    return;
  }
  const id = newId('f');
  let f: WallFeature;
  if (kind === 'door')
    f = {
      id,
      type: 'door',
      offset: h.offset,
      width: h.width,
      height: 2050,
      hinge: 'start',
      swing: h.cursorSide > 0 ? 'left' : 'right',
      ...(o.doorOperation !== 'hinged' && { operation: o.doorOperation }),
    };
  else if (kind === 'window')
    f = { id, type: 'window', offset: h.offset, width: h.width, height: 1300, sill: 850 };
  else
    f = {
      id,
      type: 'recess',
      offset: h.offset,
      width: h.width,
      height: o.recessHeight,
      sill: o.recessSill,
      depth: Math.min(o.recessDepth, wall.thickness - 10),
      side: h.cursorSide > 0 ? 'left' : 'right',
    };
  // Don't overlap existing openings.
  if (wall.features.some((x) => f.offset < x.offset + x.width && x.offset < f.offset + f.width)) {
    useUiStore.getState().showToast('Overlaps another opening on this wall', 'error');
    return;
  }
  projectStore.update((d) => {
    d.plan.walls[h.wallId]!.features.push(f);
  });
  useUiStore.getState().select({ kind: 'feature', wallId: h.wallId, id });
}

function makeTool(
  kind: Kind,
  meta: { id: PlanToolId; label: string; icon: string; shortcut: string; hint: string },
  Options: PlanTool['Options'],
): PlanTool {
  return {
    ...meta,
    onMove(ctx) {
      useFeatureHover.setState({ hover: findHover(ctx, kind) });
    },
    onDown(ctx) {
      const h = findHover(ctx, kind);
      if (h) commit(kind, h);
      else ctx.startPan();
    },
    reset: () => useFeatureHover.setState({ hover: null }),
    Options,
    Overlay({ mmPerPx }) {
      const hover = useFeatureHover((s) => s.hover);
      const opts = useUiStore((s) => s.toolOptions);
      const g = hover && planGeometry(projectStore.get().plan).walls[hover.wallId];
      if (!hover || !g) return null;
      const p0 = add(g.a, scale(g.dir, hover.offset));
      const p1 = add(p0, scale(g.dir, hover.width));
      const t = g.thickness;
      const n = scale(g.normal, hover.cursorSide);
      const pts: Vec2[] =
        kind === 'niche'
          ? [
              add(p0, scale(n, t / 2)),
              add(p1, scale(n, t / 2)),
              add(p1, scale(n, -opts.nicheDepth - t / 2)),
              add(p0, scale(n, -opts.nicheDepth - t / 2)),
            ]
          : kind === 'door' && opts.doorOperation === 'hinged'
            ? [
                add(p0, scale(n, -t / 2)),
                add(p1, scale(n, -t / 2)),
                add(p1, scale(n, t / 2 + hover.width)),
                add(p0, scale(n, t / 2 + hover.width)),
              ]
            : [
                add(p0, scale(n, -t / 2)),
                add(p1, scale(n, -t / 2)),
                add(p1, scale(n, t / 2)),
                add(p0, scale(n, t / 2)),
              ];
      return (
        <g className="tool-overlay">
          <polygon
            className="feature-preview"
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            strokeWidth={1.5 * mmPerPx}
          />
        </g>
      );
    },
  };
}

function OptionField({ k, label }: { k: LengthToolOption; label: string }) {
  const value = useUiStore((s) => s.toolOptions[k]);
  return (
    <Field label={label}>
      <LengthInput
        value={value}
        min={50}
        max={20000}
        onChange={(mm) => useUiStore.setState((s) => ({ toolOptions: { ...s.toolOptions, [k]: mm } }))}
      />
    </Field>
  );
}

function DoorTypeField() {
  const value = useUiStore((s) => s.toolOptions.doorOperation);
  return (
    <Field label="Type">
      <select
        value={value}
        onChange={(e) =>
          useUiStore.setState((s) => ({
            toolOptions: { ...s.toolOptions, doorOperation: e.target.value as DoorOperation },
          }))
        }
      >
        {DOOR_OPERATIONS.map((o) => (
          <option key={o.value} value={o.value} title={o.hint}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export const nicheTool = makeTool(
  'niche',
  {
    id: 'niche',
    label: 'Niche (alcove)',
    icon: 'niche',
    shortcut: 'N',
    hint: 'Click a wall from the room side to push a full-height niche outward.',
  },
  () => (
    <>
      <OptionField k="nicheWidth" label="Width" />
      <OptionField k="nicheDepth" label="Depth" />
    </>
  ),
);
export const doorTool = makeTool(
  'door',
  {
    id: 'door',
    label: 'Door',
    icon: 'door',
    shortcut: 'D',
    hint: 'Click a wall to add a door. Hinged and barn doors go on the side you click from.',
  },
  () => (
    <>
      <DoorTypeField />
      <OptionField k="doorWidth" label="Width" />
    </>
  ),
);
export const windowTool = makeTool(
  'window',
  { id: 'window', label: 'Window', icon: 'window', shortcut: 'O', hint: 'Click a wall to add a window.' },
  () => <OptionField k="windowWidth" label="Width" />,
);
export const recessTool = makeTool(
  'recess',
  {
    id: 'recess',
    label: 'Recess (partial niche)',
    icon: 'recess',
    shortcut: 'E',
    hint: 'Click a wall face to cut a partial-height recess into it.',
  },
  () => (
    <>
      <OptionField k="recessWidth" label="Width" />
      <OptionField k="recessHeight" label="Height" />
      <OptionField k="recessSill" label="From floor" />
      <OptionField k="recessDepth" label="Depth" />
    </>
  ),
);
