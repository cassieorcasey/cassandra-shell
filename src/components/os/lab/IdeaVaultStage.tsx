import { useState, type FormEvent } from 'react';
import { getHomeCopy, type HomeLang } from '../../../lib/homeCopy';

export function IdeaVaultStage({ presetId, lang = 'en' }: { presetId?: string; lang?: HomeLang }) {
  const iv = getHomeCopy(lang).ideavault;
  const presetIdx = Math.max(
    0,
    iv.presets.findIndex((p) => p.id === presetId),
  );
  const [customNodesByPreset, setCustomNodesByPreset] = useState<Record<string, string[]>>({});
  const [draft, setDraft] = useState<string>('');

  const preset = iv.presets[presetIdx] ?? iv.presets[0];
  const nodes = customNodesByPreset[preset.id] ?? [...preset.nodes];

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    setCustomNodesByPreset((prev) => {
      const current = prev[preset.id] ?? [...preset.nodes];
      return { ...prev, [preset.id]: [...current.slice(-3), cleaned] };
    });
    setDraft('');
  };

  const removeNode = (idx: number) => {
    setCustomNodesByPreset((prev) => {
      const current = prev[preset.id] ?? [...preset.nodes];
      if (current.length <= 1) return prev;
      return { ...prev, [preset.id]: current.filter((_, i) => i !== idx) };
    });
  };

  return (
    <div className="stage-split">
      <div className="stage-panel-controls" aria-label="IdeaVault note editor">
        <div className="stage-panel-head">
          <span className="stage-panel-label">{iv.quickCapture}</span>
          <span className="stage-panel-hint">{iv.pickHint}</span>
        </div>

        <form className="stage-iv-form" onSubmit={handleAdd}>
          <label htmlFor="stage-iv-input" className="sr-only">
            {iv.quickCapture}
          </label>
          <input
            id="stage-iv-input"
            type="text"
            className="stage-iv-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={iv.placeholder}
            maxLength={44}
          />
          <button type="submit" className="stage-mini-btn stage-mini-btn--solid">
            {iv.add}
          </button>
        </form>

        <ul className="stage-iv-drafts" aria-label="Captured thoughts">
          {nodes.map((text, idx) => (
            <li key={`${preset.id}-${idx}-${text}`} className="stage-iv-draft-row">
              <span className="stage-iv-draft-text">{text}</span>
              <button
                type="button"
                className="stage-iv-remove"
                onClick={() => removeNode(idx)}
                disabled={nodes.length <= 1}
                aria-label={`Remove ${text}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="stage-panel-proof" aria-label="Connected idea nodes">
        <div className="proof-surface">
          <div className="proof-head">
            <span className="proof-title">{iv.connectedNotes}</span>
            <span className="proof-meta">
              {nodes.length} {iv.linkedSuffix}
            </span>
          </div>

          <div className="iv-graph">
            <div className="iv-graph-root">
              <span className="iv-root-dot" aria-hidden />
              <span>{preset.root}</span>
            </div>

            <ul className="iv-node-list">
              {nodes.map((node, idx) => (
                <li key={`${preset.id}-node-${idx}-${node}`} className="iv-node-card">
                  <span className="iv-node-index">0{idx + 1}</span>
                  <span className="iv-node-label">{node}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
