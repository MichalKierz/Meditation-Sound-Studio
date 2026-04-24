import type {
  BinauralLayer,
  BinauralPresetDefinition,
  BinauralLayerSettings,
  Layer,
  LayerPresetDefinition,
  NoiseLayer,
  NoiseLayerSettings,
  NoisePresetDefinition,
  PresetCatalog,
  SubliminalLayer,
  SubliminalLayerSettings,
  SubliminalPresetDefinition,
} from "../types/session";

export type LayerKind = Layer["kind"];

export interface LayerBlueprintConfig {
  preferredPresetId: string | null;
  fallbackName: string;
  defaultGain: number;
  defaultEnabled: boolean;
}

export type LayerFactoryDefaults =
  | Omit<NoiseLayer, "id">
  | Omit<BinauralLayer, "id">
  | Omit<SubliminalLayer, "id">;

const LAYER_BLUEPRINTS: Record<LayerKind, LayerBlueprintConfig> = {
  noise: {
    preferredPresetId: "pink",
    fallbackName: "Noise Layer",
    defaultGain: 60,
    defaultEnabled: true,
  },
  binaural: {
    preferredPresetId: "theta_hypno",
    fallbackName: "Binaural Layer",
    defaultGain: 38,
    defaultEnabled: true,
  },
  subliminal: {
    preferredPresetId: "default",
    fallbackName: "Subliminal Layer",
    defaultGain: 24,
    defaultEnabled: false,
  },
};

export function layerBlueprint(kind: LayerKind) {
  return LAYER_BLUEPRINTS[kind];
}

export function preferredPresetForKind(
  kind: "noise",
  catalog: PresetCatalog | null,
): NoisePresetDefinition | null;
export function preferredPresetForKind(
  kind: "binaural",
  catalog: PresetCatalog | null,
): BinauralPresetDefinition | null;
export function preferredPresetForKind(
  kind: "subliminal",
  catalog: PresetCatalog | null,
): SubliminalPresetDefinition | null;
export function preferredPresetForKind(
  kind: LayerKind,
  catalog: PresetCatalog | null,
): LayerPresetDefinition | null {
  switch (kind) {
    case "noise":
      return pickPreferredPreset(
        catalog?.noise_presets ?? [],
        LAYER_BLUEPRINTS.noise.preferredPresetId,
      );
    case "binaural":
      return pickPreferredPreset(
        catalog?.binaural_presets ?? [],
        LAYER_BLUEPRINTS.binaural.preferredPresetId,
      );
    case "subliminal":
      return pickPreferredPreset(
        catalog?.subliminal_presets ?? [],
        LAYER_BLUEPRINTS.subliminal.preferredPresetId,
      );
  }
}

export function createLayerFactoryDefaults(
  kind: "noise",
  catalog: PresetCatalog | null,
): Omit<NoiseLayer, "id">;
export function createLayerFactoryDefaults(
  kind: "binaural",
  catalog: PresetCatalog | null,
): Omit<BinauralLayer, "id">;
export function createLayerFactoryDefaults(
  kind: "subliminal",
  catalog: PresetCatalog | null,
): Omit<SubliminalLayer, "id">;
export function createLayerFactoryDefaults(
  kind: LayerKind,
  catalog: PresetCatalog | null,
): LayerFactoryDefaults {
  const blueprint = layerBlueprint(kind);

  switch (kind) {
    case "noise": {
      const preset = preferredPresetForKind(kind, catalog);
      return {
        kind,
        name: preset?.name ?? blueprint.fallbackName,
        enabled: blueprint.defaultEnabled,
        mute: false,
        solo: false,
        bypass: false,
        gain: blueprint.defaultGain,
        ...(preset?.settings ?? fallbackNoiseSettings()),
      } satisfies Omit<NoiseLayer, "id">;
    }
    case "binaural": {
      const preset = preferredPresetForKind(kind, catalog);
      return {
        kind,
        name: preset?.name ?? blueprint.fallbackName,
        enabled: blueprint.defaultEnabled,
        mute: false,
        solo: false,
        bypass: false,
        gain: blueprint.defaultGain,
        ...(preset?.settings ?? fallbackBinauralSettings()),
      } satisfies Omit<BinauralLayer, "id">;
    }
    case "subliminal": {
      const preset = preferredPresetForKind(kind, catalog);
      return {
        kind,
        name: preset?.name ?? blueprint.fallbackName,
        enabled: blueprint.defaultEnabled,
        mute: false,
        solo: false,
        bypass: false,
        gain: blueprint.defaultGain,
        ...(preset?.settings ?? fallbackSubliminalSettings()),
      } satisfies Omit<SubliminalLayer, "id">;
    }
  }
}

function pickPreferredPreset<T extends { id: string }>(
  presets: T[],
  preferredPresetId: string | null,
) {
  if (!presets.length) {
    return null;
  }

  return presets.find((preset) => preset.id === preferredPresetId) ?? presets[0] ?? null;
}

function fallbackNoiseSettings(): NoiseLayerSettings {
  return {
    preset_id: "pink",
    alpha: 0.85,
    tilt: 0.02,
    low_cut_hz: 16,
    high_cut_hz: 9500,
    stereo_width: 70,
    movement_amount: 10,
    wobble: {
      enabled: false,
      rate_hz: 5,
      depth: 14,
      phase_offset_degrees: 180,
    },
    brainwave: {
      enabled: false,
      rate_hz: 6,
      depth: 0,
      phase_offset_degrees: 180,
    },
  };
}

function fallbackBinauralSettings(): BinauralLayerSettings {
  return {
    preset_id: "theta_hypno",
    carrier_frequency_hz: 200,
    beat_frequency_hz: 4,
    isochronic_depth: 25,
    harmonics_amount: 20,
    stereo_spread: 100,
    phase_offset_degrees: 36,
    drift_rate_hz: 0.35,
    drift_depth: 16,
  };
}

function fallbackSubliminalSettings(): SubliminalLayerSettings {
  return {
    preset_id: "default",
    source: null,
    loop_settings: {
      enabled: true,
      crossfade_ms: 80,
    },
    playback_rate: 1,
    volume_trim_db: -16,
    stereo_width: 40,
    pan: 0,
    wobble: {
      enabled: false,
      rate_hz: 4,
      depth: 12,
      phase_offset_degrees: 180,
    },
  };
}
