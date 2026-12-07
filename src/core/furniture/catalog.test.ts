import { describe, expect, it } from 'vitest';
import { defaultParams, resolveParams } from '@/core/params';
import { FURNITURE_TYPES } from './catalog';

describe('FURNITURE_TYPES catalog geometry', () => {
  it('has unique IDs and positive geometry bounds at default, minimum, and preset parameters', () => {
    const ids = FURNITURE_TYPES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const item of FURNITURE_TYPES) {
      const defaults = defaultParams(item.params);
      const minParams = Object.fromEntries(
        item.params.map((d) => [d.key, d.kind === 'length' || d.kind === 'int' ? d.min : d.default]),
      );
      const variants = [
        { name: 'default', params: defaults },
        { name: 'min', params: resolveParams(item.params, minParams) },
        ...(item.presets ?? []).map((pr) => ({
          name: `preset:${pr.label}`,
          params: resolveParams(item.params, pr.params),
        })),
      ];

      for (const variant of variants) {
        const solids = item.build(variant.params, item.color);
        expect(solids.length, `${item.id} (${variant.name}) built empty`).toBeGreaterThan(0);
        const elevation = Number(variant.params.elevation ?? 0);
        const height = Number(variant.params.height ?? 0);

        for (const s of solids) {
          if (s.shape === 'box') {
            expect(s.size[0], `${item.id} ${variant.name} box width`).toBeGreaterThan(0);
            expect(s.size[1], `${item.id} ${variant.name} box height`).toBeGreaterThan(0);
            expect(s.size[2], `${item.id} ${variant.name} box depth`).toBeGreaterThan(0);
            expect(s.min[1], `${item.id} ${variant.name} min Y`).toBeGreaterThanOrEqual(elevation - 1);
            expect(s.min[1] + s.size[1], `${item.id} ${variant.name} max Y`).toBeLessThanOrEqual(
              elevation + height + 5,
            );
          } else {
            const dx = s.to[0] - s.from[0];
            const dy = s.to[1] - s.from[1];
            const dz = s.to[2] - s.from[2];
            expect(Math.hypot(dx, dy, dz), `${item.id} ${variant.name} cyl length`).toBeGreaterThan(0);
            expect(s.radius, `${item.id} ${variant.name} cyl radius`).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});
