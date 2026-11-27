import { useState } from 'react';
import type { ClosetBuild } from '@/core/closet/generate';
import { INSERT_TYPES, getInsertType } from '@/core/closet/inserts';
import {
  doorBlocker,
  innerDoorCount,
  setDoor,
  findSection,
  removeSection,
  setChildCount,
  setInsert,
  splitSection,
  unsplitSection,
} from '@/core/closet/ops';
import type { ClosetDef, DoorKind, Project, Section } from '@/core/model/schema';
import { formatLength } from '@/core/units';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Field, LengthInput, NumberInput, ParamEditor, Segmented, Stepper } from '@/ui/fields';
import { Icon } from '@/ui/Icon';
import { IssueList } from '@/ui/IssueList';
import { CutListPanel } from './CutListPanel';

export function ClosetInspector({
  project,
  def,
  build,
}: {
  project: Project;
  def: ClosetDef;
  build: ClosetBuild;
}) {
  const [tab, setTab] = useState<'design' | 'cut'>('design');
  return (
    <aside className="sidebar inspector closet-inspector">
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'design', label: 'Design' },
          { value: 'cut', label: 'Cut list' },
        ]}
      />
      {tab === 'design' ? (
        <>
          <SectionCard def={def} build={build} unit={project.settings.unit} />
          <ClosetCard project={project} def={def} build={build} />
        </>
      ) : (
        <CutListPanel project={project} def={def} build={build} />
      )}
    </aside>
  );
}

const updDef = (id: string, fn: (d: ClosetDef) => void) => projectStore.update((p) => fn(p.closets[id]!));

function SectionCard({ def, build, unit }: { def: ClosetDef; build: ClosetBuild; unit: 'mm' | 'cm' }) {
  const { closetSelection, set } = useUiStore();
  const found = closetSelection ? findSection(def.root, closetSelection) : null;
  if (!found) {
    return (
      <div className="card hint-card">
        <p>
          <strong>Click a section</strong> in the front view to split it, add shelves, a rail or drawers, or
          set its door. Drag the boards between sections to resize.
        </p>
      </div>
    );
  }
  const { section: s, parent, index } = found;
  const box = build.sections[s.id]?.box;
  const childSize = parent?.children[index]?.size;
  const upd = (fn: (root: Section) => void) => updDef(def.id, (d) => fn(d.root));
  const type = getInsertType(s.insert.type);
  const axis = parent?.split === 'columns' ? 'Width' : 'Height';
  const issues = build.issues.filter((i) => i.sectionId === s.id);
  return (
    <div className="card">
      <div className="card-head">
        <h3>Section</h3>
        {parent && (
          <button className="btn small" onClick={() => set({ closetSelection: parent.id })}>
            Select parent
          </button>
        )}
      </div>
      {box && (
        <p className="muted small">
          Inside {formatLength(box.w, unit, false)} × {formatLength(box.h, unit, false)} ×{' '}
          {formatLength(box.d, unit)}
        </p>
      )}
      {parent && childSize && (
        <Field label={axis}>
          <div className="row">
            <Segmented
              value={childSize.mode}
              onChange={(mode) =>
                upd((r) => {
                  const p = findSection(r, parent.id)!.section;
                  const cur = build.sections[s.id]!.box;
                  p.children[index]!.size =
                    mode === 'fixed'
                      ? { mode, value: Math.round(parent.split === 'columns' ? cur.w : cur.h) }
                      : { mode, value: 1 };
                })
              }
              options={[
                { value: 'flex', label: 'Auto', title: 'Share the remaining space' },
                { value: 'fixed', label: 'Fixed' },
              ]}
            />
            {childSize.mode === 'fixed' ? (
              <LengthInput
                value={childSize.value}
                min={50}
                max={5000}
                onChange={(v) =>
                  upd(
                    (r) =>
                      void (findSection(r, parent.id)!.section.children[index]!.size = {
                        mode: 'fixed',
                        value: v,
                      }),
                  )
                }
              />
            ) : (
              <NumberInput
                value={childSize.value}
                min={0.1}
                max={10}
                step={0.5}
                suffix="×"
                onChange={(v) =>
                  upd(
                    (r) =>
                      void (findSection(r, parent.id)!.section.children[index]!.size = {
                        mode: 'flex',
                        value: v,
                      }),
                  )
                }
              />
            )}
          </div>
        </Field>
      )}
      {s.split === 'none' ? (
        <>
          <Field label="Split into">
            <div className="btn-row">
              <button className="btn small" onClick={() => upd((r) => splitSection(r, s.id, 'columns', 2))}>
                ‖ Columns
              </button>
              <button className="btn small" onClick={() => upd((r) => splitSection(r, s.id, 'rows', 2))}>
                ☰ Rows
              </button>
            </div>
          </Field>
          <Field label="Contents">
            <select value={s.insert.type} onChange={(e) => upd((r) => setInsert(r, s.id, e.target.value))}>
              {INSERT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <ParamEditor
            defs={type.params}
            values={s.insert.params}
            onChange={(k, v) => upd((r) => void (findSection(r, s.id)!.section.insert.params[k] = v))}
          />
        </>
      ) : (
        <>
          <Field label={s.split === 'columns' ? 'Columns' : 'Rows'}>
            <Stepper
              value={s.children.length}
              min={2}
              max={12}
              onChange={(n) => upd((r) => setChildCount(r, s.id, n))}
            />
          </Field>
          <button className="btn small" onClick={() => upd((r) => unsplitSection(r, s.id))}>
            Remove split
          </button>
        </>
      )}
      {def.frontStyle === 'hinged' && <DoorControl def={def} section={s} />}
      <IssueList issues={issues} />
      {parent && (
        <button
          className="btn small danger"
          onClick={() => {
            upd((r) => removeSection(r, s.id));
            set({ closetSelection: parent.id });
          }}
        >
          <Icon name="trash" size={14} /> Remove section
        </button>
      )}
    </div>
  );
}

/** Door picker that enforces one door per stack of sections. */
function DoorControl({ def, section }: { def: ClosetDef; section: Section }) {
  const { set, showToast } = useUiStore();
  const blocker = doorBlocker(def.root, section.id);
  if (blocker) {
    return (
      <Field label="Door">
        <p className="muted small door-note">
          Behind the door of an outer section.{' '}
          <button className="link-btn" onClick={() => set({ closetSelection: blocker.id })}>
            Select that section
          </button>
        </p>
      </Field>
    );
  }
  const inner = innerDoorCount(section);
  const choose = (door: DoorKind) => {
    let removed = 0;
    updDef(def.id, (d) => {
      removed = setDoor(d.root, section.id, door);
    });
    if (removed > 0) showToast(`Replaced ${removed} inner door${removed > 1 ? 's' : ''} with this one`);
  };
  return (
    <Field
      label="Door"
      hint={
        inner && section.door === 'none'
          ? `Adding a door here replaces ${inner} door${inner > 1 ? 's' : ''} inside it`
          : undefined
      }
    >
      <Segmented<DoorKind>
        value={section.door}
        onChange={choose}
        options={[
          { value: 'none', label: 'None' },
          { value: 'left', label: 'Left', title: 'Hinged on the left' },
          { value: 'right', label: 'Right', title: 'Hinged on the right' },
          { value: 'pair', label: 'Pair' },
        ]}
      />
    </Field>
  );
}

function ClosetCard({ project, def, build }: { project: Project; def: ClosetDef; build: ClosetBuild }) {
  const upd = (fn: (d: ClosetDef) => void) => updDef(def.id, fn);
  const boards = Object.values(project.materials).filter((m) => m.kind === 'board');
  const thin = Object.values(project.materials).filter((m) => m.kind === 'thin');
  const matSelect = (key: 'boardMaterial' | 'frontMaterial' | 'backMaterial', list: typeof boards) => (
    <select value={def[key]} onChange={(e) => upd((d) => void (d[key] = e.target.value))}>
      {list.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
  const general = build.issues.filter((i) => !i.sectionId);
  return (
    <div className="card">
      <h3>Closet</h3>
      <Field label="Name">
        <input
          value={def.name}
          onChange={(e) => upd((d) => void (d.name = e.target.value))}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </Field>
      <div className="grid-2">
        <Field label="Width">
          <LengthInput
            value={def.width}
            min={200}
            max={6000}
            onChange={(v) => upd((d) => void (d.width = v))}
          />
        </Field>
        <Field label="Height">
          <LengthInput
            value={def.height}
            min={200}
            max={4000}
            onChange={(v) => upd((d) => void (d.height = v))}
          />
        </Field>
        <Field
          label="Depth"
          hint={build.frontDepth ? `+ ${Math.round(build.frontDepth)} mm fronts` : undefined}
        >
          <LengthInput
            value={def.depth}
            min={150}
            max={1200}
            onChange={(v) => upd((d) => void (d.depth = v))}
          />
        </Field>
        <Field label="Plinth">
          <LengthInput
            value={def.plinth}
            min={0}
            max={300}
            onChange={(v) => upd((d) => void (d.plinth = v))}
          />
        </Field>
      </div>
      <Field label="Fronts">
        <Segmented
          value={def.frontStyle}
          onChange={(v) => upd((d) => void (d.frontStyle = v))}
          options={[
            { value: 'none', label: 'Open' },
            { value: 'hinged', label: 'Hinged' },
            { value: 'sliding', label: 'Sliding' },
          ]}
        />
      </Field>
      {def.frontStyle === 'sliding' && (
        <Field label="Sliding doors">
          <Stepper
            value={def.slidingDoors}
            min={2}
            max={6}
            onChange={(v) => upd((d) => void (d.slidingDoors = v))}
          />
        </Field>
      )}
      {def.frontStyle === 'hinged' && <p className="muted small">Select a section to give it a door.</p>}
      <Field label="Carcass">{matSelect('boardMaterial', boards)}</Field>
      <Field label="Fronts">{matSelect('frontMaterial', boards)}</Field>
      <Field label="Back">{matSelect('backMaterial', thin)}</Field>
      <button className="link-btn" onClick={() => useUiStore.getState().set({ dialog: 'materials' })}>
        Edit materials…
      </button>
      <IssueList issues={general} okText={build.issues.length ? undefined : 'No problems found'} />
      {build.issues.some((i) => i.sectionId) && (
        <p className="muted small">
          {build.issues.filter((i) => i.sectionId).length} section warning(s) — select sections marked in the
          front view.
        </p>
      )}
    </div>
  );
}
