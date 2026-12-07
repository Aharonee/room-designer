import { useUiStore } from '@/store/uiStore';
import { Dialog } from '@/ui/Dialog';

const SHORTCUTS: [string, string][] = [
  ['V', 'Select & move'],
  ['W', 'Draw walls (type length + Enter, Shift = 90°, Alt = toggle snap)'],
  ['R', 'Rectangle room (or enter exact inside dimensions)'],
  ['N', 'Niche (alcove)'],
  ['D / O / E', 'Door / window / recess'],
  ['C', 'Lowered ceiling area'],
  ['M', 'Measure'],
  ['Q / E', 'Rotate selected object (or drag the handle in front)'],
  ['Shift+Click', 'Place multiple copies when placing an item'],
  ['Ctrl+D', 'Duplicate selected object'],
  ['Arrow keys', 'Nudge selection 10 mm (Shift = 100 mm)'],
  ['Delete', 'Delete selection'],
  ['Esc', 'Cancel / back to select'],
  ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'],
  ['Space + drag, middle drag', 'Pan the plan'],
  ['Mouse wheel / pinch', 'Zoom'],
  ['1 / 2 / 3 / 4', 'Plan / 3D / Split / Closet designer'],
];

export function HelpDialog() {
  return (
    <Dialog title="How to use" onClose={() => useUiStore.getState().set({ dialog: null })}>
      <ol className="help-steps">
        <li>
          <strong>Start fast or trace a drawing:</strong> Pick an apartment or room template in{' '}
          <em>Projects</em>, or import a floor plan image and <em>Set scale</em> along a known length.
        </li>
        <li>
          <strong>Draw walls & rooms:</strong> Use the rectangle or wall tool — while drawing walls, type an
          exact length (<code>3.4m</code>, <code>340cm</code>, <code>300+40</code>) and press{' '}
          <kbd>Enter</kbd>. Click any length label to resize from Start, Center, or End.
        </li>
        <li>
          <strong>Shape & finish:</strong> Add niches, doors (hinged, pocket, sliding, barn or open archway),
          windows and recesses. Click a room to pick floor finishes, wall colours and ceiling heights.
        </li>
        <li>
          <strong>Design closets & furnish:</strong> Build custom closets in the Closet designer, drag or
          click furniture, kitchen cabinets, bathroom fixtures and appliances onto the plan.
        </li>
        <li>
          <strong>Verify & inspect in 3D:</strong> Live wall distances and fit checks highlight overlaps or
          low bulkheads. Switch to 3D with Smart cutaway, Orbit, Top or Walk mode.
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
