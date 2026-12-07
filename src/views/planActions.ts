/** Selection actions shared by keyboard shortcuts, the Inspector, and the floating ContextBar. */
import { cloneClosetDef } from '@/core/closet/ops';
import { getFurnitureType } from '@/core/furniture/catalog';
import { newId } from '@/core/id';
import { add, scale } from '@/core/math/vec';
import { findSnappedWall, measureGap } from '@/core/placement/fit';
import { instanceFootprint } from '@/core/placement/footprint';
import { moveCeilingZone } from '@/core/plan/ceilings';
import { planGeometry } from '@/core/plan/geometry';
import { clampOffset, deleteNode, deleteWall, moveNode, translateNodes } from '@/core/plan/ops';
import { formatLength } from '@/core/units';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';

export function deleteSelection() {
  const { selection, select } = useUiStore.getState();
  if (!selection) return;
  projectStore.update((d) => {
    if (selection.kind === 'wall') deleteWall(d.plan, selection.id);
    if (selection.kind === 'node') deleteNode(d.plan, selection.id);
    if (selection.kind === 'instance') delete d.instances[selection.id];
    if (selection.kind === 'ceiling' && d.plan.ceilings) delete d.plan.ceilings[selection.id];
    if (selection.kind === 'feature') {
      const w = d.plan.walls[selection.wallId];
      if (w) w.features = w.features.filter((f) => f.id !== selection.id);
    }
  });
  select(null);
}

/** Copy the selected object and put the copy flush against its right side. */
export function duplicateSelection() {
  const ui = useUiStore.getState();
  const sel = ui.selection;
  if (sel?.kind !== 'instance') return;
  const project = projectStore.get();
  const inst = project.instances[sel.id];
  const fp = inst && instanceFootprint(project, inst);
  if (!inst || !fp) return;
  const id = newId('i');
  const c = Math.cos(inst.rotation);
  const s = Math.sin(inst.rotation);
  projectStore.update((d) => {
    d.instances[id] = {
      ...structuredClone(inst),
      id,
      x: Math.round(inst.x + c * fp.w),
      y: Math.round(inst.y + s * fp.w),
    };
  });
  ui.select({ kind: 'instance', id });
}

/** Arrow-key nudge of the selected object, corner, wall or opening. */
export function nudgeSelection(dx: number, dy: number) {
  const sel = useUiStore.getState().selection;
  if (!sel) return;
  projectStore.update((d) => {
    if (sel.kind === 'instance') {
      const i = d.instances[sel.id];
      if (i) {
        i.x += dx;
        i.y += dy;
      }
    } else if (sel.kind === 'ceiling') {
      const z = d.plan.ceilings?.[sel.id];
      if (z) moveCeilingZone(d.plan, sel.id, z.points, { x: dx, y: dy });
    } else if (sel.kind === 'node') {
      const n = d.plan.nodes[sel.id];
      if (n) moveNode(d.plan, sel.id, { x: n.x + dx, y: n.y + dy });
    } else if (sel.kind === 'wall') {
      const w = d.plan.walls[sel.id];
      if (w) translateNodes(d.plan, [w.a, w.b], { x: dx, y: dy });
    } else if (sel.kind === 'feature') {
      const w = d.plan.walls[sel.wallId];
      const f = w?.features.find((x) => x.id === sel.id);
      if (w && f) {
        const a = d.plan.nodes[w.a]!;
        const b = d.plan.nodes[w.b]!;
        const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const along = (dx * (b.x - a.x) + dy * (b.y - a.y)) / L;
        f.offset = clampOffset(d.plan, sel.wallId, f.offset + along, f.width);
      }
    }
  });
}

export function rotateSelection(delta: number) {
  const sel = useUiStore.getState().selection;
  if (sel?.kind !== 'instance') return;
  projectStore.update((d) => {
    const i = d.instances[sel.id];
    if (i) i.rotation = (i.rotation + delta) % (2 * Math.PI);
  });
}

export function centerSelectionOnWall(): boolean {
  const sel = useUiStore.getState().selection;
  const project = projectStore.get();
  const geom = planGeometry(project.plan);
  if (sel?.kind === 'feature') {
    const w = project.plan.walls[sel.wallId];
    const g = geom.walls[sel.wallId];
    const f = w?.features.find((x) => x.id === sel.id);
    if (!w || !g || !f) return false;
    const offset = clampOffset(project.plan, sel.wallId, Math.round((g.length - f.width) / 2), f.width);
    projectStore.update((d) => {
      const df = d.plan.walls[sel.wallId]?.features.find((x) => x.id === sel.id);
      if (df) df.offset = offset;
    });
    return true;
  }
  if (sel?.kind === 'instance') {
    const inst = project.instances[sel.id];
    const fp = inst && instanceFootprint(project, inst);
    if (!inst || !fp) return false;
    const sw = findSnappedWall(geom, inst, fp);
    if (!sw) return false;
    const target = add(add(sw.p, scale(sw.u, sw.faceLen / 2)), scale(sw.n, fp.d / 2));
    projectStore.update((d) => {
      const di = d.instances[sel.id];
      if (di) {
        di.x = Math.round(target.x);
        di.y = Math.round(target.y);
      }
    });
    return true;
  }
  return false;
}

export function fitSelectionToGap() {
  const ui = useUiStore.getState();
  const sel = ui.selection;
  if (sel?.kind !== 'instance') return;
  const project = projectStore.get();
  const geom = planGeometry(project.plan);
  const inst = project.instances[sel.id];
  const fp = inst && instanceFootprint(project, inst);
  if (!inst || !fp) return;
  const gap = measureGap(project, geom, inst);
  if (!gap) return ui.showToast('No walls or objects found on both sides', 'error');
  let width = Math.floor(gap.left + gap.right - 2 * 5);
  if (width < 200) return ui.showToast('Gap is too narrow', 'error');
  const unit = project.settings.unit;
  const users =
    inst.kind === 'closet'
      ? Object.values(project.instances).filter((i) => i.kind === 'closet' && i.defId === inst.defId).length
      : 0;
  if (inst.kind === 'furniture') {
    const wDef = getFurnitureType(inst.type)?.params.find((p) => p.key === 'width');
    if (wDef && wDef.kind === 'length') {
      width = Math.max(wDef.min, Math.min(wDef.max, width));
    }
  }
  projectStore.update((d) => {
    const di = d.instances[sel.id]!;
    const pos = add({ x: di.x, y: di.y }, gap.shift);
    di.x = Math.round(pos.x);
    di.y = Math.round(pos.y);
    if (di.kind === 'closet') {
      const def = d.closets[di.defId]!;
      if (users > 1) {
        const copy = cloneClosetDef(def, `${def.name} ${formatLength(width, unit)}`);
        copy.width = width;
        d.closets[copy.id] = copy;
        di.defId = copy.id;
      } else def.width = width;
    } else di.params.width = width;
  });
  ui.showToast(`Resized to ${formatLength(width, unit)}${users > 1 ? ' (as a new design copy)' : ''}`);
}
