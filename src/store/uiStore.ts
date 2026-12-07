/** Transient UI state (not part of the document, not undoable). Small preferences persist in localStorage. */
import { create } from 'zustand';
import type { DoorOperation } from '@/core/model/schema';

export type ViewId = 'plan' | '3d' | 'split' | 'closet';
export type PlanToolId =
  | 'select'
  | 'wall'
  | 'room'
  | 'niche'
  | 'door'
  | 'window'
  | 'recess'
  | 'measure'
  | 'place'
  | 'calibrate'
  | 'ceiling';
export type CameraMode = 'orbit' | 'top' | 'walk';

export type Selection =
  | { kind: 'node'; id: string }
  | { kind: 'wall'; id: string }
  | { kind: 'feature'; wallId: string; id: string }
  | { kind: 'instance'; id: string }
  | { kind: 'room'; key: string }
  | { kind: 'ceiling'; id: string }
  | null;

/** What the "place" tool drops into the plan. */
export type Placing = { kind: 'closet'; defId: string } | { kind: 'furniture'; type: string } | null;

export interface ToolOptions {
  nicheWidth: number;
  nicheDepth: number;
  doorWidth: number;
  windowWidth: number;
  recessWidth: number;
  recessDepth: number;
  recessHeight: number;
  recessSill: number;
  ceilingHeight: number;
  doorOperation: DoorOperation;
}

/** Tool options that are lengths (edited with length inputs). */
export type LengthToolOption = {
  [K in keyof ToolOptions]: ToolOptions[K] extends number ? K : never;
}[keyof ToolOptions];

interface Prefs {
  view: ViewId;
  showDims: boolean;
  dollhouse: boolean;
  autoCutaway: boolean;
}

interface UiState extends Prefs {
  tool: PlanToolId;
  selection: Selection;
  placing: Placing;
  snapEnabled: boolean;
  cameraResetNonce: number;
  toolOptions: ToolOptions;
  cameraMode: CameraMode;
  editingClosetId: string | null;
  showFronts: boolean;
  closetSelection: string | null;
  dialog: null | 'projects' | 'pricing' | 'help' | 'materials' | 'share';
  toast: { message: string; level: 'info' | 'error' } | null;
  set: (patch: Partial<UiState>) => void;
  setTool: (tool: PlanToolId) => void;
  select: (s: Selection) => void;
  showToast: (message: string, level?: 'info' | 'error') => void;
}

const PREFS_KEY = 'closet-planner:prefs';
function loadPrefs(): Partial<Prefs> {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>;
  } catch {
    return {};
  }
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useUiStore = create<UiState>()((set) => ({
  view: 'plan',
  showDims: true,
  dollhouse: false,
  autoCutaway: false,
  ...loadPrefs(),
  tool: 'select',
  selection: null,
  placing: null,
  snapEnabled: true,
  cameraResetNonce: 0,
  toolOptions: {
    nicheWidth: 800,
    nicheDepth: 300,
    doorWidth: 800,
    windowWidth: 1200,
    recessWidth: 600,
    recessDepth: 150,
    recessHeight: 1000,
    recessSill: 900,
    ceilingHeight: 2300,
    doorOperation: 'hinged',
  },
  cameraMode: 'orbit',
  editingClosetId: null,
  showFronts: true,
  closetSelection: null,
  dialog: null,
  toast: null,
  set: (patch) => set(patch),
  setTool: (tool) => set((s) => ({ tool, placing: tool === 'place' ? s.placing : null })),
  select: (selection) => set({ selection }),
  showToast(message, level = 'info') {
    clearTimeout(toastTimer);
    set({ toast: { message, level } });
    toastTimer = setTimeout(() => set({ toast: null }), 3500);
  },
}));

useUiStore.subscribe((s) => {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        view: s.view,
        showDims: s.showDims,
        dollhouse: s.dollhouse,
        autoCutaway: s.autoCutaway,
      }),
    );
  } catch {
    /* storage unavailable — preferences just won't persist */
  }
});
