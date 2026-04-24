import {
  inferNoiseColorPresetId,
  isCanonicalNoisePresetId,
} from "./noiseColors";
import type {
  BinauralLayer,
  BinauralPresetDefinition,
  Layer,
  NoiseLayer,
  NoisePresetDefinition,
  PresetCatalog,
  SubliminalLayer,
  SubliminalPresetDefinition,
} from "../types/session";

export const CUSTOM_PRESET_VALUE = "custom";

export function buildPresetSelectOptions(
  selectedValue: string,
  presetOptions: Array<{ value: string; label: string }>,
) {
  return selectedValue === CUSTOM_PRESET_VALUE
    ? [{ value: CUSTOM_PRESET_VALUE, label: "Custom", disabled: true }, ...presetOptions]
    : presetOptions;
}

export function syncLayerPresetAfterManualEdit(
  layer: Layer,
  catalog: PresetCatalog | null,
): Layer {
  const matchedPreset = findMatchingPreset(layer, catalog);

  switch (layer.kind) {
    case "noise":
      return {
        ...layer,
        preset_id: matchedPreset?.id ?? CUSTOM_PRESET_VALUE,
      } satisfies NoiseLayer;
    case "binaural":
      return {
        ...layer,
        preset_id: matchedPreset?.id ?? CUSTOM_PRESET_VALUE,
      } satisfies BinauralLayer;
    case "subliminal":
      return {
        ...layer,
        preset_id: matchedPreset?.id ?? null,
      } satisfies SubliminalLayer;
  }
}

export function resolveNoisePresetSelectionValue(
  layer: NoiseLayer,
  catalog: PresetCatalog | null,
) {
  const matchedPreset = findMatchingPreset(layer, catalog);
  if (matchedPreset) {
    return matchedPreset.id;
  }

  if (layer.preset_id === CUSTOM_PRESET_VALUE) {
    return CUSTOM_PRESET_VALUE;
  }

  if (isCanonicalNoisePresetId(layer.preset_id)) {
    return layer.preset_id;
  }

  return inferNoiseColorPresetId(layer);
}

export function resolveBinauralPresetSelectionValue(
  layer: BinauralLayer,
  catalog: PresetCatalog | null,
) {
  const matchedPreset = findMatchingPreset(layer, catalog);
  return matchedPreset?.id ?? CUSTOM_PRESET_VALUE;
}

export function resolveSubliminalPresetSelectionValue(
  layer: SubliminalLayer,
  catalog: PresetCatalog | null,
) {
  const matchedPreset = findMatchingPreset(layer, catalog);
  return matchedPreset?.id ?? CUSTOM_PRESET_VALUE;
}

function findMatchingPreset(
  layer: Layer,
  catalog: PresetCatalog | null,
): NoisePresetDefinition | BinauralPresetDefinition | SubliminalPresetDefinition | null {
  if (!catalog) {
    return null;
  }

  switch (layer.kind) {
    case "noise":
      return (
        catalog.noise_presets.find((preset) => noiseMatchesPreset(layer, preset)) ?? null
      );
    case "binaural":
      return (
        catalog.binaural_presets.find((preset) => binauralMatchesPreset(layer, preset))
        ?? null
      );
    case "subliminal":
      return (
        catalog.subliminal_presets.find((preset) => subliminalMatchesPreset(layer, preset))
        ?? null
      );
  }
}

function noiseMatchesPreset(layer: NoiseLayer, preset: NoisePresetDefinition) {
  return (
    layer.alpha === preset.settings.alpha &&
    layer.tilt === preset.settings.tilt &&
    layer.low_cut_hz === preset.settings.low_cut_hz &&
    layer.high_cut_hz === preset.settings.high_cut_hz &&
    layer.stereo_width === preset.settings.stereo_width &&
    layer.movement_amount === preset.settings.movement_amount &&
    wobbleMatches(layer.wobble, preset.settings.wobble) &&
    brainwaveMatches(layer.brainwave, preset.settings.brainwave)
  );
}

function binauralMatchesPreset(layer: BinauralLayer, preset: BinauralPresetDefinition) {
  return (
    layer.carrier_frequency_hz === preset.settings.carrier_frequency_hz &&
    layer.beat_frequency_hz === preset.settings.beat_frequency_hz &&
    layer.isochronic_depth === preset.settings.isochronic_depth &&
    layer.harmonics_amount === preset.settings.harmonics_amount &&
    layer.stereo_spread === preset.settings.stereo_spread &&
    layer.phase_offset_degrees === preset.settings.phase_offset_degrees &&
    layer.drift_rate_hz === preset.settings.drift_rate_hz &&
    layer.drift_depth === preset.settings.drift_depth
  );
}

function subliminalMatchesPreset(
  layer: SubliminalLayer,
  preset: SubliminalPresetDefinition,
) {
  return (
    layer.playback_rate === preset.settings.playback_rate &&
    layer.volume_trim_db === preset.settings.volume_trim_db &&
    layer.stereo_width === preset.settings.stereo_width &&
    layer.pan === preset.settings.pan &&
    layer.loop_settings.enabled === preset.settings.loop_settings.enabled &&
    layer.loop_settings.crossfade_ms === preset.settings.loop_settings.crossfade_ms &&
    wobbleMatches(layer.wobble, preset.settings.wobble)
  );
}

function wobbleMatches(
  left: NoiseLayer["wobble"] | SubliminalLayer["wobble"],
  right: NoisePresetDefinition["settings"]["wobble"] | SubliminalPresetDefinition["settings"]["wobble"],
) {
  return (
    left.enabled === right.enabled &&
    left.rate_hz === right.rate_hz &&
    left.depth === right.depth &&
    left.phase_offset_degrees === right.phase_offset_degrees
  );
}

function brainwaveMatches(
  left: NoiseLayer["brainwave"],
  right: NoisePresetDefinition["settings"]["brainwave"],
) {
  return (
    left.enabled === right.enabled &&
    left.rate_hz === right.rate_hz &&
    left.depth === right.depth &&
    left.phase_offset_degrees === right.phase_offset_degrees
  );
}
