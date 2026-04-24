import {
  findBoundPresetForLayer,
  reapplyBoundPresetToLayer,
  resetLayerToFactoryDefault,
} from "../lib/sessionPresets";
import type {
  InspectorSectionFilter,
  InspectorViewModel,
} from "../lib/inspectorViewModel";
import type {
  Layer,
  LayerFlag,
  PresetCatalog,
} from "../types/session";
import { RangeField, TextField, ToggleField } from "./FieldControls";
import { InspectorNavigator } from "./inspector/InspectorNavigator";
import { PresetToolsCard } from "./inspector/PresetToolsCard";
import { SourceField } from "./inspector/SourceField";

interface InspectorPanelProps {
  layer: Layer | null;
  presetCatalog: PresetCatalog | null;
  sectionFilter: InspectorSectionFilter;
  viewModel: InspectorViewModel | null;
  onRenameLayer: (layerId: string, nextName: string) => void;
  onSetLayerFlag: (layerId: string, flag: LayerFlag, value: boolean) => void;
  onSetLayerGain: (layerId: string, nextGain: number) => void;
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void;
  onPickSubliminalSource: (layerId: string) => Promise<void> | void;
  onClearSubliminalSource: (layerId: string) => void;
  onSetSectionFilter: (filter: InspectorSectionFilter) => void;
  onFocusSection: (sectionId: InspectorViewModel["sections"][number]["id"]) => void;
  onResetSectionView: () => void;
}

export function InspectorPanel({
  layer,
  presetCatalog,
  sectionFilter,
  viewModel,
  onRenameLayer,
  onSetLayerFlag,
  onSetLayerGain,
  onPatchLayer,
  onPickSubliminalSource,
  onClearSubliminalSource,
  onSetSectionFilter,
  onFocusSection,
  onResetSectionView,
}: InspectorPanelProps) {
  if (!layer) {
    return (
      <aside className="panel panel--inspector">
        <div className="empty-state">
          <span className="eyebrow">Inspector</span>
          <h2>Select a layer</h2>
          <p>
            The inspector shows controls only for the active layer so the UI
            stays minimal even when the engine supports more advanced features.
          </p>
        </div>
      </aside>
    );
  }

  const boundPreset = findBoundPresetForLayer(layer, presetCatalog);
  const isSectionVisible = (sectionId: NonNullable<InspectorViewModel>["sections"][number]["id"]) =>
    viewModel?.visibleSectionIds.includes(sectionId) ?? false;

  return (
    <aside className="panel panel--inspector">
      <div className="panel__header panel__header--compact">
        <div>
          <span className="eyebrow">Inspector</span>
          <h2>{layer.name}</h2>
        </div>
        <span className={`kind-pill kind-pill--${layer.kind}`}>{layer.kind}</span>
      </div>

      <section className="panel__section">
        <PresetToolsCard
          layer={layer}
          preset={boundPreset}
          onReapplyPreset={() =>
            onPatchLayer(
              layer.id,
              (current) => reapplyBoundPresetToLayer(current, presetCatalog) ?? current,
            )
          }
          onResetToDefault={() =>
            onPatchLayer(
              layer.id,
              (current) => resetLayerToFactoryDefault(current, presetCatalog),
            )
          }
        />
      </section>

      {viewModel ? (
        <section className="panel__section">
          <InspectorNavigator
            viewModel={viewModel}
            sectionFilter={sectionFilter}
            onSetSectionFilter={onSetSectionFilter}
            onFocusSection={onFocusSection}
            onResetSectionView={onResetSectionView}
          />
        </section>
      ) : null}

      {isSectionVisible("basics") ? (
        <section className="panel__section field-grid">
          <TextField
            label="Layer Name"
            value={layer.name}
            onChange={(nextValue) => onRenameLayer(layer.id, nextValue)}
          />
          <RangeField
            label="Gain"
            value={layer.gain}
            min={0}
            max={100}
            step={1}
            note="Sets the level for this layer before it reaches the master."
            onChange={(nextValue) => onSetLayerGain(layer.id, nextValue)}
          />
          <ToggleField
            label="Enabled"
            checked={layer.enabled}
            note="Keeps this layer active in the mix and live preview."
            onChange={(checked) => onSetLayerFlag(layer.id, "enabled", checked)}
          />
          <ToggleField
            label="Mute"
            checked={layer.mute}
            note="Silences the layer without losing its current settings."
            onChange={(checked) => onSetLayerFlag(layer.id, "mute", checked)}
          />
          <ToggleField
            label="Solo"
            checked={layer.solo}
            note="Keeps only solo-tagged layers audible in the mix."
            onChange={(checked) => onSetLayerFlag(layer.id, "solo", checked)}
          />
          <ToggleField
            label="Bypass"
            checked={layer.bypass}
            note="Skips the layer without muting it in the session model."
            onChange={(checked) => onSetLayerFlag(layer.id, "bypass", checked)}
          />
        </section>
      ) : null}

      <section className="panel__section inspector-layout">
        {layer.kind === "noise" ? (
          <>
            {isSectionVisible("noise_texture") ? (
              <article className="inspector-card">
              <div className="inspector-card__header">
                <div>
                  <span className="eyebrow">Noise</span>
                  <h3>Texture Shaping</h3>
                </div>
                <span className="section-tag">Core tone</span>
              </div>
              <div className="inspector-card__fields field-grid">
                <RangeField
                  label="Alpha"
                  value={layer.alpha}
                  min={-2}
                  max={2.6}
                  step={0.01}
                  note="Balances the spectrum from brighter to darker noise."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise" ? { ...current, alpha: value } : current,
                    )
                  }
                />
                <RangeField
                  label="Tilt"
                  value={layer.tilt}
                  min={-1.5}
                  max={1.5}
                  step={0.01}
                  note="Applies a gentle spectral tilt without changing the preset."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise" ? { ...current, tilt: value } : current,
                    )
                  }
                />
                <RangeField
                  label="Low Cut"
                  value={layer.low_cut_hz}
                  min={0}
                  max={1200}
                  step={1}
                  note="Cuts the deepest low frequencies."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise"
                        ? { ...current, low_cut_hz: Math.round(value) }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="High Cut"
                  value={layer.high_cut_hz}
                  min={800}
                  max={20000}
                  step={1}
                  note="Softens the top end and controls brightness."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise"
                        ? { ...current, high_cut_hz: Math.round(value) }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Stereo Width"
                  value={layer.stereo_width}
                  min={0}
                  max={100}
                  step={1}
                  note="Sets the panorama width for the noise layer."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise"
                        ? { ...current, stereo_width: value }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Movement"
                  value={layer.movement_amount}
                  min={0}
                  max={100}
                  step={1}
                  note="Adds slow internal movement to the noise texture."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise"
                        ? { ...current, movement_amount: value }
                        : current,
                    )
                  }
                />
              </div>
              </article>
            ) : null}

            {isSectionVisible("noise_wobble") ? (
              <article className="inspector-card">
              <div className="inspector-card__header">
                <div>
                  <span className="eyebrow">Noise Mod</span>
                  <h3>Noise Wobble</h3>
                </div>
                <span className="section-tag">
                  {layer.wobble.enabled ? "Enabled" : "Prepared"}
                </span>
              </div>
              <div className="inspector-card__fields field-grid">
                <ToggleField
                  label="Noise Wobble"
                  checked={layer.wobble.enabled}
                  note="Adds dedicated wobble motion to the regular noise layer."
                  onChange={(checked) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise"
                        ? { ...current, wobble: { ...current.wobble, enabled: checked } }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Wobble Rate"
                  value={layer.wobble.rate_hz}
                  min={0.1}
                  max={40}
                  step={0.1}
                  note="Controls the wobble speed for this noise layer."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise"
                        ? { ...current, wobble: { ...current.wobble, rate_hz: value } }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Wobble Depth"
                  value={layer.wobble.depth}
                  min={0}
                  max={100}
                  step={1}
                  note="Controls how strongly the layer moves between channels."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise"
                        ? { ...current, wobble: { ...current.wobble, depth: value } }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Wobble Phase Offset"
                  value={layer.wobble.phase_offset_degrees}
                  min={0}
                  max={360}
                  step={1}
                  note="Offsets the wobble phase relationship between channels."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "noise"
                        ? {
                            ...current,
                            wobble: {
                              ...current.wobble,
                              phase_offset_degrees: Math.round(value),
                            },
                          }
                        : current,
                    )
                  }
                />
              </div>
              </article>
            ) : null}

          </>
        ) : null}

        {layer.kind === "binaural" && isSectionVisible("binaural_pulse") ? (
          <article className="inspector-card">
            <div className="inspector-card__header">
              <div>
                <span className="eyebrow">Binaural</span>
                <h3>Pulse Design</h3>
              </div>
              <span className="section-tag">Carrier / beat</span>
            </div>
            <div className="inspector-card__fields field-grid">
              <RangeField
                label="Carrier Frequency"
                value={layer.carrier_frequency_hz}
                min={50}
                max={1000}
                step={1}
                note="Sets the carrier tone used for the binaural pair."
                onChange={(value) =>
                  onPatchLayer(layer.id, (current) =>
                    current.kind === "binaural"
                      ? { ...current, carrier_frequency_hz: value }
                      : current,
                  )
                }
              />
              <RangeField
                label="Beat Frequency"
                value={layer.beat_frequency_hz}
                min={0.1}
                max={45}
                step={0.1}
                note="Sets the target binaural beat difference."
                onChange={(value) =>
                  onPatchLayer(layer.id, (current) =>
                    current.kind === "binaural"
                      ? { ...current, beat_frequency_hz: value }
                      : current,
                  )
                }
              />
              <RangeField
                label="Isochronic Depth"
                value={layer.isochronic_depth}
                min={0}
                max={100}
                step={1}
                note="Adds physical volume pulsing at the beat frequency."
                onChange={(value) =>
                  onPatchLayer(layer.id, (current) =>
                    current.kind === "binaural"
                      ? { ...current, isochronic_depth: value }
                      : current,
                  )
                }
              />
              <RangeField
                label="Harmonics"
                value={layer.harmonics_amount}
                min={0}
                max={100}
                step={1}
                note="Adds harmonic saturation for a less sterile tone."
                onChange={(value) =>
                  onPatchLayer(layer.id, (current) =>
                    current.kind === "binaural"
                      ? { ...current, harmonics_amount: value }
                      : current,
                  )
                }
              />
            </div>
          </article>
        ) : null}

        {layer.kind === "subliminal" ? (
          <>
            {isSectionVisible("subliminal_source") ? (
              <article className="inspector-card inspector-card--source">
              <div className="inspector-card__header">
                <div>
                  <span className="eyebrow">Subliminal</span>
                  <h3>Imported Loop</h3>
                </div>
                <span className="section-tag">
                  {layer.source ? "Audio loaded" : "Ready for import"}
                </span>
              </div>
              <SourceField
                source={layer.source}
                loopEnabled={true}
                onPick={() => void onPickSubliminalSource(layer.id)}
                onClear={() => onClearSubliminalSource(layer.id)}
              />
              </article>
            ) : null}

            {isSectionVisible("subliminal_loop") ? (
              <article className="inspector-card">
              <div className="inspector-card__header">
                <div>
                  <span className="eyebrow">Subliminal</span>
                  <h3>Loop & Placement</h3>
                </div>
                <span className="section-tag">
                  Looping
                </span>
              </div>
              <div className="inspector-card__fields field-grid">
                <RangeField
                  label="Loop Crossfade"
                  value={layer.loop_settings.crossfade_ms}
                  min={0}
                  max={10_000}
                  step={10}
                  note="Sets the smooth blend length between loop end and start."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "subliminal"
                        ? {
                            ...current,
                            loop_settings: {
                              ...current.loop_settings,
                              enabled: true,
                              crossfade_ms: Math.round(value),
                            },
                          }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Playback Rate"
                  value={layer.playback_rate}
                  min={0.25}
                  max={4}
                  step={0.01}
                  note="Controls playback speed for the imported file."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "subliminal"
                        ? { ...current, playback_rate: value }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Stereo Width"
                  value={layer.stereo_width}
                  min={0}
                  max={100}
                  step={1}
                  note="Sets the stereo width for the imported file."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "subliminal"
                        ? { ...current, stereo_width: value }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Pan"
                  value={layer.pan}
                  min={-100}
                  max={100}
                  step={1}
                  note="Sets the layer position within the stereo field."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "subliminal" ? { ...current, pan: value } : current,
                    )
                  }
                />
              </div>
              </article>
            ) : null}

            {isSectionVisible("subliminal_wobble") ? (
              <article className="inspector-card">
              <div className="inspector-card__header">
                <div>
                  <span className="eyebrow">Subliminal Mod</span>
                  <h3>Subliminal Wobble</h3>
                </div>
                <span className="section-tag">
                  {layer.wobble.enabled ? "Enabled" : "Prepared"}
                </span>
              </div>
              <div className="inspector-card__fields field-grid">
                <ToggleField
                  label="Subliminal Wobble"
                  checked={layer.wobble.enabled}
                  note="Applies binaural-style wobble motion to the imported file."
                  onChange={(checked) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "subliminal"
                        ? { ...current, wobble: { ...current.wobble, enabled: checked } }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Wobble Rate"
                  value={layer.wobble.rate_hz}
                  min={0.1}
                  max={40}
                  step={0.1}
                  note="Controls wobble speed for the imported audio layer."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "subliminal"
                        ? { ...current, wobble: { ...current.wobble, rate_hz: value } }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Wobble Depth"
                  value={layer.wobble.depth}
                  min={0}
                  max={100}
                  step={1}
                  note="Controls wobble strength for the imported file."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "subliminal"
                        ? { ...current, wobble: { ...current.wobble, depth: value } }
                        : current,
                    )
                  }
                />
                <RangeField
                  label="Wobble Phase Offset"
                  value={layer.wobble.phase_offset_degrees}
                  min={0}
                  max={360}
                  step={1}
                  note="Offsets wobble phase for the imported file."
                  onChange={(value) =>
                    onPatchLayer(layer.id, (current) =>
                      current.kind === "subliminal"
                        ? {
                            ...current,
                            wobble: {
                              ...current.wobble,
                              phase_offset_degrees: Math.round(value),
                            },
                          }
                        : current,
                    )
                  }
                />
              </div>
              </article>
            ) : null}
          </>
        ) : null}
      </section>
    </aside>
  );
}
