import assert from "node:assert/strict";
import { test } from "node:test";
import { InspectorNavigator } from "./inspector/InspectorNavigator";
import { buildInspectorViewModel } from "../lib/inspectorViewModel";
import { createNoiseLayer } from "../test/fixtures/sessionFixtures";
import {
  click,
  findButtonByText,
  renderComponent,
  treeIncludesText,
} from "../test/reactTree";

test("InspectorNavigator routes filter, focus and reset actions", () => {
  const sectionFilters: string[] = [];
  const focusedSections: string[] = [];
  const commands: string[] = [];
  const viewModel = buildInspectorViewModel({
    layer: createNoiseLayer(),
    boundPresetName: "Brown Noise",
    sectionFilter: "all",
    focusedSectionId: null,
  });

  const tree = renderComponent(InspectorNavigator, {
    viewModel,
    sectionFilter: "all",
    onSetSectionFilter: (filter) => sectionFilters.push(filter),
    onFocusSection: (sectionId) => focusedSections.push(sectionId),
    onResetSectionView: () => commands.push("reset"),
  });

  click(findButtonByText(tree, "Modulation"));
  click(findButtonByText(tree, "Noise Wobble"));

  const resetTree = renderComponent(InspectorNavigator, {
    viewModel: buildInspectorViewModel({
      layer: createNoiseLayer(),
      boundPresetName: "Brown Noise",
      sectionFilter: "modulation",
      focusedSectionId: "noise_wobble",
    }),
    sectionFilter: "modulation",
    onSetSectionFilter: (filter) => sectionFilters.push(filter),
    onFocusSection: (sectionId) => focusedSections.push(sectionId),
    onResetSectionView: () => commands.push("reset"),
  });
  click(findButtonByText(resetTree, "Show All Sections"));

  assert.deepEqual(sectionFilters, ["modulation"]);
  assert.deepEqual(focusedSections, ["noise_wobble"]);
  assert.deepEqual(commands, ["reset"]);
  assert.equal(treeIncludesText(tree, "Brown Noise"), true);
});
