import { useEffect, useState, type ReactNode } from 'react';
import { formatLength, parseLength, type DisplayUnit } from '@/core/units';
import type { ParamDef, ParamValues } from '@/core/params';
import { useSettings } from '@/store/hooks';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    // A div, not a <label>: fields often hold button groups, which a label would hijack.
    <div className="field" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

/**
 * Length input in the project's display unit. Accepts expressions like `120cm`, `600+18`.
 * Commits on Enter or blur; Escape reverts.
 */
export function LengthInput({
  value,
  onChange,
  min = 0,
  max = 100_000,
  unit: unitOverride,
  autoFocus,
  onDone,
  className,
}: {
  value: number;
  onChange: (mm: number) => void;
  min?: number;
  max?: number;
  unit?: DisplayUnit;
  autoFocus?: boolean;
  onDone?: () => void;
  className?: string;
}) {
  const settings = useSettings();
  const unit = unitOverride ?? settings.unit;
  const shown = formatLength(value, unit, false);
  const [text, setText] = useState(shown);
  const [bad, setBad] = useState(false);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const mm = parseLength(text, unit);
    if (mm === null || mm < min || mm > max) {
      setBad(true);
      setText(shown);
      setTimeout(() => setBad(false), 600);
    } else if (Math.abs(mm - value) > 0.05) onChange(mm);
    onDone?.();
  };
  return (
    <span className={`length-input ${bad ? 'bad' : ''} ${className ?? ''}`}>
      <input
        value={text}
        autoFocus={autoFocus}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setText(shown);
            onDone?.();
            e.currentTarget.blur();
          }
          e.stopPropagation();
        }}
      />
      <span className="unit">{unit}</span>
    </span>
  );
}

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text.replace(',', '.'));
    if (!Number.isFinite(n)) return setText(String(value));
    const c = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n));
    if (c !== value) onChange(c);
    setText(String(c));
  };
  return (
    <span className="length-input">
      <input
        value={text}
        inputMode="decimal"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'ArrowUp') onChange(Math.min(max ?? Infinity, value + step));
          if (e.key === 'ArrowDown') onChange(Math.max(min ?? -Infinity, value - step));
          e.stopPropagation();
        }}
      />
      {suffix && <span className="unit">{suffix}</span>}
    </span>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <span className="stepper">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
        −
      </button>
      <span>{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>
        +
      </button>
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <span className="segmented">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          title={o.title}
          className={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </span>
  );
}

/** Generic editor for a list of parameter descriptors. */
export function ParamEditor({
  defs,
  values,
  onChange,
}: {
  defs: ParamDef[];
  values: ParamValues;
  onChange: (key: string, v: number | boolean | string) => void;
}) {
  return (
    <>
      {defs.map((d) => {
        const v = values[d.key] ?? d.default;
        switch (d.kind) {
          case 'int':
            return (
              <Field key={d.key} label={d.label}>
                <Stepper value={v as number} min={d.min} max={d.max} onChange={(x) => onChange(d.key, x)} />
              </Field>
            );
          case 'length':
            return (
              <Field key={d.key} label={d.label}>
                <LengthInput
                  value={v as number}
                  min={d.min}
                  max={d.max}
                  onChange={(x) => onChange(d.key, x)}
                />
              </Field>
            );
          case 'bool':
            return (
              <label key={d.key} className="check">
                <input
                  type="checkbox"
                  checked={v as boolean}
                  onChange={(e) => onChange(d.key, e.target.checked)}
                />
                {d.label}
              </label>
            );
          case 'select':
            return (
              <Field key={d.key} label={d.label}>
                <select value={v as string} onChange={(e) => onChange(d.key, e.target.value)}>
                  {d.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
            );
        }
      })}
    </>
  );
}
