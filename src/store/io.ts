/** File export/import of whole projects and single closet designs. */
import { newId } from '@/core/id';
import { cloneClosetDef } from '@/core/closet/ops';
import { ImportError, migrateProject } from '@/core/model/migrations';
import {
  ClosetDefSchema,
  MaterialSchema,
  SCHEMA_VERSION,
  type ClosetDef,
  type Material,
  type Project,
} from '@/core/model/schema';
import { saveProject } from './persistence';
import { useProjectStore } from './projectStore';

export function downloadFile(name: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const slug = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'project';

export function exportProject() {
  const store = useProjectStore.getState();
  store.update((d) => {
    d.lastExported = Date.now();
  });
  const p = useProjectStore.getState().project;
  downloadFile(`${slug(p.name)}.closetplan.json`, JSON.stringify(p, null, 1));
}

export function pickFile(accept = '.json,application/json'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      resolve(file);
    };
    input.onchange = () => finish(input.files?.[0] ?? null);
    input.addEventListener('cancel', () => finish(null));
    input.click();
  });
}

/** Import a project file as a new project (fresh id so it never overwrites an existing one). */
export async function importProjectFile(file: File): Promise<Project> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new ImportError('File is not valid JSON.');
  }
  if (json && typeof json === 'object' && (json as { kind?: string }).kind === 'closet-design') {
    throw new ImportError('This is a single closet design — import it from the Closet designer.');
  }
  const project = migrateProject(json);
  const imported: Project = { ...project, id: newId('p'), modified: Date.now() };
  await saveProject(imported);
  useProjectStore.getState().load(imported);
  return imported;
}

interface ClosetFile {
  kind: 'closet-design';
  schemaVersion: number;
  closet: ClosetDef;
  materials: Material[];
}

export function exportClosetDesign(def: ClosetDef) {
  const p = useProjectStore.getState().project;
  const mats = [def.boardMaterial, def.frontMaterial, def.backMaterial]
    .map((id) => p.materials[id])
    .filter((m): m is Material => !!m);
  const file: ClosetFile = {
    kind: 'closet-design',
    schemaVersion: SCHEMA_VERSION,
    closet: def,
    materials: mats,
  };
  downloadFile(`${slug(def.name)}.closet.json`, JSON.stringify(file, null, 1));
}

export async function importClosetFile(file: File): Promise<ClosetDef> {
  let json: Partial<ClosetFile>;
  try {
    json = JSON.parse(await file.text()) as Partial<ClosetFile>;
  } catch {
    throw new ImportError('File is not valid JSON.');
  }
  if (json.kind !== 'closet-design') throw new ImportError('Not a closet design file.');
  const parsed = ClosetDefSchema.safeParse(json.closet);
  if (!parsed.success) throw new ImportError('Closet design is invalid or from an incompatible version.');
  const def = cloneClosetDef(parsed.data, parsed.data.name);
  const validMats = (Array.isArray(json.materials) ? json.materials : [])
    .map((m) => MaterialSchema.safeParse(m))
    .filter((r): r is { success: true; data: Material } => r.success)
    .map((r) => r.data);
  useProjectStore.getState().update((d) => {
    for (const m of validMats) if (!d.materials[m.id]) d.materials[m.id] = m;
    d.closets[def.id] = def;
  });
  return def;
}
