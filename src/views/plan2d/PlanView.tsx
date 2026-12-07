import { useCallback, useEffect, useRef, useState } from 'react';
import { getFurnitureType } from '@/core/furniture/catalog';
import { buildCloset } from '@/core/closet/generate';
import type { Vec2 } from '@/core/math/vec';
import { defaultParams } from '@/core/params';
import { snapToWall } from '@/core/placement/fit';
import { instanceCorners, instanceFootprint } from '@/core/placement/footprint';
import { faceLength } from '@/core/plan/geometry';
import { setFaceLength } from '@/core/plan/ops';
import { underlayBounds } from '@/core/plan/underlay';
import { usePlanGeometry, useProject } from '@/store/hooks';
import { projectStore } from '@/store/projectStore';
import { useUiStore, type Placing } from '@/store/uiStore';
import { exportSvgElement, nextFrame, type ImageFormat } from '@/ui/exportImage';
import { LengthInput } from '@/ui/fields';
import { Icon } from '@/ui/Icon';
import { Menu } from '@/ui/Menu';
import { ContextBar } from './ContextBar';
import {
  CeilingsLayer,
  ClearanceGuidesLayer,
  DimensionsLayer,
  InstancesLayer,
  NodesLayer,
  RoomLabelsLayer,
  RoomsLayer,
  UnderlayLayer,
  WallsLayer,
} from './layers';
import { PlanToolbar } from './PlanToolbar';
import { TOOLS } from './tools';
import { createPlacingInstance } from './tools/placeTool';
import { SNAP_PX, type Hit, type ToolContext } from './tools/types';
import { chooseUnderlayImage } from './UnderlayPanel';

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
  const { tool: toolId, selection, showDims, snapEnabled, set, setTool } = useUiStore();
  const tool = TOOLS[toolId];
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [vp, setVp] = useState<Viewport>({ ox: -1000, oy: -1000, s: 0.12 });
  const [editing, setEditing] = useState<{ wallId: string; side: 'left' | 'right' | 'center' } | null>(null);
  const [labelAnchor, setLabelAnchor] = useState<'a' | 'b' | 'both'>('a');
  const pan = useRef<{ x: number; y: number; vp: Viewport } | null>(null);
  const spaceDown = useRef(false);
  const fitted = useRef(false);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const lastPinch = useRef<{ dist: number; mid: { x: number; y: number } } | null>(null);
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
  const lastFitW = useRef(0);
  useEffect(() => {
    if (size.w <= 100) return;
    if (!fitted.current || Math.abs(size.w - lastFitW.current) > lastFitW.current * 0.2) {
      fitted.current = true;
      lastFitW.current = size.w;
      fit();
    }
  }, [fit, size]);
  // Re-fit when switching to a different project or adding a trace image.
  const lastProj = useRef(project.id);
  const underlaySrc = project.underlay?.src;
  const lastSrc = useRef(underlaySrc);
  useEffect(() => {
    if ((project.id !== lastProj.current || (underlaySrc && underlaySrc !== lastSrc.current)) && fitted.current) {
      fit();
    }
    lastProj.current = project.id;
    lastSrc.current = underlaySrc;
  }, [project.id, underlaySrc, fit]);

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
    editLabel: (wallId, side) =>
      setTimeout(() => {
        setLabelAnchor('a');
        setEditing({ wallId, side });
      }, 0),
  });

  const pinchPair = () => {
    const arr = Array.from(touches.current.values());
    const [a, b] = [arr[0]!, arr[1]!];
    return {
      dist: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size === 2) {
        pan.current = null;
        tool.reset?.();
        lastPinch.current = pinchPair();
        return;
      }
    }
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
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
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size === 2 && lastPinch.current) {
        const cur = pinchPair();
        const prev = lastPinch.current;
        const r = svgRef.current!.getBoundingClientRect();
        const mx = cur.mid.x - r.left;
        const my = cur.mid.y - r.top;
        const dx = cur.mid.x - prev.mid.x;
        const dy = cur.mid.y - prev.mid.y;
        const factor = cur.dist / prev.dist;
        setVp((v) => {
          const s = Math.max(0.01, Math.min(3, v.s * factor));
          return {
            s,
            ox: v.ox + mx / v.s - mx / s - dx / v.s,
            oy: v.oy + my / v.s - my / s - dy / v.s,
          };
        });
        lastPinch.current = cur;
        return;
      }
    }
    if (pan.current) {
      const p = pan.current;
      setVp({ ...p.vp, ox: p.vp.ox - (e.clientX - p.x) / p.vp.s, oy: p.vp.oy - (e.clientY - p.y) / p.vp.s });
      return;
    }
    tool.onMove?.(ctxFor(e), e.nativeEvent);
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'touch') {
      touches.current.delete(e.pointerId);
      if (touches.current.size < 2) lastPinch.current = null;
    }
    if (pan.current) pan.current = null;
    else tool.onUp?.(ctxFor(e), e.nativeEvent);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.key === ' ' &&
        !(e.target as HTMLElement | null)?.closest('input, select, textarea, button, [contenteditable]')
      ) {
        e.preventDefault();
        spaceDown.current = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ') spaceDown.current = false;
    };
    const blur = () => {
      spaceDown.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  /** Support dragging closets or furniture directly from the Library onto the 2D plan. */
  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('application/x-room-designer-placing')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };
  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const raw = e.dataTransfer.getData('application/x-room-designer-placing');
    if (!raw) return;
    e.preventDefault();
    let placing: Placing;
    try {
      placing = JSON.parse(raw) as Placing;
    } catch {
      return;
    }
    if (!placing) return;
    const pt = toPlan(e);
    let size: { w: number; d: number } | null = null;
    if (placing.kind === 'closet') {
      const def = project.closets[placing.defId];
      if (def) size = { w: def.width, d: buildCloset(def, project.materials).totalDepth };
    } else {
      const t = getFurnitureType(placing.type);
      if (t) {
        const dp = defaultParams(t.params);
        size = { w: dp.width as number, d: dp.depth as number };
      }
    }
    if (!size) return;
    const s = snapEnabled ? snapToWall(geom, pt, size.w, size.d, Math.max(200, SNAP_PX * 3 * px)) : null;
    const inst = createPlacingInstance(placing, s ? s.x : pt.x, s ? s.y : pt.y, s ? s.rotation : 0);
    projectStore.update((d) => {
      d.instances[inst.id] = inst;
    });
    set({ tool: 'select', placing: null, selection: { kind: 'instance', id: inst.id } });
  };

  /** Export the whole plan (not just the visible part) at the current zoom's line weights. */
  const exportImage = async (format: ImageFormat) => {
    const pts: Vec2[] = [
      ...Object.values(project.plan.nodes).map((n) => ({ x: n.x, y: n.y })),
      ...Object.values(geom.walls).flatMap((w) => w.poly),
      ...Object.values(project.plan.ceilings ?? {}).flatMap((z) => z.points),
    ];
    for (const inst of Object.values(project.instances)) {
      const fp = instanceFootprint(project, inst);
      if (fp) pts.push(...instanceCorners(inst, fp));
    }
    if (!pts.length) return useUiStore.getState().showToast('Nothing to export yet', 'error');
    useUiStore.getState().select(null);
    await nextFrame();
    const pad = 60 / vp.s;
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
        <div className="label-anchor-bar" onMouseDown={(e) => e.preventDefault()}>
          {(
            [
              ['b', '←', 'Keep end fixed (move start)'],
              ['both', '↔', 'Resize symmetrically around center'],
              ['a', '→', 'Keep start fixed (move end)'],
            ] as const
          ).map(([val, sym, title]) => (
            <button
              key={val}
              type="button"
              className={labelAnchor === val ? 'on' : ''}
              title={title}
              onMouseDown={(e) => {
                e.preventDefault();
                setLabelAnchor(val);
              }}
            >
              {sym}
            </button>
          ))}
        </div>
        <LengthInput
          autoFocus
          value={len}
          min={10}
          onDone={() => setEditing(null)}
          onChange={(mm) =>
            projectStore.update((d) => setFaceLength(d.plan, editing.wallId, editing.side, mm, labelAnchor))
          }
        />
      </div>
    );
  })();

  const isEmpty =
    Object.keys(project.plan.walls).length === 0 &&
    !project.underlay &&
    toolId === 'select';

  const Overlay = tool.Overlay;
  return (
    <div className={`plan-view tool-${toolId}`} onDragOver={onDragOver} onDrop={onDrop}>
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
          <pattern id="floor-plank" width={600} height={150} patternUnits="userSpaceOnUse">
            <path
              d="M 0 0 H 600 M 0 75 H 600 M 0 0 V 75 M 300 75 V 150"
              stroke="rgba(110,82,52,0.08)"
              strokeWidth={Math.max(4, px)}
              fill="none"
            />
          </pattern>
          <pattern id="floor-tile" width={450} height={450} patternUnits="userSpaceOnUse">
            <path
              d="M 450 0 L 0 0 0 450"
              stroke="rgba(60,75,90,0.1)"
              strokeWidth={Math.max(4, px)}
              fill="none"
            />
          </pattern>
          <pattern id="grid-major" width={1000} height={1000} patternUnits="userSpaceOnUse">
            {minorVisible && <rect width={1000} height={1000} fill="url(#grid-minor)" />}
            <path d="M 1000 0 L 0 0 0 1000" className="grid-major" strokeWidth={px} />
          </pattern>
        </defs>
        <g transform={`scale(${vp.s}) translate(${-vp.ox} ${-vp.oy})`}>
          <rect data-export="skip" x={vp.ox} y={vp.oy} width={viewW} height={viewH} fill="url(#grid-major)" />
          <RoomsLayer plan={project.plan} geom={geom} selection={selection} />
          <UnderlayLayer
            underlay={project.underlay}
            interactive={toolId === 'select' && !project.underlay?.locked}
          />
          <WallsLayer project={project} geom={geom} selection={selection} px={px} />
          <InstancesLayer
            project={project}
            geom={geom}
            selection={selection}
            interactive={toolId === 'select'}
            px={px}
          />
          <ClearanceGuidesLayer project={project} geom={geom} selection={selection} px={px} />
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
      {isEmpty && (
        <div className="empty-plan-card">
          <h3>Start your floor plan</h3>
          <p className="muted small">
            Draw walls from scratch, pick a ready apartment layout, or import an architectural drawing to trace.
          </p>
          <div className="btn-row">
            <button className="btn small primary" onClick={() => setTool('room')}>
              <Icon name="room" size={15} /> Draw a room
            </button>
            <button className="btn small" onClick={() => set({ dialog: 'projects' })}>
              <Icon name="folder" size={15} /> Choose template
            </button>
            <button className="btn small" onClick={() => void chooseUnderlayImage()}>
              <Icon name="image" size={15} /> Trace floor plan…
            </button>
          </div>
        </div>
      )}
      <ContextBar />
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
