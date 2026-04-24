import type { SimpleLayerSection } from "../../../lib/simpleSessionView";
import {
  buildPresetSelectOptions,
  resolveNoisePresetSelectionValue,
} from "../../../lib/layerPresetState";
import type { Layer, NoiseLayer, PresetCatalog } from "../../../types/session";
import {
  CompactSection,
  SelectRow,
  SliderRow,
  ToggleGroupRow,
} from "../CompactControls";
import { LayerPanel } from "./LayerPanel";
import { applyPresetSelection, patchNoiseLayer } from "./layerEditors";

interface NoiseLayersSectionProps {
  section: SimpleLayerSection;
  layers: NoiseLayer[];
  presetCatalog: PresetCatalog | null;
  onAddLayer: (kind: Layer["kind"], options?: { enabled?: boolean }) => void;
  onDeleteLayer: (layerId: string) => void;
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void;
  onSaveLayerPreset: (layerId: string, presetName: string) => Promise<void>;
  onSetLayerFlag: (layerId: string, flag: "enabled", value: boolean) => void;
  onSetLayerGain: (layerId: string, gain: number) => void;
}

export function NoiseLayersSection({
  section,
  layers,
  presetCatalog,
  onAddLayer,
  onDeleteLayer,
  onPatchLayer,
  onSaveLayerPreset,
  onSetLayerFlag,
  onSetLayerGain,
}: NoiseLayersSectionProps) {
  const noisePresetOptions = (presetCatalog?.noise_presets ?? []).map((preset) => ({
    value: preset.id,
    label: preset.name,
  }));

  return (
    <CompactSection
      title={section.label}
      status={section.summary}
      action={
        <button
          type="button"
          className="desktop-button desktop-button--primary"
          onClick={() => onAddLayer("noise", { enabled: true })}
        >
          {section.addLabel}
        </button>
      }
    >
      {layers.length ? (
        <div className="simple-layer-list">
          {layers.map((layer) => {
            const item = section.layers.find((candidate) => candidate.id === layer.id);
            const selectedPresetValue = resolveNoisePresetSelectionValue(layer, presetCatalog);

            return (
              <LayerPanel
                key={layer.id}
                title={item?.title ?? layer.name}
                status={item?.status.label ?? "Active"}
                note={item?.note}
                enabled={layer.enabled}
                canRemove={true}
                presetNameSuggestion={
                  noisePresetOptions.find((preset) => preset.value === selectedPresetValue)?.label
                  ?? item?.title
                  ?? layer.name
                }
                onSavePreset={(presetName) => {
                  void onSaveLayerPreset(layer.id, presetName);
                }}
                onSetEnabled={(enabled) => onSetLayerFlag(layer.id, "enabled", enabled)}
                onRemove={() => onDeleteLayer(layer.id)}
              >
                <SelectRow
                  label="Preset"
                  value={selectedPresetValue}
                  note="Loads the full preset profile. Editing any parameter switches this layer to Custom."
                  options={buildPresetSelectOptions(selectedPresetValue, noisePresetOptions)}
                  onChange={(presetId) =>
                    applyPresetSelection(layer, presetCatalog, presetId, onPatchLayer)
                  }
                />
                <SliderRow
                  label="Mix"
                  value={layer.gain}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) => onSetLayerGain(layer.id, value)}
                />
                <SliderRow
                  label="Color Bias"
                  value={layer.alpha}
                  min={-1}
                  max={3}
                  step={0.1}
                  note="Fine-tunes the spectral slope around the selected noise color."
                  onChange={(value) =>
                    patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, { alpha: value })
                  }
                />
                <SliderRow
                  label="Tilt"
                  value={layer.tilt}
                  min={-1.5}
                  max={1.5}
                  step={0.01}
                  onChange={(value) =>
                    patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, { tilt: value })
                  }
                />
                <SliderRow
                  label="Low Cut"
                  value={layer.low_cut_hz}
                  min={0}
                  max={20000}
                  step={1}
                  suffix=" Hz"
                  onChange={(value) =>
                    patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, { low_cut_hz: value })
                  }
                />
                <SliderRow
                  label="High Cut"
                  value={layer.high_cut_hz}
                  min={20}
                  max={22050}
                  step={1}
                  suffix=" Hz"
                  onChange={(value) =>
                    patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, {
                      high_cut_hz: value,
                    })
                  }
                />
                <SliderRow
                  label="Stereo Width"
                  value={layer.stereo_width}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) =>
                    patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, {
                      stereo_width: value,
                    })
                  }
                />
                <SliderRow
                  label="Movement"
                  value={layer.movement_amount}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) =>
                    patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, {
                      movement_amount: value,
                    })
                  }
                />
                <ToggleGroupRow
                  label="Wobble"
                  checked={layer.wobble.enabled}
                  onChange={(checked) =>
                    patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, {
                      wobble: { ...layer.wobble, enabled: checked },
                    })
                  }
                >
                  <SliderRow
                    label="Wobble Rate"
                    value={layer.wobble.rate_hz}
                    min={0.1}
                    max={20}
                    step={0.1}
                    suffix=" Hz"
                    disabled={!layer.wobble.enabled}
                    onChange={(value) =>
                      patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, {
                        wobble: { ...layer.wobble, rate_hz: value },
                      })
                    }
                  />
                  <SliderRow
                    label="Wobble Depth"
                    value={layer.wobble.depth}
                    min={0}
                    max={100}
                    step={1}
                    suffix="%"
                    disabled={!layer.wobble.enabled}
                    onChange={(value) =>
                      patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, {
                        wobble: { ...layer.wobble, depth: value },
                      })
                    }
                  />
                  <SliderRow
                    label="Wobble Phase Offset"
                    value={layer.wobble.phase_offset_degrees}
                    min={0}
                    max={360}
                    step={1}
                    suffix=" deg"
                    disabled={!layer.wobble.enabled}
                    onChange={(value) =>
                      patchNoiseLayer(layer.id, presetCatalog, onPatchLayer, {
                        wobble: {
                          ...layer.wobble,
                          phase_offset_degrees: Math.round(value),
                        },
                      })
                    }
                  />
                </ToggleGroupRow>
              </LayerPanel>
            );
          })}
        </div>
      ) : (
        <div className="simple-empty-state">{section.emptyLabel}</div>
      )}
    </CompactSection>
  );
}
