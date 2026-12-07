import { useState } from 'react';
import { buildCloset } from '@/core/closet/generate';
import { FURNITURE_TYPES } from '@/core/furniture/catalog';
import { defaultParams } from '@/core/params';
import { formatLength } from '@/core/units';
import { useProject } from '@/store/hooks';
import { useUiStore, type Placing } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';

export function Library() {
  const project = useProject();
  const { placing, view, set } = useUiStore();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const unit = project.settings.unit;
  const start = (p: Placing) =>
    set({ tool: 'place', placing: p, selection: null, view: view === '3d' ? 'split' : view });
  const isPlacing = (p: Placing) => JSON.stringify(placing) === JSON.stringify(p);
  const closets = Object.values(project.closets);

  const q = query.trim().toLowerCase();
  const matching = q
    ? FURNITURE_TYPES.filter(
        (t) => t.label.toLowerCase().includes(q) || t.category.toLowerCase().includes(q),
      )
    : FURNITURE_TYPES;
  const categories = [...new Set(matching.map((t) => t.category))];

  const onDragStart = (e: React.DragEvent, p: Placing) => {
    e.dataTransfer.setData('application/x-room-designer-placing', JSON.stringify(p));
    e.dataTransfer.effectAllowed = 'copy';
  };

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
                draggable
                onDragStart={(e) => onDragStart(e, p)}
                onClick={() => start(p)}
                title="Click or drag onto the plan to place"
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
        <h3>Furniture & Fixtures</h3>
        <div className="lib-search">
          <input
            type="search"
            value={query}
            placeholder="Search items…"
            aria-label="Search furniture"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </div>
        {categories.length === 0 && <p className="muted small">No matching items.</p>}
        {categories.map((cat) => {
          const items = matching.filter((t) => t.category === cat);
          const isOpen = q.length > 0 || !collapsed[cat];
          return (
            <div key={cat} className="lib-cat">
              <button
                type="button"
                className="lib-cat-head"
                aria-expanded={isOpen}
                onClick={() => setCollapsed((s) => ({ ...s, [cat]: !s[cat] }))}
              >
                <h4>{cat}</h4>
                <span className="muted small">
                  {items.length} {isOpen ? '▾' : '▸'}
                </span>
              </button>
              {isOpen && (
                <div className="lib-grid">
                  {items.map((t) => {
                    const p: Placing = { kind: 'furniture', type: t.id };
                    const dp = defaultParams(t.params);
                    const dimsTip = `${formatLength(dp.width as number, unit, false)} × ${formatLength(dp.depth as number, unit, false)} × ${formatLength(dp.height as number, unit)} — click or drag to place`;
                    return (
                      <button
                        key={t.id}
                        className={`lib-chip ${isPlacing(p) ? 'on' : ''}`}
                        draggable
                        onDragStart={(e) => onDragStart(e, p)}
                        onClick={() => start(p)}
                        title={dimsTip}
                      >
                        <span className="swatch" style={{ background: t.color }} />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </aside>
  );
}
