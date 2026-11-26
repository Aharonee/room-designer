import type { ParamDef, ParamValues } from '../params';
import type { Solid } from '../solids';

/** Axis-aligned box in closet-local coordinates: x left→right, y floor→up, z back→front. */
export interface Box3 {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

export type PanelRole =
  | 'side'
  | 'top'
  | 'bottom'
  | 'plinth'
  | 'back'
  | 'divider'
  | 'shelf'
  | 'door'
  | 'drawer-front'
  | 'drawer-body';

export interface Panel {
  id: string;
  name: string;
  role: PanelRole;
  material: string;
  box: Box3;
  /** For doors: which vertical edge the hinges are on (for the 3D "open" animation). */
  hinge?: 'left' | 'right';
  sectionId?: string;
}

export type HardwareId =
  | 'hinge'
  | 'handle'
  | 'drawer-runner'
  | 'rod'
  | 'rod-support'
  | 'shelf-pin'
  | 'sliding-track'
  | 'sliding-kit'
  | 'pull-out-basket'
  | 'trouser-rack';

export interface HardwareLine {
  id: HardwareId;
  qty: number;
}

export interface Issue {
  level: 'error' | 'warning';
  message: string;
  sectionId?: string;
}

export interface InsertContext {
  box: Box3;
  params: ParamValues;
  /** Board thickness of the carcass material. */
  t: number;
  boardMaterial: string;
  frontMaterial: string;
  backMaterial: string;
  /** z of the closet's front plane (carcass depth). */
  frontZ: number;
  /** Interior bounds of the whole carcass, for full-overlay fronts. */
  carcass: Box3;
  /** True when a hinged/sliding door covers this insert (drawer fronts are then set inside). */
  behindDoor: boolean;
  sectionId: string;
}

export interface InsertOutput {
  panels?: Omit<Panel, 'id'>[];
  solids?: Solid[];
  hardware?: HardwareLine[];
  issues?: Omit<Issue, 'sectionId'>[];
  /** How far the insert needs to pull out in front of the closet (drawers). */
  pullOut?: number;
}

/** A closet insert type. One file per type in ./inserts, registered in ./inserts/index.ts. */
export interface InsertType {
  id: string;
  label: string;
  description: string;
  params: ParamDef[];
  build(ctx: InsertContext): InsertOutput;
}
