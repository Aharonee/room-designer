import { useState } from 'react';
import { cloneClosetDef } from '@/core/closet/ops';
import { getFurnitureType } from '@/core/furniture/catalog';
import { add } from '@/core/math/vec';
import type { CeilingZone, Door, DoorOperation, Project, Wall, WallFeature } from '@/core/model/schema';
import { DOOR_OPERATIONS, doorOperation, slidingDoorProblem } from '@/core/plan/doors';
import { moveCeilingZone, roomCeiling, zoneArea } from '@/core/plan/ceilings';
import { checkFit, measureGap } from '@/core/placement/fit';
import { instanceFootprint } from '@/core/placement/footprint';
import { faceLength } from '@/core/plan/geometry';
import {
  clampFeatures,
  clampOffset,
  deleteNode,
  deleteWall,
  moveNode,
  setFaceLength,
  setWallLength,
  splitWall,
  translateNodes,
} from '@/core/plan/ops';
import { newId } from '@/core/id';
import { formatArea, formatLength } from '@/core/units';
import { buildCloset } from '@/core/closet/generate';
import { formatMoney, hasAnyPrice, projectCost } from '@/core/pricing/cost';
import { usePlanGeometry, useProject } from '@/store/hooks';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Field, LengthInput, NumberInput, ParamEditor, Segmented } from '@/ui/fields';
import { Icon } from '@/ui/Icon';
import { IssueList } from '@/ui/IssueList';

export function deleteSelection() {
  const { selection, select } = useUiStore.getState();
  if (!selection) return;
  projectStore.update((d) => {
    if (selection.kind === 'wall') deleteWall(d.plan, selection.id);
    if (selection.kind === 'node') deleteNode(d.plan, selection.id);
    if (selection.kind === 'instance') delete d.instances[selection.id];
    if (selection.kind === 'ceiling' && d.plan.ceilings) delete d.plan.ceilings[selection.id];
    if (selection.kind === 'feature') {
      const w = d.plan.walls[selection.wallId];
      if (w) w.features = w.features.filter((f) => f.id !== selection.id);
    }
  });
  select(null);
}

/** Copy the selected object and put the copy flush against its right side. */
export function duplicateSelection() {
  const ui = useUiStore.getState();
  const sel = ui.selection;
  if (sel?.kind !== 'instance') return;
  const project = projectStore.get();
  const inst = project.instances[sel.id];
  const fp = inst && instanceFootprint(project, inst);
  if (!inst || !fp) return;
  const id = newId('i');
  const c = Math.cos(inst.rotation);
  const s = Math.sin(inst.rotation);
  projectStore.update((d) => {
    d.instances[id] = {
      ...structuredClone(inst),
      id,
      x: Math.round(inst.x + c * fp.w),
      y: Math.round(inst.y + s * fp.w),
    };
  });
  ui.select({ kind: 'instance', id });
}

/** Arrow-key nudge of the selected object, corner, wall or opening. */
export function nudgeSelection(dx: number, dy: number) {
  const sel = useUiStore.getState().selection;
  if (!sel) return;
  projectStore.update((d) => {
    if (sel.kind === 'instance') {
      const i = d.instances[sel.id];
      if (i) {
        i.x += dx;
        i.y += dy;
      }
    } else if (sel.kind === 'ceiling') {
      const z = d.plan.ceilings?.[sel.id];
      if (z) moveCeilingZone(d.plan, sel.id, z.points, { x: dx, y: dy });
    } else if (sel.kind === 'node') {
      const n = d.plan.nodes[sel.id];
      if (n) moveNode(d.plan, sel.id, { x: n.x + dx, y: n.y + dy });
    } else if (sel.kind === 'wall') {
      const w = d.plan.walls[sel.id];
      if (w) translateNodes(d.plan, [w.a, w.b], { x: dx, y: dy });
    } else if (sel.kind === 'feature') {
      const w = d.plan.walls[sel.wallId];
      const f = w?.features.find((x) => x.id === sel.id);
      if (w && f) {
        const a = d.plan.nodes[w.a]!;
        const b = d.plan.nodes[w.b]!;
        const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const along = (dx * (b.x - a.x) + dy * (b.y - a.y)) / L;
        f.offset = clampOffset(d.plan, sel.wallId, f.offset + along, f.width);
      }
    }
  });
}

export function rotateSelection(delta: number) {
  const sel = useUiStore.getState().selection;
  if (sel?.kind !== 'instance') return;
  projectStore.update((d) => {
    const i = d.instances[sel.id];
    if (i) i.rotation = (i.rotation + delta) % (2 * Math.PI);
  });
}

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
      {geom.rooms.length > 0 && (
        <ul className="room-list">
          {geom.rooms.map((r) => (
            <li key={r.key}>
              <button onClick={() => useUiStore.getState().select({ kind: 'room', key: r.key })}>
                {r.name} <span className="muted">{formatArea(r.area)}</span>
              </button>
            </li>
          ))}
        </ul>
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
      <p className="muted small">
        Tip: select something in the plan to edit it. Lengths accept expressions like 2.4m, 120cm or 600+18.
      </p>
    </>
  );
}

function WallInspector({ id }: { id: string }) {
  const project = useProject();
  const geom = usePlanGeometry();
  const [anchor, setAnchor] = useState<'a' | 'b'>('a');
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
            { value: 'a', label: 'Start fixed' },
            { value: 'b', label: 'End fixed' },
          ]}
        />
      </Field>
      <Field label="Thickness">
        <LengthInput
          value={w.thickness}
          min={20}
          max={1000}
          onChange={(v) => upd((d) => void (d.plan.walls[id]!.thickness = v))}
        />
      </Field>
      <Field label="Height">
        <LengthInput
          value={w.height}
          min={300}
          max={10000}
          onChange={(v) => upd((d) => void (d.plan.walls[id]!.height = v))}
        />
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
                  {f.type === 'door' && f.operation ? `${f.operation} door` : f.type}{' '}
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
          onClick={() =>
            upd((d) => void splitWall(d.plan, id, { x: (g.a.x + g.b.x) / 2, y: (g.a.y + g.b.y) / 2 }))
          }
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
  const upd = (fn: (f: WallFeature) => void) =>
    projectStore.update((d) => {
      const df = d.plan.walls[wallId]!.features.find((x) => x.id === id)!;
      fn(df);
      df.offset = clampOffset(d.plan, wallId, df.offset, df.width);
      clampFeatures(d.plan, wallId);
    });
  const title =
    f.type === 'door'
      ? `${DOOR_OPERATIONS.find((o) => o.value === doorOperation(f))!.label} door`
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
            max={w.height}
            onChange={(v) => upd((x) => void ((x as { sill: number }).sill = v))}
          />
        </Field>
      )}
      {f.type === 'recess' && (
        <Field label="Depth" hint={`Wall is ${formatLength(w.thickness, project.settings.unit)} thick`}>
          <LengthInput
            value={f.depth}
            min={10}
            max={w.thickness}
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
      {f.type === 'door' && <DoorControls door={f} wall={w} length={g.length} upd={upd} />}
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
  upd,
}: {
  door: Door;
  wall: Wall;
  length: number;
  upd: (fn: (f: WallFeature) => void) => void;
}) {
  const op = doorOperation(door);
  const setDoor = (fn: (d: Door) => void) => upd((x) => x.type === 'door' && fn(x));
  const problem = slidingDoorProblem(wall, length, door);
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
    </>
  );
}

function CeilingInspector({ id }: { id: string }) {
  const project = useProject();
  const z = project.plan.ceilings?.[id];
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
          defaultValue={z.name}
          key={id}
          onBlur={(e) => upd((x) => void (x.name = e.target.value || 'Lowered ceiling'))}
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
  if (!room) return <p className="muted">Room no longer exists.</p>;
  const meta = project.plan.roomMeta[roomKey];
  const wallCeiling = Math.min(...room.wallIds.map((id) => project.plan.walls[id]?.height ?? Infinity));
  let perimeter = 0;
  for (let i = 0; i < room.polygon.length; i++) {
    const a = room.polygon[i]!;
    const b = room.polygon[(i + 1) % room.polygon.length]!;
    perimeter += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return (
    <>
      <h3>Room</h3>
      <Field label="Name">
        <input
          defaultValue={room.name}
          key={room.key}
          onBlur={(e) =>
            projectStore.update(
              (d) => void (d.plan.roomMeta[roomKey] = { ...d.plan.roomMeta[roomKey], name: e.target.value }),
            )
          }
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      </Field>
      <Field
        label="Ceiling height"
        hint={
          meta?.ceiling ? undefined : 'Set by the lowest wall. Use “Lowered ceiling area” for part of a room.'
        }
      >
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

  const fitToGap = () => {
    const gap = measureGap(project, geom, inst);
    if (!gap || !fp) return ui.showToast('No walls or objects found on both sides', 'error');
    const width = Math.floor(gap.left + gap.right - 2 * 5);
    if (width < 200) return ui.showToast('Gap is too narrow', 'error');
    projectStore.update((d) => {
      const di = d.instances[id]!;
      const pos = add({ x: di.x, y: di.y }, gap.shift);
      di.x = Math.round(pos.x);
      di.y = Math.round(pos.y);
      if (di.kind === 'closet') {
        const def = d.closets[di.defId]!;
        if (users > 1) {
          const copy = cloneClosetDef(def, `${def.name} ${formatLength(width, unit)}`);
          copy.width = width;
          d.closets[copy.id] = copy;
          di.defId = copy.id;
        } else def.width = width;
      } else di.params.width = width;
    });
    ui.showToast(`Resized to ${formatLength(width, unit)}${users > 1 ? ' (as a new design copy)' : ''}`);
  };

  return (
    <>
      <h3>{fp?.label ?? 'Object'}</h3>
      {fp && (
        <p className="muted small">
          {formatLength(fp.w, unit, false)} × {formatLength(fp.d, unit, false)} × {formatLength(fp.h, unit)}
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
        <button className="btn" title="Resize width to fill the gap between walls/objects" onClick={fitToGap}>
          <Icon name="magnet" size={16} /> Fit to gap
        </button>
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
          <ParamEditor
            defs={getFurnitureType(inst.type)?.params ?? []}
            values={inst.params}
            onChange={(k, v) =>
              projectStore.update(
                (d) => void ((d.instances[id] as { params: Record<string, number> }).params[k] = v as number),
              )
            }
          />
          <Field label="Colour">
            <input
              type="color"
              value={inst.color}
              onChange={(e) =>
                projectStore.update(
                  (d) => void ((d.instances[id] as { color: string }).color = e.target.value),
                )
              }
            />
          </Field>
        </>
      )}
      <button className="btn danger" onClick={deleteSelection}>
        <Icon name="trash" size={16} /> Remove from plan
      </button>
    </>
  );
}
