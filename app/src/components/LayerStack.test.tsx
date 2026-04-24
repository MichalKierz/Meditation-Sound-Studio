import assert from "node:assert/strict";
import { test } from "node:test";
import { LayerStack } from "./LayerStack";
import type { LayerBulkAction } from "../lib/layerBulkActions";
import {
  buildLayerStackViewModel,
  type LayerStackKindFilter,
  type LayerStackStatusFilter,
} from "../lib/layerStackView";
import {
  createBinauralLayer,
  createNoiseLayer,
  createSession,
  createSubliminalLayer,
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

test("LayerStack exposes duplicate and remove actions for each visible layer", () => {
  const session = createSession({
    layers: [createNoiseLayer(), createBinauralLayer()],
  });
  const duplicated: string[] = [];
  const removed: string[] = [];
  const movedUp: string[] = [];
  const movedDown: string[] = [];

  const tree = renderComponent(LayerStack, createLayerStackProps(session, {
    onDuplicateLayer: (layerId) => duplicated.push(layerId),
    onDeleteLayer: (layerId) => removed.push(layerId),
    onMoveLayerUp: (layerId) => movedUp.push(layerId),
    onMoveLayerDown: (layerId) => movedDown.push(layerId),
  }));

  const duplicateButtons = findAllButtonsByText(tree, "Duplicate");
  const removeButtons = findAllButtonsByText(tree, "Remove");
  const moveUpButtons = findAllButtonsByText(tree, "Move Up");
  const moveDownButtons = findAllButtonsByText(tree, "Move Down");

  assert.equal(duplicateButtons.length, 2);
  assert.equal(removeButtons.length, 2);
  assert.equal(moveUpButtons.length, 2);
  assert.equal(moveDownButtons.length, 2);

  click(duplicateButtons[0]);
  click(moveDownButtons[0]);
  click(moveUpButtons[1]);
  click(removeButtons[0]);

  assert.deepEqual(duplicated, ["layer-noise-main"]);
  assert.deepEqual(movedDown, ["layer-noise-main"]);
  assert.deepEqual(movedUp, ["layer-binaural-main"]);
  assert.deepEqual(removed, ["layer-noise-main"]);
});

test("LayerStack disables reorder controls when filters are active", () => {
  const session = createSession({
    layers: [createNoiseLayer(), createBinauralLayer()],
  });

  const tree = renderComponent(LayerStack, createLayerStackProps(session, {
    searchQuery: "theta",
    kindFilter: "all",
    statusFilter: "all",
    canReorderVisibleStack: false,
  }));

  const dragButton = findAllButtonsByText(tree, "Drag")[0];
  const moveUpButton = findAllButtonsByText(tree, "Move Up")[0];
  const moveDownButton = findAllButtonsByText(tree, "Move Down")[0];

  assert.equal(treeIncludesText(tree, "Reordering is temporarily locked"), true);
  assert.equal(dragButton.props.disabled, true);
  assert.equal(moveUpButton.props.disabled, true);
  assert.equal(moveDownButton.props.disabled, true);
});

test("LayerStack routes search and filter toolbar actions", () => {
  const session = createSession({
    layers: [createNoiseLayer(), createBinauralLayer(), createSubliminalLayer()],
  });
  const searchQueries: string[] = [];
  const kindFilters: LayerStackKindFilter[] = [];
  const statusFilters: LayerStackStatusFilter[] = [];
  const commands: string[] = [];

  const tree = renderComponent(LayerStack, createLayerStackProps(session, {
    onSearchQueryChange: (query) => searchQueries.push(query),
    onSetKindFilter: (filter) => kindFilters.push(filter),
    onSetStatusFilter: (filter) => statusFilters.push(filter),
    onResetFilters: () => commands.push("reset"),
    searchQuery: "brown",
    kindFilter: "all",
    statusFilter: "all",
  }));

  changeValue(findControlByLabel(tree, "Find Layer"), "theta");
  click(findButtonByText(tree, "Noise"));
  click(findButtonByText(tree, "Needs Source"));
  click(findButtonByText(tree, "Reset Filters"));

  assert.deepEqual(searchQueries, ["theta"]);
  assert.deepEqual(kindFilters, ["noise"]);
  assert.deepEqual(statusFilters, ["needs_source"]);
  assert.deepEqual(commands, ["reset"]);
});

test("LayerStack can reveal the selected layer when filters hide it", () => {
  const session = createSession({
    layers: [createNoiseLayer(), createBinauralLayer(), createSubliminalLayer()],
  });
  const commands: string[] = [];

  const tree = renderComponent(LayerStack, createLayerStackProps(session, {
    selectedLayerId: "layer-binaural-main",
    searchQuery: "brown",
    kindFilter: "noise",
    statusFilter: "all",
    onRevealSelectedLayer: () => commands.push("reveal"),
  }));

  assert.equal(treeIncludesText(tree, "is hidden by the active filters"), true);
  click(findButtonByText(tree, "Reveal Selected Layer"));
  assert.deepEqual(commands, ["reveal"]);
});

test("LayerStack shows empty filtered state and allows reset", () => {
  const session = createSession({
    layers: [createNoiseLayer()],
  });
  const commands: string[] = [];

  const tree = renderComponent(LayerStack, createLayerStackProps(session, {
    searchQuery: "missing",
    kindFilter: "binaural",
    statusFilter: "solo",
    onResetFilters: () => commands.push("reset"),
  }));

  assert.equal(treeIncludesText(tree, "No layers match the current filters."), true);
  click(findButtonByText(tree, "Show Full Stack"));
  assert.deepEqual(commands, ["reset"]);
});

test("LayerStack routes bulk edit commands to current visible selection", () => {
  const session = createSession({
    layers: [createNoiseLayer(), createBinauralLayer(), createSubliminalLayer()],
  });
  const bulkCalls: Array<{ layerIds: string[]; action: LayerBulkAction }> = [];

  const tree = renderComponent(LayerStack, createLayerStackProps(session, {
    kindFilter: "noise",
    onApplyBulkAction: (layerIds, action) => bulkCalls.push({ layerIds, action }),
  }));

  assert.equal(
    treeIncludesText(tree, "Bulk actions currently target only the filtered view"),
    true,
  );

  click(findButtonByText(tree, "Mute Visible"));
  click(findButtonByText(tree, "Solo Visible Only"));
  click(findButtonByText(tree, "Bypass Visible"));

  assert.deepEqual(bulkCalls, [
    {
      layerIds: ["layer-noise-main"],
      action: "mute_visible",
    },
    {
      layerIds: ["layer-noise-main"],
      action: "solo_visible_only",
    },
    {
      layerIds: ["layer-noise-main"],
      action: "bypass_visible",
    },
  ]);
});

function createLayerStackProps(
  session: ReturnType<typeof createSession>,
  overrides: Partial<LayerStackPropsFixture> = {},
) {
  const selectedLayerId = overrides.selectedLayerId ?? session.layers[0].id;
  const searchQuery = overrides.searchQuery ?? "";
  const kindFilter = overrides.kindFilter ?? "all";
  const statusFilter = overrides.statusFilter ?? "all";
  const viewModel = buildLayerStackViewModel({
    session,
    selectedLayerId,
    searchQuery,
    kindFilter,
    statusFilter,
  });

  return {
    selectedLayerId,
    canDeleteLayers: overrides.canDeleteLayers ?? true,
    searchQuery,
    kindFilter,
    statusFilter,
    viewModel,
    draggingLayerId: overrides.draggingLayerId ?? null,
    dropTarget: overrides.dropTarget ?? null,
    canReorderVisibleStack: overrides.canReorderVisibleStack ?? !viewModel.filtersActive,
    onSearchQueryChange: overrides.onSearchQueryChange ?? (() => undefined),
    onSetKindFilter: overrides.onSetKindFilter ?? (() => undefined),
    onSetStatusFilter: overrides.onSetStatusFilter ?? (() => undefined),
    onResetFilters: overrides.onResetFilters ?? (() => undefined),
    onRevealSelectedLayer: overrides.onRevealSelectedLayer ?? (() => undefined),
    onApplyBulkAction: overrides.onApplyBulkAction ?? (() => undefined),
    onSelectLayer: overrides.onSelectLayer ?? (() => undefined),
    onDuplicateLayer: overrides.onDuplicateLayer ?? (() => undefined),
    onDeleteLayer: overrides.onDeleteLayer ?? (() => undefined),
    onMoveLayerUp: overrides.onMoveLayerUp ?? (() => undefined),
    onMoveLayerDown: overrides.onMoveLayerDown ?? (() => undefined),
    onSetLayerFlag: overrides.onSetLayerFlag ?? (() => undefined),
    onSetLayerGain: overrides.onSetLayerGain ?? (() => undefined),
    onStartDraggingLayer: overrides.onStartDraggingLayer ?? (() => undefined),
    onDragOverLayer: overrides.onDragOverLayer ?? (() => undefined),
    onDropOnLayer: overrides.onDropOnLayer ?? (() => undefined),
    onClearDragState: overrides.onClearDragState ?? (() => undefined),
  };
}

interface LayerStackPropsFixture {
  selectedLayerId: string;
  canDeleteLayers: boolean;
  searchQuery: string;
  kindFilter: LayerStackKindFilter;
  statusFilter: LayerStackStatusFilter;
  draggingLayerId: string | null;
  dropTarget: {
    layerId: string;
    position: "before" | "after";
  } | null;
  canReorderVisibleStack: boolean;
  onSearchQueryChange: (query: string) => void;
  onSetKindFilter: (filter: LayerStackKindFilter) => void;
  onSetStatusFilter: (filter: LayerStackStatusFilter) => void;
  onResetFilters: () => void;
  onRevealSelectedLayer: () => void;
  onApplyBulkAction: (layerIds: string[], action: LayerBulkAction) => void;
  onSelectLayer: (layerId: string) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onMoveLayerUp: (layerId: string) => void;
  onMoveLayerDown: (layerId: string) => void;
  onSetLayerFlag: (
    layerId: string,
    flag: "enabled" | "mute" | "solo" | "bypass",
    value: boolean,
  ) => void;
  onSetLayerGain: (layerId: string, nextGain: number) => void;
  onStartDraggingLayer: (event: unknown, layerId: string) => void;
  onDragOverLayer: (event: unknown, layerId: string) => void;
  onDropOnLayer: (event: unknown, layerId: string) => void;
  onClearDragState: () => void;
}
