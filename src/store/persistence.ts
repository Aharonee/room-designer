/**
 * Browser persistence. Projects live in IndexedDB (large quota, structured data);
 * cookies are far too small (~4 KB) for design data. The last opened project id is in localStorage.
 */
import { createStore, del, get, keys, set } from 'idb-keyval';
import { newId } from '@/core/id';
import { migrateProject } from '@/core/model/migrations';
import type { Project } from '@/core/model/schema';
import { useProjectStore } from './projectStore';

const db = createStore('closet-planner', 'projects');
const LAST_KEY = 'closet-planner:last-project';

export interface ProjectSummary {
  id: string;
  name: string;
  modified: number;
  lastExported?: number;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const ids = (await keys(db)) as string[];
  const items = await Promise.all(ids.map((id) => get<Project>(id, db)));
  return items
    .filter((p): p is Project => !!p)
    .map((p) => ({ id: p.id, name: p.name, modified: p.modified, lastExported: p.lastExported }))
    .sort((a, b) => b.modified - a.modified);
}

export async function loadStoredProject(id: string): Promise<Project | null> {
  const raw = await get(id, db);
  return raw ? migrateProject(raw) : null;
}

export const saveProject = (p: Project) => set(p.id, p, db);
export const deleteStoredProject = (id: string) => del(id, db);

export async function duplicateProject(source: Project): Promise<Project> {
  const now = Date.now();
  const copy: Project = structuredClone(source);
  copy.id = newId('p');
  copy.name = `${source.name} (copy)`;
  copy.created = now;
  copy.modified = now;
  delete copy.lastExported;
  await saveProject(copy);
  return copy;
}

export function rememberLastProject(id: string) {
  try {
    localStorage.setItem(LAST_KEY, id);
  } catch {
    /* ignore */
  }
}
export function lastProjectId(): string | null {
  try {
    return localStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
}

export type SaveStatus = 'saved' | 'saving' | 'error';
let statusListeners: ((s: SaveStatus) => void)[] = [];
export const onSaveStatus = (fn: (s: SaveStatus) => void) => {
  statusListeners.push(fn);
  return () => {
    statusListeners = statusListeners.filter((f) => f !== fn);
  };
};
const emit = (s: SaveStatus) => statusListeners.forEach((f) => f(s));

/** Debounced autosave of every change. Also asks the browser not to evict our storage. */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  void navigator.storage?.persist?.().catch(() => undefined);
  const unsub = useProjectStore.subscribe((state, prev) => {
    if (state.project === prev.project) return;
    emit('saving');
    clearTimeout(timer);
    timer = setTimeout(() => {
      const p = useProjectStore.getState().project;
      saveProject(p)
        .then(() => {
          rememberLastProject(p.id);
          emit('saved');
        })
        .catch(() => emit('error'));
    }, 400);
  });
  return () => {
    clearTimeout(timer);
    unsub();
  };
}
