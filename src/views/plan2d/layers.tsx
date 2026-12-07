/** Render layers of the 2D plan. All coordinates are plan millimetres. */
import { memo } from 'react';
import { getFurnitureType } from '@/core/furniture/catalog';
import { add, mid, polygonCentroid, scale, type Vec2 } from '@/core/math/vec';
import type { Instance, Plan, Project, Underlay, WallFeature } from '@/core/model/schema';
import { resolveParams } from '@/core/params';
import { checkFit, measureWallDistances } from '@/core/placement/fit';
import { clearanceCorners, instanceFootprint } from '@/core/placement/footprint';
import { BARN_GAP, doorOperation } from '@/core/plan/doors';
import { getFloorFinish } from '@/core/plan/finishes';
import { faceLength, type PlanGeometry, type WallGeom } from '@/core/plan/geometry';
import { formatArea, formatLength } from '@/core/units';
import type { Selection } from '@/store/uiStore';

const pts = (p: Vec2[]) => p.map((q) => `${q.x},${q.y}`).join(' ');
const deg = (rad: number) => (rad * 180) / Math.PI;

export const RoomsLayer = memo(function RoomsLayer({
  plan,
  geom,
  selection,
}: {
  plan: Plan;
  geom: PlanGeometry;
  selection: Selection;
}) {
  return (
    <g className="rooms">
      {geom.rooms.map((r) => {
        const sel = selection?.kind === 'room' && selection.key === r.key;
        const finish = getFloorFinish(plan.roomMeta[r.key]?.floor);
        const hasPattern = finish.pattern === 'plank' || finish.pattern === 'tile';
        return (
          <g key={r.key}>
            <polygon
              className={`room ${sel ? 'selected' : ''}`}
              style={sel ? undefined : { fill: finish.planColor }}
              points={pts(r.polygon)}
              data-hit="room"
              data-id={r.key}
            />
            {hasPattern && (
              <polygon
                className="room-pattern"
                points={pts(r.polygon)}
                fill={`url(#floor-${finish.pattern})`}
              />
            )}
          </g>
        );
      })}
    </g>
  );
});

/** Lowered-ceiling areas: hatched, dashed outline, labelled with their height. */
export const CeilingsLayer = memo(function CeilingsLayer({
  plan,
  selection,
  unit,
  px,
  interactive,
}: {
  plan: Plan;
  selection: Selection;
  unit: 'mm' | 'cm';
  px: number;
  interactive: boolean;
}) {
  const zones = Object.entries(plan.ceilings ?? {});
  if (!zones.length) return null;
  return (
    <g className="ceilings">
      {zones.map(([id, z]) => {
        const sel = selection?.kind === 'ceiling' && selection.id === id;
        const c = polygonCentroid(z.points);
        const minY = Math.min(...z.points.map((p) => p.y));
        const maxY = Math.max(...z.points.map((p) => p.y));
        const labelY = maxY - minY > 80 * px ? minY + (maxY - minY) * 0.25 : c.y;
        const hit = interactive ? { 'data-hit': 'ceiling', 'data-id': id } : {};
        return (
          <g key={id} className={`ceiling-zone ${sel ? 'selected' : ''}`}>
            <polygon className="fill" points={pts(z.points)} />
            <polygon
              className="outline"
              points={pts(z.points)}
              strokeWidth={(sel ? 2 : 1.2) * px}
              strokeDasharray={`${6 * px} ${4 * px}`}
            />
            {interactive && <polygon className="hit" points={pts(z.points)} strokeWidth={8 * px} {...hit} />}
            <text
              className="ceiling-label"
              x={c.x}
              y={labelY}
              fontSize={11 * px}
              textAnchor="middle"
              dominantBaseline="central"
              {...hit}
            >
              {z.name} · {formatLength(z.height, unit)}
            </text>
            {sel &&
              interactive &&
              z.points.map((p, i) => (
                <circle
                  key={i}
                  className="ceiling-corner"
                  cx={p.x}
                  cy={p.y}
                  r={5 * px}
                  strokeWidth={1.5 * px}
                  data-hit="ceiling-corner"
                  data-id={id}
                  data-index={i}
                  data-export="skip"
                />
              ))}
          </g>
        );
      })}
    </g>
  );
});

/** The trace image. Multiplied onto the plan so its white paper doesn't hide the rooms. */
export const UnderlayLayer = memo(function UnderlayLayer({
  underlay: u,
  interactive,
}: {
  underlay: Underlay | undefined;
  interactive: boolean;
}) {
  if (!u?.visible) return null;
  return (
    <g className="underlay" data-export="skip">
      <image
        href={u.src}
        x={u.x}
        y={u.y}
        width={u.width * u.mmPerPx}
        height={u.height * u.mmPerPx}
        opacity={u.opacity}
        preserveAspectRatio="none"
        pointerEvents={interactive ? 'all' : 'none'}
        data-hit={interactive ? 'underlay' : undefined}
      />
    </g>
  );
});

export const RoomLabelsLayer = memo(function RoomLabelsLayer({
  geom,
  px,
}: {
  geom: PlanGeometry;
  px: number;
}) {
  return (
    <g className="room-labels">
      {geom.rooms.map((r) => (
        <g key={r.key}>
          <text
            className="room-name"
            x={r.centroid.x}
            y={r.centroid.y}
            fontSize={13 * px}
            textAnchor="middle"
          >
            {r.name}
          </text>
          <text
            className="room-area"
            x={r.centroid.x}
            y={r.centroid.y + 16 * px}
            fontSize={11 * px}
            textAnchor="middle"
          >
            {formatArea(r.area)}
          </text>
        </g>
      ))}
    </g>
  );
});

function FeatureShape({
  g,
  f,
  px,
  selected,
}: {
  g: WallGeom;
  f: WallFeature;
  px: number;
  selected: boolean;
}) {
  const t = g.thickness;
  const at = (s: number, off: number) => add(add(g.a, scale(g.dir, s)), scale(g.normal, off));
  const s0 = f.offset;
  const s1 = f.offset + f.width;
  const hit = { 'data-hit': 'feature', 'data-id': f.id, 'data-wall': g.id };
  const cls = `feature ${f.type} ${selected ? 'selected' : ''}`;
  if (f.type === 'recess') {
    const sign = f.side === 'left' ? 1 : -1;
    const poly = [
      at(s0, (sign * t) / 2),
      at(s1, (sign * t) / 2),
      at(s1, sign * (t / 2 - f.depth)),
      at(s0, sign * (t / 2 - f.depth)),
    ];
    return (
      <polygon
        className={cls}
        points={pts(poly)}
        strokeWidth={1.2 * px}
        strokeDasharray={`${3 * px} ${2 * px}`}
        {...hit}
      />
    );
  }
  const opening = [at(s0, -t / 2 - 0.5), at(s1, -t / 2 - 0.5), at(s1, t / 2 + 0.5), at(s0, t / 2 + 0.5)];
  if (f.type === 'window') {
    return (
      <g className={cls} {...hit}>
        <polygon className="opening" points={pts(opening)} />
        <line
          x1={at(s0, -t / 6).x}
          y1={at(s0, -t / 6).y}
          x2={at(s1, -t / 6).x}
          y2={at(s1, -t / 6).y}
          strokeWidth={1.2 * px}
        />
        <line
          x1={at(s0, t / 6).x}
          y1={at(s0, t / 6).y}
          x2={at(s1, t / 6).x}
          y2={at(s1, t / 6).y}
          strokeWidth={1.2 * px}
        />
        <polygon className="outline" points={pts(opening)} strokeWidth={1.2 * px} />
      </g>
    );
  }
  const op = doorOperation(f);
  if (op === 'opening') {
    return (
      <g className={`${cls} opening-arch`} {...hit}>
        <polygon className="opening" points={pts(opening)} />
        <line
          x1={at(s0, -t / 2).x}
          y1={at(s0, -t / 2).y}
          x2={at(s1, -t / 2).x}
          y2={at(s1, -t / 2).y}
          strokeWidth={px}
          strokeDasharray={`${4 * px} ${3 * px}`}
        />
        <line
          x1={at(s0, t / 2).x}
          y1={at(s0, t / 2).y}
          x2={at(s1, t / 2).x}
          y2={at(s1, t / 2).y}
          strokeWidth={px}
          strokeDasharray={`${4 * px} ${3 * px}`}
        />
        <line
          x1={at(s0, -t / 2).x}
          y1={at(s0, -t / 2).y}
          x2={at(s0, t / 2).x}
          y2={at(s0, t / 2).y}
          strokeWidth={2 * px}
        />
        <line
          x1={at(s1, -t / 2).x}
          y1={at(s1, -t / 2).y}
          x2={at(s1, t / 2).x}
          y2={at(s1, t / 2).y}
          strokeWidth={2 * px}
        />
      </g>
    );
  }
  if (op === 'sliding') {
    // Two panels on parallel tracks, overlapping in the middle.
    const m = (s0 + s1) / 2;
    const ov = Math.min(50, f.width / 10);
    const seg = (a: number, b: number, v: number, k: string) => (
      <line key={k} x1={at(a, v).x} y1={at(a, v).y} x2={at(b, v).x} y2={at(b, v).y} strokeWidth={2.5 * px} />
    );
    return (
      <g className={`${cls} sliding`} {...hit}>
        <polygon className="opening" points={pts(opening)} />
        {seg(s0, m + ov, -t / 6, 'a')}
        {seg(m - ov, s1, t / 6, 'b')}
        <polygon className="outline" points={pts(opening)} strokeWidth={px} />
      </g>
    );
  }
  if (op === 'pocket' || op === 'barn') {
    // The leaf in its closed position, and dashed where it goes when open.
    const towardStart = f.hinge === 'start';
    const o0 = towardStart ? s0 - f.width : s1;
    const o1 = towardStart ? s0 : s1 + f.width;
    const sign = f.swing === 'left' ? 1 : -1;
    const v = op === 'pocket' ? 0 : sign * (t / 2 + BARN_GAP / 2);
    const tip = at(towardStart ? s0 + f.width * 0.25 : s1 - f.width * 0.25, v);
    const head = 8 * px;
    const dirSign = towardStart ? -1 : 1;
    const arrow = [
      add(tip, add(scale(g.dir, -dirSign * head), scale(g.normal, head * 0.6))),
      tip,
      add(tip, add(scale(g.dir, -dirSign * head), scale(g.normal, -head * 0.6))),
    ];
    const parked =
      op === 'pocket'
        ? [at(o0, -t / 4), at(o1, -t / 4), at(o1, t / 4), at(o0, t / 4)]
        : [
            at(o0, sign * (t / 2)),
            at(o1, sign * (t / 2)),
            at(o1, sign * (t / 2 + BARN_GAP)),
            at(o0, sign * (t / 2 + BARN_GAP)),
          ];
    return (
      <g className={`${cls} ${op}`} {...hit}>
        <polygon className="opening" points={pts(opening)} />
        <polygon
          className="parked"
          points={pts(parked)}
          strokeWidth={px}
          strokeDasharray={`${4 * px} ${3 * px}`}
        />
        <line x1={at(s0, v).x} y1={at(s0, v).y} x2={at(s1, v).x} y2={at(s1, v).y} strokeWidth={3 * px} />
        <polyline className="arrow" points={pts(arrow)} strokeWidth={1.2 * px} />
        {op === 'barn' && <polygon className="hitpad" points={pts(parked)} />}
      </g>
    );
  }
  // Door: leaf + swing arc.
  const sign = f.swing === 'left' ? 1 : -1;
  const hingeS = f.hinge === 'start' ? s0 : s1;
  const freeS = f.hinge === 'start' ? s1 : s0;
  const hinge = at(hingeS, (sign * t) / 2);
  const open = add(hinge, scale(g.normal, sign * f.width));
  const closed = at(freeS, (sign * t) / 2);
  const sweep = sign > 0 !== (f.hinge === 'start') ? 1 : 0;
  return (
    <g className={cls} {...hit}>
      <polygon className="opening" points={pts(opening)} />
      <line x1={hinge.x} y1={hinge.y} x2={open.x} y2={open.y} strokeWidth={2 * px} />
      <path
        d={`M ${open.x} ${open.y} A ${f.width} ${f.width} 0 0 ${sweep} ${closed.x} ${closed.y}`}
        fill="none"
        strokeWidth={1 * px}
        strokeDasharray={`${4 * px} ${3 * px}`}
      />
      <polygon className="hitpad" points={pts([hinge, open, closed])} />
    </g>
  );
}

export const WallsLayer = memo(function WallsLayer({
  project,
  geom,
  selection,
  px,
}: {
  project: Project;
  geom: PlanGeometry;
  selection: Selection;
  px: number;
}) {
  return (
    <g className="walls">
      {Object.values(geom.walls).map((g) => (
        <polygon
          key={g.id}
          className={`wall ${selection?.kind === 'wall' && selection.id === g.id ? 'selected' : ''}`}
          points={pts(g.poly)}
          data-hit="wall"
          data-id={g.id}
          strokeWidth={px}
        />
      ))}
      {Object.values(geom.walls).map((g) =>
        project.plan.walls[g.id]!.features.map((f) => (
          <FeatureShape
            key={f.id}
            g={g}
            f={f}
            px={px}
            selected={selection?.kind === 'feature' && selection.id === f.id}
          />
        )),
      )}
    </g>
  );
});

export const DimensionsLayer = memo(function DimensionsLayer({
  geom,
  unit,
  px,
}: {
  geom: PlanGeometry;
  unit: 'mm' | 'cm';
  px: number;
}) {
  const labels: { key: string; pos: Vec2; ang: number; text: string; wallId: string; side: string }[] = [];
  for (const g of Object.values(geom.walls)) {
    const sides: ('left' | 'right')[] = [];
    if (g.leftRoom) sides.push('left');
    if (g.rightRoom) sides.push('right');
    const ang = Math.atan2(g.dir.y, g.dir.x);
    const readable = ang > Math.PI / 2 || ang <= -Math.PI / 2 ? ang + Math.PI : ang;
    if (!sides.length) {
      labels.push({
        key: `${g.id}c`,
        pos: add(mid(g.a, g.b), scale(g.normal, g.thickness / 2 + 12 * px)),
        ang: readable,
        text: formatLength(g.length, unit),
        wallId: g.id,
        side: 'center',
      });
    }
    for (const side of sides) {
      const face = g[side];
      const n = scale(g.normal, side === 'left' ? 1 : -1);
      labels.push({
        key: `${g.id}${side}`,
        pos: add(mid(face[0], face[1]), scale(n, 12 * px)),
        ang: readable,
        text: formatLength(faceLength(face), unit),
        wallId: g.id,
        side,
      });
    }
  }
  const fs = 11 * px;
  return (
    <g className="dims">
      {labels.map((l) => (
        <g
          key={l.key}
          transform={`translate(${l.pos.x} ${l.pos.y}) rotate(${deg(l.ang)})`}
          data-hit="label"
          data-wall={l.wallId}
          data-side={l.side}
          className="dim-label"
        >
          <rect
            x={-l.text.length * fs * 0.32 - 4 * px}
            y={-fs * 0.75}
            width={l.text.length * fs * 0.64 + 8 * px}
            height={fs * 1.5}
            rx={3 * px}
          />
          <text fontSize={fs} textAnchor="middle" dominantBaseline="central">
            {l.text}
          </text>
        </g>
      ))}
    </g>
  );
});

export const NodesLayer = memo(function NodesLayer({
  project,
  selection,
  px,
  active,
}: {
  project: Project;
  selection: Selection;
  px: number;
  active: boolean;
}) {
  if (!active) return null;
  return (
    <g className="nodes">
      {Object.entries(project.plan.nodes).map(([id, n]) => (
        <g key={id} data-hit="node" data-id={id}>
          <circle className="node-hit" cx={n.x} cy={n.y} r={9 * px} />
          <circle
            className={`node ${selection?.kind === 'node' && selection.id === id ? 'selected' : ''}`}
            cx={n.x}
            cy={n.y}
            r={4 * px}
            strokeWidth={1.5 * px}
          />
        </g>
      ))}
    </g>
  );
});

function InstanceShape({
  project,
  geom,
  inst,
  selected,
  interactive,
  px,
}: {
  project: Project;
  geom: PlanGeometry;
  inst: Instance;
  selected: boolean;
  interactive: boolean;
  px: number;
}) {
  const fp = instanceFootprint(project, inst);
  if (!fp) return null;
  const issues = checkFit(project, geom, inst);
  const status = issues.some((i) => i.level === 'error') ? 'error' : issues.length ? 'warning' : 'ok';
  const clr = selected ? clearanceCorners(inst, fp) : null;
  const { w, d } = fp;
  const body = [];
  if (inst.kind === 'closet' && fp.build) {
    const carcassD = fp.d - fp.build.frontDepth;
    body.push(<rect key="c" className="closet-body" x={-w / 2} y={-d / 2} width={w} height={carcassD} />);
    if (fp.build.frontDepth > 0)
      body.push(
        <rect
          key="f"
          className="closet-front"
          x={-w / 2}
          y={-d / 2 + carcassD}
          width={w}
          height={fp.build.frontDepth}
        />,
      );
    for (const p of fp.build.panels) {
      if (p.role === 'divider' || p.role === 'side')
        body.push(
          <rect
            key={p.id}
            className="closet-divider"
            x={-w / 2 + p.box.x}
            y={-d / 2 + p.box.z}
            width={p.box.w}
            height={p.box.d}
          />,
        );
    }
  } else if (inst.kind === 'furniture') {
    const type = getFurnitureType(inst.type);
    const solids = type ? type.build(resolveParams(type.params, inst.params), inst.color) : [];
    const sorted = [...solids].sort((a, b) => top(a) - top(b));
    sorted.forEach((s, i) => {
      if (s.shape === 'box')
        body.push(
          <rect
            key={i}
            x={s.min[0]}
            y={s.min[2]}
            width={s.size[0]}
            height={s.size[2]}
            fill={s.color ?? inst.color}
            className="solid"
          />,
        );
      else if (Math.abs(s.from[0] - s.to[0]) < 1 && Math.abs(s.from[2] - s.to[2]) < 1)
        body.push(
          <circle
            key={i}
            cx={s.from[0]}
            cy={s.from[2]}
            r={s.radius}
            fill={s.color ?? inst.color}
            className="solid"
          />,
        );
    });
  }
  const labelWidth = inst.kind === 'closet' ? Math.max(w * 0.56, w - 40 * px) : w * 0.85;
  const fs = Math.min(11 * px, Math.max(4 * px, d / 4), Math.max(4 * px, labelWidth / Math.max(1, fp.label.length * 0.56)));
  const maxChars = Math.max(3, Math.floor((labelWidth * 1.02) / Math.max(1, fs * 0.56)));
  const labelText = fp.label.length > maxChars ? `${fp.label.slice(0, maxChars - 1)}…` : fp.label;
  return (
    <g className={`instance ${inst.kind} ${selected ? 'selected' : ''} fit-${status}`}>
      {clr && (
        <polygon
          className="clearance"
          points={pts(clr)}
          strokeWidth={px}
          strokeDasharray={`${4 * px} ${3 * px}`}
        />
      )}
      <g
        transform={`translate(${inst.x} ${inst.y}) rotate(${deg(inst.rotation)})`}
        data-hit="instance"
        data-id={inst.id}
      >
        <rect className="footprint" x={-w / 2} y={-d / 2} width={w} height={d} />
        {body}
        <rect
          className="outline"
          x={-w / 2}
          y={-d / 2}
          width={w}
          height={d}
          strokeWidth={(selected ? 2.5 : 1.5) * px}
        />
        <line className="front-line" x1={-w / 2} y1={d / 2} x2={w / 2} y2={d / 2} strokeWidth={3 * px} />
        {inst.kind === 'closet' && (
          <text
            className="instance-label"
            x={0}
            y={0}
            transform={Math.cos(inst.rotation) < -0.01 ? 'rotate(180)' : undefined}
            fontSize={fs}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {labelText}
          </text>
        )}
        {status !== 'ok' && (
          <circle
            className={`status-dot ${status}`}
            cx={w / 2 - 4 * px}
            cy={-d / 2 + 4 * px}
            r={3.5 * px}
            data-export="skip"
          />
        )}
        {selected && interactive && (
          <g className="rotate-handle-group" data-export="skip">
            <line x1={0} y1={d / 2} x2={0} y2={d / 2 + 22 * px} strokeWidth={1.5 * px} />
            <circle
              className="rotate-handle"
              cx={0}
              cy={d / 2 + 22 * px}
              r={6 * px}
              strokeWidth={1.5 * px}
              data-hit="rotate-handle"
              data-id={inst.id}
            />
          </g>
        )}
      </g>
    </g>
  );
}
const top = (s: { shape: string; min?: number[]; size?: number[]; to?: number[] }) =>
  s.shape === 'box' ? s.min![1]! + s.size![1]! : Math.max(s.to![1]!, 0);

export const InstancesLayer = memo(function InstancesLayer({
  project,
  geom,
  selection,
  interactive,
  px,
}: {
  project: Project;
  geom: PlanGeometry;
  selection: Selection;
  interactive: boolean;
  px: number;
}) {
  const list = Object.values(project.instances).sort(
    (a, b) => (instanceFootprint(project, a)?.h ?? 0) - (instanceFootprint(project, b)?.h ?? 0),
  );
  return (
    <g className="instances">
      {list.map((inst) => (
        <InstanceShape
          key={inst.id}
          project={project}
          geom={geom}
          inst={inst}
          px={px}
          interactive={interactive}
          selected={selection?.kind === 'instance' && selection.id === inst.id}
        />
      ))}
    </g>
  );
});

/** Live wall-clearance and opening-offset dimension guides for the currently selected item. */
export const ClearanceGuidesLayer = memo(function ClearanceGuidesLayer({
  project,
  geom,
  selection,
  px,
}: {
  project: Project;
  geom: PlanGeometry;
  selection: Selection;
  px: number;
}) {
  if (!selection) return null;
  const unit = project.settings.unit;
  const fs = 10 * px;
  if (selection.kind === 'instance') {
    const inst = project.instances[selection.id];
    const fp = inst && instanceFootprint(project, inst);
    if (!inst || !fp) return null;
    const guides = measureWallDistances(geom, inst, fp);
    return (
      <g className="clear-guides" data-export="skip">
        {guides.map((g, i) => {
          const m = mid(g.from, g.to);
          const txt = formatLength(g.dist, unit);
          return (
            <g key={i}>
              <line
                x1={g.from.x}
                y1={g.from.y}
                x2={g.to.x}
                y2={g.to.y}
                strokeWidth={px}
                strokeDasharray={`${4 * px} ${3 * px}`}
              />
              <rect
                x={m.x - txt.length * fs * 0.31 - 3 * px}
                y={m.y - fs * 0.72}
                width={txt.length * fs * 0.62 + 6 * px}
                height={fs * 1.44}
                rx={3 * px}
              />
              <text x={m.x} y={m.y} fontSize={fs} textAnchor="middle" dominantBaseline="central">
                {txt}
              </text>
            </g>
          );
        })}
      </g>
    );
  }
  if (selection.kind === 'feature') {
    const w = project.plan.walls[selection.wallId];
    const g = geom.walls[selection.wallId];
    const f = w?.features.find((x) => x.id === selection.id);
    if (!w || !g || !f) return null;
    const sideSign = g.leftRoom ? 1 : -1;
    const off = scale(g.normal, sideSign * (g.thickness / 2 + 26 * px));
    const pStart = add(g.a, off);
    const pF0 = add(add(g.a, scale(g.dir, f.offset)), off);
    const pF1 = add(add(g.a, scale(g.dir, f.offset + f.width)), off);
    const pEnd = add(g.b, off);
    const rem = Math.max(0, g.length - f.offset - f.width);
    const segs = [
      ...(f.offset >= 20 ? [{ a: pStart, b: pF0, txt: formatLength(f.offset, unit) }] : []),
      ...(rem >= 20 ? [{ a: pF1, b: pEnd, txt: formatLength(rem, unit) }] : []),
    ];
    return (
      <g className="clear-guides" data-export="skip">
        {segs.map((s, i) => {
          const m = mid(s.a, s.b);
          return (
            <g key={i}>
              <line
                x1={s.a.x}
                y1={s.a.y}
                x2={s.b.x}
                y2={s.b.y}
                strokeWidth={px}
                strokeDasharray={`${4 * px} ${3 * px}`}
              />
              <rect
                x={m.x - s.txt.length * fs * 0.31 - 3 * px}
                y={m.y - fs * 0.72}
                width={s.txt.length * fs * 0.62 + 6 * px}
                height={fs * 1.44}
                rx={3 * px}
              />
              <text x={m.x} y={m.y} fontSize={fs} textAnchor="middle" dominantBaseline="central">
                {s.txt}
              </text>
            </g>
          );
        })}
      </g>
    );
  }
  return null;
});
