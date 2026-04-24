import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSessionCockpitViewModel } from "./sessionCockpitViewModel";
import {
  createExportSnapshot,
  createImportedAudioFile,
  createPreviewSnapshot,
  createProjectStorageSnapshot,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("buildSessionCockpitViewModel reports a healthy ready session", () => {
  const session = createSession();
  const viewModel = buildSessionCockpitViewModel({
    session,
    preview: createPreviewSnapshot(),
    exportSnapshot: createExportSnapshot(),
    lastState: createProjectStorageSnapshot(),
    selectedLayer: session.layers[0] ?? null,
  });

  assert.equal(viewModel.statusLabel, "Session ready");
  assert.equal(viewModel.statusTone, "ready");
  assert.equal(viewModel.summaryCards[0]?.value, "3 layers / 2 audible");
  assert.equal(viewModel.summaryCards[2]?.value, "Stopped");
  assert.equal(viewModel.summaryCards[4]?.value, "Last state ready");
});

test("buildSessionCockpitViewModel prioritizes export running in the hero status", () => {
  const session = createSession();
  const viewModel = buildSessionCockpitViewModel({
    session,
    preview: createPreviewSnapshot({ status: "running" }),
    exportSnapshot: createExportSnapshot({
      status: "running",
      progress_percent: 42,
    }),
    lastState: createProjectStorageSnapshot(),
    selectedLayer: session.layers[1] ?? null,
  });

  assert.equal(viewModel.statusLabel, "Export running");
  assert.equal(viewModel.statusTone, "export");
  assert.equal(viewModel.summaryCards[3]?.value, "42% completed");
  assert.match(viewModel.statusCopy, /Export is running/i);
});

test("buildSessionCockpitViewModel flags missing audio-loop sources and missing saved state", () => {
  const session = createSession({
    layers: [
      ...createSession().layers.slice(0, 2),
      createSubliminalLayer({ enabled: true, source: null }),
    ],
  });

  const viewModel = buildSessionCockpitViewModel({
    session,
    preview: createPreviewSnapshot({ status: "stopped" }),
    exportSnapshot: createExportSnapshot(),
    lastState: createProjectStorageSnapshot({
      last_state_exists: false,
    }),
    selectedLayer: session.layers[2] ?? null,
  });

  assert.equal(viewModel.statusLabel, "Needs attention");
  assert.equal(viewModel.summaryCards[0]?.tone, "warning");
  assert.equal(viewModel.summaryCards[4]?.value, "No saved state");
  assert.match(viewModel.summaryCards[1]?.note ?? "", /waiting for an imported source file/i);
});

test("buildSessionCockpitViewModel marks loaded audio-loop focus as actionable accent", () => {
  const session = createSession({
    layers: [
      ...createSession().layers.slice(0, 2),
      createSubliminalLayer({
        enabled: true,
        source: createImportedAudioFile({ file_name: "affirmations-loop.wav" }),
      }),
    ],
  });
  const selectedLayer = session.layers[2] ?? null;

  const viewModel = buildSessionCockpitViewModel({
    session,
    preview: createPreviewSnapshot({ status: "paused" }),
    exportSnapshot: createExportSnapshot(),
    lastState: createProjectStorageSnapshot(),
    selectedLayer,
  });

  assert.equal(viewModel.summaryCards[1]?.value, "Subliminal Loop");
  assert.equal(viewModel.summaryCards[1]?.tone, "accent");
  assert.match(viewModel.summaryCards[1]?.note ?? "", /affirmations-loop.wav/i);
  assert.equal(viewModel.summaryCards[4]?.value, "Last state ready");
});
