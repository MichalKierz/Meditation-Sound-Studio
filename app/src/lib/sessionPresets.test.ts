import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyPresetToLayer,
  reapplyBoundPresetToLayer,
  resetLayerToFactoryDefault,
} from "./sessionPresets";
import {
  createImportedAudioFile,
  createNoiseLayer,
  createPresetCatalog,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("reapplyBoundPresetToLayer restores preset settings while preserving layer gain", () => {
  const catalog = createPresetCatalog();
  const layer = createNoiseLayer({
    name: "Custom Noise",
    gain: 83,
    preset_id: "pink",
    alpha: -0.2,
    stereo_width: 12,
  });

  const reapplied = reapplyBoundPresetToLayer(layer, catalog);

  assert.ok(reapplied);
  assert.equal(reapplied?.kind, "noise");
  assert.equal(reapplied?.name, "Custom Noise");
  assert.equal(reapplied?.gain, 83);
  assert.equal(reapplied?.alpha, 0.85);
  assert.equal(reapplied?.stereo_width, 70);
});

test("applyPresetToLayer for subliminal preserves imported source", () => {
  const catalog = createPresetCatalog();
  const source = createImportedAudioFile({ file_name: "loop.wav" });
  const layer = createSubliminalLayer({
    source,
    gain: 24,
    preset_id: "whisper-center",
  });
  const preset = catalog.subliminal_presets.find((entry) => entry.id === "whisper-center");

  assert.ok(preset);

  const updated = applyPresetToLayer(layer, preset!);

  assert.equal(updated.kind, "subliminal");
  assert.equal(updated.source?.file_name, "loop.wav");
  assert.equal(updated.name, "Subliminal Loop");
  assert.equal(updated.gain, 24);
});

test("applyPresetToLayer for subliminal does not overwrite a custom mix value", () => {
  const catalog = createPresetCatalog();
  const layer = createSubliminalLayer({
    gain: 37,
    preset_id: "masked-wide",
  });
  const preset = catalog.subliminal_presets.find((entry) => entry.id === "whisper-center");

  assert.ok(preset);

  const updated = applyPresetToLayer(layer, preset!);

  assert.equal(updated.kind, "subliminal");
  assert.equal(updated.gain, 37);
  assert.equal(updated.preset_id, "whisper-center");
});

test("resetLayerToFactoryDefault restores a fresh subliminal slot", () => {
  const catalog = createPresetCatalog();
  const layer = createSubliminalLayer({
    name: "Loaded Subliminal",
    enabled: true,
    mute: true,
    solo: true,
    bypass: true,
    gain: 91,
    source: createImportedAudioFile(),
    preset_id: "masked-wide",
  });

  const reset = resetLayerToFactoryDefault(layer, catalog);

  assert.equal(reset.kind, "subliminal");
  assert.equal(reset.id, layer.id);
  assert.equal(reset.name, "Whisper Center");
  assert.equal(reset.enabled, false);
  assert.equal(reset.mute, false);
  assert.equal(reset.solo, false);
  assert.equal(reset.bypass, false);
  assert.equal(reset.gain, 24);
  assert.equal(reset.source, null);
  assert.equal(reset.preset_id, "whisper-center");
});
