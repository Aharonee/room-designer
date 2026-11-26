import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createSampleProject } from '@/core/model/sample';
import {
  lastProjectId,
  listProjects,
  loadStoredProject,
  rememberLastProject,
  saveProject,
  startAutosave,
} from '@/store/persistence';
import { useProjectStore } from '@/store/projectStore';
import { App } from './App';
import './styles.css';

async function boot() {
  let project = null;
  try {
    const last = lastProjectId();
    project = last ? await loadStoredProject(last) : null;
    if (!project) {
      const [recent] = await listProjects();
      if (recent) project = await loadStoredProject(recent.id);
    }
  } catch (e) {
    console.error('Could not load saved project', e);
  }
  if (!project) {
    project = createSampleProject();
    await saveProject(project).catch(() => undefined);
  }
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
