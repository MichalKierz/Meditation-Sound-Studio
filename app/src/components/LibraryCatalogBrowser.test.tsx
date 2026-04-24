import assert from "node:assert/strict";
import { test } from "node:test";
import { LibraryCatalogBrowser } from "./LibraryCatalogBrowser";
import { buildLibraryCatalogViewModel } from "../lib/libraryCatalogView";
import {
  createNoiseLayer,
  createPresetCatalog,
} from "../test/fixtures/sessionFixtures";
import {
  changeValue,
  click,
  findAllButtonsByText,
  findButtonByText,
  findControlByLabel,
  renderComponent,
  treeIncludesText,
} from "../test/reactTree";

test("LibraryCatalogBrowser routes search, filters and catalog actions", () => {
  const catalog = createPresetCatalog();
  const selectedLayer = createNoiseLayer();
  const searchQueries: string[] = [];
  const contentFilters: string[] = [];
  const presetFilters: string[] = [];
  const commands: string[] = [];
  const appliedTemplates: string[] = [];
  const appliedPresets: string[] = [];
  const addedLayers: Array<{ kind: string; presetId: string }> = [];

  const tree = renderComponent(LibraryCatalogBrowser, {
    searchQuery: "",
    contentFilter: "all",
    presetFilter: "selected_layer",
    viewModel: buildLibraryCatalogViewModel({
      presetCatalog: catalog,
      selectedLayer,
      searchQuery: "",
      contentFilter: "all",
      presetFilter: "selected_layer",
    }),
    onSearchQueryChange: (query) => searchQueries.push(query),
    onSetContentFilter: (filter) => contentFilters.push(filter),
    onSetPresetFilter: (filter) => presetFilters.push(filter),
    onResetFilters: () => commands.push("reset"),
    onApplySessionTemplate: (templateId) => appliedTemplates.push(templateId),
    onApplyLayerPreset: (presetId) => appliedPresets.push(presetId),
    onAddLayerFromPreset: (kind, presetId) => addedLayers.push({ kind, presetId }),
  });

  changeValue(findControlByLabel(tree, "Search Catalog"), "pink");
  click(findButtonByText(tree, "Presets"));
  const noiseFilterButton = findAllButtonsByText(tree, "Noise").find(
    (button) =>
      typeof button.props["aria-pressed"] === "boolean" &&
      button.textContent.startsWith("Noise"),
  );
  assert.ok(noiseFilterButton);
  click(noiseFilterButton);
  click(findButtonByText(tree, "Theta Immersive"));
  click(findButtonByText(tree, "Apply Brown Noise to Selected Layer"));
  click(findButtonByText(tree, "Add Pink Noise as New Layer"));

  const resetTree = renderComponent(LibraryCatalogBrowser, {
    searchQuery: "pink",
    contentFilter: "all",
    presetFilter: "selected_layer",
    viewModel: buildLibraryCatalogViewModel({
      presetCatalog: catalog,
      selectedLayer,
      searchQuery: "pink",
      contentFilter: "all",
      presetFilter: "selected_layer",
    }),
    onSearchQueryChange: (query) => searchQueries.push(query),
    onSetContentFilter: (filter) => contentFilters.push(filter),
    onSetPresetFilter: (filter) => presetFilters.push(filter),
    onResetFilters: () => commands.push("reset"),
    onApplySessionTemplate: (templateId) => appliedTemplates.push(templateId),
    onApplyLayerPreset: (presetId) => appliedPresets.push(presetId),
    onAddLayerFromPreset: (kind, presetId) => addedLayers.push({ kind, presetId }),
  });
  click(findButtonByText(resetTree, "Reset Browser"));

  assert.deepEqual(searchQueries, ["pink"]);
  assert.deepEqual(contentFilters, ["presets"]);
  assert.deepEqual(presetFilters, ["noise"]);
  assert.deepEqual(commands, ["reset"]);
  assert.deepEqual(appliedTemplates, ["theta-immersive"]);
  assert.deepEqual(appliedPresets, ["brown"]);
  assert.deepEqual(addedLayers, [{ kind: "noise", presetId: "pink" }]);
});

test("LibraryCatalogBrowser shows an empty state when filters hide the whole catalog", () => {
  const catalog = createPresetCatalog();
  const selectedLayer = createNoiseLayer();
  const commands: string[] = [];

  const tree = renderComponent(LibraryCatalogBrowser, {
    searchQuery: "missing",
    contentFilter: "all",
    presetFilter: "selected_layer",
    viewModel: buildLibraryCatalogViewModel({
      presetCatalog: catalog,
      selectedLayer,
      searchQuery: "missing",
      contentFilter: "all",
      presetFilter: "selected_layer",
    }),
    onSearchQueryChange: () => undefined,
    onSetContentFilter: () => undefined,
    onSetPresetFilter: () => undefined,
    onResetFilters: () => commands.push("reset"),
    onApplySessionTemplate: () => undefined,
    onApplyLayerPreset: () => undefined,
    onAddLayerFromPreset: () => undefined,
  });

  assert.equal(treeIncludesText(tree, "No catalog items match the current browser filters."), true);
  click(findButtonByText(tree, "Show Full Catalog"));
  assert.deepEqual(commands, ["reset"]);
});
