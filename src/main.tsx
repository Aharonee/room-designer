import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createSampleProject } from '@/core/model/sample';
import type { Project } from '@/core/model/schema';
import {
  lastProjectId,
  listProjects,
  loadStoredProject,
  rememberLastProject,
  saveProject,
  startAutosave,
} from '@/store/persistence';
import { useProjectStore } from '@/store/projectStore';
import { takeSharedProject } from '@/store/share';
import { useUiStore } from '@/store/uiStore';
import { App } from './App';
import './styles.css';

const toastLater = (msg: string, level: 'info' | 'error' = 'info') =>
  setTimeout(() => useUiStore.getState().showToast(msg, level), 500);

/** A project from a share link wins; otherwise the last opened one, the most recent one, or the sample. */
async function pickStartProject(): Promise<Project> {
  try {
    const shared = await takeSharedProject();
    if (shared) {
      await saveProject(shared);
      toastLater(`Opened shared project “${shared.name}” — saved as a new project`);
      return shared;
    }
  } catch (e) {
    console.error('Could not open shared link', e);
    toastLater('This share link is damaged or incomplete', 'error');
  }
  try {
    const last = lastProjectId();
    const fromLast = last ? await loadStoredProject(last) : null;
    if (fromLast) return fromLast;
    const [recent] = await listProjects();
    const fromRecent = recent ? await loadStoredProject(recent.id) : null;
    if (fromRecent) return fromRecent;
  } catch (e) {
    console.error('Could not load saved project', e);
  }
  const sample = createSampleProject();
  await saveProject(sample).catch(() => undefined);
  return sample;
}

async function boot() {
  const project = await pickStartProject();
  rememberLastProject(project.id);
  useProjectStore.getState().load(project);
  startAutosave();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void boot();
