import { newId } from '@/core/id';
import { useProject } from '@/store/hooks';
import { projectStore } from '@/store/projectStore';
import { useUiStore } from '@/store/uiStore';
import { Dialog } from '@/ui/Dialog';
import { LengthInput } from '@/ui/fields';
import { Icon } from '@/ui/Icon';

export function MaterialsDialog() {
  const project = useProject();
  const close = () => useUiStore.getState().set({ dialog: null });
  const usage = new Map<string, number>();
  for (const c of Object.values(project.closets))
    for (const id of new Set([c.boardMaterial, c.frontMaterial, c.backMaterial]))
      usage.set(id, (usage.get(id) ?? 0) + 1);
  const upd = (id: string, patch: Record<string, unknown>) =>
    projectStore.update((d) => void Object.assign(d.materials[id]!, patch));
  return (
    <Dialog title="Materials" onClose={close} wide>
      <p className="muted small">
        Boards are used for carcasses and fronts; thin sheets for backs and drawer bottoms. Thickness changes
        the closet geometry and cut list. Set prices in the Prices dialog.
      </p>
      <table className="table materials">
        <thead>
          <tr>
            <th>Colour</th>
            <th>Name</th>
            <th>Type</th>
            <th>Thickness</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {Object.values(project.materials).map((m) => {
            const used = usage.get(m.id) ?? 0;
            return (
              <tr key={m.id}>
                <td>
                  <input
                    type="color"
                    value={m.color}
                    onChange={(e) => upd(m.id, { color: e.target.value })}
                    aria-label={`${m.name} colour`}
                  />
                </td>
                <td>
                  <input
                    className="text-input"
                    value={m.name}
                    onChange={(e) => upd(m.id, { name: e.target.value })}
                    onKeyDown={(e) => e.stopPropagation()}
                    aria-label="Name"
                  />
                </td>
                <td>
                  <select
                    value={m.kind}
                    onChange={(e) => upd(m.id, { kind: e.target.value })}
                    aria-label="Type"
                  >
                    <option value="board">Board</option>
                    <option value="thin">Thin sheet</option>
                  </select>
                </td>
                <td>
                  <LengthInput
                    value={m.thickness}
                    min={1}
                    max={60}
                    unit="mm"
                    onChange={(v) => upd(m.id, { thickness: v })}
                  />
                </td>
                <td className="num">
                  <button
                    className="icon-btn"
                    disabled={used > 0}
                    title={used ? `Used by ${used} design(s)` : 'Delete material'}
                    aria-label="Delete material"
                    onClick={() => projectStore.update((d) => void delete d.materials[m.id])}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="btn-row">
        <button
          className="btn small"
          onClick={() =>
            projectStore.update((d) => {
              const id = newId('m');
              d.materials[id] = {
                id,
                name: 'New board 18 mm',
                kind: 'board',
                thickness: 18,
                color: '#d9cbb5',
              };
            })
          }
        >
          <Icon name="plus" size={14} /> Add material
        </button>
      </div>
    </Dialog>
  );
}
