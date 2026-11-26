/** Optional pricing. Everything here is derived; nothing is stored except the price list itself. */
import { HARDWARE } from '../closet/hardware';
import type { ClosetBuild } from '../closet/generate';
import { cutList } from '../closet/cutlist';
import type { HardwareId } from '../closet/types';
import type { Material, Pricing, Project } from '../model/schema';

export interface CostLine {
  label: string;
  qty: number;
  unit: string;
  unitPrice?: number;
  total?: number;
}

export interface CostBreakdown {
  boards: CostLine[];
  edging: CostLine | null;
  hardware: CostLine[];
  extras: CostLine[];
  total: number;
  /** True when some lines have no price yet. */
  partial: boolean;
}

/** Pricing UI stays hidden until the user has entered at least one price. */
export function hasAnyPrice(project: Pick<Project, 'pricing' | 'materials'>): boolean {
  const p = project.pricing;
  if (Object.values(project.materials).some((m) => m.pricePerM2 !== undefined)) return true;
  if (!p) return false;
  return p.edgeBandingPerM !== undefined || Object.keys(p.hardware).length > 0 || p.extras.length > 0;
}

const line = (label: string, qty: number, unit: string, unitPrice: number | undefined): CostLine => ({
  label,
  qty,
  unit,
  unitPrice,
  total: unitPrice === undefined ? undefined : qty * unitPrice,
});

export function closetCost(
  build: ClosetBuild,
  materials: Record<string, Material>,
  pricing: Pricing | undefined,
): CostBreakdown {
  const rows = cutList(build.panels, materials);
  const waste = 1 + (pricing?.wastePercent ?? 0) / 100;
  const area = new Map<string, number>();
  let edgeM = 0;
  for (const r of rows) {
    area.set(r.material, (area.get(r.material) ?? 0) + (r.length * r.width * r.qty) / 1e6);
    edgeM += r.edgeM;
  }
  const boards = [...area.entries()].map(([id, m2]) =>
    line(materials[id]?.name ?? id, Math.round(m2 * waste * 100) / 100, 'm²', materials[id]?.pricePerM2),
  );
  const edging =
    edgeM > 0 ? line('Edge banding', Math.round(edgeM * 10) / 10, 'm', pricing?.edgeBandingPerM) : null;
  const hardware = build.hardware.map((h) => {
    const meta = HARDWARE[h.id];
    return line(meta.label, h.qty, meta.unit, pricing?.hardware[h.id as HardwareId]);
  });
  return summarize(boards, edging, hardware, []);
}

function summarize(
  boards: CostLine[],
  edging: CostLine | null,
  hardware: CostLine[],
  extras: CostLine[],
): CostBreakdown {
  const all = [...boards, ...(edging ? [edging] : []), ...hardware, ...extras];
  return {
    boards,
    edging,
    hardware,
    extras,
    total: all.reduce((s, l) => s + (l.total ?? 0), 0),
    partial: all.some((l) => l.total === undefined),
  };
}

/** Sum of all placed closets plus project-level extras (delivery, assembly...). */
export function projectCost(
  project: Project,
  buildFor: (defId: string) => ClosetBuild | null,
): CostBreakdown & { closets: number } {
  let total = 0;
  let partial = false;
  let closets = 0;
  for (const inst of Object.values(project.instances)) {
    if (inst.kind !== 'closet') continue;
    const b = buildFor(inst.defId);
    if (!b) continue;
    const c = closetCost(b, project.materials, project.pricing);
    total += c.total;
    partial ||= c.partial;
    closets++;
  }
  const extras = (project.pricing?.extras ?? []).map((e) => line(e.label, 1, '', e.amount));
  total += extras.reduce((s, e) => s + (e.total ?? 0), 0);
  return { boards: [], edging: null, hardware: [], extras, total, partial, closets };
}

export function formatMoney(amount: number, currency: string): string {
  const n = amount.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return currency.length <= 1 ? `${n} ${currency}`.trim() : `${n} ${currency}`;
}
