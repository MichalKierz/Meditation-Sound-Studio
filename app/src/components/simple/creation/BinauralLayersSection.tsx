import type { SimpleLayerSection } from "../../../lib/simpleSessionView";
import {
  buildPresetSelectOptions,
  resolveBinauralPresetSelectionValue,
} from "../../../lib/layerPresetState";
import type { BinauralLayer, Layer, PresetCatalog } from "../../../types/session";
import {
  CompactSection,
  SelectRow,
  SliderRow,
} from "../CompactControls";
import { LayerPanel } from "./LayerPanel";
import { applyPresetSelection, patchBinauralLayer } from "./layerEditors";

interface BinauralLayersSectionProps {
  section: SimpleLayerSection;
  layers: BinauralLayer[];
  presetCatalog: PresetCatalog | null;
  onAddLayer: (kind: Layer["kind"], options?: { enabled?: boolean }) => void;
  onDeleteLayer: (layerId: string) => void;
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void;
  onSaveLayerPreset: (layerId: string, presetName: string) => Promise<void>;
  onSetLayerFlag: (layerId: string, flag: "enabled", value: boolean) => void;
  onSetLayerGain: (layerId: string, gain: number) => void;
}

export function BinauralLayersSection({
  section,
  layers,
  presetCatalog,
  onAddLayer,
  onDeleteLayer,
  onPatchLayer,
  onSaveLayerPreset,
  onSetLayerFlag,
  onSetLayerGain,
}: BinauralLayersSectionProps) {
  return (
    <CompactSection
      title={section.label}
      status={section.summary}
      action={
        <button
          type="button"
          className="desktop-button desktop-button--primary"
          onClick={() => onAddLayer("binaural", { enabled: true })}
        >
          {section.addLabel}
        </button>
      }
    >
      {layers.length ? (
        <div className="simple-layer-list">
          {layers.map((layer) => {
            const item = section.layers.find((candidate) => candidate.id === layer.id);
            const selectedPresetValue = resolveBinauralPresetSelectionValue(
              layer,
              presetCatalog,
            );

            return (
              <LayerPanel
                key={layer.id}
                title={item?.title ?? layer.name}
                status={item?.status.label ?? "Active"}
                note={item?.note}
                enabled={layer.enabled}
                canRemove={true}
                presetNameSuggestion={
                  (presetCatalog?.binaural_presets ?? []).find(
                    (preset) => preset.id === selectedPresetValue,
                  )?.name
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
                  options={buildPresetSelectOptions(
                    selectedPresetValue,
                    (presetCatalog?.binaural_presets ?? []).map((preset) => ({
                      value: preset.id,
                      label: preset.name,
                    })),
                  )}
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
                  label="Carrier"
                  value={layer.carrier_frequency_hz}
                  min={20}
                  max={1000}
                  step={1}
                  suffix=" Hz"
                  onChange={(value) =>
                    patchBinauralLayer(layer.id, presetCatalog, onPatchLayer, {
                      carrier_frequency_hz: value,
                    })
                  }
                />
                <SliderRow
                  label="Beat"
                  value={layer.beat_frequency_hz}
                  min={0.1}
                  max={80}
                  step={0.1}
                  suffix=" Hz"
                  onChange={(value) =>
                    patchBinauralLayer(layer.id, presetCatalog, onPatchLayer, {
                      beat_frequency_hz: value,
                    })
                  }
                />
                <SliderRow
                  label="Iso Depth"
                  value={layer.isochronic_depth}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) =>
                    patchBinauralLayer(layer.id, presetCatalog, onPatchLayer, {
                      isochronic_depth: value,
                    })
                  }
                />
                <SliderRow
                  label="Harmonics"
                  value={layer.harmonics_amount}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) =>
                    patchBinauralLayer(layer.id, presetCatalog, onPatchLayer, {
                      harmonics_amount: value,
                    })
                  }
                />
                <SliderRow
                  label="Stereo Spread"
                  value={layer.stereo_spread}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) =>
                    patchBinauralLayer(layer.id, presetCatalog, onPatchLayer, {
                      stereo_spread: value,
                    })
                  }
                />
                <SliderRow
                  label="Phase Offset"
                  value={layer.phase_offset_degrees}
                  min={0}
                  max={360}
                  step={1}
                  suffix=" deg"
                  onChange={(value) =>
                    patchBinauralLayer(layer.id, presetCatalog, onPatchLayer, {
                      phase_offset_degrees: value,
                    })
                  }
                />
                <SliderRow
                  label="Drift Rate"
                  value={layer.drift_rate_hz}
                  min={0.1}
                  max={20}
                  step={0.1}
                  suffix=" Hz"
                  onChange={(value) =>
                    patchBinauralLayer(layer.id, presetCatalog, onPatchLayer, {
                      drift_rate_hz: value,
                    })
                  }
                />
                <SliderRow
                  label="Drift Depth"
                  value={layer.drift_depth}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) =>
                    patchBinauralLayer(layer.id, presetCatalog, onPatchLayer, {
                      drift_depth: value,
                    })
                  }
                />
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
