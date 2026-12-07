/** Door types (hinged, pocket, sliding, barn, opening) and the space each one needs. */
import type { Door, DoorOperation, Wall } from '../model/schema';
import { formatLength, type DisplayUnit } from '../units';

export const DOOR_OPERATIONS: { value: DoorOperation; label: string; hint: string }[] = [
  { value: 'hinged', label: 'Hinged', hint: 'Swings open; needs room for the leaf.' },
  { value: 'pocket', label: 'Pocket', hint: 'Slides into a cavity inside the wall.' },
  { value: 'sliding', label: 'Sliding', hint: 'Two panels on a track in the opening, e.g. a balcony door.' },
  { value: 'barn', label: 'Barn', hint: 'Slides along one face of the wall; keep that wall clear.' },
  { value: 'opening', label: 'Open archway', hint: 'Cased passage with no door leaf.' },
];

/** Depth of a barn door leaf plus its track, out from the wall face. */
export const BARN_GAP = 60;

export const doorOperation = (d: Door): DoorOperation => d.operation ?? 'hinged';
export const isHinged = (d: Door): boolean => doorOperation(d) === 'hinged';

/** Where an open pocket or barn door's leaf ends up, along the wall's centre line. */
export function parkedSpan(d: Door): [number, number] {
  return d.hinge === 'start' ? [d.offset - d.width, d.offset] : [d.offset + d.width, d.offset + 2 * d.width];
}

/**
 * Problems with where a pocket or barn door slides to: past the end of the wall or over another
 * opening in it. `wallLength` is the centre-line length.
 */
export function slidingDoorProblem(
  wall: Wall,
  wallLength: number,
  d: Door,
  unit: DisplayUnit = 'mm',
): string | null {
  const op = doorOperation(d);
  if (op !== 'pocket' && op !== 'barn') return null;
  const [a, b] = parkedSpan(d);
  const what = op === 'pocket' ? 'The pocket' : 'The open door';
  const room = d.hinge === 'start' ? d.offset : wallLength - d.offset - d.width;
  if (a < 0 || b > wallLength)
    return `${what} needs ${formatLength(d.width, unit)} of wall beside the opening; there is only ${formatLength(Math.max(0, room), unit)}. Slide it the other way or move the door.`;
  if (wall.features.some((f) => f.id !== d.id && f.offset < b && a < f.offset + f.width))
    return `${what} runs into another opening in this wall.`;
  return null;
}
