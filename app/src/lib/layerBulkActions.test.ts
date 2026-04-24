import assert from "node:assert/strict";
import { test } from "node:test";
import { applyLayerBulkAction } from "./layerBulkActions";
import {
  createBinauralLayer,
  createNoiseLayer,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("applyLayerBulkAction updates only targeted layers for power, mute and bypass actions", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createBinauralLayer({
        enabled: false,
        mute: true,
        bypass: true,
      }),
      createSubliminalLayer({
        enabled: false,
        mute: false,
        bypass: false,
      }),
    ],
  });

  const enabled = applyLayerBulkAction(
    session,
    ["layer-binaural-main", "layer-subliminal-main"],
    "enable_visible",
  );
  assert.equal(enabled.layers[0].enabled, true);
  assert.equal(enabled.layers[1].enabled, true);
  assert.equal(enabled.layers[2].enabled, true);

  const unmuted = applyLayerBulkAction(
    session,
    ["layer-binaural-main"],
    "unmute_visible",
  );
  assert.equal(unmuted.layers[0].mute, false);
  assert.equal(unmuted.layers[1].mute, false);
  assert.equal(unmuted.layers[2].mute, false);

  const bypassed = applyLayerBulkAction(
    session,
    ["layer-noise-main", "layer-subliminal-main"],
    "bypass_visible",
  );
  assert.equal(bypassed.layers[0].bypass, true);
  assert.equal(bypassed.layers[1].bypass, true);
  assert.equal(bypassed.layers[2].bypass, true);
});

test("applyLayerBulkAction makes the visible selection the only solo group", () => {
  const session = createSession({
    layers: [
      createNoiseLayer({
        solo: false,
      }),
      createBinauralLayer({
        solo: true,
      }),
      createSubliminalLayer({
        enabled: true,
        solo: false,
      }),
    ],
  });

  const soloed = applyLayerBulkAction(
    session,
    ["layer-noise-main", "layer-subliminal-main"],
    "solo_visible_only",
  );

  assert.equal(soloed.layers[0].solo, true);
  assert.equal(soloed.layers[1].solo, false);
  assert.equal(soloed.layers[2].solo, true);
});

test("applyLayerBulkAction returns the same session when nothing changes", () => {
  const session = createSession({
    layers: [
      createNoiseLayer({
        enabled: true,
        mute: false,
        bypass: false,
        solo: true,
      }),
      createBinauralLayer({
        enabled: true,
        solo: false,
      }),
    ],
  });

  assert.equal(applyLayerBulkAction(session, [], "mute_visible"), session);
  assert.equal(
    applyLayerBulkAction(session, ["layer-noise-main"], "enable_visible"),
    session,
  );
  assert.equal(
    applyLayerBulkAction(session, ["layer-noise-main"], "solo_visible_only"),
    session,
  );
});
