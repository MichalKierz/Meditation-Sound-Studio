import type { ReactNode } from "react";

interface LayerPanelProps {
  title: string;
  status: string;
  note?: string | null;
  enabled: boolean;
  canRemove: boolean;
  presetNameSuggestion?: string;
  onSavePreset?: (presetName: string) => void;
  onSetEnabled: (value: boolean) => void;
  onRemove: () => void;
  children: ReactNode;
}

export function LayerPanel({
  title,
  status,
  note = null,
  enabled,
  canRemove,
  presetNameSuggestion,
  onSavePreset,
  onSetEnabled,
  onRemove,
  children,
}: LayerPanelProps) {
  function handleSavePreset() {
    if (!onSavePreset) {
      return;
    }

    const enteredName = window.prompt(
      "Preset name",
      presetNameSuggestion?.trim() || title,
    );

    if (enteredName === null) {
      return;
    }

    const presetName = enteredName.trim();

    if (!presetName) {
      window.alert("Preset name cannot be empty.");
      return;
    }

    onSavePreset(presetName);
  }

  return (
    <article className="simple-layer-panel">
      <div className="simple-layer-panel__header">
        <div className="simple-layer-panel__title">
          <h3>{title}</h3>
          <p>{status}</p>
          {note ? <small>{note}</small> : null}
        </div>

        <div className="compact-actions">
          <button
            type="button"
            className={[
              "desktop-button",
              enabled ? "desktop-button--positive" : "desktop-button--danger",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-pressed={enabled}
            onClick={() => onSetEnabled(!enabled)}
          >
            {enabled ? "Enabled" : "Disabled"}
          </button>

          {onSavePreset ? (
            <button
              type="button"
              className="desktop-button"
              onClick={handleSavePreset}
            >
              Save Preset
            </button>
          ) : null}

          <button
            type="button"
            className="desktop-button"
            onClick={onRemove}
            disabled={!canRemove}
          >
            Remove
          </button>
        </div>
      </div>

      <div className="compact-grid">{children}</div>
    </article>
  );
}
