import type { SimpleSessionViewModel } from "../../lib/simpleSessionView";
import type { Layer, PresetCatalog, Session } from "../../types/session";
import { SelectRow, SliderRow } from "./CompactControls";
import { AudioLoopLayersSection } from "./creation/AudioLoopLayersSection";
import { BinauralLayersSection } from "./creation/BinauralLayersSection";
import { NoiseLayersSection } from "./creation/NoiseLayersSection";

interface CreationTabProps {
  loadingSubliminalSourceLayerIds: string[];
  session: Session;
  presetCatalog: PresetCatalog | null;
  viewModel: SimpleSessionViewModel;
  onAddLayer: (kind: Layer["kind"], options?: { enabled?: boolean }) => void;
  onClearSubliminalSource: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void;
  onPickSubliminalSource: (layerId: string) => void;
  onSaveLayerPreset: (layerId: string, presetName: string) => Promise<void>;
  onSetLayerFlag: (layerId: string, flag: "enabled", value: boolean) => void;
  onSetLayerGain: (layerId: string, gain: number) => void;
  onSetMasterGain: (value: number) => void;
  onSetSampleRate: (sampleRate: number) => void;
}

const SAMPLE_RATE_OPTIONS = [
  { value: "44100", label: "44.1 kHz" },
  { value: "48000", label: "48 kHz" },
  { value: "96000", label: "96 kHz" },
];

export function CreationTab({
  loadingSubliminalSourceLayerIds,
  session,
  presetCatalog,
  viewModel,
  onAddLayer,
  onClearSubliminalSource,
  onDeleteLayer,
  onPatchLayer,
  onPickSubliminalSource,
  onSaveLayerPreset,
  onSetLayerFlag,
  onSetLayerGain,
  onSetMasterGain,
  onSetSampleRate,
}: CreationTabProps) {
  const noiseLayers = session.layers.filter((layer) => layer.kind === "noise");
  const binauralLayers = session.layers.filter((layer) => layer.kind === "binaural");
  const audioLoopLayers = session.layers.filter((layer) => layer.kind === "subliminal");

  return (
    <div className="simple-tab simple-tab--creator">
      <div className="simple-meta-grid">
        <SelectRow
          label="Sample Rate"
          value={String(session.sample_rate)}
          options={SAMPLE_RATE_OPTIONS}
          onChange={(value) => onSetSampleRate(Number(value))}
        />
        <SliderRow
          label="Master Gain"
          value={session.master.gain}
          min={0}
          max={100}
          step={1}
          suffix="%"
          onChange={onSetMasterGain}
        />
      </div>

      <NoiseLayersSection
        section={viewModel.sections.noise}
        layers={noiseLayers}
        presetCatalog={presetCatalog}
        onAddLayer={onAddLayer}
        onDeleteLayer={onDeleteLayer}
        onPatchLayer={onPatchLayer}
        onSaveLayerPreset={onSaveLayerPreset}
        onSetLayerFlag={onSetLayerFlag}
        onSetLayerGain={onSetLayerGain}
      />

      <BinauralLayersSection
        section={viewModel.sections.binaural}
        layers={binauralLayers}
        presetCatalog={presetCatalog}
        onAddLayer={onAddLayer}
        onDeleteLayer={onDeleteLayer}
        onPatchLayer={onPatchLayer}
        onSaveLayerPreset={onSaveLayerPreset}
        onSetLayerFlag={onSetLayerFlag}
        onSetLayerGain={onSetLayerGain}
      />

      <AudioLoopLayersSection
        section={viewModel.sections.subliminal}
        layers={audioLoopLayers}
        presetCatalog={presetCatalog}
        onAddLayer={onAddLayer}
        onClearSubliminalSource={onClearSubliminalSource}
        onDeleteLayer={onDeleteLayer}
        onPatchLayer={onPatchLayer}
        onPickSubliminalSource={onPickSubliminalSource}
        onSaveLayerPreset={onSaveLayerPreset}
        loadingLayerIds={loadingSubliminalSourceLayerIds}
        onSetLayerFlag={onSetLayerFlag}
        onSetLayerGain={onSetLayerGain}
      />
    </div>
  );
}
