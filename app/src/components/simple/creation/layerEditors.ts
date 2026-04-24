import {
  CUSTOM_PRESET_VALUE,
  syncLayerPresetAfterManualEdit,
} from "../../../lib/layerPresetState";
import { applyPresetToLayer } from "../../../lib/sessionPresets";
import type {
  BinauralLayer,
  Layer,
  NoiseLayer,
  PresetCatalog,
  SubliminalLayer,
} from "../../../types/session";

export function applyPresetSelection(
  layer: Layer,
  presetCatalog: PresetCatalog | null,
  presetId: string,
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void,
) {
  if (presetId === CUSTOM_PRESET_VALUE) {
    return;
  }

  const preset = findPresetForLayer(layer, presetCatalog, presetId);
  if (!preset) {
    return;
  }

  onPatchLayer(layer.id, (currentLayer) => {
    const nextLayer = applyPresetToLayer(currentLayer, preset);

    return nextLayer.kind === "subliminal" ? normalizeSubliminalLayer(nextLayer) : nextLayer;
  });
}

export function patchNoiseLayer(
  layerId: string,
  presetCatalog: PresetCatalog | null,
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void,
  patch: Partial<NoiseLayer>,
) {
  onPatchLayer(layerId, (layer) =>
    layer.kind === "noise"
      ? syncLayerPresetAfterManualEdit({ ...layer, ...patch }, presetCatalog)
      : layer,
  );
}

export function patchBinauralLayer(
  layerId: string,
  presetCatalog: PresetCatalog | null,
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void,
  patch: Partial<BinauralLayer>,
) {
  onPatchLayer(layerId, (layer) =>
    layer.kind === "binaural"
      ? syncLayerPresetAfterManualEdit({ ...layer, ...patch }, presetCatalog)
      : layer,
  );
}

export function patchSubliminalLayer(
  layerId: string,
  presetCatalog: PresetCatalog | null,
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void,
  patch: Partial<SubliminalLayer>,
) {
  onPatchLayer(layerId, (layer) =>
    layer.kind === "subliminal"
      ? syncLayerPresetAfterManualEdit(
          normalizeSubliminalLayer({ ...layer, ...patch }),
          presetCatalog,
        )
      : layer,
  );
}


function normalizeSubliminalLayer(layer: SubliminalLayer): SubliminalLayer {
  return {
    ...layer,
    volume_trim_db: 0,
    loop_settings: {
      ...layer.loop_settings,
      enabled: true,
    },
  };
}

function findPresetForLayer(
  layer: Layer,
  presetCatalog: PresetCatalog | null,
  presetId: string,
) {
  switch (layer.kind) {
    case "noise":
      return presetCatalog?.noise_presets.find((preset) => preset.id === presetId) ?? null;
    case "binaural":
      return presetCatalog?.binaural_presets.find((preset) => preset.id === presetId) ?? null;
    case "subliminal":
      return presetCatalog?.subliminal_presets.find((preset) => preset.id === presetId) ?? null;
  }
}
