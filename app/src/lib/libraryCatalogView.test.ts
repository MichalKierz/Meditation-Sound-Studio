import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildLibraryCatalogViewModel,
} from "./libraryCatalogView";
import {
  createNoiseLayer,
  createPresetCatalog,
} from "../test/fixtures/sessionFixtures";

test("buildLibraryCatalogViewModel filters presets by selected layer scope and tracks the bound preset", () => {
  const catalog = createPresetCatalog();
  const selectedLayer = createNoiseLayer({
    name: "Main Noise",
    preset_id: "brown",
  });

  const viewModel = buildLibraryCatalogViewModel({
    presetCatalog: catalog,
    selectedLayer,
    searchQuery: "pink",
    contentFilter: "all",
    presetFilter: "selected_layer",
  });

  assert.equal(viewModel.filtersActive, true);
  assert.equal(viewModel.totalTemplateCount, 2);
  assert.equal(viewModel.totalPresetCount, 21);
  assert.equal(viewModel.visibleTemplateCount, 0);
  assert.equal(viewModel.visiblePresetCount, 2);
  assert.equal(viewModel.selectedLayerName, "Main Noise");
  assert.equal(viewModel.selectedLayerKind, "noise");
  assert.equal(viewModel.selectedLayerBoundPresetName, "Brown Noise");
  assert.equal(viewModel.selectedLayerHasCompatiblePresets, true);
  assert.deepEqual(viewModel.presetCounts, {
    all: 21,
    selected_layer: 10,
    noise: 10,
    binaural: 10,
    subliminal: 1,
  });
  assert.deepEqual(viewModel.visiblePresets.map((preset) => preset.id), ["pink", "velvet"]);
  assert.equal(viewModel.visiblePresets[0].canApplyToSelectedLayer, true);
  assert.equal(viewModel.visiblePresets[0].isBoundToSelectedLayer, false);
});

test("buildLibraryCatalogViewModel can isolate templates and surface incompatible preset hints", () => {
  const catalog = createPresetCatalog();
  const selectedLayer = createNoiseLayer();

  const templateViewModel = buildLibraryCatalogViewModel({
    presetCatalog: catalog,
    selectedLayer,
    searchQuery: "focus",
    contentFilter: "templates",
    presetFilter: "all",
  });

  assert.equal(templateViewModel.visibleTemplateCount, 1);
  assert.equal(templateViewModel.visiblePresetCount, 0);
  assert.deepEqual(
    templateViewModel.visibleTemplates.map((template) => template.id),
    ["focus-lattice"],
  );

  const presetViewModel = buildLibraryCatalogViewModel({
    presetCatalog: catalog,
    selectedLayer,
    searchQuery: "theta",
    contentFilter: "presets",
    presetFilter: "all",
  });

  assert.equal(presetViewModel.visiblePresetCount, 2);
  assert.deepEqual(
    presetViewModel.visiblePresets.map((preset) => preset.kind),
    ["binaural", "binaural"],
  );
  assert.equal(
    presetViewModel.visiblePresets.every((preset) => !preset.canApplyToSelectedLayer),
    true,
  );
  assert.equal(
    presetViewModel.visiblePresets.every(
      (preset) => preset.applyHint === "Select a Binaural layer to apply this preset directly.",
    ),
    true,
  );
});
