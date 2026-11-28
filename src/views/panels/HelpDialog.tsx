import { useUiStore } from '@/store/uiStore';
import { Dialog } from '@/ui/Dialog';

const SHORTCUTS: [string, string][] = [
  ['V', 'Select & move'],
  ['W', 'Draw walls (Shift = 90°, Alt = no snap)'],
  ['R', 'Rectangle room'],
  ['N', 'Niche (alcove)'],
  ['D / O / E', 'Door / window / recess'],
  ['C', 'Lowered ceiling area'],
  ['M', 'Measure'],
  ['Q / E', 'Rotate selected object (or the one being placed)'],
  ['Ctrl+D', 'Duplicate selected object'],
  ['Arrow keys', 'Nudge selection 10 mm (Shift = 100 mm)'],
  ['Delete', 'Delete selection'],
  ['Esc', 'Cancel / back to select'],
  ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'],
  ['Space + drag, middle drag', 'Pan the plan'],
  ['Mouse wheel', 'Zoom'],
  ['1 / 2 / 3 / 4', 'Plan / 3D / Split / Closet designer'],
];

export function HelpDialog() {
  return (
    <Dialog title="How to use" onClose={() => useUiStore.getState().set({ dialog: null })}>
      <ol className="help-steps">
        <li>
          <strong>Have a drawing?</strong> Use the image button in the plan toolbar to put it under the plan,
          then <em>Set scale</em> by dragging along a length you know and typing it. Trace the walls over it.
        </li>
        <li>
          <strong>Draw the room</strong> with the rectangle or wall tool. Click any length label to type an
          exact value (e.g. <code>3.4m</code>, <code>340cm</code>, <code>3000+400</code>).
        </li>
        <li>
          <strong>Shape it</strong>: drag walls and corners, add niches, doors (hinged, pocket, sliding or
          barn), windows and recesses. Set a room's ceiling height by clicking the room, and draw lowered
          ceilings (bulkheads) with the ceiling tool.
        </li>
        <li>
          <strong>Design closets</strong> in the Closet designer: split sections into columns and rows, add
          shelves, rails and drawers, choose doors.
        </li>
        <li>
          <strong>Place them</strong>: they snap to walls and show red when they don't fit. “Fit to gap”
          resizes a closet to fill a niche.
        </li>
        <li>
          <strong>Check it in 3D</strong> — orbit, top view or walk through.
        </li>
      </ol>
      <h4>Shortcuts</h4>
      <table className="table">
        <tbody>
          {SHORTCUTS.map(([k, v]) => (
            <tr key={k}>
              <td>
                <kbd>{k}</kbd>
              </td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
