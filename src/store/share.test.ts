import { describe, expect, it } from 'vitest';
import { createSampleProject } from '@/core/model/sample';
import { decodeProject, encodeProject } from './share';

describe('share links', () => {
  it('round-trips a project through the compressed hash format', async () => {
    const p = createSampleProject();
    const encoded = await encodeProject(p);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(encoded.length).toBeLessThan(JSON.stringify(p).length / 2);
    const back = await decodeProject(encoded);
    expect(back.id).not.toBe(p.id);
    expect(back.plan).toEqual(p.plan);
    expect(back.closets).toEqual(p.closets);
  });
  it('leaves the trace image out of the link', async () => {
    const p = createSampleProject();
    p.underlay = {
      src: 'data:image/png;base64,' + 'A'.repeat(5000),
      name: 'plan.png',
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      mmPerPx: 10,
      opacity: 0.5,
      visible: true,
      locked: true,
    };
    const back = await decodeProject(await encodeProject(p));
    expect(back.underlay).toBeUndefined();
    expect(back.plan).toEqual(p.plan);
  });
  it('rejects corrupted data', async () => {
    await expect(decodeProject('not-valid-data')).rejects.toThrow();
  });
});
