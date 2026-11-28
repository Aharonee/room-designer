/** Importing a floor plan image to trace over (the plan "underlay"). */
import { initialUnderlayScale } from '@/core/plan/underlay';
import type { Underlay } from '@/core/model/schema';
import { projectStore } from './projectStore';

/** Larger images are scaled down: they bloat the saved project and gain nothing for tracing. */
const MAX_SIDE_PX = 4096;
const MAX_KEEP_BYTES = 3_000_000;

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsDataURL(blob);
  });

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file is not an image the browser can open (use PNG or JPG).'));
    img.src = src;
  });

/** Reads an image file into a data URL, downscaling very large ones. */
export async function readUnderlayImage(file: File): Promise<{ src: string; width: number; height: number }> {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))
    throw new Error('PDFs are not supported — take a screenshot or export the page as PNG/JPG.');
  const original = await readAsDataUrl(file);
  const img = await loadImage(original);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (!w || !h) throw new Error('The image is empty.');
  const k = Math.min(1, MAX_SIDE_PX / Math.max(w, h));
  if (k === 1 && file.size <= MAX_KEEP_BYTES) return { src: original, width: w, height: h };
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { src: canvas.toDataURL('image/jpeg', 0.9), width: canvas.width, height: canvas.height };
}

/**
 * Puts an image under the plan. A replacement keeps the previous image's scale and position
 * when it has the same pixel size (e.g. a cleaner scan of the same sheet).
 */
export async function importUnderlay(file: File): Promise<void> {
  const { src, width, height } = await readUnderlayImage(file);
  const p = projectStore.get();
  const prev = p.underlay;
  let placement: Pick<Underlay, 'x' | 'y' | 'mmPerPx'>;
  if (prev && prev.width === width && prev.height === height)
    placement = { x: prev.x, y: prev.y, mmPerPx: prev.mmPerPx };
  else {
    const xs = Object.values(p.plan.nodes).map((n) => n.x);
    const ys = Object.values(p.plan.nodes).map((n) => n.y);
    const planW = xs.length ? Math.max(...xs) - Math.min(...xs) : null;
    const mmPerPx = initialUnderlayScale(width, planW);
    // Centre on the existing plan, or put the top-left at the origin.
    const cx = xs.length ? (Math.max(...xs) + Math.min(...xs)) / 2 : (width * mmPerPx) / 2;
    const cy = ys.length ? (Math.max(...ys) + Math.min(...ys)) / 2 : (height * mmPerPx) / 2;
    placement = { mmPerPx, x: cx - (width * mmPerPx) / 2, y: cy - (height * mmPerPx) / 2 };
  }
  projectStore.update((d) => {
    d.underlay = {
      src,
      name: file.name,
      width,
      height,
      ...placement,
      opacity: prev?.opacity ?? 0.6,
      visible: true,
      locked: false,
    };
  });
}

export function updateUnderlay(patch: Partial<Underlay>): void {
  projectStore.update((d) => {
    if (d.underlay) Object.assign(d.underlay, patch);
  });
}

export function removeUnderlay(): void {
  projectStore.update((d) => {
    delete d.underlay;
  });
}
