import { describe, expect, it } from 'vitest';
import { createEmptyProject } from './defaults';
import { ImportError, migrateProject } from './migrations';

describe('migrateProject', () => {
  it('round-trips a current project through JSON', () => {
    const p = createEmptyProject('Test');
    expect(migrateProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it('rejects non-projects and future versions', () => {
    expect(() => migrateProject({ hello: 1 })).toThrow(ImportError);
    expect(() => migrateProject({ ...createEmptyProject(), schemaVersion: 99 })).toThrow(/newer/);
  });
});
