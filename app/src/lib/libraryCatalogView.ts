import { findBoundPresetForLayer } from "./sessionPresets";
import type {
  Layer,
  LayerPresetDefinition,
  PresetCatalog,
  SessionTemplateSummary,
} from "../types/session";
import { getLayerKindLabel } from "../types/session";

export type LibraryCatalogContentFilter = "all" | "templates" | "presets";
export type LibraryCatalogPresetFilter = "all" | "selected_layer" | Layer["kind"];

export interface LibraryTemplateCatalogEntry {
  id: string;
  name: string;
  description: string;
  accentHex: string;
  recommendedDurationMinutes: number;
  tags: string[];
}

export interface LibraryPresetCatalogEntry {
  id: string;
  kind: Layer["kind"];
  kindLabel: string;
  name: string;
  description: string;
  accentHex: string;
  isBoundToSelectedLayer: boolean;
  canApplyToSelectedLayer: boolean;
  applyHint: string;
}

export interface LibraryCatalogViewModel {
  filtersActive: boolean;
  searchQueryNormalized: string;
  totalTemplateCount: number;
  totalPresetCount: number;
  visibleTemplateCount: number;
  visiblePresetCount: number;
  hiddenTemplateCount: number;
  hiddenPresetCount: number;
  contentCounts: Record<LibraryCatalogContentFilter, number>;
  presetCounts: Record<LibraryCatalogPresetFilter, number>;
  selectedLayerName: string | null;
  selectedLayerKind: Layer["kind"] | null;
  selectedLayerKindLabel: string | null;
  selectedLayerBoundPresetName: string | null;
  selectedLayerHasCompatiblePresets: boolean;
  visibleTemplates: LibraryTemplateCatalogEntry[];
  visiblePresets: LibraryPresetCatalogEntry[];
}

interface BuildLibraryCatalogViewModelInput {
  presetCatalog: PresetCatalog | null;
  selectedLayer: Layer | null;
  searchQuery: string;
  contentFilter: LibraryCatalogContentFilter;
  presetFilter: LibraryCatalogPresetFilter;
}

export function buildLibraryCatalogViewModel({
  presetCatalog,
  selectedLayer,
  searchQuery,
  contentFilter,
  presetFilter,
}: BuildLibraryCatalogViewModelInput): LibraryCatalogViewModel {
  const normalizedSearchQuery = normalizeSearchQuery(searchQuery);
  const templates = (presetCatalog?.session_templates ?? []).map((template) =>
    toTemplateCatalogEntry(template)
  );
  const presets = flattenPresetCatalog(presetCatalog, selectedLayer);
  const selectedLayerKind = selectedLayer?.kind ?? null;
  const selectedLayerBoundPreset = selectedLayer
    ? findBoundPresetForLayer(selectedLayer, presetCatalog)
    : null;

  const visibleTemplates =
    contentFilter === "presets"
      ? []
      : templates.filter((template) =>
          matchesSearchDocument(
            buildTemplateSearchDocument(template),
            normalizedSearchQuery,
          )
        );

  const visiblePresets =
    contentFilter === "templates"
      ? []
      : presets.filter(
          (preset) =>
            matchesPresetFilter(preset.kind, presetFilter, selectedLayerKind) &&
            matchesSearchDocument(
              buildPresetSearchDocument(preset),
              normalizedSearchQuery,
            ),
        );

  return {
    filtersActive:
      normalizedSearchQuery.length > 0 ||
      contentFilter !== "all" ||
      presetFilter !== "selected_layer",
    searchQueryNormalized: normalizedSearchQuery,
    totalTemplateCount: templates.length,
    totalPresetCount: presets.length,
    visibleTemplateCount: visibleTemplates.length,
    visiblePresetCount: visiblePresets.length,
    hiddenTemplateCount: templates.length - visibleTemplates.length,
    hiddenPresetCount: presets.length - visiblePresets.length,
    contentCounts: {
      all: templates.length + presets.length,
      templates: templates.length,
      presets: presets.length,
    },
    presetCounts: {
      all: presets.length,
      selected_layer: selectedLayerKind
        ? presets.filter((preset) => preset.kind === selectedLayerKind).length
        : 0,
      noise: presets.filter((preset) => preset.kind === "noise").length,
      binaural: presets.filter((preset) => preset.kind === "binaural").length,
      subliminal: presets.filter((preset) => preset.kind === "subliminal").length,
    },
    selectedLayerName: selectedLayer?.name ?? null,
    selectedLayerKind,
    selectedLayerKindLabel: selectedLayerKind ? getLayerKindLabel(selectedLayerKind) : null,
    selectedLayerBoundPresetName: selectedLayerBoundPreset?.name ?? null,
    selectedLayerHasCompatiblePresets: Boolean(
      selectedLayerKind && presets.some((preset) => preset.kind === selectedLayerKind),
    ),
    visibleTemplates,
    visiblePresets,
  };
}

function toTemplateCatalogEntry(
  template: SessionTemplateSummary,
): LibraryTemplateCatalogEntry {
  return {
    id: template.id,
    name: template.name,
    description: template.description,
    accentHex: template.accent_hex,
    recommendedDurationMinutes: template.recommended_duration_minutes,
    tags: template.tags,
  };
}

function flattenPresetCatalog(
  presetCatalog: PresetCatalog | null,
  selectedLayer: Layer | null,
) {
  return [
    ...(presetCatalog?.noise_presets ?? []).map((preset) =>
      toPresetCatalogEntry("noise", preset, selectedLayer)
    ),
    ...(presetCatalog?.binaural_presets ?? []).map((preset) =>
      toPresetCatalogEntry("binaural", preset, selectedLayer)
    ),
    ...(presetCatalog?.subliminal_presets ?? []).map((preset) =>
      toPresetCatalogEntry("subliminal", preset, selectedLayer)
    ),
  ];
}

function toPresetCatalogEntry(
  kind: Layer["kind"],
  preset: LayerPresetDefinition,
  selectedLayer: Layer | null,
): LibraryPresetCatalogEntry {
  const kindLabel = getLayerKindLabel(kind);
  const canApplyToSelectedLayer = selectedLayer?.kind === kind;

  return {
    id: preset.id,
    kind,
    kindLabel,
    name: preset.name,
    description: preset.description,
    accentHex: preset.accent_hex,
    isBoundToSelectedLayer:
      canApplyToSelectedLayer && selectedLayer?.preset_id === preset.id,
    canApplyToSelectedLayer,
    applyHint: buildPresetApplyHint(kindLabel, selectedLayer, canApplyToSelectedLayer),
  };
}

function buildPresetApplyHint(
  kindLabel: string,
  selectedLayer: Layer | null,
  canApplyToSelectedLayer: boolean,
) {
  if (!selectedLayer) {
    return "Select a layer to apply presets directly.";
  }

  if (canApplyToSelectedLayer) {
    return `Apply directly to ${selectedLayer.name}.`;
  }

  return `Select a ${kindLabel} layer to apply this preset directly.`;
}

function matchesPresetFilter(
  presetKind: Layer["kind"],
  presetFilter: LibraryCatalogPresetFilter,
  selectedLayerKind: Layer["kind"] | null,
) {
  switch (presetFilter) {
    case "all":
      return true;
    case "selected_layer":
      return selectedLayerKind ? presetKind === selectedLayerKind : false;
    case "noise":
    case "binaural":
    case "subliminal":
      return presetKind === presetFilter;
  }
}

function buildTemplateSearchDocument(template: LibraryTemplateCatalogEntry) {
  return normalizeSearchQuery(
    [
      template.name,
      template.description,
      template.tags.join(" "),
      `${template.recommendedDurationMinutes} min`,
    ].join(" "),
  );
}

function buildPresetSearchDocument(preset: LibraryPresetCatalogEntry) {
  return normalizeSearchQuery(
    [preset.name, preset.description, preset.kindLabel, preset.kind].join(" "),
  );
}

function matchesSearchDocument(document: string, normalizedSearchQuery: string) {
  if (!normalizedSearchQuery) {
    return true;
  }

  return document.includes(normalizedSearchQuery);
}

function normalizeSearchQuery(value: string) {
  return value.trim().toLowerCase();
}
