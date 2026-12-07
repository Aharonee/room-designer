/**
 * The project data model. Zod schemas are the single source of truth: TypeScript types are
 * inferred from them, and the same schemas validate imported files.
 * All lengths are integer-ish millimetres. Angles are radians.
 */
import { z } from 'zod';

export const SCHEMA_VERSION = 1;

const id = z.string().min(1);
const num = z.number().finite();

// ---------- Floor plan ----------

export const PlanNodeSchema = z.object({ x: num, y: num });

export const DoorSchema = z.object({
  id,
  type: z.literal('door'),
  /** Distance from the wall's start node to the opening's start, along the centre line. */
  offset: num,
  width: num,
  height: num,
  /** Which end of the opening the hinge is on. */
  hinge: z.enum(['start', 'end']),
  /** Which side of the wall the door swings into (relative to the wall's a→b direction). */
  swing: z.enum(['left', 'right']),
  /**
   * How the door opens (missing = hinged). `pocket` slides into the wall, `sliding` is a
   * two-panel slider in the wall's track (e.g. a balcony door), `barn` slides along one face.
   * For pocket and barn doors `hinge` is the end the leaf slides toward and, for barn doors,
   * `swing` is the face it hangs on.
   */
  operation: z.enum(['hinged', 'pocket', 'sliding', 'barn', 'opening']).optional(),
});
export const WindowSchema = z.object({
  id,
  type: z.literal('window'),
  offset: num,
  width: num,
  height: num,
  sill: num,
});
/** A partial-height niche cut into one face of the wall. */
export const RecessSchema = z.object({
  id,
  type: z.literal('recess'),
  offset: num,
  width: num,
  height: num,
  sill: num,
  depth: num,
  side: z.enum(['left', 'right']),
});
export const WallFeatureSchema = z.discriminatedUnion('type', [DoorSchema, WindowSchema, RecessSchema]);

export const WallSchema = z.object({
  a: id,
  b: id,
  thickness: num,
  height: num,
  color: z.string().optional(),
  features: z.array(WallFeatureSchema),
});

/** An area with a lower ceiling than its room, e.g. a bulkhead over a corridor. */
export const CeilingZoneSchema = z.object({
  name: z.string(),
  /** Outline in plan mm, in order. */
  points: z.array(PlanNodeSchema).min(3),
  height: num.positive(),
});

export const PlanSchema = z.object({
  nodes: z.record(id, PlanNodeSchema),
  walls: z.record(id, WallSchema),
  /** Room settings keyed by the room's derived key (sorted wall ids). */
  roomMeta: z.record(
    z.string(),
    z.object({
      name: z.string(),
      /** Ceiling height; missing = the room's lowest wall. */
      ceiling: num.positive().optional(),
      floor: z.string().optional(),
      wallColor: z.string().optional(),
    }),
  ),
  /** Lowered-ceiling areas (optional, so older files still import). */
  ceilings: z.record(id, CeilingZoneSchema).optional(),
});

// ---------- Materials ----------

export const MaterialSchema = z.object({
  id,
  name: z.string(),
  kind: z.enum(['board', 'thin']),
  thickness: num,
  color: z.string(),
  pricePerM2: num.optional(),
});

// ---------- Closets ----------

export type SectionSize = { mode: 'flex'; value: number } | { mode: 'fixed'; value: number };
export type DoorKind = 'none' | 'left' | 'right' | 'pair';
export interface InsertRef {
  type: string;
  params: Record<string, number | boolean | string>;
}
export interface Section {
  id: string;
  split: 'none' | 'columns' | 'rows';
  children: { size: SectionSize; section: Section }[];
  insert: InsertRef;
  /** Hinged door covering this section (only used when the closet's front style is `hinged`). */
  door: DoorKind;
}

export const SectionSizeSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('flex'), value: num }),
  z.object({ mode: z.literal('fixed'), value: num }),
]);
export const InsertRefSchema = z.object({
  type: z.string(),
  params: z.record(z.string(), z.union([num, z.boolean(), z.string()])),
});
export const SectionSchema: z.ZodType<Section> = z.lazy(() =>
  z.object({
    id,
    split: z.enum(['none', 'columns', 'rows']),
    children: z.array(z.object({ size: SectionSizeSchema, section: SectionSchema })),
    insert: InsertRefSchema,
    door: z.enum(['none', 'left', 'right', 'pair']),
  }),
);

export const ClosetDefSchema = z.object({
  id,
  name: z.string(),
  width: num,
  height: num,
  /** Carcass depth (without doors). */
  depth: num,
  plinth: num,
  boardMaterial: id,
  frontMaterial: id,
  backMaterial: id,
  frontStyle: z.enum(['none', 'hinged', 'sliding']),
  slidingDoors: z.number().int().min(2).max(6),
  root: SectionSchema,
});

// ---------- Placed objects ----------

const placement = { id, x: num, y: num, rotation: num };
export const ClosetInstanceSchema = z.object({ ...placement, kind: z.literal('closet'), defId: id });
export const FurnitureInstanceSchema = z.object({
  ...placement,
  kind: z.literal('furniture'),
  type: z.string(),
  params: z.record(z.string(), num),
  color: z.string(),
});
export const InstanceSchema = z.discriminatedUnion('kind', [ClosetInstanceSchema, FurnitureInstanceSchema]);

// ---------- Pricing (optional) ----------

export const PricingSchema = z.object({
  currency: z.string(),
  wastePercent: num,
  edgeBandingPerM: num.optional(),
  hardware: z.record(z.string(), num),
  extras: z.array(z.object({ id, label: z.string(), amount: num })),
});

// ---------- Trace image ----------

/**
 * A scanned or photographed floor plan drawn under the 2D plan for tracing walls over it.
 * Optional, and never part of the 3D scene, exports or share links.
 */
export const UnderlaySchema = z.object({
  /** The image as a data URL (kept in the project so it travels with exported files). */
  src: z.string().min(1),
  name: z.string(),
  /** Image size in pixels. */
  width: num.positive(),
  height: num.positive(),
  /** Plan position (mm) of the image's top-left corner. */
  x: num,
  y: num,
  /** Plan millimetres per image pixel. */
  mmPerPx: num.positive(),
  opacity: num.min(0).max(1),
  visible: z.boolean(),
  /** When unlocked, the select tool drags the image. */
  locked: z.boolean(),
});

// ---------- Project ----------

export const SettingsSchema = z.object({
  unit: z.enum(['mm', 'cm']),
  grid: num,
  wallThickness: num,
  wallHeight: num,
});

export const ProjectSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id,
  name: z.string(),
  created: num,
  modified: num,
  lastExported: num.optional(),
  settings: SettingsSchema,
  plan: PlanSchema,
  materials: z.record(id, MaterialSchema),
  closets: z.record(id, ClosetDefSchema),
  instances: z.record(id, InstanceSchema),
  pricing: PricingSchema.optional(),
  underlay: UnderlaySchema.optional(),
});

export type PlanNode = z.infer<typeof PlanNodeSchema>;
export type Door = z.infer<typeof DoorSchema>;
export type Window = z.infer<typeof WindowSchema>;
export type Recess = z.infer<typeof RecessSchema>;
export type WallFeature = z.infer<typeof WallFeatureSchema>;
export type Wall = z.infer<typeof WallSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type CeilingZone = z.infer<typeof CeilingZoneSchema>;
export type DoorOperation = NonNullable<Door['operation']>;
export type Material = z.infer<typeof MaterialSchema>;
export type ClosetDef = z.infer<typeof ClosetDefSchema>;
export type ClosetInstance = z.infer<typeof ClosetInstanceSchema>;
export type FurnitureInstance = z.infer<typeof FurnitureInstanceSchema>;
export type Instance = z.infer<typeof InstanceSchema>;
export type Pricing = z.infer<typeof PricingSchema>;
export type Underlay = z.infer<typeof UnderlaySchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type Project = z.infer<typeof ProjectSchema>;
