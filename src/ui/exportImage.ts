/**
 * Export a live SVG element as a standalone SVG or PNG file. The page's CSS rules are inlined so
 * the file looks the same outside the app. Elements marked `data-export="skip"` are left out.
 */
import { downloadFile } from '@/store/io';

export type ImageFormat = 'png' | 'svg';

function collectCss(): string {
  let css = '';
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) css += rule.cssText + '\n';
    } catch {
      /* cross-origin stylesheet — skip */
    }
  }
  return css;
}

export async function exportSvgElement(
  svg: SVGSVGElement,
  opts: {
    name: string;
    format: ImageFormat;
    viewBox: [number, number, number, number];
    width: number;
    height: number;
    className?: string;
  },
): Promise<void> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-export="skip"]').forEach((el) => el.remove());
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', opts.viewBox.join(' '));
  clone.setAttribute('width', String(Math.round(opts.width)));
  clone.setAttribute('height', String(Math.round(opts.height)));
  clone.setAttribute('class', `${clone.getAttribute('class') ?? ''} ${opts.className ?? ''} exported`);
  const ns = 'http://www.w3.org/2000/svg';
  const style = document.createElementNS(ns, 'style');
  style.textContent =
    collectCss() + '\n:root{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}';
  const bg = document.createElementNS(ns, 'rect');
  const [x, y, w, h] = opts.viewBox;
  Object.entries({ x, y, width: w, height: h, fill: '#ffffff' }).forEach(([k, val]) =>
    bg.setAttribute(k, String(val)),
  );
  clone.insertBefore(bg, clone.firstChild);
  clone.insertBefore(style, clone.firstChild);
  const text = new XMLSerializer().serializeToString(clone);

  if (opts.format === 'svg') return downloadFile(`${opts.name}.svg`, text, 'image/svg+xml');

  const scale = Math.max(2, Math.min(4, 2400 / opts.width));
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not render image'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(opts.width * scale);
    canvas.height = Math.round(opts.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, opts.width, opts.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) throw new Error('Could not create PNG');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${opts.name}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Wait until React has re-rendered (e.g. after clearing the selection). */
export const nextFrame = () =>
  new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
