import type { NoiseLayer, NoisePresetDefinition, PresetCatalog } from "../types/session";

export const CANONICAL_NOISE_PRESET_IDS = [
  "black",
  "red",
  "brown",
  "pink",
  "white",
  "grey",
  "green",
  "blue",
  "violet",
  "velvet",
] as const;

export type CanonicalNoisePresetId = (typeof CANONICAL_NOISE_PRESET_IDS)[number];

const LEGACY_NOISE_PRESET_MAP: Record<string, CanonicalNoisePresetId> = {
  deep_sleep: "black",
  focus_bright: "blue",
  rain_soft: "grey",
};

export function getNoiseColorPresetOptions(
  presetCatalog: PresetCatalog | null,
): Array<{ value: CanonicalNoisePresetId; label: string }> {
  const canonicalPresetsById = new Map(
    (presetCatalog?.noise_presets ?? [])
      .filter((preset): preset is NoisePresetDefinition & { id: CanonicalNoisePresetId } =>
        isCanonicalNoisePresetId(preset.id),
      )
      .map((preset) => [preset.id, preset] as const),
  );

  return CANONICAL_NOISE_PRESET_IDS.map((presetId) => ({
    value: presetId,
    label: canonicalPresetsById.get(presetId)?.name ?? fallbackNoiseColorLabel(presetId),
  }));
}

export function inferNoiseColorPresetId(layer: Pick<NoiseLayer, "preset_id" | "alpha">) {
  return inferNoiseColorPresetIdFromValues(layer.preset_id, layer.alpha);
}

export function inferNoiseColorPresetIdFromValues(
  presetId: string,
  alpha: number,
): CanonicalNoisePresetId {
  if (isCanonicalNoisePresetId(presetId)) {
    return presetId;
  }

  const legacyMatch = LEGACY_NOISE_PRESET_MAP[presetId];
  if (legacyMatch) {
    return legacyMatch;
  }

  if (alpha >= 1.85) {
    return "red";
  }
  if (alpha >= 1.35) {
    return "brown";
  }
  if (alpha >= 0.55) {
    return "pink";
  }
  if (alpha >= 0.1) {
    return "velvet";
  }
  if (alpha >= -0.2) {
    return "white";
  }
  if (alpha >= -0.45) {
    return "grey";
  }
  if (alpha >= -0.75) {
    return "green";
  }
  if (alpha >= -1.3) {
    return "blue";
  }

  return "violet";
}

export function isCanonicalNoisePresetId(value: string): value is CanonicalNoisePresetId {
  return CANONICAL_NOISE_PRESET_IDS.includes(value as CanonicalNoisePresetId);
}

function fallbackNoiseColorLabel(presetId: CanonicalNoisePresetId) {
  switch (presetId) {
    case "black":
      return "Black Noise";
    case "red":
      return "Red Noise";
    case "brown":
      return "Brown Noise";
    case "pink":
      return "Pink Noise";
    case "white":
      return "White Noise";
    case "grey":
      return "Grey Noise";
    case "green":
      return "Green Noise";
    case "blue":
      return "Blue Noise";
    case "violet":
      return "Violet Noise";
    case "velvet":
      return "Velvet Noise";
  }
}
