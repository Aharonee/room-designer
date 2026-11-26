import { HARDWARE } from '@/core/closet/hardware';
import type { HardwareId } from '@/core/closet/types';
import { newId } from '@/core/id';
import type { Pricing, Project } from '@/core/model/schema';
import { useProject } from '@/store/hooks';
import { downloadFile, pickFile } from '@/store/io';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Dialog } from '@/ui/Dialog';
import { Field, NumberInput } from '@/ui/fields';
import { Icon } from '@/ui/Icon';

const EMPTY: Pricing = { currency: '€', wastePercent: 10, hardware: {}, extras: [] };

/** Optional price field: empty means "no price". */
function PriceInput({
  value,
  onChange,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
}) {
  return (
    <input
      className="price-input"
      inputMode="decimal"
      placeholder="—"
      defaultValue={value ?? ''}
      key={value ?? 'none'}
      onBlur={(e) => {
        const t = e.target.value.trim().replace(',', '.');
        if (!t) return onChange(undefined);
        const n = Number(t);
        if (Number.isFinite(n) && n >= 0) onChange(n);
        else e.target.value = value === undefined ? '' : String(value);
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

export function PricingDialog() {
  const project = useProject();
  const close = () => useUiStore.getState().set({ dialog: null });
  const p = project.pricing ?? EMPTY;
  const cur = p.currency;
  const updPricing = (fn: (d: Pricing) => void) =>
    projectStore.update((d) => {
      d.pricing ??= structuredClone(EMPTY);
      fn(d.pricing);
    });
  const used = new Set(
    Object.values(project.closets).flatMap((c) => [c.boardMaterial, c.frontMaterial, c.backMaterial]),
  );
  const materials = Object.values(project.materials).sort(
    (a, b) => Number(used.has(b.id)) - Number(used.has(a.id)),
  );
  return (
    <Dialog title="Prices" onClose={close} wide>
      <p className="muted small">
        All prices are optional. Leave a field empty to exclude it; totals are then marked “partial”. Prices
        are saved with the project.
      </p>
      <div className="grid-2">
        <Field label="Currency">
          <input
            value={cur}
            maxLength={4}
            onChange={(e) => updPricing((d) => void (d.currency = e.target.value))}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </Field>
        <Field label="Waste allowance">
          <NumberInput
            value={p.wastePercent}
            min={0}
            max={100}
            suffix="%"
            onChange={(v) => updPricing((d) => void (d.wastePercent = v))}
          />
        </Field>
      </div>
      <div className="pricing-cols">
        <section>
          <h4>Boards (per m²)</h4>
          <table className="table">
            <tbody>
              {materials.map((m) => (
                <tr key={m.id} className={used.has(m.id) ? '' : 'muted'}>
                  <td>{m.name}</td>
                  <td className="num">
                    <PriceInput
                      value={m.pricePerM2}
                      onChange={(v) =>
                        projectStore.update((d) => {
                          d.pricing ??= structuredClone(EMPTY);
                          d.materials[m.id]!.pricePerM2 = v;
                        })
                      }
                    />{' '}
                    {cur}
                  </td>
                </tr>
              ))}
              <tr>
                <td>Edge banding (per m)</td>
                <td className="num">
                  <PriceInput
                    value={p.edgeBandingPerM}
                    onChange={(v) => updPricing((d) => void (d.edgeBandingPerM = v))}
                  />{' '}
                  {cur}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
        <section>
          <h4>Hardware</h4>
          <table className="table">
            <tbody>
              {(Object.keys(HARDWARE) as HardwareId[]).map((id) => (
                <tr key={id}>
                  <td>
                    {HARDWARE[id].label}{' '}
                    <span className="muted">/{HARDWARE[id].unit === 'm' ? 'm' : 'pc'}</span>
                  </td>
                  <td className="num">
                    <PriceInput
                      value={p.hardware[id]}
                      onChange={(v) =>
                        updPricing((d) => {
                          if (v === undefined) delete d.hardware[id];
                          else d.hardware[id] = v;
                        })
                      }
                    />{' '}
                    {cur}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <h4>Project extras</h4>
      <p className="muted small">One-off costs added to the project total, e.g. delivery or assembly.</p>
      {p.extras.map((x, i) => (
        <div className="row" key={x.id}>
          <input
            value={x.label}
            onChange={(e) => updPricing((d) => void (d.extras[i]!.label = e.target.value))}
            onKeyDown={(e) => e.stopPropagation()}
          />
          <PriceInput
            value={x.amount}
            onChange={(v) => updPricing((d) => void (d.extras[i]!.amount = v ?? 0))}
          />
          <span>{cur}</span>
          <button
            className="icon-btn"
            onClick={() => updPricing((d) => void d.extras.splice(i, 1))}
            aria-label="Remove"
          >
            <Icon name="trash" size={16} />
          </button>
        </div>
      ))}
      <div className="btn-row">
        <button
          className="btn small"
          onClick={() =>
            updPricing((d) => void d.extras.push({ id: newId('x'), label: 'Delivery', amount: 0 }))
          }
        >
          <Icon name="plus" size={14} /> Add extra
        </button>
        <span className="spacer" />
        <button className="btn small" onClick={() => exportPriceList(project)}>
          <Icon name="download" size={14} /> Export price list
        </button>
        <button className="btn small" onClick={() => void importPriceList()}>
          <Icon name="upload" size={14} /> Import price list
        </button>
        <button
          className="btn small danger"
          onClick={() => {
            if (!confirm('Remove all prices from this project?')) return;
            projectStore.update((d) => {
              delete d.pricing;
              for (const m of Object.values(d.materials)) delete m.pricePerM2;
            });
            close();
          }}
        >
          Clear all prices
        </button>
      </div>
    </Dialog>
  );
}

function exportPriceList(project: Project) {
  const data = {
    kind: 'price-list',
    pricing: project.pricing ?? EMPTY,
    materials: Object.fromEntries(
      Object.values(project.materials)
        .filter((m) => m.pricePerM2 !== undefined)
        .map((m) => [m.id, m.pricePerM2]),
    ),
  };
  downloadFile('price-list.json', JSON.stringify(data, null, 1));
}

async function importPriceList() {
  const f = await pickFile();
  if (!f) return;
  try {
    const data = JSON.parse(await f.text()) as {
      kind?: string;
      pricing?: Pricing;
      materials?: Record<string, number>;
    };
    if (data.kind !== 'price-list' || !data.pricing) throw new Error('Not a price list file');
    projectStore.update((d) => {
      d.pricing = { ...EMPTY, ...data.pricing };
      for (const [id, price] of Object.entries(data.materials ?? {}))
        if (d.materials[id]) d.materials[id]!.pricePerM2 = price;
    });
    useUiStore.getState().showToast('Price list imported');
  } catch (e) {
    useUiStore.getState().showToast((e as Error).message, 'error');
  }
}
