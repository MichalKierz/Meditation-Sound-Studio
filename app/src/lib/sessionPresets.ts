import type {
  BinauralLayer,
  BinauralPresetDefinition,
  Layer,
  LayerPresetDefinition,
  NoiseLayer,
  NoisePresetDefinition,
  PresetCatalog,
  SubliminalLayer,
  SubliminalPresetDefinition,
} from "../types/session";
import {
  createLayerFactoryDefaults,
} from "./layerBlueprints";

export function presetsForLayer(
  layer: Layer | null,
  catalog: PresetCatalog | null,
): LayerPresetDefinition[] {
  if (!layer || !catalog) {
    return [];
  }

  switch (layer.kind) {
    case "noise":
      return catalog.noise_presets;
    case "binaural":
      return catalog.binaural_presets;
    case "subliminal":
      return catalog.subliminal_presets;
  }
}

export function applyPresetToLayer(
  layer: Layer,
  preset: LayerPresetDefinition,
): Layer {
  switch (layer.kind) {
    case "noise":
      return applyNoisePreset(layer, preset as NoisePresetDefinition);
    case "binaural":
      return applyBinauralPreset(layer, preset as BinauralPresetDefinition);
    case "subliminal":
      return applySubliminalPreset(layer, preset as SubliminalPresetDefinition);
  }
}

export function findBoundPresetForLayer(
  layer: Layer,
  catalog: PresetCatalog | null,
): LayerPresetDefinition | null {
  if (!catalog) {
    return null;
  }

  switch (layer.kind) {
    case "noise":
      return (
        catalog.noise_presets.find((preset) => preset.id === layer.preset_id) ?? null
      );
    case "binaural":
      return (
        catalog.binaural_presets.find((preset) => preset.id === layer.preset_id) ?? null
      );
    case "subliminal":
      return layer.preset_id
        ? catalog.subliminal_presets.find((preset) => preset.id === layer.preset_id) ?? null
        : null;
  }
}

export function reapplyBoundPresetToLayer(
  layer: Layer,
  catalog: PresetCatalog | null,
): Layer | null {
  const preset = findBoundPresetForLayer(layer, catalog);
  return preset ? applyPresetToLayer(layer, preset) : null;
}

export function resetLayerToFactoryDefault(
  layer: Layer,
  catalog: PresetCatalog | null,
): Layer {
  switch (layer.kind) {
    case "noise": {
      const defaults = createLayerFactoryDefaults("noise", catalog);
      return {
        ...defaults,
        id: layer.id,
      } satisfies NoiseLayer;
    }
    case "binaural": {
      const defaults = createLayerFactoryDefaults("binaural", catalog);
      return {
        ...defaults,
        id: layer.id,
      } satisfies BinauralLayer;
    }
    case "subliminal": {
      const defaults = createLayerFactoryDefaults("subliminal", catalog);
      return {
        ...defaults,
        id: layer.id,
      } satisfies SubliminalLayer;
    }
  }
}

function applyNoisePreset(
  layer: NoiseLayer,
  preset: NoisePresetDefinition,
): NoiseLayer {
  return {
    ...layer,
    ...preset.settings,
  };
}

function applyBinauralPreset(
  layer: BinauralLayer,
  preset: BinauralPresetDefinition,
): BinauralLayer {
  return {
    ...layer,
    ...preset.settings,
  };
}

function applySubliminalPreset(
  layer: SubliminalLayer,
  preset: SubliminalPresetDefinition,
): SubliminalLayer {
  return {
    ...layer,
    ...preset.settings,
    source: layer.source,
  };
}
