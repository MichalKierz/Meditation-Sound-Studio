import type { Layer, Session } from "../types/session";
import { getLayerKindLabel } from "../types/session";

export type LayerStackKindFilter = "all" | Layer["kind"];

export type LayerStackStatusFilter =
  | "all"
  | "enabled"
  | "muted"
  | "solo"
  | "bypassed"
  | "needs_source";

export interface LayerStackViewEntry {
  layer: Layer;
  sessionIndex: number;
}

export interface LayerStackViewModel {
  visibleEntries: LayerStackViewEntry[];
  visibleLayerIds: string[];
  filtersActive: boolean;
  visibleCount: number;
  totalCount: number;
  hiddenCount: number;
  kindCounts: Record<Layer["kind"], number>;
  statusCounts: Record<Exclude<LayerStackStatusFilter, "all">, number>;
  visibleStatusCounts: Record<Exclude<LayerStackStatusFilter, "all">, number>;
  selectedLayerVisible: boolean;
  selectedLayerName: string | null;
}

interface BuildLayerStackViewModelInput {
  session: Session;
  selectedLayerId: string;
  searchQuery: string;
  kindFilter: LayerStackKindFilter;
  statusFilter: LayerStackStatusFilter;
}

export function buildLayerStackViewModel({
  session,
  selectedLayerId,
  searchQuery,
  kindFilter,
  statusFilter,
}: BuildLayerStackViewModelInput): LayerStackViewModel {
  const normalizedSearchQuery = normalizeSearchQuery(searchQuery);
  const visibleEntries = session.layers.reduce<LayerStackViewEntry[]>(
    (entries, layer, sessionIndex) => {
      if (
        matchesLayerFilters(
          layer,
          normalizedSearchQuery,
          kindFilter,
          statusFilter,
        )
      ) {
        entries.push({
          layer,
          sessionIndex,
        });
      }

      return entries;
    },
    [],
  );
  const visibleLayers = visibleEntries.map((entry) => entry.layer);

  const selectedLayer = session.layers.find((layer) => layer.id === selectedLayerId) ?? null;
  const filtersActive =
    normalizedSearchQuery.length > 0 || kindFilter !== "all" || statusFilter !== "all";

  return {
    visibleEntries,
    visibleLayerIds: visibleLayers.map((layer) => layer.id),
    filtersActive,
    visibleCount: visibleLayers.length,
    totalCount: session.layers.length,
    hiddenCount: session.layers.length - visibleLayers.length,
    kindCounts: countLayersByKind(session.layers),
    statusCounts: countLayersByStatus(session.layers),
    visibleStatusCounts: countLayersByStatus(visibleLayers),
    selectedLayerVisible: visibleEntries.some(
      (entry) => entry.layer.id === selectedLayerId,
    ),
    selectedLayerName: selectedLayer?.name ?? null,
  };
}

export function describeLayerForStack(layer: Layer) {
  switch (layer.kind) {
    case "noise":
      return `Alpha ${layer.alpha.toFixed(2)} / movement ${Math.round(layer.movement_amount)}% / width ${Math.round(layer.stereo_width)}%`;
    case "binaural":
      return `Beat ${layer.beat_frequency_hz.toFixed(1)} Hz / carrier ${Math.round(layer.carrier_frequency_hz)} Hz / harmonics ${Math.round(layer.harmonics_amount)}%`;
    case "subliminal":
      return layer.source
        ? `${layer.source.file_name} / loop ${layer.loop_settings.enabled ? "on" : "off"} / wobble ${Math.round(layer.wobble.depth)}%`
        : `No source loaded / loop ${layer.loop_settings.enabled ? "on" : "off"} / pan ${Math.round(layer.pan)}%`;
  }
}

function buildLayerSearchDocument(layer: Layer) {
  return normalizeSearchQuery(
    [layer.name, getLayerKindLabel(layer.kind), describeLayerForStack(layer)].join(" "),
  );
}

function matchesLayerFilters(
  layer: Layer,
  normalizedSearchQuery: string,
  kindFilter: LayerStackKindFilter,
  statusFilter: LayerStackStatusFilter,
) {
  if (kindFilter !== "all" && layer.kind !== kindFilter) {
    return false;
  }

  if (!matchesLayerStatusFilter(layer, statusFilter)) {
    return false;
  }

  if (!normalizedSearchQuery) {
    return true;
  }

  return buildLayerSearchDocument(layer).includes(normalizedSearchQuery);
}

function normalizeSearchQuery(value: string) {
  return value.trim().toLowerCase();
}

function matchesLayerStatusFilter(layer: Layer, statusFilter: LayerStackStatusFilter) {
  switch (statusFilter) {
    case "all":
      return true;
    case "enabled":
      return layer.enabled;
    case "muted":
      return layer.mute;
    case "solo":
      return layer.solo;
    case "bypassed":
      return layer.bypass;
    case "needs_source":
      return layer.kind === "subliminal" && layer.enabled && !layer.source;
  }
}

function countLayersByKind(layers: Layer[]) {
  return layers.reduce(
    (counts, layer) => {
      counts[layer.kind] += 1;
      return counts;
    },
    {
      noise: 0,
      binaural: 0,
      subliminal: 0,
    } satisfies Record<Layer["kind"], number>,
  );
}

function countLayersByStatus(layers: Layer[]) {
  return {
    enabled: layers.filter((layer) => layer.enabled).length,
    muted: layers.filter((layer) => layer.mute).length,
    solo: layers.filter((layer) => layer.solo).length,
    bypassed: layers.filter((layer) => layer.bypass).length,
    needs_source: layers.filter(
      (layer) => layer.kind === "subliminal" && layer.enabled && !layer.source,
    ).length,
  } satisfies Record<Exclude<LayerStackStatusFilter, "all">, number>;
}
