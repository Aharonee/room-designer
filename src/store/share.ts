/**
 * Share links: the whole project, deflate-compressed and base64url-encoded into the URL hash
 * (`#p=...`). The hash never reaches the server, so the project stays between the two browsers.
 */
import { newId } from '@/core/id';
import { migrateProject } from '@/core/model/migrations';
import type { Project } from '@/core/model/schema';

const PREFIX = '#p=';
/** Links longer than this get cut off by some chat apps and browsers. */
export const MAX_SHARE_CHARS = 60_000;

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const toBase64Url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

export async function encodeProject(project: Project): Promise<string> {
  // Strip local-only bookkeeping, and the trace image (far too large for a link).
  const rest: Partial<Project> = { ...project };
  delete rest.lastExported;
  delete rest.underlay;
  const json = new TextEncoder().encode(JSON.stringify(rest));
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function decodeProject(data: string): Promise<Project> {
  const bytes = await pipe(fromBase64Url(data), new DecompressionStream('deflate-raw'));
  const project = migrateProject(JSON.parse(new TextDecoder().decode(bytes)));
  return { ...project, id: newId('p'), modified: Date.now() };
}

export async function shareUrl(
  project: Project,
  base = location.origin + location.pathname,
): Promise<string> {
  return `${base}${PREFIX}${await encodeProject(project)}`;
}

/** Reads a shared project from the current URL, if there is one, and clears the hash. */
export async function takeSharedProject(): Promise<Project | null> {
  if (!location.hash.startsWith(PREFIX)) return null;
  const data = location.hash.slice(PREFIX.length);
  history.replaceState(null, '', location.pathname + location.search);
  return decodeProject(data);
}
