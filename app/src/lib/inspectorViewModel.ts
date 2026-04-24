import type { Layer } from "../types/session";

export type InspectorSectionGroup = "core" | "modulation" | "source";
export type InspectorSectionFilter = "all" | InspectorSectionGroup;

export type InspectorSectionId =
  | "basics"
  | "noise_texture"
  | "noise_wobble"
  | "noise_brainwave"
  | "binaural_pulse"
  | "subliminal_source"
  | "subliminal_loop"
  | "subliminal_wobble";

export interface InspectorSectionDescriptor {
  id: InspectorSectionId;
  label: string;
  group: InspectorSectionGroup;
  status: string;
}

export interface InspectorSummaryCard {
  label: string;
  value: string;
  note: string;
}

export interface InspectorViewModel {
  sections: InspectorSectionDescriptor[];
  visibleSectionIds: InspectorSectionId[];
  groupCounts: Record<InspectorSectionFilter, number>;
  focusedSection: InspectorSectionDescriptor | null;
  filtersActive: boolean;
  hiddenSectionCount: number;
  summaryCards: InspectorSummaryCard[];
}

interface BuildInspectorViewModelInput {
  layer: Layer;
  boundPresetName: string | null;
  sectionFilter: InspectorSectionFilter;
  focusedSectionId: InspectorSectionId | null;
}

export function buildInspectorViewModel({
  layer,
  boundPresetName,
  sectionFilter,
  focusedSectionId,
}: BuildInspectorViewModelInput): InspectorViewModel {
  const sections = buildInspectorSections(layer);
  const focusedSection =
    sections.find((section) => section.id === focusedSectionId) ?? null;
  const visibleSections = focusedSection
    ? [focusedSection]
    : sectionFilter === "all"
      ? sections
      : sections.filter((section) => section.group === sectionFilter);

  return {
    sections,
    visibleSectionIds: visibleSections.map((section) => section.id),
    groupCounts: {
      all: sections.length,
      core: sections.filter((section) => section.group === "core").length,
      modulation: sections.filter((section) => section.group === "modulation").length,
      source: sections.filter((section) => section.group === "source").length,
    },
    focusedSection,
    filtersActive: sectionFilter !== "all" || focusedSection !== null,
    hiddenSectionCount: sections.length - visibleSections.length,
    summaryCards: buildInspectorSummaryCards(
      layer,
      boundPresetName,
      sectionFilter,
      focusedSection,
      visibleSections.length,
      sections.length,
    ),
  };
}

function buildInspectorSections(layer: Layer): InspectorSectionDescriptor[] {
  const basics = {
    id: "basics",
    label: "Basics",
    group: "core",
    status: layer.enabled ? "Live" : "Disabled",
  } satisfies InspectorSectionDescriptor;

  switch (layer.kind) {
    case "noise":
      return [
        basics,
        {
          id: "noise_texture",
          label: "Texture",
          group: "core",
          status: "Core tone",
        },
        {
          id: "noise_wobble",
          label: "Noise Wobble",
          group: "modulation",
          status: layer.wobble.enabled ? "Enabled" : "Prepared",
        },
        {
          id: "noise_brainwave",
          label: "Brainwave",
          group: "modulation",
          status: layer.brainwave.enabled ? "Enabled" : "Prepared",
        },
      ];
    case "binaural":
      return [
        basics,
        {
          id: "binaural_pulse",
          label: "Pulse Design",
          group: "core",
          status: "Carrier / beat",
        },
      ];
    case "subliminal":
      return [
        basics,
        {
          id: "subliminal_source",
          label: "Imported Loop",
          group: "source",
          status: layer.source ? "Loaded" : "Ready",
        },
        {
          id: "subliminal_loop",
          label: "Loop & Placement",
          group: "source",
          status: layer.loop_settings.enabled ? "Looping" : "One shot",
        },
        {
          id: "subliminal_wobble",
          label: "Subliminal Wobble",
          group: "modulation",
          status: layer.wobble.enabled ? "Enabled" : "Prepared",
        },
      ];
  }
}

function buildInspectorSummaryCards(
  layer: Layer,
  boundPresetName: string | null,
  sectionFilter: InspectorSectionFilter,
  focusedSection: InspectorSectionDescriptor | null,
  visibleSectionCount: number,
  totalSectionCount: number,
) {
  return [
    {
      label: "Preset Binding",
      value: boundPresetName ?? "Factory / custom",
      note: boundPresetName
        ? "This layer is still linked to a catalog preset."
        : "This layer uses factory settings or was adjusted manually.",
    },
    {
      label: "Mix State",
      value: `${layer.enabled ? "Enabled" : "Disabled"} / ${Math.round(layer.gain)}%`,
      note: `Mute ${layer.mute ? "on" : "off"} / Solo ${layer.solo ? "on" : "off"} / Bypass ${layer.bypass ? "on" : "off"}.`,
    },
    {
      label: "Inspector Focus",
      value: focusedSection
        ? focusedSection.label
        : sectionFilter === "all"
          ? "All Sections"
          : formatSectionFilterLabel(sectionFilter),
      note: `Showing ${visibleSectionCount}/${totalSectionCount} inspector sections.`,
    },
    buildLayerSpecificSummaryCard(layer),
  ];
}

function buildLayerSpecificSummaryCard(layer: Layer): InspectorSummaryCard {
  switch (layer.kind) {
    case "noise":
      return {
        label: "Stereo / Motion",
        value: `${Math.round(layer.stereo_width)}% / ${Math.round(layer.movement_amount)}%`,
        note: `Noise wobble ${layer.wobble.enabled ? "on" : "off"} / Brainwave ${layer.brainwave.enabled ? "on" : "off"}.`,
      };
    case "binaural":
      return {
        label: "Carrier / Beat",
        value: `${Math.round(layer.carrier_frequency_hz)} Hz / ${layer.beat_frequency_hz.toFixed(1)} Hz`,
        note: `Isochronic ${Math.round(layer.isochronic_depth)}% / Harmonics ${Math.round(layer.harmonics_amount)}%.`,
      };
    case "subliminal":
      return {
        label: "Source / Loop",
        value: layer.source ? layer.source.file_name : "No source loaded",
        note: `Loop ${layer.loop_settings.enabled ? "on" : "off"} / Width ${Math.round(layer.stereo_width)}% / Pan ${Math.round(layer.pan)}%.`,
      };
  }
}

export function formatSectionFilterLabel(filter: InspectorSectionFilter) {
  switch (filter) {
    case "all":
      return "All Controls";
    case "core":
      return "Core Controls";
    case "modulation":
      return "Modulation";
    case "source":
      return "Source / Loop";
  }
}
