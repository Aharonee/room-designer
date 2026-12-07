import type { FC } from 'react';
import type { Vec2 } from '@/core/math/vec';
import type { PlanToolId } from '@/store/uiStore';

/** What was under the pointer on pointer-down (read from `data-hit` attributes in the SVG). */
export interface Hit {
  kind:
    | 'node'
    | 'wall'
    | 'feature'
    | 'instance'
    | 'rotate-handle'
    | 'label'
    | 'room'
    | 'underlay'
    | 'ceiling'
    | 'ceiling-corner'
    | 'none';
  id?: string;
  wallId?: string;
  side?: 'left' | 'right';
  /** Corner index (ceiling-corner hits). */
  index?: number;
}

export interface ToolContext {
  /** Pointer position in plan millimetres. */
  point: Vec2;
  /** Millimetres per screen pixel at the current zoom (use for pixel-based tolerances). */
  mmPerPx: number;
  shift: boolean;
  alt: boolean;
  hit: Hit;
  /** Hand the rest of this drag to viewport panning. */
  startPan: () => void;
  /** Open the inline length editor for a wall face label. */
  editLabel: (wallId: string, side: 'left' | 'right' | 'center') => void;
}

/**
 * A plan editor tool. Each tool lives in its own file, keeps its transient state in its own
 * small store, and renders previews via `Overlay` (in plan mm coordinates).
 */
export interface PlanTool {
  id: PlanToolId;
  label: string;
  icon: string;
  shortcut?: string;
  hint: string;
  onDown?: (ctx: ToolContext, e: PointerEvent) => void;
  onMove?: (ctx: ToolContext, e: PointerEvent) => void;
  onUp?: (ctx: ToolContext, e: PointerEvent) => void;
  onDoubleClick?: (ctx: ToolContext) => void;
  /** Return true when the key was handled. */
  onKey?: (e: KeyboardEvent) => boolean;
  /** Called when the tool is deactivated or Escape is pressed. */
  reset?: () => void;
  Overlay?: FC<{ mmPerPx: number }>;
  Options?: FC;
}

export const SNAP_PX = 12;
