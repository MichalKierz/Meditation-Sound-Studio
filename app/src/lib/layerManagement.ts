import type {
  BinauralLayer,
  Layer,
  NoiseLayer,
  PresetCatalog,
  Session,
  SubliminalLayer,
} from "../types/session";
import {
  createLayerFactoryDefaults,
  type LayerKind,
} from "./layerBlueprints";

type LayerIdFactory = (kind: LayerKind, name: string) => string;
export type LayerDropPosition = "before" | "after";

export interface SessionLayerMutation {
  nextSession: Session;
  selectedLayerId: string;
}

export function appendLayerToSession(
  session: Session,
  catalog: PresetCatalog | null,
  kind: LayerKind,
  createLayerId: LayerIdFactory = defaultLayerIdFactory,
): SessionLayerMutation {
  const layer = buildLayer(kind, session.layers, catalog, createLayerId);

  return {
    nextSession: {
      ...session,
      layers: [...session.layers, layer],
    },
    selectedLayerId: layer.id,
  };
}

export function appendLayerFromPresetToSession(
  session: Session,
  catalog: PresetCatalog | null,
  kind: LayerKind,
  presetId: string,
  createLayerId: LayerIdFactory = defaultLayerIdFactory,
): SessionLayerMutation | null {
  const layer = buildLayerFromPreset(
    kind,
    presetId,
    session.layers,
    catalog,
    createLayerId,
  );
  if (!layer) {
    return null;
  }

  return {
    nextSession: {
      ...session,
      layers: [...session.layers, layer],
    },
    selectedLayerId: layer.id,
  };
}

export function duplicateLayerInSession(
  session: Session,
  layerId: string,
  createLayerId: LayerIdFactory = defaultLayerIdFactory,
): SessionLayerMutation | null {
  const sourceIndex = session.layers.findIndex((layer) => layer.id === layerId);
  if (sourceIndex === -1) {
    return null;
  }

  const sourceLayer = session.layers[sourceIndex];
  const duplicate = structuredClone(sourceLayer) as Layer;
  duplicate.id = createLayerId(sourceLayer.kind, sourceLayer.name);
  duplicate.name = uniqueCopyName(sourceLayer.name, session.layers);
  duplicate.mute = false;
  duplicate.solo = false;
  duplicate.bypass = false;

  return {
    nextSession: {
      ...session,
      layers: [
        ...session.layers.slice(0, sourceIndex + 1),
        duplicate,
        ...session.layers.slice(sourceIndex + 1),
      ],
    },
    selectedLayerId: duplicate.id,
  };
}

export function removeLayerFromSession(
  session: Session,
  layerId: string,
  currentSelectedLayerId: string,
): SessionLayerMutation | null {
  const removedIndex = session.layers.findIndex((layer) => layer.id === layerId);
  if (removedIndex === -1) {
    return null;
  }

  const nextLayers = session.layers.filter((layer) => layer.id !== layerId);
  const fallbackSelection =
    nextLayers[removedIndex] ?? nextLayers[removedIndex - 1] ?? nextLayers[0];
  const selectedLayerId =
    currentSelectedLayerId !== layerId &&
    nextLayers.some((layer) => layer.id === currentSelectedLayerId)
      ? currentSelectedLayerId
      : fallbackSelection?.id ?? "";

  return {
    nextSession: {
      ...session,
      layers: nextLayers,
    },
    selectedLayerId,
  };
}

export function moveLayerByOffsetInSession(
  session: Session,
  layerId: string,
  offset: number,
  currentSelectedLayerId: string,
): SessionLayerMutation | null {
  const sourceIndex = session.layers.findIndex((layer) => layer.id === layerId);
  if (sourceIndex === -1 || !Number.isInteger(offset) || offset === 0) {
    return null;
  }

  return moveLayerToIndexInSession(
    session,
    layerId,
    sourceIndex + offset,
    currentSelectedLayerId,
  );
}

export function moveLayerToIndexInSession(
  session: Session,
  layerId: string,
  targetIndex: number,
  currentSelectedLayerId: string,
): SessionLayerMutation | null {
  const sourceIndex = session.layers.findIndex((layer) => layer.id === layerId);
  if (sourceIndex === -1) {
    return null;
  }

  const normalizedTargetIndex = clampIndex(targetIndex, session.layers.length - 1);
  if (normalizedTargetIndex === sourceIndex) {
    return null;
  }

  const nextLayers = [...session.layers];
  const [movedLayer] = nextLayers.splice(sourceIndex, 1);
  nextLayers.splice(normalizedTargetIndex, 0, movedLayer);

  return {
    nextSession: {
      ...session,
      layers: nextLayers,
    },
    selectedLayerId: resolveSelectedLayerId(nextLayers, currentSelectedLayerId, movedLayer.id),
  };
}

export function moveLayerRelativeToTargetInSession(
  session: Session,
  draggedLayerId: string,
  targetLayerId: string,
  dropPosition: LayerDropPosition,
  currentSelectedLayerId: string,
): SessionLayerMutation | null {
  const sourceIndex = session.layers.findIndex((layer) => layer.id === draggedLayerId);
  const targetIndex = session.layers.findIndex((layer) => layer.id === targetLayerId);
  if (sourceIndex === -1 || targetIndex === -1 || draggedLayerId === targetLayerId) {
    return null;
  }

  let nextIndex = targetIndex + (dropPosition === "after" ? 1 : 0);
  if (sourceIndex < nextIndex) {
    nextIndex -= 1;
  }

  return moveLayerToIndexInSession(
    session,
    draggedLayerId,
    nextIndex,
    currentSelectedLayerId,
  );
}

function buildLayer(
  kind: LayerKind,
  existingLayers: Layer[],
  catalog: PresetCatalog | null,
  createLayerId: LayerIdFactory,
): Layer {
  switch (kind) {
    case "noise": {
      const defaults = createLayerFactoryDefaults("noise", catalog);
      const nextName = uniqueLayerName(defaults.name, existingLayers);
      const nextId = createLayerId(kind, nextName);
      return {
        ...defaults,
        id: nextId,
        name: nextName,
      } satisfies NoiseLayer;
    }
    case "binaural": {
      const defaults = createLayerFactoryDefaults("binaural", catalog);
      const nextName = uniqueLayerName(defaults.name, existingLayers);
      const nextId = createLayerId(kind, nextName);
      return {
        ...defaults,
        id: nextId,
        name: nextName,
      } satisfies BinauralLayer;
    }
    case "subliminal": {
      const defaults = createLayerFactoryDefaults("subliminal", catalog);
      const nextName = uniqueLayerName(defaults.name, existingLayers);
      const nextId = createLayerId(kind, nextName);
      return {
        ...defaults,
        id: nextId,
        name: nextName,
      } satisfies SubliminalLayer;
    }
  }
}

function buildLayerFromPreset(
  kind: LayerKind,
  presetId: string,
  existingLayers: Layer[],
  catalog: PresetCatalog | null,
  createLayerId: LayerIdFactory,
) {
  switch (kind) {
    case "noise": {
      const preset = catalog?.noise_presets.find((candidate) => candidate.id === presetId);
      if (!preset) {
        return null;
      }

      const defaults = createLayerFactoryDefaults("noise", catalog);
      const nextName = uniqueLayerName(preset.name, existingLayers);
      const nextId = createLayerId(kind, nextName);
      return {
        ...defaults,
        ...preset.settings,
        id: nextId,
        name: nextName,
      } satisfies NoiseLayer;
    }
    case "binaural": {
      const preset = catalog?.binaural_presets.find((candidate) => candidate.id === presetId);
      if (!preset) {
        return null;
      }

      const defaults = createLayerFactoryDefaults("binaural", catalog);
      const nextName = uniqueLayerName(preset.name, existingLayers);
      const nextId = createLayerId(kind, nextName);
      return {
        ...defaults,
        ...preset.settings,
        id: nextId,
        name: nextName,
      } satisfies BinauralLayer;
    }
    case "subliminal": {
      const preset = catalog?.subliminal_presets.find((candidate) => candidate.id === presetId);
      if (!preset) {
        return null;
      }

      const defaults = createLayerFactoryDefaults("subliminal", catalog);
      const nextName = uniqueLayerName(preset.name, existingLayers);
      const nextId = createLayerId(kind, nextName);
      return {
        ...defaults,
        ...preset.settings,
        id: nextId,
        name: nextName,
      } satisfies SubliminalLayer;
    }
  }
}

function uniqueLayerName(baseName: string, existingLayers: Layer[]) {
  const existingNames = new Set(existingLayers.map((layer) => layer.name.toLowerCase()));
  if (!existingNames.has(baseName.toLowerCase())) {
    return baseName;
  }

  let suffix = 2;
  while (existingNames.has(`${baseName} ${suffix}`.toLowerCase())) {
    suffix += 1;
  }

  return `${baseName} ${suffix}`;
}

function uniqueCopyName(baseName: string, existingLayers: Layer[]) {
  const copyBase = `${baseName} Copy`;
  const existingNames = new Set(existingLayers.map((layer) => layer.name.toLowerCase()));
  if (!existingNames.has(copyBase.toLowerCase())) {
    return copyBase;
  }

  let suffix = 2;
  while (existingNames.has(`${copyBase} ${suffix}`.toLowerCase())) {
    suffix += 1;
  }

  return `${copyBase} ${suffix}`;
}

function defaultLayerIdFactory(kind: LayerKind, name: string) {
  return `layer-${kind}-${slugify(name)}-${idToken()}`;
}

function idToken() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().slice(0, 8);
  }

  return Math.random().toString(36).slice(2, 10);
}

function resolveSelectedLayerId(
  nextLayers: Layer[],
  currentSelectedLayerId: string,
  fallbackLayerId: string,
) {
  return nextLayers.some((layer) => layer.id === currentSelectedLayerId)
    ? currentSelectedLayerId
    : fallbackLayerId;
}

function clampIndex(value: number, maxIndex: number) {
  return Math.min(maxIndex, Math.max(0, value));
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32) || "layer";
}
