/** Minimal inline icon set (24×24 stroke icons) so the app ships no icon font. */
const PATHS: Record<string, string> = {
  select: 'M5 3l14 8-6 2-3 6z',
  wall: 'M3 17h18M3 7h18M7 7v10M17 7v10',
  room: 'M4 4h16v16H4z',
  niche: 'M3 6h6v6h6V6h6v12H3z',
  door: 'M4 20h4V4M8 4a12 12 0 0 1 12 12h-12',
  window: 'M3 9h18v6H3zM3 12h18',
  recess: 'M3 5h18v14H3zM8 9h8v6H8z',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  rotate: 'M20 12a8 8 0 1 1-3-6.2M20 4v5h-5',
  rotateL: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5',
  flip: 'M12 3v18M8 7l-5 5 5 5M16 7l5 5-5 5',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  folder: 'M3 6h6l2 2h10v11H3z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  closet: 'M5 3h14v18H5zM12 3v18M10 12h0M14 12h0',
  sofa: 'M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 12h20v5H2zM4 17v2M20 17v2',
  help: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5',
  check: 'M5 12l5 5 9-10',
  warn: 'M12 3l10 18H2zM12 10v5M12 18v.5',
  close: 'M6 6l12 12M18 6L6 18',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  cube: 'M12 2l9 5v10l-9 5-9-5V7zM12 12l9-5M12 12v10M12 12L3 7',
  plan: 'M3 3h18v18H3zM3 12h9V3M12 21v-5h9',
  split: 'M3 4h18v16H3zM12 4v16',
  walk: 'M13 4a1.5 1.5 0 1 0 0 .1M10 21l2-6 3 3v3M9 12l2-4 4 2 2 3M11 8l-2 9',
  top: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  orbit: 'M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 12a9 4 0 1 0 18 0 9 4 0 1 0-18 0',
  tag: 'M3 12V3h9l9 9-9 9zM7.5 7.5h0',
  ceiling: 'M3 5h18M7 5v5h10V5M3 20h18M12 13v4M10 15l2 2 2-2',
  ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  duplicate: 'M9 9h11v11H9zM5 15H4V4h11v1M14.5 12v5M12 14.5h5',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 8.5h0',
  share: 'M8 12a3 3 0 1 1 0-.1M18 6a3 3 0 1 1 0-.1M18 18a3 3 0 1 1 0-.1M10.6 10.5l4.8-3M10.6 13.5l4.8 3',
  magnet: 'M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3z',
  expand: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6',
};

export function Icon({ name, size = 18 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}
