import assert from "node:assert/strict";
import { test } from "node:test";
import { LibraryPanel } from "./LibraryPanel";
import { buildLibraryCatalogViewModel } from "../lib/libraryCatalogView";
import {
  createPresetCatalog,
  createProjectStorageSnapshot,
  createSession,
} from "../test/fixtures/sessionFixtures";
import { click, findButtonByText, renderComponent } from "../test/reactTree";

test("LibraryPanel routes quick-add actions to the layer creation handlers", () => {
  const session = createSession();
  const catalog = createPresetCatalog();
  const addedKinds: string[] = [];

  const tree = renderComponent(LibraryPanel, createLibraryPanelProps({
    session,
    catalog,
    onAddLayer: (kind) => addedKinds.push(kind),
  }));

  click(findButtonByText(tree, "Add Noise Bed"));
  click(findButtonByText(tree, "Add Binaural Pulse"));
  click(findButtonByText(tree, "Add Audio Loop"));

  assert.deepEqual(addedKinds, ["noise", "binaural", "subliminal"]);
});

test("LibraryPanel exposes session templates as actionable buttons", () => {
  const session = createSession();
  const catalog = createPresetCatalog();
  const appliedTemplates: string[] = [];
  const appliedPresets: string[] = [];
  const addedLayers: Array<{ kind: string; presetId: string }> = [];

  const tree = renderComponent(LibraryPanel, createLibraryPanelProps({
    session,
    catalog,
    onApplySessionTemplate: (templateId) => appliedTemplates.push(templateId),
    onApplyLayerPreset: (presetId) => appliedPresets.push(presetId),
    onAddLayerFromPreset: (kind, presetId) => addedLayers.push({ kind, presetId }),
  }));

  click(findButtonByText(tree, "Theta Immersive"));
  click(findButtonByText(tree, "Apply Brown Noise to Selected Layer"));
  click(findButtonByText(tree, "Add Pink Noise as New Layer"));

  assert.deepEqual(appliedTemplates, ["theta-immersive"]);
  assert.deepEqual(appliedPresets, ["brown"]);
  assert.deepEqual(addedLayers, [{ kind: "noise", presetId: "pink" }]);
});

function createLibraryPanelProps(
  overrides: Partial<LibraryPanelPropsFixture> & {
    session: ReturnType<typeof createSession>;
    catalog: ReturnType<typeof createPresetCatalog>;
  },
) {
  const selectedLayer = overrides.selectedLayer ?? overrides.session.layers[0];
  return {
    session: overrides.session,
    selectedLayerId: overrides.selectedLayerId ?? selectedLayer.id,
    lastState: overrides.lastState ?? createProjectStorageSnapshot(),
    catalogSearchQuery: overrides.catalogSearchQuery ?? "",
    catalogContentFilter: overrides.catalogContentFilter ?? "all",
    catalogPresetFilter: overrides.catalogPresetFilter ?? "selected_layer",
    catalogViewModel:
      overrides.catalogViewModel ??
      buildLibraryCatalogViewModel({
        presetCatalog: overrides.catalog,
        selectedLayer,
        searchQuery: overrides.catalogSearchQuery ?? "",
        contentFilter: overrides.catalogContentFilter ?? "all",
        presetFilter: overrides.catalogPresetFilter ?? "selected_layer",
      }),
    onAddLayer: overrides.onAddLayer ?? (() => undefined),
    onAddLayerFromPreset: overrides.onAddLayerFromPreset ?? (() => undefined),
    onSelectLayer: overrides.onSelectLayer ?? (() => undefined),
    onApplySessionTemplate: overrides.onApplySessionTemplate ?? (() => undefined),
    onApplyLayerPreset: overrides.onApplyLayerPreset ?? (() => undefined),
    onSaveLastState: overrides.onSaveLastState ?? (() => undefined),
    onRestoreLastState: overrides.onRestoreLastState ?? (() => undefined),
    onCatalogSearchQueryChange:
      overrides.onCatalogSearchQueryChange ?? (() => undefined),
    onSetCatalogContentFilter:
      overrides.onSetCatalogContentFilter ?? (() => undefined),
    onSetCatalogPresetFilter:
      overrides.onSetCatalogPresetFilter ?? (() => undefined),
    onResetCatalogFilters: overrides.onResetCatalogFilters ?? (() => undefined),
  };
}

interface LibraryPanelPropsFixture {
  selectedLayerId: string;
  selectedLayer: ReturnType<typeof createSession>["layers"][number];
  lastState: ReturnType<typeof createProjectStorageSnapshot>;
  catalogSearchQuery: string;
  catalogContentFilter: "all" | "templates" | "presets";
  catalogPresetFilter: "all" | "selected_layer" | "noise" | "binaural" | "subliminal";
  catalogViewModel: ReturnType<typeof buildLibraryCatalogViewModel>;
  onAddLayer: (kind: string) => void;
  onAddLayerFromPreset: (kind: string, presetId: string) => void;
  onSelectLayer: (layerId: string) => void;
  onApplySessionTemplate: (templateId: string) => void;
  onApplyLayerPreset: (presetId: string) => void;
  onSaveLastState: () => void;
  onRestoreLastState: () => void;
  onCatalogSearchQueryChange: (query: string) => void;
  onSetCatalogContentFilter: (filter: "all" | "templates" | "presets") => void;
  onSetCatalogPresetFilter: (
    filter: "all" | "selected_layer" | "noise" | "binaural" | "subliminal",
  ) => void;
  onResetCatalogFilters: () => void;
}
