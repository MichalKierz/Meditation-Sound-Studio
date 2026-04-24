import { getLayerKindLabel, type Layer, type LayerPresetDefinition } from "../../types/session";

interface PresetToolsCardProps {
  layer: Layer;
  preset: LayerPresetDefinition | null;
  onReapplyPreset: () => void;
  onResetToDefault: () => void;
}

export function PresetToolsCard({
  layer,
  preset,
  onReapplyPreset,
  onResetToDefault,
}: PresetToolsCardProps) {
  const hasBoundPreset = Boolean(preset);

  return (
    <article className="inspector-card preset-tools-card">
      <div className="inspector-card__header">
        <div>
          <span className="eyebrow">Preset Tools</span>
          <h3>Preset & Default Reset</h3>
        </div>
        <span className="section-tag">
          {hasBoundPreset ? "Preset linked" : "Manual state"}
        </span>
      </div>

      <div className="preset-tools-card__summary">
        <span
          className="template-accent"
          style={{ background: preset?.accent_hex ?? "rgba(72, 80, 74, 0.24)" }}
          aria-hidden="true"
        />
        <strong>{preset?.name ?? `${getLayerKindLabel(layer.kind)} without preset`}</strong>
        <p>
          {preset?.description ??
            "This layer is not currently linked to a catalog preset, so preset reapply is disabled."}
        </p>
      </div>

      <div className="preset-tools-card__actions">
        <button
          type="button"
          className="action-button action-button--primary"
          onClick={onReapplyPreset}
          disabled={!hasBoundPreset}
        >
          Reapply Preset
        </button>
        <button
          type="button"
          className="action-button"
          onClick={onResetToDefault}
        >
          Reset To Default
        </button>
      </div>

      <p className="preset-tools-card__note">
        Reapply restores the linked preset parameters without touching routing or gain. Reset To
        Default restores the full factory starting point for this layer.
        {layer.kind === "subliminal"
          ? " For Audio Loops this also clears the loaded file."
          : ""}
      </p>
    </article>
  );
}
