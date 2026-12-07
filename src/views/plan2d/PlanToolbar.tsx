import { useState } from 'react';
import { useProject } from '@/store/hooks';
import { useUiStore } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';
import { TOOLBAR, TOOLS } from './tools';
import { UnderlayPanel } from './UnderlayPanel';

export function PlanToolbar() {
  const { tool, setTool, showDims, snapEnabled, set } = useUiStore();
  const hasUnderlay = !!useProject().underlay;
  const [imagePanel, setImagePanel] = useState(false);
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
          className={`tool-btn ${snapEnabled ? 'on' : ''}`}
          title="Snap to grid, corners & walls (hold Alt to invert)"
          aria-pressed={snapEnabled}
          onClick={() => set({ snapEnabled: !snapEnabled })}
        >
          <Icon name="magnet" />
        </button>
        <button
          className={`tool-btn ${showDims ? 'on' : ''}`}
          title="Show lengths"
          aria-pressed={showDims}
          onClick={() => set({ showDims: !showDims })}
        >
          <Icon name="tag" />
        </button>
        <button
          className={`tool-btn ${imagePanel ? 'on' : ''} ${hasUnderlay ? 'has-dot' : ''}`}
          title="Trace image: put a floor plan drawing under the plan"
          aria-pressed={imagePanel}
          onClick={() => setImagePanel(!imagePanel)}
        >
          <Icon name="image" />
        </button>
      </div>
      {imagePanel && <UnderlayPanel />}
      {Options && (
        <div className="tool-options">
          <Options />
        </div>
      )}
    </div>
  );
}
