import { buildCloset } from '@/core/closet/generate';
import { cloneClosetDef } from '@/core/closet/ops';
import { CLOSET_TEMPLATES } from '@/core/closet/templates';
import { closetCost, formatMoney, hasAnyPrice } from '@/core/pricing/cost';
import { formatLength } from '@/core/units';
import { useProject } from '@/store/hooks';
import { exportClosetDesign, importClosetFile, pickFile } from '@/store/io';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';
import { useState } from 'react';
import { ClosetInspector } from './ClosetInspector';
import { ClosetPreview3D } from './ClosetPreview3D';
import { Menu } from '@/ui/Menu';
import { Elevation, elevationExport } from './Elevation';

export function ClosetDesigner() {
  const project = useProject();
  const ui = useUiStore();
  const [open, setOpen] = useState(0);
  const closets = Object.values(project.closets);
  // null = open the first design; 'new' (or a deleted id) = show the template picker.
  const def = ui.editingClosetId === null ? closets[0] : project.closets[ui.editingClosetId];

  const createFrom = (tplId: string) => {
    const tpl = CLOSET_TEMPLATES.find((t) => t.id === tplId)!;
    const d = tpl.create();
    projectStore.update((p) => void (p.closets[d.id] = d));
    ui.set({ editingClosetId: d.id, closetSelection: null });
  };

  const list = (
    <aside className="sidebar library">
      <section>
        <h3>Designs in this project</h3>
        {closets.map((c) => (
          <div key={c.id} className={`lib-item ${c.id === def?.id ? 'on' : ''}`}>
            <button
              className="lib-main"
              onClick={() => ui.set({ editingClosetId: c.id, closetSelection: null })}
            >
              <Icon name="closet" />
              <span>
                <strong>{c.name}</strong>
                <small>
                  {formatLength(c.width, project.settings.unit, false)} ×{' '}
                  {formatLength(c.height, project.settings.unit)}
                </small>
              </span>
            </button>
          </div>
        ))}
        {!closets.length && <p className="muted small">None yet — start from a template below.</p>}
      </section>
      <section>
        <h3>New from template</h3>
        <div className="lib-grid">
          {CLOSET_TEMPLATES.map((t) => (
            <button key={t.id} className="lib-chip" onClick={() => createFrom(t.id)}>
              <Icon name="plus" size={14} /> {t.label}
            </button>
          ))}
        </div>
        <button
          className="btn small block"
          onClick={async () => {
            const f = await pickFile();
            if (!f) return;
            try {
              const d = await importClosetFile(f);
              ui.set({ editingClosetId: d.id });
              ui.showToast(`Imported “${d.name}”`);
            } catch (e) {
              ui.showToast((e as Error).message, 'error');
            }
          }}
        >
          <Icon name="upload" size={16} /> Import design file
        </button>
      </section>
    </aside>
  );

  if (!def) {
    return (
      <div className="designer">
        {list}
        <div className="designer-empty">
          <h2>Closet designer</h2>
          <p>Pick a design on the left or start from a template.</p>
          <div className="template-grid">
            {CLOSET_TEMPLATES.map((t) => (
              <button key={t.id} className="template-card" onClick={() => createFrom(t.id)}>
                <Icon name="closet" size={28} />
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const build = buildCloset(def, project.materials);
  const priced = hasAnyPrice(project);
  const cost = priced ? closetCost(build, project.materials, project.pricing) : null;
  const placeIt = () =>
    ui.set({ view: 'plan', tool: 'place', placing: { kind: 'closet', defId: def.id }, selection: null });

  return (
    <div className="designer">
      {list}
      <div className="designer-main">
        <div className="designer-toolbar">
          <strong className="designer-title">{def.name}</strong>
          <label className="check">
            <input
              type="checkbox"
              checked={ui.showFronts}
              onChange={(e) => ui.set({ showFronts: e.target.checked })}
            />{' '}
            Show doors
          </label>
          {def.frontStyle === 'hinged' && ui.showFronts && (
            <label className="check">
              Open
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={open}
                onChange={(e) => setOpen(Number(e.target.value))}
              />
            </label>
          )}
          <span className="spacer" />
          {cost && (
            <button
              className="price-chip"
              title="Cost estimate — see Cut list"
              onClick={() => ui.set({ dialog: 'pricing' })}
            >
              ≈ {formatMoney(cost.total, project.pricing?.currency ?? '')}
              {cost.partial ? ' (partial)' : ''}
            </button>
          )}
          <button
            className="btn small"
            title="Duplicate design"
            onClick={() => {
              const copy = cloneClosetDef(def);
              projectStore.update((p) => void (p.closets[copy.id] = copy));
              ui.set({ editingClosetId: copy.id });
            }}
          >
            <Icon name="copy" size={16} />
          </button>
          <Menu
            title="Export the front view as an image"
            button={<Icon name="image" size={16} />}
            items={[
              { label: 'Front view — PNG', onClick: () => void elevationExport.current?.('png') },
              { label: 'Front view — SVG', onClick: () => void elevationExport.current?.('svg') },
            ]}
          />
          <button
            className="btn small"
            title="Export design to a file"
            onClick={() => exportClosetDesign(def)}
          >
            <Icon name="download" size={16} />
          </button>
          <button
            className="btn small danger"
            title="Delete design"
            onClick={() => {
              const used = Object.values(project.instances).filter(
                (i) => i.kind === 'closet' && i.defId === def.id,
              ).length;
              if (
                !confirm(
                  used
                    ? `Delete “${def.name}” and remove its ${used} placement(s) from the plan?`
                    : `Delete “${def.name}”?`,
                )
              )
                return;
              projectStore.update((p) => {
                delete p.closets[def.id];
                for (const [id, i] of Object.entries(p.instances))
                  if (i.kind === 'closet' && i.defId === def.id) delete p.instances[id];
              });
              const remaining = Object.keys(projectStore.get().closets);
              const curSel = ui.selection;
              const clearSel =
                curSel?.kind === 'instance' && !projectStore.get().instances[curSel.id] ? null : curSel;
              ui.set({
                editingClosetId: remaining[0] ?? 'new',
                closetSelection: null,
                selection: clearSel,
              });
            }}
          >
            <Icon name="trash" size={16} />
          </button>
          <button className="btn small primary" onClick={placeIt}>
            Place in plan
          </button>
        </div>
        <div className="designer-views">
          <Elevation def={def} build={build} materials={project.materials} unit={project.settings.unit} />
          <div className="designer-3d">
            <ClosetPreview3D
              def={def}
              build={build}
              materials={project.materials}
              showFronts={ui.showFronts}
              open={open}
              selectedSection={ui.closetSelection}
            />
          </div>
        </div>
      </div>
      <ClosetInspector project={project} def={def} build={build} />
    </div>
  );
}
