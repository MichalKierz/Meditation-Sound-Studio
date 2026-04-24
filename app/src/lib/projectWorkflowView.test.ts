import assert from "node:assert/strict";
import { test } from "node:test";
import { buildProjectWorkflowViewModel } from "./projectWorkflowView";
import {
  createImportedAudioFile,
  createProjectStorageSnapshot,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("project workflow flags the first-save state when no saved state exists", () => {
  const viewModel = buildProjectWorkflowViewModel({
    session: createSession(),
    lastState: createProjectStorageSnapshot({
      last_state_exists: false,
      last_state_updated_at_epoch_ms: null,
    }),
    nowEpochMs: 1_700_000_120_000,
  });

  assert.equal(viewModel.headerTag, "Needs First Save");
  assert.equal(viewModel.canRestoreLastState, false);
  assert.equal(viewModel.documentCard.tag, "Live State");
  assert.equal(viewModel.lastStateCard.title, "No Saved State Yet");
  assert.equal(viewModel.snapshotSaveLabel, "Save First State");
  assert.equal(viewModel.statusCopy.includes("first saved state"), true);
});

test("project workflow summarizes linked audio loops and saved state", () => {
  const viewModel = buildProjectWorkflowViewModel({
    session: createSession({
      layers: [
        createSession().layers[0]!,
        createSession().layers[1]!,
        createSubliminalLayer({
          source: createImportedAudioFile(),
        }),
      ],
    }),
    lastState: createProjectStorageSnapshot({
      last_state_exists: true,
      last_state_updated_at_epoch_ms: 1_700_000_000_000,
    }),
    nowEpochMs: 1_700_000_180_000,
  });

  assert.equal(viewModel.headerTag, "Last State Ready");
  assert.equal(viewModel.summaryCards[0]?.value, "Last State Saved");
  assert.equal(viewModel.summaryCards[1]?.value, "3 min ago");
  assert.equal(viewModel.summaryCards[2]?.value, "1/1 linked");
  assert.equal(viewModel.snapshotSaveLabel, "Refresh Last State");
  assert.equal(viewModel.lastStateCard.rows[1]?.value, "3 min ago");
});
