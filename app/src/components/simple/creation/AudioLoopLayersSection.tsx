import type { SimpleLayerSection } from "../../../lib/simpleSessionView";
import {
  buildPresetSelectOptions,
  resolveSubliminalPresetSelectionValue,
} from "../../../lib/layerPresetState";
import type { Layer, PresetCatalog, SubliminalLayer } from "../../../types/session";
import {
  ActionRow,
  CompactSection,
  SelectRow,
  SliderRow,
  ToggleGroupRow,
} from "../CompactControls";
import { LayerPanel } from "./LayerPanel";
import { applyPresetSelection, patchSubliminalLayer } from "./layerEditors";

interface AudioLoopLayersSectionProps {
  section: SimpleLayerSection;
  layers: SubliminalLayer[];
  loadingLayerIds: string[];
  presetCatalog: PresetCatalog | null;
  onAddLayer: (kind: Layer["kind"], options?: { enabled?: boolean }) => void;
  onClearSubliminalSource: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void;
  onPickSubliminalSource: (layerId: string) => void;
  onSaveLayerPreset: (layerId: string, presetName: string) => Promise<void>;
  onSetLayerFlag: (layerId: string, flag: "enabled", value: boolean) => void;
  onSetLayerGain: (layerId: string, gain: number) => void;
}

export function AudioLoopLayersSection({
  section,
  layers,
  loadingLayerIds,
  presetCatalog,
  onAddLayer,
  onClearSubliminalSource,
  onDeleteLayer,
  onPatchLayer,
  onPickSubliminalSource,
  onSaveLayerPreset,
  onSetLayerFlag,
  onSetLayerGain,
}: AudioLoopLayersSectionProps) {
  return (
    <CompactSection
      title={section.label}
      status={section.summary}
      action={
        <button
          type="button"
          className="desktop-button desktop-button--primary"
          onClick={() => onAddLayer("subliminal", { enabled: true })}
        >
          {section.addLabel}
        </button>
      }
    >
      {layers.length ? (
        <div className="simple-layer-list">
          {layers.map((layer) => {
            const item = section.layers.find((candidate) => candidate.id === layer.id);
            const isLoadingSource = loadingLayerIds.includes(layer.id);
            const selectedPresetValue = resolveSubliminalPresetSelectionValue(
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
                  (presetCatalog?.subliminal_presets ?? []).find(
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
                <ActionRow
                  label="Source File"
                  value={isLoadingSource ? "Analyzing..." : layer.source?.file_name ?? "None"}
                >
                  <button
                    type="button"
                    className="desktop-button desktop-button--primary"
                    disabled={isLoadingSource}
                    onClick={() => onPickSubliminalSource(layer.id)}
                  >
                    {isLoadingSource ? "Analyzing File..." : "Load File"}
                  </button>
                  <button
                    type="button"
                    className="desktop-button"
                    onClick={() => onClearSubliminalSource(layer.id)}
                    disabled={isLoadingSource || !layer.source}
                  >
                    Clear
                  </button>
                </ActionRow>
                <SelectRow
                  label="Preset"
                  value={selectedPresetValue}
                  options={buildPresetSelectOptions(
                    selectedPresetValue,
                    (presetCatalog?.subliminal_presets ?? []).map((preset) => ({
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
                  label="Playback Rate"
                  value={layer.playback_rate}
                  min={0.25}
                  max={4}
                  step={0.01}
                  onChange={(value) =>
                    patchSubliminalLayer(layer.id, presetCatalog, onPatchLayer, {
                      playback_rate: value,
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
                    patchSubliminalLayer(layer.id, presetCatalog, onPatchLayer, {
                      stereo_width: value,
                    })
                  }
                />
                <SliderRow
                  label="Pan"
                  value={layer.pan}
                  min={-100}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) =>
                    patchSubliminalLayer(layer.id, presetCatalog, onPatchLayer, {
                      pan: value,
                    })
                  }
                />
                <SliderRow
                  label="Crossfade"
                  value={layer.loop_settings.crossfade_ms}
                  min={0}
                  max={5000}
                  step={10}
                  suffix=" ms"
                  onChange={(value) =>
                    patchSubliminalLayer(layer.id, presetCatalog, onPatchLayer, {
                      loop_settings: {
                        ...layer.loop_settings,
                        enabled: true,
                        crossfade_ms: value,
                      },
                    })
                  }
                />
                <ToggleGroupRow
                  label="Wobble"
                  checked={layer.wobble.enabled}
                  onChange={(checked) =>
                    patchSubliminalLayer(layer.id, presetCatalog, onPatchLayer, {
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
                      patchSubliminalLayer(layer.id, presetCatalog, onPatchLayer, {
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
                      patchSubliminalLayer(layer.id, presetCatalog, onPatchLayer, {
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
                      patchSubliminalLayer(layer.id, presetCatalog, onPatchLayer, {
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
