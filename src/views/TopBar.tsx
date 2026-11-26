import { useEffect, useState } from 'react';
import { exportProject } from '@/store/io';
import { onSaveStatus, type SaveStatus } from '@/store/persistence';
import { useProjectStore } from '@/store/projectStore';
import { useUiStore, type ViewId } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';
import { Segmented } from '@/ui/fields';

const VIEWS: { value: ViewId; label: string; icon: string }[] = [
  { value: 'plan', label: 'Plan', icon: 'plan' },
  { value: '3d', label: '3D', icon: 'cube' },
  { value: 'split', label: 'Split', icon: 'split' },
  { value: 'closet', label: 'Closet designer', icon: 'closet' },
];

const BACKUP_REMINDER_DAYS = 7;

export function TopBar() {
  const { project, past, future, undo, redo, update } = useProjectStore();
  const { view, set } = useUiStore();
  const [status, setStatus] = useState<SaveStatus>('saved');
  useEffect(() => onSaveStatus(setStatus), []);
  const hasContent = Object.keys(project.plan.walls).length > 0;
  // Remind when there are changes and the last backup is older than a week (measured from the last edit).
  const base = project.lastExported ?? project.created;
  const stale = hasContent && project.modified - base > BACKUP_REMINDER_DAYS * 86_400_000;
  return (
    <header className="topbar">
      <div className="brand">
        <img src="./favicon.svg" alt="" width={22} height={22} />
        <span>Closet Planner</span>
      </div>
      <input
        className="project-name"
        value={project.name}
        aria-label="Project name"
        onChange={(e) => update((d) => void (d.name = e.target.value))}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <button className="btn small" onClick={() => set({ dialog: 'projects' })}>
        <Icon name="folder" size={16} /> Projects
      </button>
      <button
        className={`btn small ${stale ? 'warn' : ''}`}
        onClick={exportProject}
        title={stale ? 'Not backed up recently — export a file' : 'Download the project as a file'}
      >
        <Icon name="download" size={16} /> {stale ? 'Back up' : 'Export'}
      </button>
      <span className={`save-status ${status}`}>
        {status === 'saving' ? 'Saving…' : status === 'error' ? 'Save failed' : 'Saved'}
      </span>
      <span className="spacer" />
      <Segmented
        value={view}
        onChange={(v) => set({ view: v })}
        options={VIEWS.map((v) => ({
          value: v.value,
          title: v.label,
          label: (
            <>
              <Icon name={v.icon} size={16} />
              <span className="label-text">{v.label}</span>
            </>
          ),
        }))}
      />
      <span className="spacer" />
      <button className="icon-btn" title="Undo (Ctrl+Z)" onClick={undo} disabled={!past.length}>
        <Icon name="undo" />
      </button>
      <button className="icon-btn" title="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!future.length}>
        <Icon name="redo" />
      </button>
      <select
        className="unit-select"
        value={project.settings.unit}
        onChange={(e) => update((d) => void (d.settings.unit = e.target.value as 'mm' | 'cm'))}
        aria-label="Units"
      >
        <option value="mm">mm</option>
        <option value="cm">cm</option>
      </select>
      <button className="icon-btn" title="Help" onClick={() => set({ dialog: 'help' })}>
        <Icon name="help" />
      </button>
    </header>
  );
}
