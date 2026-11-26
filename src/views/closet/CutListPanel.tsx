import type { ClosetBuild } from '@/core/closet/generate';
import { cutList, cutListCsv } from '@/core/closet/cutlist';
import { HARDWARE } from '@/core/closet/hardware';
import type { ClosetDef, Project } from '@/core/model/schema';
import { closetCost, formatMoney, hasAnyPrice } from '@/core/pricing/cost';
import { downloadFile } from '@/store/io';
import { useUiStore } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';

export function CutListPanel({
  project,
  def,
  build,
}: {
  project: Project;
  def: ClosetDef;
  build: ClosetBuild;
}) {
  const rows = cutList(build.panels, project.materials);
  const priced = hasAnyPrice(project);
  const cost = priced ? closetCost(build, project.materials, project.pricing) : null;
  const cur = project.pricing?.currency ?? '';
  const openPricing = () => useUiStore.getState().set({ dialog: 'pricing' });
  return (
    <div className="cutlist">
      <table className="table">
        <thead>
          <tr>
            <th>Part</th>
            <th className="num">L × W × T</th>
            <th className="num">Qty</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} title={r.materialName}>
              <td>
                {r.name}
                <small className="muted block">{r.materialName}</small>
              </td>
              <td className="num">
                {r.length} × {r.width} × {r.thickness}
              </td>
              <td className="num">{r.qty}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">
        Edge banding: {rows.reduce((s, r) => s + r.edgeM, 0).toFixed(1)} m · all sizes in mm
      </p>
      <h4>Hardware</h4>
      <table className="table">
        <tbody>
          {build.hardware.map((h) => (
            <tr key={h.id}>
              <td>{HARDWARE[h.id].label}</td>
              <td className="num">
                {HARDWARE[h.id].unit === 'm' ? h.qty.toFixed(2) : h.qty} {HARDWARE[h.id].unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        className="btn small"
        onClick={() =>
          downloadFile(
            `${def.name.replace(/\W+/g, '-').toLowerCase()}-cutlist.csv`,
            cutListCsv(rows),
            'text/csv',
          )
        }
      >
        <Icon name="download" size={14} /> Export CSV
      </button>
      {cost ? (
        <>
          <h4>Cost estimate</h4>
          <table className="table">
            <tbody>
              {[...cost.boards, ...(cost.edging ? [cost.edging] : []), ...cost.hardware].map((l, i) => (
                <tr key={i} className={l.total === undefined ? 'muted' : ''}>
                  <td>{l.label}</td>
                  <td className="num">
                    {l.qty} {l.unit}
                  </td>
                  <td className="num">{l.total === undefined ? '—' : formatMoney(l.total, cur)}</td>
                </tr>
              ))}
              <tr className="total">
                <td colSpan={2}>Total{cost.partial ? ' (some prices missing)' : ''}</td>
                <td className="num">{formatMoney(cost.total, cur)}</td>
              </tr>
            </tbody>
          </table>
          <button className="link-btn" onClick={openPricing}>
            Edit prices…
          </button>
        </>
      ) : (
        <button className="link-btn subtle" onClick={openPricing}>
          Add prices…
        </button>
      )}
    </div>
  );
}
