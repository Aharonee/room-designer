import { buildCloset } from '@/core/closet/generate';
import { FURNITURE_TYPES } from '@/core/furniture/catalog';
import { formatLength } from '@/core/units';
import { useProject } from '@/store/hooks';
import { useUiStore, type Placing } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';

export function Library() {
  const project = useProject();
  const { placing, view, set } = useUiStore();
  const unit = project.settings.unit;
  const start = (p: Placing) =>
    set({ tool: 'place', placing: p, selection: null, view: view === '3d' ? 'split' : view });
  const isPlacing = (p: Placing) => JSON.stringify(placing) === JSON.stringify(p);
  const closets = Object.values(project.closets);
  const categories = [...new Set(FURNITURE_TYPES.map((t) => t.category))];
  return (
    <aside className="sidebar library">
      <section>
        <h3>Closet designs</h3>
        {closets.length === 0 && <p className="muted small">No designs yet.</p>}
        {closets.map((c) => {
          const b = buildCloset(c, project.materials);
          const p: Placing = { kind: 'closet', defId: c.id };
          return (
            <div key={c.id} className={`lib-item ${isPlacing(p) ? 'on' : ''}`}>
              <button
                className="lib-main"
                onClick={() => start(p)}
                title="Click, then click in the plan to place"
              >
                <Icon name="closet" />
                <span>
                  <strong>{c.name}</strong>
                  <small>
                    {formatLength(c.width, unit, false)} × {formatLength(b.totalDepth, unit, false)} ×{' '}
                    {formatLength(c.height, unit)}
                  </small>
                </span>
              </button>
              <button
                className="icon-btn"
                title="Edit design"
                onClick={() => set({ view: 'closet', editingClosetId: c.id, closetSelection: null })}
              >
                <Icon name="edit" size={16} />
              </button>
            </div>
          );
        })}
        <button className="btn small block" onClick={() => set({ view: 'closet', editingClosetId: 'new' })}>
          <Icon name="plus" size={16} /> New closet design
        </button>
      </section>
      <section>
        <h3>Furniture</h3>
        {categories.map((cat) => (
          <div key={cat} className="lib-cat">
            <h4>{cat}</h4>
            <div className="lib-grid">
              {FURNITURE_TYPES.filter((t) => t.category === cat).map((t) => {
                const p: Placing = { kind: 'furniture', type: t.id };
                return (
                  <button
                    key={t.id}
                    className={`lib-chip ${isPlacing(p) ? 'on' : ''}`}
                    onClick={() => start(p)}
                  >
                    <span className="swatch" style={{ background: t.color }} />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </aside>
  );
}
