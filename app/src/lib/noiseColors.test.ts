import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getNoiseColorPresetOptions,
  inferNoiseColorPresetId,
  inferNoiseColorPresetIdFromValues,
} from "./noiseColors";
import { createNoiseLayer, createPresetCatalog } from "../test/fixtures/sessionFixtures";

test("getNoiseColorPresetOptions returns the canonical 10-color palette in stable order", () => {
  const options = getNoiseColorPresetOptions(createPresetCatalog());

  assert.deepEqual(
    options.map((option) => option.value),
    ["black", "red", "brown", "pink", "white", "grey", "green", "blue", "violet", "velvet"],
  );
  assert.equal(options[0]?.label, "Black Noise");
  assert.equal(options[9]?.label, "Velvet Noise");
});

test("inferNoiseColorPresetId keeps canonical color presets unchanged", () => {
  const layer = createNoiseLayer({
    preset_id: "green",
    alpha: -0.3,
  });

  assert.equal(inferNoiseColorPresetId(layer), "green");
});

test("inferNoiseColorPresetId maps legacy preset ids to canonical colors", () => {
  assert.equal(inferNoiseColorPresetIdFromValues("deep_sleep", 2.0), "black");
  assert.equal(inferNoiseColorPresetIdFromValues("focus_bright", -0.7), "blue");
  assert.equal(inferNoiseColorPresetIdFromValues("rain_soft", -0.2), "grey");
});

test("inferNoiseColorPresetId falls back to spectral alpha when preset id is unknown", () => {
  assert.equal(inferNoiseColorPresetIdFromValues("custom", 1.9), "red");
  assert.equal(inferNoiseColorPresetIdFromValues("custom", 1.5), "brown");
  assert.equal(inferNoiseColorPresetIdFromValues("custom", 0.8), "pink");
  assert.equal(inferNoiseColorPresetIdFromValues("custom", 0.2), "velvet");
  assert.equal(inferNoiseColorPresetIdFromValues("custom", -0.1), "white");
  assert.equal(inferNoiseColorPresetIdFromValues("custom", -0.35), "grey");
  assert.equal(inferNoiseColorPresetIdFromValues("custom", -0.6), "green");
  assert.equal(inferNoiseColorPresetIdFromValues("custom", -1.0), "blue");
  assert.equal(inferNoiseColorPresetIdFromValues("custom", -1.6), "violet");
});
