/**
 * Schema migrations. When the data model changes:
 *  1. bump SCHEMA_VERSION in schema.ts,
 *  2. add `migrations[oldVersion] = (p) => upgradedProject` here,
 *  3. add a test with an old fixture.
 * Imports and stored projects are always upgraded forward before validation.
 */
import { ProjectSchema, SCHEMA_VERSION, type Project } from './schema';

type Raw = Record<string, unknown>;
export const migrations: Record<number, (p: Raw) => Raw> = {
  // 1: (p) => ({ ...p, schemaVersion: 2, newField: defaultValue }),
};

export class ImportError extends Error {}

export function migrateProject(input: unknown): Project {
  if (typeof input !== 'object' || input === null) throw new ImportError('File is not a project.');
  let data = input as Raw;
  let version = typeof data.schemaVersion === 'number' ? data.schemaVersion : NaN;
  if (!Number.isInteger(version))
    throw new ImportError('File has no schema version — is it a project export?');
  if (version > SCHEMA_VERSION)
    throw new ImportError(`File was made with a newer version of the app (schema ${version}).`);
  while (version < SCHEMA_VERSION) {
    const step = migrations[version];
    if (!step) throw new ImportError(`No migration from schema version ${version}.`);
    data = step(data);
    version = data.schemaVersion as number;
  }
  const parsed = ProjectSchema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ImportError(`Invalid project file: ${first?.path.join('.')} — ${first?.message}`);
  }
  return parsed.data;
}
