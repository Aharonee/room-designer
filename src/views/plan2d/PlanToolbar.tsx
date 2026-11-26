import { useUiStore } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';
import { TOOLBAR, TOOLS } from './tools';

export function PlanToolbar() {
  const { tool, setTool, showDims, set } = useUiStore();
  const Options = TOOLS[tool].Options;
  return (
    <div className="plan-toolbar">
      <div className="tool-group">
        {TOOLBAR.map((t) => (
          <button
            key={t.id}
            className={`tool-btn ${tool === t.id ? 'on' : ''}`}
            title={`${t.label}${t.shortcut ? ` (${t.shortcut})` : ''}`}
            onClick={() => setTool(t.id)}
            aria-pressed={tool === t.id}
          >
            <Icon name={t.icon} />
          </button>
        ))}
        <span className="sep" />
        <button
          className={`tool-btn ${showDims ? 'on' : ''}`}
          title="Show lengths"
          onClick={() => set({ showDims: !showDims })}
        >
          <Icon name="tag" />
        </button>
      </div>
      {Options && (
        <div className="tool-options">
          <Options />
        </div>
      )}
    </div>
  );
}
