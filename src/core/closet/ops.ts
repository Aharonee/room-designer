/** Editing operations on closet section trees. Mutate drafts (immer). */
import { newId } from '../id';
import { defaultParams } from '../params';
import type { ClosetDef, DoorKind, Section, SectionSize } from '../model/schema';
import { getInsertType } from './inserts';
import type { ClosetBuild } from './generate';

export function newSection(insert = 'empty', door: DoorKind = 'none'): Section {
  return {
    id: newId('s'),
    split: 'none',
    children: [],
    insert: { type: insert, params: defaultParams(getInsertType(insert).params) },
    door,
  };
}

export function walkSections(
  root: Section,
  fn: (s: Section, parent: Section | null, index: number) => void,
): void {
  const rec = (s: Section, parent: Section | null, index: number) => {
    fn(s, parent, index);
    s.children.forEach((c, i) => rec(c.section, s, i));
  };
  rec(root, null, -1);
}

export function findSection(
  root: Section,
  id: string,
): { section: Section; parent: Section | null; index: number } | null {
  let found: { section: Section; parent: Section | null; index: number } | null = null;
  walkSections(root, (s, parent, index) => {
    if (s.id === id) found = { section: s, parent, index };
  });
  return found;
}

export function splitSection(root: Section, id: string, split: 'columns' | 'rows', count: number): void {
  const f = findSection(root, id);
  if (!f) return;
  const s = f.section;
  const inherited = s.insert;
  s.split = split;
  s.children = Array.from({ length: Math.max(2, count) }, (_, i) => {
    const child = newSection();
    if (i === 0) child.insert = inherited;
    return { size: { mode: 'flex', value: 1 } as SectionSize, section: child };
  });
  s.insert = { type: 'empty', params: {} };
}

export function setChildCount(root: Section, id: string, count: number): void {
  const f = findSection(root, id);
  if (!f || f.section.split === 'none') return;
  const s = f.section;
  const n = Math.max(2, Math.min(12, count));
  while (s.children.length < n) s.children.push({ size: { mode: 'flex', value: 1 }, section: newSection() });
  s.children.length = n;
}

export function unsplitSection(root: Section, id: string): void {
  const f = findSection(root, id);
  if (!f) return;
  f.section.split = 'none';
  f.section.children = [];
  f.section.insert = { type: 'empty', params: {} };
}

export function removeSection(root: Section, id: string): void {
  const f = findSection(root, id);
  if (!f?.parent) return;
  f.parent.children.splice(f.index, 1);
  if (f.parent.children.length === 1) {
    // A split with one child collapses into that child.
    const only = f.parent.children[0]!.section;
    Object.assign(f.parent, {
      ...only,
      id: f.parent.id,
      door: f.parent.door !== 'none' ? f.parent.door : only.door,
    });
  }
}

export function setInsert(root: Section, id: string, type: string): void {
  const f = findSection(root, id);
  if (!f) return;
  f.section.insert = { type, params: defaultParams(getInsertType(type).params) };
}

/** Drag a divider to `pos` (closet-local mm along its axis). Updates the neighbouring child sizes. */
export function moveDivider(
  def: ClosetDef,
  build: ClosetBuild,
  parentId: string,
  index: number,
  pos: number,
): void {
  const f = findSection(def.root, parentId);
  if (!f) return;
  const parent = f.section;
  const a = parent.children[index];
  const b = parent.children[index + 1];
  const la = build.sections[a?.section.id ?? '']?.box;
  const lb = build.sections[b?.section.id ?? '']?.box;
  if (!a || !b || !la || !lb) return;
  const t = build.boardThickness;
  const cols = parent.split === 'columns';
  const total = cols ? la.w + lb.w : la.h + lb.h;
  let sa = cols ? pos - t / 2 - la.x : la.y + la.h - (pos + t / 2);
  sa = Math.round(Math.max(50, Math.min(total - 50, sa)));
  const sb = total - sa;
  a.size = { mode: 'fixed', value: sa };
  if (b.size.mode === 'fixed') b.size = { mode: 'fixed', value: sb };
}

/** Deep copy with fresh section ids. */
export function cloneClosetDef(def: ClosetDef, name?: string): ClosetDef {
  const copy = structuredClone(def);
  copy.id = newId('c');
  copy.name = name ?? `${def.name} (copy)`;
  walkSections(copy.root, (s) => {
    s.id = newId('s');
  });
  return copy;
}
