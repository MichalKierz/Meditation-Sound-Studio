import assert from "node:assert/strict";
import { test } from "node:test";
import { collectSessionHealth } from "./sessionHealth";
import {
  createExportSnapshot,
  createBinauralLayer,
  createNoiseLayer,
  createPreviewSnapshot,
  createProjectStorageSnapshot,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("collectSessionHealth aggregates preview, export and session configuration issues", () => {
  const session = createSession({
    export: {
      format: "wav",
      bitrate_kbps: 320,
      duration_minutes: 720,
      file_stem: "rf64-session",
    },
    layers: [
      createNoiseLayer({
        name: "Noise Bed",
        low_cut_hz: 500,
        high_cut_hz: 200,
      }),
      createBinauralLayer(),
      createSubliminalLayer({
        name: "Missing Source",
        enabled: true,
        source: null,
      }),
    ],
  });

  const snapshot = collectSessionHealth({
    session,
    preview: createPreviewSnapshot({
      warnings: ["audio file extension is not supported: txt"],
    }),
    exportSnapshot: createExportSnapshot({
      warnings: ["export was cancelled"],
      skipped_layer_count: 1,
      error_message:
        "failed to write export output 'D:\\exports\\session.mp3': Permission denied (os error 5)",
    }),
    lastState: createProjectStorageSnapshot({
      last_state_exists: false,
    }),
  });

  assert.equal(snapshot.status, "critical");
  assert.equal(snapshot.counts.critical >= 3, true);
  assert.equal(
    snapshot.items.some((item) => item.title === "RF64 Compatibility"),
    true,
  );
  assert.equal(
    snapshot.items.some((item) => item.title === "Missing Subliminal Source"),
    true,
  );
  assert.equal(
    snapshot.items.some((item) => item.title === "Noise Filter Range"),
    true,
  );
  assert.equal(
    snapshot.items.some((item) => item.title === "No Saved State Yet"),
    true,
  );
});

test("collectSessionHealth reports clear status when no issues were found", () => {
  const snapshot = collectSessionHealth({
    session: createSession(),
    preview: createPreviewSnapshot(),
    exportSnapshot: createExportSnapshot(),
    lastState: createProjectStorageSnapshot(),
  });

  assert.equal(snapshot.status, "clear");
  assert.equal(snapshot.items.length, 0);
  assert.deepEqual(snapshot.counts, {
    critical: 0,
    warning: 0,
    info: 0,
  });
});

test("collectSessionHealth detects a silent mixer caused by routing flags", () => {
  const session = createSession({
    layers: createSession().layers.map((layer) => ({
      ...layer,
      enabled: false,
      mute: true,
      bypass: true,
      solo: false,
    })),
  });

  const snapshot = collectSessionHealth({
    session,
    preview: createPreviewSnapshot(),
    exportSnapshot: createExportSnapshot(),
    lastState: createProjectStorageSnapshot(),
  });

  assert.equal(
    snapshot.items.some((item) => item.title === "Silent Mixer"),
    true,
  );
});
