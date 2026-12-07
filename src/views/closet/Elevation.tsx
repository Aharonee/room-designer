/** Front-view editor for a closet: click sections to select, drag dividers to resize. */
import { useEffect, useRef, useState } from 'react';
import { exportSvgElement, nextFrame, type ImageFormat } from '@/ui/exportImage';
import type { ClosetBuild } from '@/core/closet/generate';
import { moveDivider } from '@/core/closet/ops';
import type { ClosetDef, Material } from '@/core/model/schema';
import { formatLength } from '@/core/units';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';

/** Screen-pixel margin around the closet for dimension lines. */
const MARGIN_PX = { l: 80, r: 30, t: 30, b: 80 };

/** Set while an Elevation is mounted; used by the designer toolbar's export menu. */
export const elevationExport: { current: ((format: ImageFormat) => Promise<void>) | null } = {
  current: null,
};

export function Elevation({
  def,
  build,
  materials,
  unit,
}: {
  def: ClosetDef;
  build: ClosetBuild;
  materials: Record<string, Material>;
  unit: 'mm' | 'cm';
}) {
  const { closetSelection, showFronts, set } = useUiStore();
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 600, h: 600 });
  const [drag, setDrag] = useState<{ parentId: string; index: number; axis: 'x' | 'y' } | null>(null);
  const W = def.width;
  const H = def.height;
  // Fit the closet into the view with fixed pixel margins; 1 viewBox unit = 1 mm.
  const scale = Math.max(
    0.01,
    Math.min((size.w - MARGIN_PX.l - MARGIN_PX.r) / W, (size.h - MARGIN_PX.t - MARGIN_PX.b) / H),
  );
  const px = 1 / scale;
  const vbW = size.w * px;
  const vbH = size.h * px;
  const vbX = -MARGIN_PX.l * px - (vbW - (MARGIN_PX.l + MARGIN_PX.r) * px - W) / 2;
  const vbY = -MARGIN_PX.t * px - (vbH - (MARGIN_PX.t + MARGIN_PX.b) * px - H) / 2;
  const Y = (y: number) => H - y;

  useEffect(() => {
    const el = svgRef.current!;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    elevationExport.current = async (format) => {
      useUiStore.getState().set({ closetSelection: null });
      await nextFrame();
      await exportSvgElement(svgRef.current!, {
        name: `${def.name.replace(/\W+/g, '-').toLowerCase()}-front`,
        format,
        viewBox: [vbX, vbY, vbW, vbH],
        width: size.w,
        height: size.h,
      });
    };
    return () => {
      elevationExport.current = null;
    };
  });

  const toLocal = (e: React.PointerEvent) => {
    const pt = svgRef.current!.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svgRef.current!.getScreenCTM()!.inverse());
    return { x: p.x, y: H - p.y };
  };

  const color = (id: string) => materials[id]?.color ?? '#ddd';
  const carcass = build.panels.filter(
    (p) => !['door', 'drawer-front', 'drawer-body', 'back'].includes(p.role),
  );
  const back = build.panels.filter((p) => p.role === 'back');
  const fronts = build.panels.filter((p) => p.role === 'drawer-front');
  const doors = build.panels.filter((p) => p.role === 'door');
  const leaves = Object.values(build.sections).filter((s) => s.leaf);
  const selected = closetSelection ? build.sections[closetSelection] : undefined;
  const fs = 12 * px;
  const warned = new Set(build.issues.map((i) => i.sectionId).filter(Boolean));

  // Dimension chain along the bottom for root columns, along the left for root rows.
  const root = def.root;
  const chain = root.split === 'none' ? [] : root.children.map((c) => build.sections[c.section.id]!.box);

  return (
    <svg
      ref={svgRef}
      className="elevation"
      viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
      onPointerMove={(e) => {
        if (!drag) return;
        const p = toLocal(e);
        const d0 = projectStore.get().closets[def.id];
        if (!d0) return;
        projectStore.update((d) =>
          moveDivider(d.closets[def.id]!, build, drag.parentId, drag.index, drag.axis === 'x' ? p.x : p.y),
        );
      }}
      onPointerUp={() => {
        if (drag) projectStore.end();
        setDrag(null);
      }}
      onPointerCancel={() => {
        if (drag) projectStore.end();
        setDrag(null);
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) set({ closetSelection: null });
      }}
    >
      <line className="floor" x1={vbX} x2={vbX + vbW} y1={Y(0)} y2={Y(0)} strokeWidth={2 * px} />
      {back.map((p) => (
        <rect
          key={p.id}
          className="el-back"
          x={p.box.x}
          y={Y(p.box.y + p.box.h)}
          width={p.box.w}
          height={p.box.h}
          fill={color(p.material)}
        />
      ))}
      {leaves.map((s) => (
        <g key={s.id}>
          <rect
            className={`el-section ${closetSelection === s.id ? 'selected' : ''} ${warned.has(s.id) ? 'has-issue' : ''}`}
            x={s.box.x}
            y={Y(s.box.y + s.box.h)}
            width={s.box.w}
            height={s.box.h}
            onPointerDown={(e) => {
              e.stopPropagation();
              set({ closetSelection: s.id });
            }}
          />
          <text
            className="el-size"
            x={s.box.x + s.box.w / 2}
            y={Y(s.box.y + 12 * px) - 2 * px}
            fontSize={fs * 0.85}
            textAnchor="middle"
          >
            {formatLength(s.box.w, unit, false)} × {formatLength(s.box.h, unit, false)}
          </text>
        </g>
      ))}
      {carcass.map((p) => (
        <rect
          key={p.id}
          className="el-panel"
          x={p.box.x}
          y={Y(p.box.y + p.box.h)}
          width={p.box.w}
          height={p.box.h}
          fill={color(p.material)}
          strokeWidth={px}
        />
      ))}
      {build.solids
        .filter((s) => showFronts || s.tag !== 'door-handle')
        .map((s, i) =>
          s.shape === 'cylinder' && Math.abs(s.from[0] - s.to[0]) < 1 && Math.abs(s.from[1] - s.to[1]) < 1 ? (
            // A bar running front-to-back projects to a dot.
            <circle
              key={i}
              className="el-solid-dot"
              cx={s.from[0]}
              cy={Y(s.from[1])}
              r={Math.max(s.radius, 2 * px)}
            />
          ) : s.shape === 'cylinder' ? (
            <line
              key={i}
              className={`el-solid ${s.tag ?? ''}`}
              x1={s.from[0]}
              y1={Y(s.from[1])}
              x2={s.to[0]}
              y2={Y(s.to[1])}
              strokeWidth={Math.max(2 * s.radius, 3 * px)}
            />
          ) : (
            <rect
              key={i}
              className={`el-solid-box ${s.tag ?? ''}`}
              x={s.min[0]}
              y={Y(s.min[1] + s.size[1])}
              width={s.size[0]}
              height={s.size[1]}
              strokeWidth={px}
            />
          ),
        )}
      {fronts.map((p) => (
        <rect
          key={p.id}
          className="el-front"
          x={p.box.x}
          y={Y(p.box.y + p.box.h)}
          width={p.box.w}
          height={p.box.h}
          fill={color(p.material)}
          strokeWidth={px}
        />
      ))}
      {showFronts &&
        doors.map((p) => {
          const x0 = p.box.x;
          const x1 = p.box.x + p.box.w;
          const y0 = Y(p.box.y);
          const y1 = Y(p.box.y + p.box.h);
          const hingeX = p.hinge === 'right' ? x1 : x0;
          const freeX = p.hinge === 'right' ? x0 : x1;
          return (
            <g key={p.id} className="el-door">
              <rect
                x={x0}
                y={y1}
                width={p.box.w}
                height={p.box.h}
                fill={color(p.material)}
                strokeWidth={px}
              />
              {p.hinge && (
                <polyline
                  points={`${freeX},${y1} ${hingeX},${(y0 + y1) / 2} ${freeX},${y0}`}
                  fill="none"
                  strokeWidth={px}
                  strokeDasharray={`${6 * px} ${4 * px}`}
                />
              )}
            </g>
          );
        })}
      {build.dividers.map((d) => {
        const hitW = Math.max(build.boardThickness, 14 * px);
        const isX = d.axis === 'x';
        return (
          <rect
            key={`${d.parentId}-${d.index}`}
            className={`el-divider-handle ${isX ? 'x' : 'y'}`}
            x={isX ? d.pos - hitW / 2 : d.span[0]}
            y={isX ? Y(d.span[1]) : Y(d.pos + hitW / 2)}
            width={isX ? hitW : d.span[1] - d.span[0]}
            height={isX ? d.span[1] - d.span[0] : hitW}
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
              projectStore.begin();
              setDrag({ parentId: d.parentId, index: d.index, axis: d.axis });
            }}
          />
        );
      })}
      {selected && !selected.leaf && (
        <rect
          className="el-selected-group"
          x={selected.box.x}
          y={Y(selected.box.y + selected.box.h)}
          width={selected.box.w}
          height={selected.box.h}
          strokeWidth={3 * px}
        />
      )}
      {/* Overall dimensions */}
      <DimLine x1={0} x2={W} y={Y(0) + 60 * px} label={formatLength(W, unit)} px={px} />
      <DimLine vertical x1={Y(H)} x2={Y(0)} y={-58 * px} label={formatLength(H, unit)} px={px} />
      {root.split === 'columns' &&
        chain.map((b, i) => (
          <DimLine
            key={i}
            x1={b.x}
            x2={b.x + b.w}
            y={Y(0) + 28 * px}
            label={formatLength(b.w, unit, false)}
            px={px}
            small
          />
        ))}
      {root.split === 'rows' &&
        chain.map((b, i) => (
          <DimLine
            key={i}
            vertical
            x1={Y(b.y + b.h)}
            x2={Y(b.y)}
            y={-26 * px}
            label={formatLength(b.h, unit, false)}
            px={px}
            small
          />
        ))}
    </svg>
  );
}

function DimLine({
  x1,
  x2,
  y,
  label,
  px,
  vertical,
  small,
}: {
  x1: number;
  x2: number;
  y: number;
  label: string;
  px: number;
  vertical?: boolean;
  small?: boolean;
}) {
  const fs = (small ? 10 : 12) * px;
  const t = 5 * px;
  const m = (x1 + x2) / 2;
  if (vertical) {
    return (
      <g className="dim">
        <line x1={y} x2={y} y1={x1} y2={x2} strokeWidth={px} />
        <line x1={y - t} x2={y + t} y1={x1} y2={x1} strokeWidth={px} />
        <line x1={y - t} x2={y + t} y1={x2} y2={x2} strokeWidth={px} />
        <text
          x={y - 4 * px}
          y={m}
          fontSize={fs}
          textAnchor="middle"
          transform={`rotate(-90 ${y - 4 * px} ${m})`}
        >
          {label}
        </text>
      </g>
    );
  }
  return (
    <g className="dim">
      <line x1={x1} x2={x2} y1={y} y2={y} strokeWidth={px} />
      <line x1={x1} x2={x1} y1={y - t} y2={y + t} strokeWidth={px} />
      <line x1={x2} x2={x2} y1={y - t} y2={y + t} strokeWidth={px} />
      <text x={m} y={y - 4 * px} fontSize={fs} textAnchor="middle">
        {label}
      </text>
    </g>
  );
}
