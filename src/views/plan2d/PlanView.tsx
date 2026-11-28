import { useCallback, useEffect, useRef, useState } from 'react';
import { faceLength } from '@/core/plan/geometry';
import { setFaceLength } from '@/core/plan/ops';
import type { Vec2 } from '@/core/math/vec';
import { usePlanGeometry, useProject } from '@/store/hooks';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { exportSvgElement, nextFrame, type ImageFormat } from '@/ui/exportImage';
import { LengthInput } from '@/ui/fields';
import { Menu } from '@/ui/Menu';
import { instanceCorners, instanceFootprint } from '@/core/placement/footprint';
import { Icon } from '@/ui/Icon';
import {
  DimensionsLayer,
  InstancesLayer,
  NodesLayer,
  RoomLabelsLayer,
  CeilingsLayer,
  RoomsLayer,
  UnderlayLayer,
  WallsLayer,
} from './layers';
import { underlayBounds } from '@/core/plan/underlay';
import { TOOLS } from './tools';
import type { Hit, ToolContext } from './tools/types';
import { PlanToolbar } from './PlanToolbar';

interface Viewport {
  /** Plan coordinate at the top-left of the canvas. */
  ox: number;
  oy: number;
  /** Pixels per millimetre. */
  s: number;
}

function readHit(target: EventTarget | null): Hit {
  const el = (target as Element | null)?.closest?.('[data-hit]') as HTMLElement | SVGElement | null;
  if (!el) return { kind: 'none' };
  const ds = (el as HTMLElement).dataset;
  return {
    kind: ds.hit as Hit['kind'],
    id: ds.id,
    wallId: ds.wall,
    side: ds.side as Hit['side'],
    index: ds.index === undefined ? undefined : Number(ds.index),
  };
}

export function PlanView() {
  const project = useProject();
  const geom = usePlanGeometry();
  const { tool: toolId, selection, showDims } = useUiStore();
  const tool = TOOLS[toolId];
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [vp, setVp] = useState<Viewport>({ ox: -1000, oy: -1000, s: 0.12 });
  const [editing, setEditing] = useState<{ wallId: string; side: 'left' | 'right' | 'center' } | null>(null);
  const pan = useRef<{ x: number; y: number; vp: Viewport } | null>(null);
  const spaceDown = useRef(false);
  const fitted = useRef(false);
  const px = 1 / vp.s;

  const fit = useCallback(() => {
    const ns = Object.values(project.plan.nodes);
    const xs = ns.map((n) => n.x);
    const ys = ns.map((n) => n.y);
    if (project.underlay?.visible) {
      const b = underlayBounds(project.underlay);
      xs.push(b.x0, b.x1);
      ys.push(b.y0, b.y1);
    }
    if (!xs.length) return setVp({ ox: -1000, oy: -1000, s: Math.min(size.w, size.h) / 8000 });
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const pad = 80;
    const s = Math.min(
      (size.w - 2 * pad) / Math.max(1000, x1 - x0),
      (size.h - 2 * pad) / Math.max(1000, y1 - y0),
    );
    setVp({ s, ox: (x0 + x1) / 2 - size.w / 2 / s, oy: (y0 + y1) / 2 - size.h / 2 / s });
  }, [project.plan.nodes, project.underlay, size]);

  useEffect(() => {
    const el = svgRef.current!;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!fitted.current && size.w > 100) {
      fitted.current = true;
      fit();
    }
  }, [fit, size]);
  // Bring a newly imported trace image into view.
  const underlaySrc = project.underlay?.src;
  const lastSrc = useRef(underlaySrc);
  useEffect(() => {
    if (underlaySrc && underlaySrc !== lastSrc.current && fitted.current) fit();
    lastSrc.current = underlaySrc;
  }, [underlaySrc, fit]);

  // Wheel zoom around the cursor (non-passive so we can preventDefault).
  useEffect(() => {
    const el = svgRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      setVp((v) => {
        const s = Math.max(0.01, Math.min(3, v.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
        return { s, ox: v.ox + mx / v.s - mx / s, oy: v.oy + my / v.s - my / s };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Reset tool state when switching tools.
  useEffect(() => () => tool.reset?.(), [tool]);

  const toPlan = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: vp.ox + (e.clientX - r.left) / vp.s, y: vp.oy + (e.clientY - r.top) / vp.s };
  };
  const ctxFor = (e: React.PointerEvent | PointerEvent, hit: Hit = { kind: 'none' }): ToolContext => ({
    point: toPlan(e),
    mmPerPx: px,
    shift: e.shiftKey,
    alt: e.altKey,
    hit,
    startPan: () => {
      pan.current = { x: e.clientX, y: e.clientY, vp };
    },
    // Deferred: opening during pointerdown would lose focus to the browser's default mousedown focus change.
    editLabel: (wallId, side) => setTimeout(() => setEditing({ wallId, side }), 0),
  });

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (editing) setEditing(null);
    svgRef.current!.setPointerCapture(e.pointerId);
    if (e.button === 1 || spaceDown.current) {
      pan.current = { x: e.clientX, y: e.clientY, vp };
      return;
    }
    if (e.button === 2 && toolId !== 'wall') return;
    tool.onDown?.(ctxFor(e, readHit(e.target)), e.nativeEvent);
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pan.current) {
      const p = pan.current;
      setVp({ ...p.vp, ox: p.vp.ox - (e.clientX - p.x) / p.vp.s, oy: p.vp.oy - (e.clientY - p.y) / p.vp.s });
      return;
    }
    tool.onMove?.(ctxFor(e), e.nativeEvent);
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pan.current) pan.current = null;
    else tool.onUp?.(ctxFor(e), e.nativeEvent);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === ' ' && !(e.target instanceof HTMLInputElement)) spaceDown.current = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') spaceDown.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  /** Export the whole plan (not just the visible part) at the current zoom's line weights. */
  const exportImage = async (format: ImageFormat) => {
    const pts: Vec2[] = Object.values(project.plan.nodes).map((n) => ({ x: n.x, y: n.y }));
    for (const inst of Object.values(project.instances)) {
      const fp = instanceFootprint(project, inst);
      if (fp) pts.push(...instanceCorners(inst, fp));
    }
    if (!pts.length) return useUiStore.getState().showToast('Nothing to export yet', 'error');
    useUiStore.getState().select(null);
    await nextFrame();
    const pad = 40 / vp.s;
    const x0 = Math.min(...pts.map((p) => p.x)) - pad;
    const y0 = Math.min(...pts.map((p) => p.y)) - pad;
    const x1 = Math.max(...pts.map((p) => p.x)) + pad;
    const y1 = Math.max(...pts.map((p) => p.y)) + pad;
    const w = (x1 - x0) * vp.s;
    const h = (y1 - y0) * vp.s;
    await exportSvgElement(svgRef.current!, {
      name: `${project.name.replace(/\W+/g, '-').toLowerCase()}-plan`,
      format,
      viewBox: [(x0 - vp.ox) * vp.s, (y0 - vp.oy) * vp.s, w, h],
      width: w,
      height: h,
    });
  };

  const zoomBy = (f: number) =>
    setVp((v) => {
      const s = Math.max(0.01, Math.min(3, v.s * f));
      return {
        s,
        ox: v.ox + size.w / 2 / v.s - size.w / 2 / s,
        oy: v.oy + size.h / 2 / v.s - size.h / 2 / s,
      };
    });

  // Grid: minor lines every `grid` mm when dense enough, major every metre.
  const grid = project.settings.grid;
  const minorVisible = grid * vp.s >= 6;
  const viewW = size.w / vp.s;
  const viewH = size.h / vp.s;

  const editor = (() => {
    if (!editing) return null;
    const g = geom.walls[editing.wallId];
    if (!g) return null;
    const face = editing.side === 'center' ? ([g.a, g.b] as [Vec2, Vec2]) : g[editing.side];
    const len = faceLength(face);
    const m = { x: (face[0].x + face[1].x) / 2, y: (face[0].y + face[1].y) / 2 };
    return (
      <div className="label-editor" style={{ left: (m.x - vp.ox) * vp.s, top: (m.y - vp.oy) * vp.s }}>
        <LengthInput
          autoFocus
          value={len}
          min={10}
          onDone={() => setEditing(null)}
          onChange={(mm) =>
            projectStore.update((d) => setFaceLength(d.plan, editing.wallId, editing.side, mm))
          }
        />
      </div>
    );
  })();

  const Overlay = tool.Overlay;
  return (
    <div className={`plan-view tool-${toolId}`}>
      <PlanToolbar />
      <svg
        ref={svgRef}
        className="plan-svg"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => tool.onDoubleClick?.(ctxFor(e as unknown as React.PointerEvent))}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <pattern id="grid-minor" width={grid} height={grid} patternUnits="userSpaceOnUse">
            <path d={`M ${grid} 0 L 0 0 0 ${grid}`} className="grid-minor" strokeWidth={px} />
          </pattern>
          <pattern
            id="ceiling-hatch"
            width={150}
            height={150}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1={0}
              y1={0}
              x2={0}
              y2={150}
              className="ceiling-hatch-line"
              strokeWidth={Math.max(6, px)}
            />
          </pattern>
          <pattern id="grid-major" width={1000} height={1000} patternUnits="userSpaceOnUse">
            {minorVisible && <rect width={1000} height={1000} fill="url(#grid-minor)" />}
            <path d="M 1000 0 L 0 0 0 1000" className="grid-major" strokeWidth={px} />
          </pattern>
        </defs>
        <g transform={`scale(${vp.s}) translate(${-vp.ox} ${-vp.oy})`}>
          <rect data-export="skip" x={vp.ox} y={vp.oy} width={viewW} height={viewH} fill="url(#grid-major)" />
          <RoomsLayer geom={geom} selection={selection} />
          <UnderlayLayer
            underlay={project.underlay}
            interactive={toolId === 'select' && !project.underlay?.locked}
          />
          <WallsLayer project={project} geom={geom} selection={selection} px={px} />
          <InstancesLayer project={project} geom={geom} selection={selection} px={px} />
          <CeilingsLayer
            plan={project.plan}
            selection={selection}
            unit={project.settings.unit}
            px={px}
            interactive={toolId === 'select'}
          />
          <RoomLabelsLayer geom={geom} px={px} />
          {showDims && <DimensionsLayer geom={geom} unit={project.settings.unit} px={px} />}
          <g data-export="skip">
            <NodesLayer
              project={project}
              selection={selection}
              px={px}
              active={toolId === 'select' || toolId === 'wall'}
            />
            {Overlay && <Overlay mmPerPx={px} />}
          </g>
        </g>
      </svg>
      {editor}
      <div className="plan-hint">{tool.hint}</div>
      <div className="zoom-controls">
        <button className="icon-btn" title="Zoom in" onClick={() => zoomBy(1.25)}>
          <Icon name="plus" />
        </button>
        <button className="icon-btn" title="Zoom out" onClick={() => zoomBy(0.8)}>
          <Icon name="minus" />
        </button>
        <button className="icon-btn" title="Fit to plan" onClick={fit}>
          <Icon name="fit" />
        </button>
        <Menu
          title="Export plan as an image"
          button={<Icon name="image" size={16} />}
          items={[
            { label: 'PNG image', onClick: () => void exportImage('png') },
            { label: 'SVG (vector)', onClick: () => void exportImage('svg') },
          ]}
        />
        <span className="scale-readout">{Math.round(100 * vp.s * 10) / 10} px/cm</span>
      </div>
    </div>
  );
}
