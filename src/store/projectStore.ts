/**
 * The project store: the single source of truth for the document, with undo/redo.
 * All edits go through `update(recipe)`. Pointer drags wrap their updates in
 * beginGesture()/endGesture() so a whole drag becomes one undo step.
 */
import { produce, type Draft } from 'immer';
import { create } from 'zustand';
import { createEmptyProject } from '@/core/model/defaults';
import type { Project } from '@/core/model/schema';

const HISTORY_LIMIT = 200;

interface ProjectState {
  project: Project;
  past: Project[];
  future: Project[];
  gestureBase: Project | null;
  update: (recipe: (draft: Draft<Project>) => void) => void;
  beginGesture: () => void;
  endGesture: () => void;
  cancelGesture: () => void;
  undo: () => void;
  redo: () => void;
  /** Replace the document (open/import); clears history. */
  load: (project: Project) => void;
}

export const useProjectStore = create<ProjectState>()((set, get) => ({
  project: createEmptyProject(),
  past: [],
  future: [],
  gestureBase: null,

  update(recipe) {
    const { project, gestureBase, past } = get();
    const next = produce(project, recipe);
    if (next === project) return;
    const stamped = produce(next, (d) => {
      d.modified = Date.now();
    });
    if (gestureBase) set({ project: stamped });
    else set({ project: stamped, past: [...past, project].slice(-HISTORY_LIMIT), future: [] });
  },
  beginGesture() {
    if (!get().gestureBase) set({ gestureBase: get().project });
  },
  endGesture() {
    const { gestureBase, project, past } = get();
    if (!gestureBase) return;
    if (gestureBase === project) set({ gestureBase: null });
    else set({ gestureBase: null, past: [...past, gestureBase].slice(-HISTORY_LIMIT), future: [] });
  },
  cancelGesture() {
    const { gestureBase } = get();
    if (gestureBase) set({ project: gestureBase, gestureBase: null });
  },
  undo() {
    const { past, project, future } = get();
    const prev = past[past.length - 1];
    if (!prev) return;
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], gestureBase: null });
  },
  redo() {
    const { past, project, future } = get();
    const next = future[0];
    if (!next) return;
    set({ project: next, past: [...past, project], future: future.slice(1), gestureBase: null });
  },
  load(project) {
    set({ project, past: [], future: [], gestureBase: null });
  },
}));

/** Shorthand for non-React callers (tools, handlers). */
export const projectStore = {
  get: () => useProjectStore.getState().project,
  update: (recipe: (draft: Draft<Project>) => void) => useProjectStore.getState().update(recipe),
  begin: () => useProjectStore.getState().beginGesture(),
  end: () => useProjectStore.getState().endGesture(),
  cancel: () => useProjectStore.getState().cancelGesture(),
};
