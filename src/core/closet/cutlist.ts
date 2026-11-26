import type { Material } from '../model/schema';
import type { Panel, PanelRole } from './types';

export interface CutRow {
  name: string;
  material: string;
  materialName: string;
  length: number;
  width: number;
  thickness: number;
  qty: number;
  /** Edge banding for all pieces of this row, in metres. */
  edgeM: number;
}

function panelDims(p: Panel): {
  length: number;
  width: number;
  thickness: number;
  thicknessAxis: 'x' | 'y' | 'z';
} {
  const dims: [number, 'x' | 'y' | 'z'][] = [
    [p.box.w, 'x'],
    [p.box.h, 'y'],
    [p.box.d, 'z'],
  ];
  dims.sort((a, b) => a[0] - b[0]);
  return { thickness: dims[0]![0], thicknessAxis: dims[0]![1], width: dims[1]![0], length: dims[2]![0] };
}

/** Edge banding rule of thumb: fronts get all four edges, carcass parts their visible front edge. */
function edgeBanding(p: Panel, role: PanelRole): number {
  const d = panelDims(p);
  if (role === 'back' || p.name === 'Drawer bottom') return 0;
  if (role === 'door' || role === 'drawer-front') return 2 * (d.length + d.width);
  if (d.thicknessAxis === 'z') return d.length; // e.g. plinth / drawer back: top edge
  const frontEdge = d.thicknessAxis === 'x' ? p.box.h : p.box.w;
  return frontEdge;
}

export function cutList(panels: Panel[], materials: Record<string, Material>): CutRow[] {
  const rows = new Map<string, CutRow>();
  for (const p of panels) {
    const d = panelDims(p);
    const L = Math.round(d.length);
    const Wd = Math.round(d.width);
    const T = Math.round(d.thickness);
    const key = `${p.material}|${p.name}|${L}|${Wd}|${T}`;
    const row = rows.get(key);
    const edge = edgeBanding(p, p.role) / 1000;
    if (row) {
      row.qty++;
      row.edgeM += edge;
    } else {
      rows.set(key, {
        name: p.name,
        material: p.material,
        materialName: materials[p.material]?.name ?? p.material,
        length: L,
        width: Wd,
        thickness: T,
        qty: 1,
        edgeM: edge,
      });
    }
  }
  return [...rows.values()].sort(
    (a, b) => a.materialName.localeCompare(b.materialName) || b.length * b.width - a.length * a.width,
  );
}

export function cutListCsv(rows: CutRow[]): string {
  const head = 'Part,Material,Length (mm),Width (mm),Thickness (mm),Qty,Edge banding (m)';
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [
    head,
    ...rows.map((r) =>
      [esc(r.name), esc(r.materialName), r.length, r.width, r.thickness, r.qty, r.edgeM.toFixed(2)].join(','),
    ),
  ].join('\n');
}
