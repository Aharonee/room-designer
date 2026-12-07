/** Floating contextual action bar above the 2D canvas for quick single-click edits. */
import type { WallFeature } from '@/core/model/schema';
import { doorOperation } from '@/core/plan/doors';
import { findSnappedWall } from '@/core/placement/fit';
import { instanceFootprint } from '@/core/placement/footprint';
import { splitWall } from '@/core/plan/ops';
import { usePlanGeometry, useProject } from '@/store/hooks';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';
import {
  centerSelectionOnWall,
  deleteSelection,
  duplicateSelection,
  fitSelectionToGap,
  rotateSelection,
} from '../planActions';

export function ContextBar() {
  const project = useProject();
  const geom = usePlanGeometry();
  const { tool, selection, set, select } = useUiStore();
  if (tool !== 'select' || !selection || selection.kind === 'room' || selection.kind === 'ceiling') {
    return null;
  }

  if (selection.kind === 'instance') {
    const inst = project.instances[selection.id];
    const fp = inst && instanceFootprint(project, inst);
    if (!inst || !fp) return null;
    const snapped = !!findSnappedWall(geom, inst, fp);
    return (
      <div className="context-bar" role="toolbar" aria-label="Object actions">
        <button className="btn small" title="Rotate left (Q)" onClick={() => rotateSelection(-Math.PI / 2)}>
          <Icon name="rotateL" size={15} />
        </button>
        <button className="btn small" title="Rotate right (E)" onClick={() => rotateSelection(Math.PI / 2)}>
          <Icon name="rotate" size={15} />
        </button>
        {snapped && (
          <button className="btn small" title="Center along wall" onClick={() => centerSelectionOnWall()}>
            Center
          </button>
        )}
        <button className="btn small" title="Duplicate (Ctrl+D)" onClick={duplicateSelection}>
          <Icon name="duplicate" size={15} /> Duplicate
        </button>
        <button className="btn small" title="Resize width to fill gap" onClick={fitSelectionToGap}>
          <Icon name="magnet" size={15} /> Fit gap
        </button>
        {inst.kind === 'closet' && (
          <button
            className="btn small primary"
            onClick={() => set({ view: 'closet', editingClosetId: inst.defId, closetSelection: null })}
          >
            <Icon name="edit" size={15} /> Edit closet
          </button>
        )}
        <button className="btn small danger" title="Delete (Del)" onClick={deleteSelection}>
          <Icon name="trash" size={15} />
        </button>
      </div>
    );
  }

  if (selection.kind === 'feature') {
    const w = project.plan.walls[selection.wallId];
    const f = w?.features.find((x) => x.id === selection.id);
    if (!w || !f) return null;
    const upd = (fn: (df: WallFeature) => void) =>
      projectStore.update((d) => {
        const df = d.plan.walls[selection.wallId]?.features.find((x) => x.id === selection.id);
        if (df) fn(df);
      });
    const op = f.type === 'door' ? doorOperation(f) : null;
    return (
      <div className="context-bar" role="toolbar" aria-label="Opening actions">
        {f.type === 'door' && op === 'hinged' && (
          <>
            <button
              className="btn small"
              onClick={() =>
                upd((x) => {
                  if (x.type === 'door') x.hinge = x.hinge === 'start' ? 'end' : 'start';
                })
              }
            >
              <Icon name="flip" size={15} /> Flip hinge
            </button>
            <button
              className="btn small"
              onClick={() =>
                upd((x) => {
                  if (x.type === 'door') x.swing = x.swing === 'left' ? 'right' : 'left';
                })
              }
            >
              Swing side
            </button>
          </>
        )}
        {f.type === 'door' && (op === 'pocket' || op === 'barn') && (
          <button
            className="btn small"
            onClick={() =>
              upd((x) => {
                if (x.type === 'door') x.hinge = x.hinge === 'start' ? 'end' : 'start';
              })
            }
          >
            <Icon name="flip" size={15} /> Flip slide
          </button>
        )}
        {f.type === 'door' && op === 'barn' && (
          <button
            className="btn small"
            onClick={() =>
              upd((x) => {
                if (x.type === 'door') x.swing = x.swing === 'left' ? 'right' : 'left';
              })
            }
          >
            Flip face
          </button>
        )}
        {f.type === 'recess' && (
          <button
            className="btn small"
            onClick={() =>
              upd((x) => {
                if (x.type === 'recess') x.side = x.side === 'left' ? 'right' : 'left';
              })
            }
          >
            Flip face
          </button>
        )}
        <button className="btn small" onClick={() => centerSelectionOnWall()}>
          Center on wall
        </button>
        <button className="btn small danger" title="Delete (Del)" onClick={deleteSelection}>
          <Icon name="trash" size={15} />
        </button>
      </div>
    );
  }

  if (selection.kind === 'wall') {
    const g = geom.walls[selection.id];
    if (!g) return null;
    return (
      <div className="context-bar" role="toolbar" aria-label="Wall actions">
        <button
          className="btn small"
          onClick={() => {
            let newId = '';
            projectStore.update(
              (d) =>
                void (newId = splitWall(d.plan, selection.id, {
                  x: (g.a.x + g.b.x) / 2,
                  y: (g.a.y + g.b.y) / 2,
                })),
            );
            if (newId) select({ kind: 'node', id: newId });
          }}
        >
          Split in half
        </button>
        <button className="btn small danger" title="Delete (Del)" onClick={deleteSelection}>
          <Icon name="trash" size={15} /> Delete wall
        </button>
      </div>
    );
  }

  if (selection.kind === 'node') {
    const degree = Object.values(project.plan.walls).filter(
      (w) => w.a === selection.id || w.b === selection.id,
    ).length;
    return (
      <div className="context-bar" role="toolbar" aria-label="Corner actions">
        <button className="btn small danger" title="Delete (Del)" onClick={deleteSelection}>
          <Icon name="trash" size={15} /> {degree === 2 ? 'Merge walls' : 'Delete corner'}
        </button>
      </div>
    );
  }

  return null;
}
