/** Plan tool registry. Add a tool by creating a file in this folder and listing it here. */
import type { PlanToolId } from '@/store/uiStore';
import { doorTool, nicheTool, recessTool, windowTool } from './featureTools';
import { placeTool } from './placeTool';
import { roomTool } from './roomTool';
import { selectTool } from './selectTool';
import type { PlanTool } from './types';
import { wallTool } from './wallTool';

/** Tools shown in the toolbar, in order. */
export const TOOLBAR: PlanTool[] = [
  selectTool,
  wallTool,
  roomTool,
  nicheTool,
  doorTool,
  windowTool,
  recessTool,
];

export const TOOLS: Record<PlanToolId, PlanTool> = Object.fromEntries(
  [...TOOLBAR, placeTool].map((t) => [t.id, t]),
) as Record<PlanToolId, PlanTool>;
