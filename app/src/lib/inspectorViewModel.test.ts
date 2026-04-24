import assert from "node:assert/strict";
import { test } from "node:test";
import { buildInspectorViewModel } from "./inspectorViewModel";
import {
  createBinauralLayer,
  createNoiseLayer,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("buildInspectorViewModel exposes section groups and focused summaries for noise layers", () => {
  const layer = createNoiseLayer({
    wobble: {
      enabled: true,
      rate_hz: 6,
      depth: 38,
      phase_offset_degrees: 180,
    },
    brainwave: {
      enabled: false,
      rate_hz: 6,
      depth: 42,
      phase_offset_degrees: 180,
    },
  });

  const viewModel = buildInspectorViewModel({
    layer,
    boundPresetName: "Brown Noise",
    sectionFilter: "modulation",
    focusedSectionId: "noise_wobble",
  });

  assert.deepEqual(viewModel.visibleSectionIds, ["noise_wobble"]);
  assert.equal(viewModel.groupCounts.all, 4);
  assert.equal(viewModel.groupCounts.core, 2);
  assert.equal(viewModel.groupCounts.modulation, 2);
  assert.equal(viewModel.groupCounts.source, 0);
  assert.equal(viewModel.focusedSection?.label, "Noise Wobble");
  assert.equal(viewModel.hiddenSectionCount, 3);
  assert.equal(viewModel.summaryCards[0].value, "Brown Noise");
  assert.equal(viewModel.summaryCards[0].note, "This layer is still linked to a catalog preset.");
  assert.equal(viewModel.summaryCards[2].value, "Noise Wobble");
  assert.equal(viewModel.summaryCards[2].note, "Showing 1/4 inspector sections.");
});

test("buildInspectorViewModel builds source-focused sections for subliminal layers", () => {
  const layer = createSubliminalLayer({
    enabled: true,
    source: null,
  });

  const viewModel = buildInspectorViewModel({
    layer,
    boundPresetName: null,
    sectionFilter: "source",
    focusedSectionId: null,
  });

  assert.deepEqual(viewModel.visibleSectionIds, [
    "subliminal_source",
    "subliminal_loop",
  ]);
  assert.equal(viewModel.groupCounts.source, 2);
  assert.equal(viewModel.summaryCards[0].value, "Factory / custom");
  assert.equal(viewModel.summaryCards[0].note, "This layer uses factory settings or was adjusted manually.");
  assert.equal(viewModel.summaryCards[3].value, "No source loaded");
});

test("buildInspectorViewModel keeps binaural inspector compact", () => {
  const layer = createBinauralLayer();

  const viewModel = buildInspectorViewModel({
    layer,
    boundPresetName: "Theta Hypnagogia",
    sectionFilter: "all",
    focusedSectionId: null,
  });

  assert.deepEqual(viewModel.visibleSectionIds, ["basics", "binaural_pulse"]);
  assert.equal(viewModel.hiddenSectionCount, 0);
  assert.equal(viewModel.summaryCards[3].label, "Carrier / Beat");
});
