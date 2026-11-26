import { describe, expect, it } from 'vitest';
import { formatLength, parseLength } from './units';

describe('parseLength', () => {
  it('parses plain numbers in the default unit', () => {
    expect(parseLength('1200')).toBe(1200);
    expect(parseLength('120', 'cm')).toBe(1200);
  });
  it('parses unit suffixes', () => {
    expect(parseLength('120cm')).toBe(1200);
    expect(parseLength('1.2m')).toBe(1200);
    expect(parseLength('1,5 m')).toBe(1500);
    expect(parseLength('600 mm', 'cm')).toBe(600);
  });
  it('evaluates arithmetic', () => {
    expect(parseLength('600+18')).toBe(618);
    expect(parseLength('2*450')).toBe(900);
    expect(parseLength('(2400-36)/3')).toBeCloseTo(788, 0);
    expect(parseLength('1m - 20cm')).toBe(800);
  });
  it('rejects garbage', () => {
    expect(parseLength('')).toBeNull();
    expect(parseLength('abc')).toBeNull();
    expect(parseLength('12 +')).toBeNull();
  });
  it('formats', () => {
    expect(formatLength(1234, 'mm')).toBe('1234 mm');
    expect(formatLength(1234, 'cm')).toBe('123.4 cm');
  });
});
