/** All lengths are stored as millimetres. These helpers parse and format user-facing values. */
export type DisplayUnit = 'mm' | 'cm';

const UNIT_FACTOR: Record<string, number> = { mm: 1, cm: 10, m: 1000 };

/**
 * Parse a length typed by the user. Accepts plain numbers (in `defaultUnit`), unit suffixes
 * (`120cm`, `1.2m`, `600mm`) and simple arithmetic (`600+18`, `2*450`, `(2400-36)/3`).
 * Returns millimetres, or null when the input is invalid.
 */
export function parseLength(input: string, defaultUnit: DisplayUnit = 'mm'): number | null {
  const src = input.trim().toLowerCase().replace(/,/g, '.');
  if (!src) return null;
  let pos = 0;
  const peek = () => src[pos];
  const skip = () => {
    while (src[pos] === ' ') pos++;
  };
  const parseExpr = (): number => {
    let val = parseTerm();
    for (;;) {
      skip();
      const c = peek();
      if (c === '+' || c === '-') {
        pos++;
        const rhs = parseTerm();
        val = c === '+' ? val + rhs : val - rhs;
      } else return val;
    }
  };
  const parseTerm = (): number => {
    let val = parseFactor();
    for (;;) {
      skip();
      const c = peek();
      if (c === '*' || c === '/' || c === 'x') {
        pos++;
        const rhs = parseFactor(true);
        val = c === '/' ? val / rhs : val * rhs;
      } else return val;
    }
  };
  const parseFactor = (unitless = false): number => {
    skip();
    if (peek() === '(') {
      pos++;
      const val = parseExpr();
      skip();
      if (peek() !== ')') throw new Error('paren');
      pos++;
      return val;
    }
    if (peek() === '-') {
      pos++;
      return -parseFactor(unitless);
    }
    const m = /^\d*\.?\d+(?:e[+-]?\d+)?/.exec(src.slice(pos));
    if (!m) throw new Error('number');
    pos += m[0].length;
    const n = parseFloat(m[0]);
    skip();
    const u = /^(mm|cm|m)(?![a-z])/.exec(src.slice(pos));
    if (u) {
      pos += u[0].length;
      return n * UNIT_FACTOR[u[1]!]!;
    }
    return unitless ? n : n * UNIT_FACTOR[defaultUnit]!;
  };
  try {
    const val = parseExpr();
    skip();
    if (pos !== src.length || !Number.isFinite(val)) return null;
    return Math.round(val * 10) / 10;
  } catch {
    return null;
  }
}

export function formatLength(mm: number, unit: DisplayUnit = 'mm', withUnit = true): string {
  const val = unit === 'cm' ? mm / 10 : mm;
  const digits = unit === 'cm' ? 1 : 0;
  const s = (Math.round(val * 10 ** digits) / 10 ** digits).toString();
  return withUnit ? `${s} ${unit}` : s;
}

export const formatArea = (mm2: number): string => `${(mm2 / 1e6).toFixed(2)} m²`;
