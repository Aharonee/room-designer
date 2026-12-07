import { useEffect, useState } from 'react';
import { buildCloset } from '@/core/closet/generate';
import { cloneClosetDef } from '@/core/closet/ops';
import { getFurnitureType } from '@/core/furniture/catalog';
import type { CeilingZone, Door, DoorOperation, Project, Wall, WallFeature } from '@/core/model/schema';
import { checkAllProjectIssues, checkFit, findSnappedWall } from '@/core/placement/fit';
import { instanceFootprint } from '@/core/placement/footprint';
import { roomCeiling, zoneArea } from '@/core/plan/ceilings';
import { DOOR_OPERATIONS, doorOperation, slidingDoorProblem } from '@/core/plan/doors';
import { FLOOR_FINISHES, WALL_COLORS, getFloorFinish } from '@/core/plan/finishes';
import { faceLength } from '@/core/plan/geometry';
import {
  clampFeatureHeights,
  clampFeatures,
  clampOffset,
  featureOverlaps,
  flipPlan,
  moveNode,
  setFaceLength,
  setWallLength,
  splitWall,
} from '@/core/plan/ops';
import { formatArea, formatLength } from '@/core/units';
import { formatMoney, hasAnyPrice, projectCost } from '@/core/pricing/cost';
import { usePlanGeometry, useProject } from '@/store/hooks';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Field, LengthInput, NumberInput, ParamEditor, Segmented } from '@/ui/fields';
import { Icon } from '@/ui/Icon';
import { IssueList } from '@/ui/IssueList';
import {
  centerSelectionOnWall,
  deleteSelection,
  duplicateSelection,
  fitSelectionToGap,
  nudgeSelection,
  rotateSelection,
} from '../planActions';

export { deleteSelection, duplicateSelection, nudgeSelection, rotateSelection };

const OBJECT_SWATCHES = ['#8a7560', '#c8a27a', '#6b7b8c', '#4f7f4a', '#e6e8eb', '#2e2f31', '#c9b9a3', '#a98258'];

export function Inspector() {
  const selection = useUiStore((s) => s.selection);
  const project = useProject();
  let body;
  if (!selection) body = <ProjectSummary project={project} />;
  else if (selection.kind === 'wall') body = <WallInspector id={selection.id} />;
  else if (selection.kind === 'node') body = <NodeInspector id={selection.id} />;
  else if (selection.kind === 'feature')
    body = <FeatureInspector wallId={selection.wallId} id={selection.id} />;
  else if (selection.kind === 'room') body = <RoomInspector roomKey={selection.key} />;
  else if (selection.kind === 'ceiling') body = <CeilingInspector id={selection.id} />;
  else body = <InstanceInspector id={selection.id} />;
  return <aside className="sidebar inspector">{body}</aside>;
}

function ProjectSummary({ project }: { project: Project }) {
  const geom = usePlanGeometry();
  const s = project.settings;
  const set = (patch: Partial<Project['settings']>) =>
    projectStore.update((d) => Object.assign(d.settings, patch));
  const priced = hasAnyPrice(project);
  const cost = priced
    ? projectCost(project, (id) =>
        project.closets[id] ? buildCloset(project.closets[id]!, project.materials) : null,
      )
    : null;
  const projectIssues = checkAllProjectIssues(project, geom);

  return (
    <>
      <h3>Project</h3>
      <div className="stats">
        <div>
          <strong>{geom.rooms.length}</strong> rooms
        </div>
        <div>
          <strong>{formatArea(geom.rooms.reduce((a, r) => a + r.area, 0))}</strong> floor
        </div>
        <div>
          <strong>{Object.values(project.instances).filter((i) => i.kind === 'closet').length}</strong>{' '}
          closets placed
        </div>
      </div>
      {cost && (
        <button className="price-chip block" onClick={() => useUiStore.getState().set({ dialog: 'pricing' })}>
          Estimated total ≈ {formatMoney(cost.total, project.pricing?.currency ?? '')}
          {cost.partial ? ' (partial)' : ''}
        </button>
      )}
      {projectIssues.length > 0 && (
        <>
          <h4>Issues ({projectIssues.length})</h4>
          <ul className="issue-summary-list">
            {projectIssues.map((item, idx) => {
              const first = item.issues[0]!;
              return (
                <li key={idx}>
                  <button
                    className={`issue-link ${first.level}`}
                    onClick={() => useUiStore.getState().select(item.target)}
                  >
                    <Icon name="warn" size={14} />
                    <span>
                      <strong>{item.label}:</strong> {first.message}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {geom.rooms.length > 0 && (
        <>
          <h4>Rooms</h4>
          <ul className="room-list">
            {geom.rooms.map((r) => {
              const finish = getFloorFinish(project.plan.roomMeta[r.key]?.floor);
              return (
                <li key={r.key}>
                  <button onClick={() => useUiStore.getState().select({ kind: 'room', key: r.key })}>
                    <span className="room-item-name">
                      <span className="swatch" style={{ background: finish.planColor }} />
                      {r.name}
                    </span>
                    <span className="muted">{formatArea(r.area)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <h4>New walls</h4>
      <Field label="Thickness">
        <LengthInput
          value={s.wallThickness}
          min={20}
          max={1000}
          onChange={(v) => set({ wallThickness: v })}
        />
      </Field>
      <Field label="Height">
        <LengthInput value={s.wallHeight} min={500} max={10000} onChange={(v) => set({ wallHeight: v })} />
      </Field>
      <Field label="Grid">
        <LengthInput value={s.grid} min={1} max={1000} onChange={(v) => set({ grid: v })} />
      </Field>
      {Object.keys(project.plan.nodes).length > 0 && (
        <>
          <h4>Plan</h4>
          <div className="btn-row">
            <button
              className="btn small"
              title="Mirror entire plan left-to-right"
              onClick={() => projectStore.update((d) => flipPlan(d.plan, d.instances, 'horizontal'))}
            >
              <Icon name="flip" size={14} /> Flip H
            </button>
            <button
              className="btn small"
              title="Mirror entire plan top-to-bottom"
              onClick={() => projectStore.update((d) => flipPlan(d.plan, d.instances, 'vertical'))}
            >
              <Icon name="flip" size={14} /> Flip V
            </button>
          </div>
        </>
      )}
      <div className="btn-row">
        <button className="link-btn" onClick={() => useUiStore.getState().set({ dialog: 'materials' })}>
          Materials…
        </button>
        <span className="muted">·</span>
        <button className="link-btn" onClick={() => useUiStore.getState().set({ dialog: 'pricing' })}>
          Prices…
        </button>
      </div>
      <p className="muted small">
        Tip: select something in the plan to edit it. Lengths accept expressions like 2.4m, 120cm or 600+18.
      </p>
    </>
  );
}

function WallInspector({ id }: { id: string }) {
  const project = useProject();
  const geom = usePlanGeometry();
  const [anchor, setAnchor] = useState<'a' | 'b' | 'both'>('a');
  const w = project.plan.walls[id];
  const g = geom.walls[id];
  if (!w || !g) return null;
  const upd = (fn: (d: Project) => void) => projectStore.update(fn);
  const faces = (['left', 'right'] as const).filter((s) => (s === 'left' ? g.leftRoom : g.rightRoom));
  return (
    <>
      <h3>Wall</h3>
      {faces.map((side) => {
        const len = faceLength(g[side]);
        return (
          <Field
            key={side}
            label={`Inside length${faces.length > 1 ? ` (${side === 'left' ? 'A' : 'B'})` : ''}`}
          >
            <LengthInput
              value={len}
              min={10}
              onChange={(mm) => upd((d) => setFaceLength(d.plan, id, side, mm, anchor))}
            />
          </Field>
        );
      })}
      <Field label="Centre-line length">
        <LengthInput
          value={g.length}
          min={10}
          onChange={(mm) => upd((d) => setWallLength(d.plan, id, mm, anchor))}
        />
      </Field>
      <Field label="When resizing keep">
        <Segmented
          value={anchor}
          onChange={setAnchor}
          options={[
            { value: 'a', label: 'Start' },
            { value: 'both', label: 'Center' },
            { value: 'b', label: 'End' },
          ]}
        />
      </Field>
      <Field label="Thickness">
        <LengthInput
          value={w.thickness}
          min={20}
          max={1000}
          onChange={(v) =>
            upd((d) => {
              const dw = d.plan.walls[id]!;
              dw.thickness = v;
              clampFeatureHeights(dw);
            })
          }
        />
      </Field>
      <Field label="Height">
        <LengthInput
          value={w.height}
          min={300}
          max={10000}
          onChange={(v) =>
            upd((d) => {
              const dw = d.plan.walls[id]!;
              dw.height = v;
              clampFeatureHeights(dw);
            })
          }
        />
      </Field>
      <Field label="Accent wall colour">
        <div className="swatch-grid">
          {WALL_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`color-swatch ${w.color === c.color ? 'on' : ''}`}
              style={{ background: c.color }}
              title={c.label}
              onClick={() => upd((d) => void (d.plan.walls[id]!.color = c.color))}
            />
          ))}
          {w.color && (
            <button
              type="button"
              className="link-btn small"
              onClick={() => upd((d) => void delete d.plan.walls[id]!.color)}
            >
              Reset
            </button>
          )}
        </div>
      </Field>
      {w.features.length > 0 && (
        <>
          <h4>Openings</h4>
          <ul className="room-list">
            {w.features.map((f) => (
              <li key={f.id}>
                <button
                  onClick={() => useUiStore.getState().select({ kind: 'feature', wallId: id, id: f.id })}
                >
                  {f.type === 'door'
                    ? doorOperation(f) === 'opening'
                      ? 'Open archway'
                      : `${doorOperation(f)} door`
                    : f.type}{' '}
                  <span className="muted">{formatLength(f.width, project.settings.unit)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="btn-row">
        <button
          className="btn"
          onClick={() => {
            let newId = '';
            upd(
              (d) =>
                void (newId = splitWall(d.plan, id, { x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 })),
            );
            if (newId) useUiStore.getState().select({ kind: 'node', id: newId });
          }}
        >
          Split in half
        </button>
        <button className="btn danger" onClick={deleteSelection}>
          <Icon name="trash" size={16} /> Delete
        </button>
      </div>
    </>
  );
}

function NodeInspector({ id }: { id: string }) {
  const project = useProject();
  const n = project.plan.nodes[id];
  if (!n) return null;
  const degree = Object.values(project.plan.walls).filter((w) => w.a === id || w.b === id).length;
  return (
    <>
      <h3>Corner</h3>
      <Field label="X">
        <LengthInput
          value={n.x}
          min={-1e6}
          max={1e6}
          onChange={(x) => projectStore.update((d) => moveNode(d.plan, id, { x, y: n.y }))}
        />
      </Field>
      <Field label="Y">
        <LengthInput
          value={n.y}
          min={-1e6}
          max={1e6}
          onChange={(y) => projectStore.update((d) => moveNode(d.plan, id, { x: n.x, y }))}
        />
      </Field>
      <p className="muted small">Drag a corner onto another corner to join them.</p>
      <button className="btn danger" onClick={deleteSelection}>
        <Icon name="trash" size={16} />{' '}
        {degree === 2 ? 'Remove corner (merge walls)' : 'Delete corner and walls'}
      </button>
    </>
  );
}

function FeatureInspector({ wallId, id }: { wallId: string; id: string }) {
  const project = useProject();
  const geom = usePlanGeometry();
  const w = project.plan.walls[wallId];
  const f = w?.features.find((x) => x.id === id);
  const g = geom.walls[wallId];
  if (!w || !f || !g) return null;
  const upd = (fn: (f: WallFeature) => void) => {
    let overlap = false;
    projectStore.update((d) => {
      const dw = d.plan.walls[wallId]!;
      const idx = dw.features.findIndex((x) => x.id === id);
      if (idx < 0) return;
      const copy = { ...dw.features[idx]! };
      fn(copy);
      copy.offset = clampOffset(d.plan, wallId, copy.offset, copy.width);
      if (featureOverlaps(dw, copy.offset, copy.width, id)) {
        overlap = true;
        return;
      }
      dw.features[idx] = copy;
      clampFeatures(d.plan, wallId);
      clampFeatureHeights(dw);
    });
    if (overlap) useUiStore.getState().showToast('Overlaps another opening on this wall', 'error');
  };
  const title =
    f.type === 'door'
      ? doorOperation(f) === 'opening'
        ? 'Open archway'
        : `${DOOR_OPERATIONS.find((o) => o.value === doorOperation(f))!.label} door`
      : { window: 'Window', recess: 'Recess' }[f.type];
  return (
    <>
      <h3>{title}</h3>
      <Field label="Width">
        <LengthInput
          value={f.width}
          min={100}
          max={g.length}
          onChange={(v) => upd((x) => void (x.width = v))}
        />
      </Field>
      <Field label="Height">
        <LengthInput
          value={f.height}
          min={100}
          max={w.height}
          onChange={(v) => upd((x) => void (x.height = v))}
        />
      </Field>
      {(f.type === 'window' || f.type === 'recess') && (
        <Field label="From floor">
          <LengthInput
            value={f.sill}
            min={0}
            max={Math.max(0, w.height - f.height)}
            onChange={(v) => upd((x) => void ((x as { sill: number }).sill = v))}
          />
        </Field>
      )}
      {f.type === 'recess' && (
        <Field label="Depth" hint={`Wall is ${formatLength(w.thickness, project.settings.unit)} thick`}>
          <LengthInput
            value={f.depth}
            min={10}
            max={Math.max(10, w.thickness - 5)}
            onChange={(v) => upd((x) => void ((x as { depth: number }).depth = v))}
          />
        </Field>
      )}
      <Field label="Distance from wall start">
        <LengthInput
          value={f.offset}
          min={0}
          max={g.length}
          onChange={(v) => upd((x) => void (x.offset = v))}
        />
      </Field>
      <Field label="Distance from wall end">
        <LengthInput
          value={g.length - f.offset - f.width}
          min={0}
          max={g.length}
          onChange={(v) => upd((x) => void (x.offset = g.length - x.width - v))}
        />
      </Field>
      {f.type === 'door' && (
        <DoorControls
          door={f}
          wall={w}
          length={g.length}
          unit={project.settings.unit}
          upd={upd}
        />
      )}
      <div className="btn-row">
        <button className="btn" onClick={() => centerSelectionOnWall()}>
          Center on wall
        </button>
        {f.type === 'recess' && (
          <button
            className="btn"
            onClick={() =>
              upd((x) => void ((x as { side: string }).side = f.side === 'left' ? 'right' : 'left'))
            }
          >
            Other wall face
          </button>
        )}
      </div>
      <button className="btn danger" onClick={deleteSelection}>
        <Icon name="trash" size={16} /> Delete
      </button>
    </>
  );
}

function DoorControls({
  door,
  wall,
  length,
  unit,
  upd,
}: {
  door: Door;
  wall: Wall;
  length: number;
  unit: 'mm' | 'cm';
  upd: (fn: (f: WallFeature) => void) => void;
}) {
  const op = doorOperation(door);
  const setDoor = (fn: (d: Door) => void) => upd((x) => x.type === 'door' && fn(x));
  const problem = slidingDoorProblem(wall, length, door, unit);
  const flip = () => setDoor((d) => void (d.hinge = d.hinge === 'start' ? 'end' : 'start'));
  const otherSide = () => setDoor((d) => void (d.swing = d.swing === 'left' ? 'right' : 'left'));
  return (
    <>
      <Field label="Type" hint={DOOR_OPERATIONS.find((o) => o.value === op)!.hint}>
        <select
          value={op}
          onChange={(e) => {
            const v = e.target.value as DoorOperation;
            setDoor((d) => {
              if (v === 'hinged') delete d.operation;
              else d.operation = v;
            });
          }}
        >
          {DOOR_OPERATIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
      {problem && <IssueList issues={[{ level: 'warning', message: problem }]} okText="" />}
      {(op === 'hinged' || op === 'pocket' || op === 'barn') && (
        <div className="btn-row">
          {op === 'hinged' && (
            <>
              <button className="btn" onClick={flip}>
                <Icon name="flip" size={16} /> Flip hinge
              </button>
              <button className="btn" onClick={otherSide}>
                Swing side
              </button>
            </>
          )}
          {(op === 'pocket' || op === 'barn') && (
            <button className="btn" onClick={flip}>
              <Icon name="flip" size={16} /> Slide the other way
            </button>
          )}
          {op === 'barn' && (
            <button className="btn" onClick={otherSide}>
              Other wall face
            </button>
          )}
        </div>
      )}
    </>
  );
}

function CeilingInspector({ id }: { id: string }) {
  const project = useProject();
  const z = project.plan.ceilings?.[id];
  const [name, setName] = useState(z?.name ?? '');
  useEffect(() => {
    if (z) setName(z.name);
  }, [z]);
  if (!z) return null;
  const upd = (fn: (z: CeilingZone) => void) =>
    projectStore.update((d) => {
      const dz = d.plan.ceilings?.[id];
      if (dz) fn(dz);
    });
  const xs = z.points.map((p) => p.x);
  const ys = z.points.map((p) => p.y);
  const unit = project.settings.unit;
  return (
    <>
      <h3>Lowered ceiling</h3>
      <Field label="Name">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => upd((x) => void (x.name = name.trim() || 'Lowered ceiling'))}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      </Field>
      <Field
        label="Ceiling height"
        hint="Closets and furniture under any part of this area must fit below it."
      >
        <LengthInput
          value={z.height}
          min={1000}
          max={6000}
          onChange={(v) => upd((x) => void (x.height = v))}
        />
      </Field>
      <div className="stats">
        <div>
          <strong>{formatArea(zoneArea(z))}</strong> area
        </div>
        <div>
          <strong>
            {formatLength(Math.max(...xs) - Math.min(...xs), unit, false)} ×{' '}
            {formatLength(Math.max(...ys) - Math.min(...ys), unit)}
          </strong>{' '}
          outer size
        </div>
      </div>
      <p className="muted small">Drag the area to move it, or a corner to resize it (snaps to wall faces).</p>
      <button className="btn danger" onClick={deleteSelection}>
        <Icon name="trash" size={16} /> Delete
      </button>
    </>
  );
}

function RoomInspector({ roomKey }: { roomKey: string }) {
  const project = useProject();
  const geom = usePlanGeometry();
  const room = geom.roomByKey[roomKey];
  const [name, setName] = useState(room?.name ?? '');
  useEffect(() => {
    if (room) setName(room.name);
  }, [room]);
  if (!room) return <p className="muted">Room no longer exists.</p>;
  const meta = project.plan.roomMeta[roomKey];
  const wallCeiling = Math.min(...room.wallIds.map((id) => project.plan.walls[id]?.height ?? Infinity));
  let perimeter = 0;
  for (let i = 0; i < room.polygon.length; i++) {
    const a = room.polygon[i]!;
    const b = room.polygon[(i + 1) % room.polygon.length]!;
    perimeter += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const activeFloor = getFloorFinish(meta?.floor).id;
  const activeWallColor = meta?.wallColor ?? WALL_COLORS[0]!.color;
  return (
    <>
      <h3>Room</h3>
      <Field label="Name">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() =>
            projectStore.update(
              (d) =>
                void (d.plan.roomMeta[roomKey] = {
                  ...d.plan.roomMeta[roomKey],
                  name: name.trim() || room.name,
                }),
            )
          }
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      </Field>
      <Field label="Floor finish">
        <div className="swatch-grid">
          {FLOOR_FINISHES.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`finish-chip ${activeFloor === f.id ? 'on' : ''}`}
              title={f.label}
              onClick={() =>
                projectStore.update(
                  (d) =>
                    void (d.plan.roomMeta[roomKey] = {
                      name: d.plan.roomMeta[roomKey]?.name ?? room.name,
                      ...d.plan.roomMeta[roomKey],
                      floor: f.id,
                    }),
                )
              }
            >
              <span className="swatch" style={{ background: f.color3d }} />
              {f.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Wall colour">
        <div className="swatch-grid">
          {WALL_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`color-swatch ${activeWallColor === c.color ? 'on' : ''}`}
              style={{ background: c.color }}
              title={c.label}
              onClick={() =>
                projectStore.update(
                  (d) =>
                    void (d.plan.roomMeta[roomKey] = {
                      name: d.plan.roomMeta[roomKey]?.name ?? room.name,
                      ...d.plan.roomMeta[roomKey],
                      wallColor: c.color,
                    }),
                )
              }
            />
          ))}
        </div>
      </Field>
      <Field
        label="Ceiling height"
        hint={
          meta?.ceiling ? undefined : 'Set by the lowest wall. Use “Lowered ceiling area” for part of a room.'
        }
      >
        <div className="row">
          <LengthInput
            value={roomCeiling(project.plan, room)}
            min={1000}
            max={Math.max(6000, wallCeiling)}
            onChange={(v) =>
              projectStore.update(
                (d) =>
                  void (d.plan.roomMeta[roomKey] = {
                    name: d.plan.roomMeta[roomKey]?.name ?? room.name,
                    ...d.plan.roomMeta[roomKey],
                    ceiling: Math.round(v),
                  }),
              )
            }
          />
          {meta?.ceiling !== undefined && (
            <button
              className="btn small"
              title="Use wall heights again"
              onClick={() =>
                projectStore.update((d) => {
                  if (d.plan.roomMeta[roomKey]) delete d.plan.roomMeta[roomKey]!.ceiling;
                })
              }
            >
              Reset
            </button>
          )}
        </div>
      </Field>
      <div className="stats">
        <div>
          <strong>{formatArea(room.area)}</strong> floor area
        </div>
        <div>
          <strong>{(perimeter / 1000).toFixed(2)} m</strong> perimeter
        </div>
      </div>
    </>
  );
}

function InstanceInspector({ id }: { id: string }) {
  const project = useProject();
  const geom = usePlanGeometry();
  const ui = useUiStore();
  const inst = project.instances[id];
  if (!inst) return null;
  const fp = instanceFootprint(project, inst);
  const issues = checkFit(project, geom, inst);
  const unit = project.settings.unit;
  const users =
    inst.kind === 'closet'
      ? Object.values(project.instances).filter((i) => i.kind === 'closet' && i.defId === inst.defId).length
      : 0;
  const furnType = inst.kind === 'furniture' ? getFurnitureType(inst.type) : undefined;
  const snapped = fp ? findSnappedWall(geom, inst, fp) : null;

  return (
    <>
      <h3>{fp?.label ?? 'Object'}</h3>
      {fp && (
        <p className="muted small">
          {formatLength(fp.w, unit, false)} × {formatLength(fp.d, unit, false)} ×{' '}
          {formatLength(fp.h - fp.bottom, unit)}
          {fp.bottom > 0 ? ` · ${formatLength(fp.bottom, unit)} above floor` : ''}
        </p>
      )}
      <IssueList issues={issues} okText="Fits" />
      <div className="btn-row">
        <button className="btn" title="Rotate left (Q)" onClick={() => rotateSelection(-Math.PI / 2)}>
          <Icon name="rotateL" size={16} />
        </button>
        <button className="btn" title="Rotate right (E)" onClick={() => rotateSelection(Math.PI / 2)}>
          <Icon name="rotate" size={16} />
        </button>
        <button className="btn" title="Duplicate (Ctrl+D)" onClick={duplicateSelection}>
          <Icon name="duplicate" size={16} />
        </button>
        <button className="btn" title="Resize width to fill the gap between walls/objects" onClick={fitSelectionToGap}>
          <Icon name="magnet" size={16} /> Fit to gap
        </button>
        {snapped && (
          <button className="btn" title="Center along this wall" onClick={() => centerSelectionOnWall()}>
            Center on wall
          </button>
        )}
      </div>
      <Field label="Rotation">
        <NumberInput
          value={Math.round(((((inst.rotation * 180) / Math.PI) % 360) + 360) % 360)}
          min={0}
          max={359}
          step={15}
          suffix="°"
          onChange={(v) => projectStore.update((d) => void (d.instances[id]!.rotation = (v * Math.PI) / 180))}
        />
      </Field>
      {inst.kind === 'closet' && (
        <>
          <Field label="Design">
            <select
              value={inst.defId}
              onChange={(e) =>
                projectStore.update(
                  (d) => void ((d.instances[id] as { defId: string }).defId = e.target.value),
                )
              }
            >
              {Object.values(project.closets).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          {users > 1 && (
            <p className="muted small">This design is used {users} times. Edits apply to all of them.</p>
          )}
          <div className="btn-row">
            <button
              className="btn primary"
              onClick={() => ui.set({ view: 'closet', editingClosetId: inst.defId, closetSelection: null })}
            >
              <Icon name="edit" size={16} /> Edit design
            </button>
            {users > 1 && (
              <button
                className="btn"
                onClick={() =>
                  projectStore.update((d) => {
                    const copy = cloneClosetDef(d.closets[inst.defId]!);
                    d.closets[copy.id] = copy;
                    (d.instances[id] as { defId: string }).defId = copy.id;
                  })
                }
              >
                <Icon name="copy" size={16} /> Make unique
              </button>
            )}
          </div>
        </>
      )}
      {inst.kind === 'furniture' && (
        <>
          {furnType?.presets && (
            <Field label="Size presets">
              <div className="preset-row">
                {furnType.presets.map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    className="btn small"
                    onClick={() =>
                      projectStore.update((d) => {
                        const di = d.instances[id];
                        if (di?.kind === 'furniture') Object.assign(di.params, pr.params);
                      })
                    }
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </Field>
          )}
          <ParamEditor
            defs={furnType?.params ?? []}
            values={inst.params}
            onChange={(k, v) =>
              projectStore.update(
                (d) => void ((d.instances[id] as { params: Record<string, number> }).params[k] = v as number),
              )
            }
          />
          <Field label="Colour">
            <div className="swatch-grid">
              {OBJECT_SWATCHES.map((col) => (
                <button
                  key={col}
                  type="button"
                  className={`color-swatch ${inst.color.toLowerCase() === col ? 'on' : ''}`}
                  style={{ background: col }}
                  onClick={() =>
                    projectStore.update(
                      (d) => void ((d.instances[id] as { color: string }).color = col),
                    )
                  }
                />
              ))}
              <input
                type="color"
                value={inst.color}
                onChange={(e) =>
                  projectStore.update(
                    (d) => void ((d.instances[id] as { color: string }).color = e.target.value),
                  )
                }
              />
            </div>
          </Field>
        </>
      )}
      <button className="btn danger" onClick={deleteSelection}>
        <Icon name="trash" size={16} /> Remove from plan
      </button>
    </>
  );
}
