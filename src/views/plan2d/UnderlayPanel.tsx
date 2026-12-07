/** Toolbar panel for the trace image: import, scale, move/lock, opacity, show/hide, remove. */
import { pickFile } from '@/store/io';
import { useProject } from '@/store/hooks';
import { projectStore } from '@/store/projectStore';
import { importUnderlay, removeUnderlay, updateUnderlay } from '@/store/underlay';
import { useUiStore } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';

export async function chooseUnderlayImage() {
  const file = await pickFile('image/*');
  if (!file) return;
  const ui = useUiStore.getState();
  try {
    await importUnderlay(file);
    ui.setTool('calibrate');
    ui.showToast('Image added. Now drag along a length you know on it to set the scale.');
  } catch (e) {
    ui.showToast((e as Error).message, 'error');
  }
}

export function UnderlayPanel() {
  const u = useProject().underlay;
  const { tool, setTool } = useUiStore();
  if (!u)
    return (
      <div className="tool-options underlay-panel">
        <span className="muted">Trace over a floor plan drawing (PNG or JPG).</span>
        <button className="btn small primary" onClick={() => void chooseUnderlayImage()}>
          <Icon name="upload" size={16} /> Import image…
        </button>
      </div>
    );
  return (
    <div className="tool-options underlay-panel">
      <span className="underlay-name" title={u.name}>
        {u.name}
      </span>
      <button
        className={`btn small ${tool === 'calibrate' ? 'on' : ''}`}
        title="Drag along a known length on the image and type its real length"
        onClick={() => setTool(tool === 'calibrate' ? 'select' : 'calibrate')}
      >
        <Icon name="ruler" size={16} /> Set scale
      </button>
      <label className="check" title="When unlocked, drag the image with the select tool">
        <input
          type="checkbox"
          checked={u.locked}
          onChange={(e) => {
            updateUnderlay({ locked: e.target.checked });
            if (!e.target.checked) setTool('select');
          }}
        />
        Lock
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={u.visible}
          onChange={(e) => updateUnderlay({ visible: e.target.checked })}
        />
        Show
      </label>
      <label className="underlay-opacity" title="Opacity">
        <Icon name="eye" size={16} />
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={u.opacity}
          aria-label="Image opacity"
          // One undo step per slider drag.
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            projectStore.begin();
          }}
          onPointerUp={() => projectStore.end()}
          onPointerCancel={() => projectStore.end()}
          onChange={(e) => updateUnderlay({ opacity: Number(e.target.value) })}
        />
      </label>
      <button className="btn small" title="Replace the image" onClick={() => void chooseUnderlayImage()}>
        <Icon name="upload" size={16} />
      </button>
      <button
        className="btn small"
        title="Remove the image"
        onClick={() => {
          removeUnderlay();
          if (tool === 'calibrate') setTool('select');
        }}
      >
        <Icon name="trash" size={16} />
      </button>
    </div>
  );
}
