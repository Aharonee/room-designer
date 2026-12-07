import { useEffect, useState } from 'react';
import { createEmptyProject } from '@/core/model/defaults';
import { PROJECT_TEMPLATES, type ProjectTemplate } from '@/core/model/templates';
import { exportProject, importProjectFile, pickFile } from '@/store/io';
import {
  deleteStoredProject,
  duplicateProject,
  listProjects,
  loadStoredProject,
  saveProject,
  type ProjectSummary,
} from '@/store/persistence';
import { useProjectStore } from '@/store/projectStore';
import { MAX_SHARE_CHARS, shareUrl } from '@/store/share';
import { useUiStore } from '@/store/uiStore';
import { Dialog } from '@/ui/Dialog';
import { Icon } from '@/ui/Icon';

const ago = (t?: number) => {
  if (!t) return 'never';
  const d = (Date.now() - t) / 86_400_000;
  if (d < 1 / 24) return 'just now';
  if (d < 1) return `${Math.round(d * 24)} h ago`;
  return `${Math.round(d)} days ago`;
};

export function ProjectsDialog() {
  const current = useProjectStore((s) => s.project);
  const [items, setItems] = useState<ProjectSummary[]>([]);
  const ui = useUiStore();
  const close = () => ui.set({ dialog: null });
  const refresh = () => void listProjects().then(setItems);
  useEffect(refresh, [current.id]);

  const open = async (id: string) => {
    await saveProject(useProjectStore.getState().project);
    const p = await loadStoredProject(id);
    if (p) {
      useProjectStore.getState().load(p);
      ui.set({ selection: null, editingClosetId: null, dialog: null });
    }
  };
  const create = async () => {
    await saveProject(useProjectStore.getState().project);
    const p = createEmptyProject('New project');
    await saveProject(p);
    useProjectStore.getState().load(p);
    ui.set({ selection: null, editingClosetId: null, dialog: null, view: 'plan', tool: 'room' });
  };
  const createFromTemplate = async (tpl: ProjectTemplate) => {
    await saveProject(useProjectStore.getState().project);
    const p = tpl.create();
    await saveProject(p);
    useProjectStore.getState().load(p);
    ui.set({
      selection: null,
      editingClosetId: null,
      dialog: null,
      view: ui.view === 'closet' ? 'plan' : ui.view,
      tool: tpl.id === 'blank' ? 'room' : 'select',
    });
  };
  const duplicate = async (id: string) => {
    const cur = useProjectStore.getState().project;
    await saveProject(cur);
    const src = id === cur.id ? cur : await loadStoredProject(id);
    if (!src) return;
    const copy = await duplicateProject(src);
    useProjectStore.getState().load(copy);
    ui.set({ selection: null, editingClosetId: null, dialog: null });
    ui.showToast(`Duplicated as “${copy.name}”`);
  };

  return (
    <Dialog title="Projects" onClose={close} wide>
      <p className="muted small">
        Projects are saved automatically in this browser. Export a backup file now and then. Each floor is its
        own project.
      </p>
      <div className="btn-row">
        <button className="btn primary" onClick={() => void create()}>
          <Icon name="plus" size={16} /> New project
        </button>
        <button className="btn" onClick={exportProject}>
          <Icon name="download" size={16} /> Export current
        </button>
        <button
          className="btn"
          onClick={async () => {
            const f = await pickFile();
            if (!f) return;
            try {
              const p = await importProjectFile(f);
              ui.set({ selection: null, editingClosetId: null, dialog: null });
              ui.showToast(`Imported “${p.name}”`);
            } catch (e) {
              ui.showToast((e as Error).message, 'error');
            }
          }}
        >
          <Icon name="upload" size={16} /> Import file
        </button>
        <button
          className="btn"
          title="Copy a link that contains the whole project"
          onClick={async () => {
            const url = await shareUrl(useProjectStore.getState().project);
            if (url.length > MAX_SHARE_CHARS)
              return ui.showToast(
                `Project is too large for a link (${Math.round(url.length / 1000)} k characters) — export a file instead`,
                'error',
              );
            try {
              await navigator.clipboard.writeText(url);
              ui.showToast(
                useProjectStore.getState().project.underlay
                  ? 'Share link copied (without the trace image) — opening it imports a copy of this project'
                  : 'Share link copied — opening it imports a copy of this project',
              );
            } catch {
              prompt('Copy this link:', url);
            }
          }}
        >
          <Icon name="share" size={16} /> Copy share link
        </button>
      </div>
      <h4>Start from a template</h4>
      <div className="template-picker">
        {PROJECT_TEMPLATES.map((t) => (
          <button key={t.id} className="tpl-card" onClick={() => void createFromTemplate(t)}>
            <strong>{t.label}</strong>
            <span className="muted small">{t.subtitle}</span>
          </button>
        ))}
      </div>
      <h4>Saved in this browser</h4>
      <table className="table projects">
        <thead>
          <tr>
            <th>Name</th>
            <th>Modified</th>
            <th>Last backup</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p.id} className={p.id === current.id ? 'current' : ''}>
              <td>{p.id === current.id ? <strong>{current.name} (open)</strong> : p.name}</td>
              <td>{ago(p.modified)}</td>
              <td>{ago(p.lastExported)}</td>
              <td className="num">
                <button
                  className="icon-btn"
                  title="Duplicate project"
                  aria-label={`Duplicate ${p.name}`}
                  onClick={() => void duplicate(p.id)}
                >
                  <Icon name="copy" size={16} />
                </button>
                {p.id !== current.id && (
                  <>
                    <button className="btn small" onClick={() => void open(p.id)}>
                      Open
                    </button>
                    <button
                      className="icon-btn"
                      aria-label="Delete"
                      onClick={async () => {
                        if (!confirm(`Delete “${p.name}” from this browser? This cannot be undone.`)) return;
                        await deleteStoredProject(p.id);
                        refresh();
                      }}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
