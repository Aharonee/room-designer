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
  it('rejects corrupted data', async () => {
    await expect(decodeProject('not-valid-data')).rejects.toThrow();
  });
});
