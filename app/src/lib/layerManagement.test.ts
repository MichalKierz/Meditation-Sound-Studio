import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appendLayerToSession,
  appendLayerFromPresetToSession,
  duplicateLayerInSession,
  moveLayerByOffsetInSession,
  moveLayerRelativeToTargetInSession,
  moveLayerToIndexInSession,
  removeLayerFromSession,
} from "./layerManagement";
import {
  createBinauralLayer,
  createNoiseLayer,
  createPresetCatalog,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";
import type { SessionLayerMutation } from "./layerManagement";

test("appendLayerToSession creates a disabled subliminal slot with curated defaults", () => {
  const session = createSession({
    layers: [createNoiseLayer(), createBinauralLayer()],
  });
  const catalog = createPresetCatalog();

  const result = appendLayerToSession(
    session,
    catalog,
    "subliminal",
    () => "layer-subliminal-new",
  );

  assert.equal(result.selectedLayerId, "layer-subliminal-new");
  assert.equal(result.nextSession.layers.length, 3);

  const addedLayer = result.nextSession.layers[2];
  assert.equal(addedLayer.kind, "subliminal");
  if (addedLayer.kind !== "subliminal") {
    throw new Error("Expected the added layer to be subliminal.");
  }
  assert.equal(addedLayer.id, "layer-subliminal-new");
  assert.equal(addedLayer.name, "Whisper Center");
  assert.equal(addedLayer.enabled, false);
  assert.equal(addedLayer.gain, 24);
  assert.equal(addedLayer.source, null);
});

test("appendLayerFromPresetToSession creates a uniquely named layer using the chosen preset", () => {
  const session = createSession({
    layers: [
      createNoiseLayer({
        name: "Pink Noise",
      }),
      createBinauralLayer(),
    ],
  });
  const catalog = createPresetCatalog();

  const result = appendLayerFromPresetToSession(
    session,
    catalog,
    "noise",
    "pink",
    () => "layer-noise-preset-new",
  );

  assertMutation(result);
  assert.equal(result.selectedLayerId, "layer-noise-preset-new");
  assert.equal(result.nextSession.layers.length, 3);

  const addedLayer = result.nextSession.layers[2];
  assert.equal(addedLayer.kind, "noise");
  if (addedLayer.kind !== "noise") {
    throw new Error("Expected the added layer to be noise.");
  }
  assert.equal(addedLayer.id, "layer-noise-preset-new");
  assert.equal(addedLayer.name, "Pink Noise 2");
  assert.equal(addedLayer.preset_id, "pink");
  assert.equal(addedLayer.alpha, 0.85);
  assert.equal(addedLayer.stereo_width, 70);
  assert.equal(addedLayer.gain, 60);
});

test("appendLayerFromPresetToSession keeps curated subliminal mix instead of forcing 100", () => {
  const session = createSession({
    layers: [createNoiseLayer(), createBinauralLayer()],
  });
  const catalog = createPresetCatalog();

  const result = appendLayerFromPresetToSession(
    session,
    catalog,
    "subliminal",
    "whisper-center",
    () => "layer-subliminal-preset-new",
  );

  assertMutation(result);
  assert.equal(result.selectedLayerId, "layer-subliminal-preset-new");
  assert.equal(result.nextSession.layers.length, 3);

  const addedLayer = result.nextSession.layers[2];
  assert.equal(addedLayer.kind, "subliminal");
  if (addedLayer.kind !== "subliminal") {
    throw new Error("Expected the added layer to be subliminal.");
  }

  assert.equal(addedLayer.id, "layer-subliminal-preset-new");
  assert.equal(addedLayer.preset_id, "whisper-center");
  assert.equal(addedLayer.gain, 24);
  assert.equal(addedLayer.playback_rate, 1);
  assert.equal(addedLayer.volume_trim_db, -16);
  assert.equal(addedLayer.stereo_width, 10);
});

test("duplicateLayerInSession inserts the copy after the source layer and resets transient mixer flags", () => {
  const session = createSession({
    layers: [
      createNoiseLayer({
        mute: true,
        solo: true,
        bypass: true,
      }),
      createBinauralLayer(),
    ],
  });

  const result = duplicateLayerInSession(
    session,
    "layer-noise-main",
    () => "layer-noise-copy",
  );

  assertMutation(result);
  assert.equal(result.selectedLayerId, "layer-noise-copy");
  assert.equal(result.nextSession.layers.length, 3);
  assert.equal(result.nextSession.layers[1].id, "layer-noise-copy");
  assert.equal(result.nextSession.layers[1].name, "Brown Noise Bed Copy");
  assert.equal(result.nextSession.layers[1].mute, false);
  assert.equal(result.nextSession.layers[1].solo, false);
  assert.equal(result.nextSession.layers[1].bypass, false);
});

test("removeLayerFromSession keeps the current selection when another layer is removed", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createBinauralLayer(),
      createSubliminalLayer(),
    ],
  });

  const result = removeLayerFromSession(
    session,
    "layer-binaural-main",
    "layer-noise-main",
  );

  assertMutation(result);
  assert.equal(result.selectedLayerId, "layer-noise-main");
  assert.deepEqual(
    result.nextSession.layers.map((layer) => layer.id),
    ["layer-noise-main", "layer-subliminal-main"],
  );
});

test("removeLayerFromSession falls back to a neighbour when the selected layer is deleted", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createBinauralLayer(),
      createSubliminalLayer(),
    ],
  });

  const result = removeLayerFromSession(
    session,
    "layer-binaural-main",
    "layer-binaural-main",
  );

  assertMutation(result);
  assert.equal(result.selectedLayerId, "layer-subliminal-main");
});

test("removeLayerFromSession allows deleting the last remaining layer", () => {
  const session = createSession({
    layers: [createNoiseLayer()],
  });

  const result = removeLayerFromSession(
    session,
    "layer-noise-main",
    "layer-noise-main",
  );

  assertMutation(result);
  assert.deepEqual(result.nextSession.layers, []);
  assert.equal(result.selectedLayerId, "");
});

test("moveLayerByOffsetInSession moves a layer upward and preserves external selection", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createBinauralLayer(),
      createSubliminalLayer(),
    ],
  });

  const result = moveLayerByOffsetInSession(
    session,
    "layer-subliminal-main",
    -1,
    "layer-noise-main",
  );

  assertMutation(result);
  assert.deepEqual(
    result.nextSession.layers.map((layer) => layer.id),
    ["layer-noise-main", "layer-subliminal-main", "layer-binaural-main"],
  );
  assert.equal(result.selectedLayerId, "layer-noise-main");
});

test("moveLayerToIndexInSession clamps target index and keeps moved layer selected when needed", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createBinauralLayer(),
      createSubliminalLayer(),
    ],
  });

  const result = moveLayerToIndexInSession(
    session,
    "layer-noise-main",
    99,
    "missing-selection",
  );

  assertMutation(result);
  assert.deepEqual(
    result.nextSession.layers.map((layer) => layer.id),
    ["layer-binaural-main", "layer-subliminal-main", "layer-noise-main"],
  );
  assert.equal(result.selectedLayerId, "layer-noise-main");
});

test("moveLayerRelativeToTargetInSession can insert dragged layer before the target", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createBinauralLayer(),
      createSubliminalLayer(),
    ],
  });

  const result = moveLayerRelativeToTargetInSession(
    session,
    "layer-subliminal-main",
    "layer-noise-main",
    "before",
    "layer-subliminal-main",
  );

  assertMutation(result);
  assert.deepEqual(
    result.nextSession.layers.map((layer) => layer.id),
    ["layer-subliminal-main", "layer-noise-main", "layer-binaural-main"],
  );
  assert.equal(result.selectedLayerId, "layer-subliminal-main");
});

test("moveLayerRelativeToTargetInSession can insert dragged layer after the target", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createBinauralLayer(),
      createSubliminalLayer(),
    ],
  });

  const result = moveLayerRelativeToTargetInSession(
    session,
    "layer-noise-main",
    "layer-subliminal-main",
    "after",
    "layer-noise-main",
  );

  assert.ok(result);
  assert.deepEqual(
    result.nextSession.layers.map((layer) => layer.id),
    ["layer-binaural-main", "layer-subliminal-main", "layer-noise-main"],
  );
});

function assertMutation(
  result: SessionLayerMutation | null,
): asserts result is SessionLayerMutation {
  assert.ok(result);
}
