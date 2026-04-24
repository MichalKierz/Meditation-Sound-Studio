import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTransportViewModel } from "./transportViewModel";
import {
  createBinauralLayer,
  createNoiseLayer,
  createPreviewSnapshot,
  createProjectStorageSnapshot,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("buildTransportViewModel marks a healthy saved session as ready to stream", () => {
  const viewModel = buildTransportViewModel(
    createSession(),
    createPreviewSnapshot(),
    createProjectStorageSnapshot(),
  );

  assert.equal(viewModel.statusLabel, "Stopped");
  assert.equal(viewModel.canStart, true);
  assert.equal(viewModel.canPause, false);
  assert.equal(viewModel.summaryCards[1]?.value, "Ready to stream");
  assert.equal(viewModel.summaryCards[2]?.value, "Last state ready");
  assert.match(viewModel.statusCopy, /continuous listening/i);
});

test("buildTransportViewModel flags silent mixes when no layer can be heard", () => {
  const session = createSession({
    layers: [
      createNoiseLayer({ enabled: false }),
      createBinauralLayer({ mute: true }),
      createSubliminalLayer({ enabled: true, source: null }),
    ],
  });

  const viewModel = buildTransportViewModel(
    session,
    createPreviewSnapshot({ status: "stopped" }),
    createProjectStorageSnapshot({
      last_state_exists: false,
    }),
  );

  assert.equal(viewModel.summaryCards[1]?.value, "Silent mix");
  assert.match(viewModel.statusCopy, /does not expose any audible layer/i);
  assert.match(viewModel.actionHint, /Enable or add an audible layer first/i);
});

test("buildTransportViewModel surfaces missing audio-loop sources and manual live update while running", () => {
  const session = createSession({
    preview: {
      safe_gain: 12,
      continuous: true,
      auto_refresh_on_change: false,
    },
    layers: [
      createNoiseLayer(),
      createBinauralLayer(),
      createSubliminalLayer({ enabled: true, source: null }),
    ],
  });

  const viewModel = buildTransportViewModel(
    session,
    createPreviewSnapshot({
      status: "running",
      warnings: ["preview degraded"],
      active_layer_count: 2,
      rendered_layer_count: 2,
    }),
    createProjectStorageSnapshot({
      last_state_exists: true,
    }),
  );

  assert.equal(viewModel.statusLabel, "Running");
  assert.equal(viewModel.summaryCards[1]?.value, "Source gaps");
  assert.equal(viewModel.summaryCards[2]?.value, "Last state ready");
  assert.match(viewModel.actionHint, /Live Update is manual right now/i);
  assert.equal(
    viewModel.warningSummary,
    "Preview reported 1 warning. Check Session Health for details.",
  );
});
