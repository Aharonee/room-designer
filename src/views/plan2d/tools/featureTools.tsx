/** Tools that attach something to a wall at the hovered position: niche, door, window, recess. */
import { create } from 'zustand';
import { newId } from '@/core/id';
import { add, dot, projectOnSegment, scale, sub, type Vec2 } from '@/core/math/vec';
import type { DoorOperation, WallFeature } from '@/core/model/schema';
import { DOOR_OPERATIONS } from '@/core/plan/doors';
import { planGeometry, type WallGeom } from '@/core/plan/geometry';
import { featureOverlaps, insertNiche, wallInnerSpan } from '@/core/plan/ops';
import { formatLength } from '@/core/units';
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
  const rawWidth = useUiStore.getState().toolOptions[widthKey[kind]];
  let best: { g: WallGeom; t: number; d: number } | null = null;
  for (const g of Object.values(geom.walls)) {
    const pr = projectOnSegment(ctx.point, g.a, g.b);
    const tol = g.thickness / 2 + 40 * ctx.mmPerPx;
    if (pr.dist < tol && (!best || pr.dist < best.d)) best = { g, t: pr.t, d: pr.dist };
  }
  if (!best) return null;
  const { g } = best;
  // A niche's return walls eat half a wall thickness on each side, so centre-line width is clearWidth + t.
  const width = kind === 'niche' ? rawWidth + g.thickness : rawWidth;
  if (g.length < width + 20) return null;
  const [innerLo, innerHi] = wallInnerSpan(geom, g.id);
  const minMargin = kind === 'niche' ? g.thickness / 2 + 10 : 0;
  const lo = Math.max(minMargin, innerHi - innerLo >= width ? innerLo : 0);
  const hi = Math.min(g.length - width - minMargin, innerHi - innerLo >= width ? innerHi - width : g.length - width);
  let offset = Math.round((best.t * g.length - width / 2) / 10) * 10;
  offset = Math.max(lo, Math.min(Math.max(lo, hi), offset));
  const side = dot(sub(ctx.point, g.a), g.normal) >= 0 ? 1 : -1;
  return { wallId: g.id, offset, width, cursorSide: side };
}

function commit(kind: Kind, h: Hover) {
  const o = useUiStore.getState().toolOptions;
  const project = projectStore.get();
  const wall = project.plan.walls[h.wallId];
  if (!wall) return;
  if (featureOverlaps(wall, h.offset, h.width)) {
    useUiStore.getState().showToast('Overlaps another opening on this wall', 'error');
    return;
  }
  if (kind === 'niche') {
    let created: string[] | null = null;
    projectStore.update((d) => {
      created = insertNiche(d.plan, h.wallId, h.offset + h.width / 2, h.width, o.nicheDepth, -h.cursorSide as 1 | -1);
    });
    if (!created) useUiStore.getState().showToast('Could not create niche here', 'error');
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
      height: Math.min(2050, wall.height),
      hinge: 'start',
      swing: h.cursorSide > 0 ? 'left' : 'right',
      ...(o.doorOperation !== 'hinged' && { operation: o.doorOperation }),
    };
  else if (kind === 'window')
    f = {
      id,
      type: 'window',
      offset: h.offset,
      width: h.width,
      height: Math.min(1300, Math.max(200, wall.height - 200)),
      sill: Math.min(850, Math.max(0, wall.height - 1300)),
    };
  else
    f = {
      id,
      type: 'recess',
      offset: h.offset,
      width: h.width,
      height: Math.min(o.recessHeight, wall.height),
      sill: Math.min(o.recessSill, Math.max(0, wall.height - o.recessHeight)),
      depth: Math.min(o.recessDepth, wall.thickness - 10),
      side: h.cursorSide > 0 ? 'left' : 'right',
    };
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
      const project = projectStore.get();
      const g = hover && planGeometry(project.plan).walls[hover.wallId];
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
      const fs = 11 * mmPerPx;
      const leftPos = add(add(g.a, scale(g.dir, hover.offset / 2)), scale(n, t / 2 + 14 * mmPerPx));
      const rightDist = Math.max(0, g.length - hover.offset - hover.width);
      const rightPos = add(
        add(g.a, scale(g.dir, hover.offset + hover.width + rightDist / 2)),
        scale(n, t / 2 + 14 * mmPerPx),
      );
      return (
        <g className="tool-overlay">
          <polygon
            className="feature-preview"
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            strokeWidth={1.5 * mmPerPx}
          />
          {hover.offset >= 50 && (
            <text
              className="preview-label"
              x={leftPos.x}
              y={leftPos.y}
              fontSize={fs}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {formatLength(hover.offset, project.settings.unit)}
            </text>
          )}
          {rightDist >= 50 && (
            <text
              className="preview-label"
              x={rightPos.x}
              y={rightPos.y}
              fontSize={fs}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {formatLength(rightDist, project.settings.unit)}
            </text>
          )}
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
    hint: 'Click a wall from the room side to push a full-height niche outward with exact inside width.',
  },
  () => (
    <>
      <OptionField k="nicheWidth" label="Inside width" />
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
