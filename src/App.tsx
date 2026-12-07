import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { useUiStore, type PlanToolId, type ViewId } from '@/store/uiStore';
import { HelpDialog } from '@/views/panels/HelpDialog';
import { Inspector } from '@/views/panels/Inspector';
import { Library } from '@/views/panels/Library';
import { MaterialsDialog } from '@/views/panels/MaterialsDialog';
import { PricingDialog } from '@/views/panels/PricingDialog';
import { ProjectsDialog } from '@/views/panels/ProjectsDialog';
import {
  deleteSelection,
  duplicateSelection,
  nudgeSelection,
  rotateSelection,
} from '@/views/planActions';
import { PlanView } from '@/views/plan2d/PlanView';
import { TOOLS } from '@/views/plan2d/tools';
import { TopBar } from '@/views/TopBar';

// Load 3D/closet modules lazily on initial render, then warm them in background so view switches never stall.
const loadScene3D = () => import('@/views/view3d/Scene3D').then((m) => ({ default: m.Scene3D }));
const loadClosetDesigner = () =>
  import('@/views/closet/ClosetDesigner').then((m) => ({ default: m.ClosetDesigner }));

const lazyWithRetry = <T extends React.ComponentType>(load: () => Promise<{ default: T }>) =>
  lazy(() => load().catch(() => load()));

const Scene3D = lazyWithRetry(loadScene3D);
const ClosetDesigner = lazyWithRetry(loadClosetDesigner);
const Loading = () => <div className="loading">Loading 3D…</div>;

class ViewErrorBoundary extends Component<
  { viewKey: string; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prev: { viewKey: string }) {
    if (prev.viewKey !== this.props.viewKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="loading">
          <div style={{ textAlign: 'center', maxWidth: 320 }}>
            <p className="muted">Could not load this view.</p>
            <button className="btn small" onClick={() => this.setState({ error: null })}>
              Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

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
      if (e.ctrlKey || e.metaKey || e.altKey || ui.dialog) return;

      // In 3D walk mode WASD/arrows move the camera and Esc exits walk.
      if ((ui.view === '3d' || ui.view === 'split') && ui.cameraMode === 'walk') {
        if (k === 'escape') ui.set({ cameraMode: 'orbit' });
        return;
      }

      if (ui.view !== 'closet' && ui.view !== '3d') {
        const tool = TOOLS[ui.tool];
        if (tool.onKey?.(e)) return;
        if (k === 'escape') {
          tool.reset?.();
          if (ui.tool !== 'select') ui.set({ tool: 'select', placing: null });
          else ui.select(null);
          return;
        }
      }
      if (VIEW_KEYS[k]) return ui.set({ view: VIEW_KEYS[k] });
      if (ui.view === 'closet') return;
      if (ui.view === '3d' && k === 'escape') {
        ui.select(null);
        return;
      }

      if (k === 'delete' || k === 'backspace') return deleteSelection();
      if (ui.view !== '3d') {
        const arrow = ARROWS[k];
        if (arrow && ui.selection) {
          e.preventDefault();
          const step = e.shiftKey ? 100 : 10;
          return nudgeSelection(arrow[0] * step, arrow[1] * step);
        }
      }
      if (k === 'q' || (k === 'e' && ui.selection?.kind === 'instance'))
        return rotateSelection(((k === 'e' ? 1 : -1) * Math.PI) / 2);
      if (ui.view === '3d') return;
      if (k === 'e') return ui.setTool('recess');
      if (TOOL_KEYS[k]) {
        TOOLS[ui.tool].reset?.();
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
  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadScene3D().catch(() => {});
      void loadClosetDesigner().catch(() => {});
    }, 200);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="app">
      <TopBar />
      <main className="main">
        {view === 'closet' ? (
          <ViewErrorBoundary viewKey={view}>
            <Suspense fallback={<Loading />}>
              <ClosetDesigner />
            </Suspense>
          </ViewErrorBoundary>
        ) : (
          <>
            <Library />
            <div className={`workspace ${view}`}>
              {(view === 'plan' || view === 'split') && <PlanView />}
              {(view === '3d' || view === 'split') && (
                <ViewErrorBoundary viewKey={view}>
                  <Suspense fallback={<Loading />}>
                    <Scene3D />
                  </Suspense>
                </ViewErrorBoundary>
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
