/**
 * Parameter descriptors let a closet insert or furniture type declare its settings once.
 * The UI renders a generic editor from these, so adding a new type needs no UI code.
 */
export type ParamDef =
  | { key: string; label: string; kind: 'int'; min: number; max: number; default: number }
  | { key: string; label: string; kind: 'length'; min: number; max: number; default: number }
  | { key: string; label: string; kind: 'bool'; default: boolean }
  | {
      key: string;
      label: string;
      kind: 'select';
      options: { value: string; label: string }[];
      default: string;
    };

export type ParamValues = Record<string, number | boolean | string>;

export function defaultParams(defs: ParamDef[]): ParamValues {
  return Object.fromEntries(defs.map((d) => [d.key, d.default]));
}

/** Read params with defaults applied and numbers clamped to their ranges. */
export function resolveParams(defs: ParamDef[], values: ParamValues): ParamValues {
  const out: ParamValues = {};
  for (const d of defs) {
    const raw = values[d.key];
    if (d.kind === 'int' || d.kind === 'length') {
      const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : d.default;
      out[d.key] = Math.max(d.min, Math.min(d.max, d.kind === 'int' ? Math.round(n) : n));
    } else if (d.kind === 'bool') out[d.key] = typeof raw === 'boolean' ? raw : d.default;
    else out[d.key] = typeof raw === 'string' && d.options.some((o) => o.value === raw) ? raw : d.default;
  }
  return out;
}
