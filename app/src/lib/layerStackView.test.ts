import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildLayerStackViewModel,
  describeLayerForStack,
} from "./layerStackView";
import {
  createBinauralLayer,
  createNoiseLayer,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("buildLayerStackViewModel filters layers by kind, status and search query", () => {
  const session = createSession({
    layers: [
      createNoiseLayer({
        name: "Brown Shelter",
      }),
      createBinauralLayer({
        name: "Theta Carrier",
        solo: true,
      }),
      createSubliminalLayer({
        name: "Affirmation Loop",
        enabled: true,
        source: null,
      }),
    ],
  });

  const viewModel = buildLayerStackViewModel({
    session,
    selectedLayerId: "layer-binaural-main",
    searchQuery: "affirmation",
    kindFilter: "subliminal",
    statusFilter: "needs_source",
  });

  assert.equal(viewModel.visibleCount, 1);
  assert.equal(viewModel.totalCount, 3);
  assert.equal(viewModel.hiddenCount, 2);
  assert.equal(viewModel.filtersActive, true);
  assert.deepEqual(viewModel.visibleEntries, [
    {
      layer: session.layers[2],
      sessionIndex: 2,
    },
  ]);
  assert.deepEqual(viewModel.visibleLayerIds, ["layer-subliminal-main"]);
  assert.equal(viewModel.selectedLayerVisible, false);
  assert.equal(viewModel.selectedLayerName, "Theta Carrier");
  assert.deepEqual(viewModel.kindCounts, {
    noise: 1,
    binaural: 1,
    subliminal: 1,
  });
  assert.deepEqual(viewModel.statusCounts, {
    enabled: 3,
    muted: 0,
    solo: 1,
    bypassed: 0,
    needs_source: 1,
  });
  assert.deepEqual(viewModel.visibleStatusCounts, {
    enabled: 1,
    muted: 0,
    solo: 0,
    bypassed: 0,
    needs_source: 1,
  });
});

test("describeLayerForStack returns stable summaries for all layer kinds", () => {
  const session = createSession({
    layers: [createNoiseLayer(), createBinauralLayer(), createSubliminalLayer()],
  });

  assert.equal(describeLayerForStack(session.layers[0]), "Alpha 1.55 / movement 14% / width 48%");
  assert.equal(
    describeLayerForStack(session.layers[1]),
    "Beat 4.0 Hz / carrier 200 Hz / harmonics 20%",
  );
  assert.equal(
    describeLayerForStack(session.layers[2]),
    "No source loaded / loop on / pan 0%",
  );
});
