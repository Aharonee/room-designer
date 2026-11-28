import { lazy, Suspense, useEffect } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { useUiStore, type PlanToolId, type ViewId } from '@/store/uiStore';
import { HelpDialog } from '@/views/panels/HelpDialog';
import {
  deleteSelection,
  duplicateSelection,
  Inspector,
  nudgeSelection,
  rotateSelection,
} from '@/views/panels/Inspector';
import { Library } from '@/views/panels/Library';
import { MaterialsDialog } from '@/views/panels/MaterialsDialog';
import { PricingDialog } from '@/views/panels/PricingDialog';
import { ProjectsDialog } from '@/views/panels/ProjectsDialog';
import { PlanView } from '@/views/plan2d/PlanView';
import { TOOLS } from '@/views/plan2d/tools';
import { TopBar } from '@/views/TopBar';

// three.js is large: load the 3D views only when first opened so the plan appears fast.
const Scene3D = lazy(() => import('@/views/view3d/Scene3D').then((m) => ({ default: m.Scene3D })));
const ClosetDesigner = lazy(() =>
  import('@/views/closet/ClosetDesigner').then((m) => ({ default: m.ClosetDesigner })),
);
const Loading = () => <div className="loading">Loading 3D…</div>;

const TOOL_KEYS: Record<string, PlanToolId> = {
  v: 'select',
  w: 'wall',
  r: 'room',
  n: 'niche',
  d: 'door',
  o: 'window',
  m: 'measure',
  c: 'ceiling',
};
const ARROWS: Record<string, [number, number]> = {
  arrowleft: [-1, 0],
  arrowright: [1, 0],
  arrowup: [0, -1],
  arrowdown: [0, 1],
};
const VIEW_KEYS: Record<string, ViewId> = { '1': 'plan', '2': '3d', '3': 'split', '4': 'closet' };

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, select, textarea, [contenteditable]')) return;
      const ui = useUiStore.getState();
      const proj = useProjectStore.getState();
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        return e.shiftKey ? proj.redo() : proj.undo();
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        return proj.redo();
      }
      if ((e.ctrlKey || e.metaKey) && k === 'd' && ui.view !== 'closet') {
        e.preventDefault();
        return duplicateSelection();
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (VIEW_KEYS[k]) return ui.set({ view: VIEW_KEYS[k] });
      if (ui.view === 'closet' || ui.dialog) return;
      const tool = TOOLS[ui.tool];
      if (tool.onKey?.(e)) return;
      if (k === 'escape') {
        tool.reset?.();
        if (ui.tool !== 'select') ui.set({ tool: 'select', placing: null });
        else ui.select(null);
        return;
      }
      if (k === 'delete' || k === 'backspace') return deleteSelection();
      const arrow = ARROWS[k];
      if (arrow && ui.selection) {
        e.preventDefault();
        const step = e.shiftKey ? 100 : 10;
        return nudgeSelection(arrow[0] * step, arrow[1] * step);
      }
      if (k === 'q' || (k === 'e' && ui.selection?.kind === 'instance'))
        return rotateSelection(((k === 'e' ? 1 : -1) * Math.PI) / 2);
      if (k === 'e') return ui.setTool('recess');
      if (TOOL_KEYS[k]) {
        tool.reset?.();
        ui.setTool(TOOL_KEYS[k]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function App() {
  useShortcuts();
  const { view, dialog, toast } = useUiStore();
  return (
    <div className="app">
      <TopBar />
      <main className="main">
        {view === 'closet' ? (
          <Suspense fallback={<Loading />}>
            <ClosetDesigner />
          </Suspense>
        ) : (
          <>
            <Library />
            <div className={`workspace ${view}`}>
              {(view === 'plan' || view === 'split') && <PlanView />}
              {(view === '3d' || view === 'split') && (
                <Suspense fallback={<Loading />}>
                  <Scene3D />
                </Suspense>
              )}
            </div>
            <Inspector />
          </>
        )}
      </main>
      {dialog === 'projects' && <ProjectsDialog />}
      {dialog === 'pricing' && <PricingDialog />}
      {dialog === 'help' && <HelpDialog />}
      {dialog === 'materials' && <MaterialsDialog />}
      {toast && <div className={`toast ${toast.level}`}>{toast.message}</div>}
    </div>
  );
}
