import type { Layer, Session } from "../types/session";

export interface SimpleLayerStatus {
  label: string;
  canPreview: boolean;
}

export interface SimpleLayerItem {
  id: string;
  title: string;
  status: SimpleLayerStatus;
  note: string | null;
}

export interface SimpleLayerSection {
  kind: Layer["kind"];
  label: string;
  summary: string;
  addLabel: string;
  emptyLabel: string;
  layers: SimpleLayerItem[];
}

export interface SimpleSessionViewModel {
  sections: {
    noise: SimpleLayerSection;
    binaural: SimpleLayerSection;
    subliminal: SimpleLayerSection;
  };
}

interface BuildSimpleSessionViewModelOptions {
  session: Session;
}

export function buildSimpleSessionViewModel({
  session,
}: BuildSimpleSessionViewModelOptions): SimpleSessionViewModel {
  const noiseLayers = session.layers.filter((layer) => layer.kind === "noise");
  const binauralLayers = session.layers.filter((layer) => layer.kind === "binaural");
  const subliminalLayers = session.layers.filter((layer) => layer.kind === "subliminal");

  return {
    sections: {
      noise: buildLayerSection("noise", "Noise", noiseLayers),
      binaural: buildLayerSection("binaural", "Binaural Beats", binauralLayers),
      subliminal: buildLayerSection("subliminal", "Audio Loops", subliminalLayers),
    },
  };
}

function buildLayerSection(
  kind: Layer["kind"],
  label: string,
  layers: Layer[],
): SimpleLayerSection {
  const layerItems = layers.map((layer, index) => buildLayerItem(layer, index));

  return {
    kind,
    label,
    summary: buildSectionSummary(layerItems),
    addLabel: buildAddLabel(kind),
    emptyLabel: buildEmptyLabel(kind),
    layers: layerItems,
  };
}

function buildLayerItem(layer: Layer, index: number): SimpleLayerItem {
  return {
    id: layer.id,
    title: buildFallbackLayerName(layer.kind, index),
    status: resolveLayerStatus(layer),
    note: buildLayerNote(layer),
  };
}

function resolveLayerStatus(layer: Layer): SimpleLayerStatus {
  if (!layer.enabled) {
    return { label: "Disabled", canPreview: false };
  }

  if (layer.mute) {
    return { label: "Muted", canPreview: false };
  }

  if (layer.bypass) {
    return { label: "Bypassed", canPreview: false };
  }

  if (layer.kind === "subliminal" && !layer.source) {
    return { label: "Waiting For File", canPreview: false };
  }

  return { label: "Active", canPreview: true };
}

function buildLayerNote(layer: Layer) {
  if (layer.kind !== "subliminal") {
    return null;
  }

  if (!layer.source) {
    return "No audio file loaded yet.";
  }

  return `${layer.source.file_name} / ${layer.source.channels} ch / ${Math.round(layer.source.duration_seconds)} s`;
}

function buildSectionSummary(layers: SimpleLayerItem[]) {
  if (!layers.length) {
    return "No Layers";
  }

  const parts = [`${layers.length} ${layers.length === 1 ? "Layer" : "Layers"}`];
  const activeCount = layers.filter((layer) => layer.status.canPreview).length;
  const waitingCount = layers.filter((layer) => layer.status.label === "Waiting For File").length;

  parts.push(`${activeCount} Active`);
  if (waitingCount > 0) {
    parts.push(`${waitingCount} Waiting`);
  }

  return parts.join(" / ");
}

function buildAddLabel(kind: Layer["kind"]) {
  switch (kind) {
    case "noise":
      return "Add Noise Layer";
    case "binaural":
      return "Add Binaural Layer";
    case "subliminal":
      return "Add Audio Loop";
  }
}

function buildEmptyLabel(kind: Layer["kind"]) {
  switch (kind) {
    case "noise":
      return "No noise layers added yet.";
    case "binaural":
      return "No binaural layers added yet.";
    case "subliminal":
      return "No audio loops added yet.";
  }
}

function buildFallbackLayerName(kind: Layer["kind"], index: number) {
  switch (kind) {
    case "noise":
      return `Noise ${index + 1}`;
    case "binaural":
      return `Binaural ${index + 1}`;
    case "subliminal":
      return `Audio Loop ${index + 1}`;
  }
}
