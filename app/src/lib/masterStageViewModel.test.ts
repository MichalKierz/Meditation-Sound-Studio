import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMasterProfile } from "./masterProfiles";
import { buildMasterStageViewModel } from "./masterStageViewModel";
import {
  createImportedAudioFile,
  createPreviewSnapshot,
  createSession,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";

test("buildMasterStageViewModel detects the current curated master profile", () => {
  const session = applyMasterProfile(createSession(), "balanced_flow");
  const viewModel = buildMasterStageViewModel(
    session,
    createPreviewSnapshot({ status: "stopped" }),
  );

  assert.equal(viewModel.currentProfileId, "balanced_flow");
  assert.equal(viewModel.summaryCards[0]?.value, "Balanced Flow");
  assert.equal(viewModel.profileCards.find((card) => card.id === "balanced_flow")?.isCurrent, true);
});

test("buildMasterStageViewModel warns about missing subliminal sources and manual apply mode", () => {
  const session = applyMasterProfile(
    createSession({
      layers: [
        ...createSession().layers.slice(0, 2),
        createSubliminalLayer({ enabled: true, source: null }),
      ],
    }),
    "high_detail_review",
  );
  const viewModel = buildMasterStageViewModel(
    session,
    createPreviewSnapshot({ status: "running", warnings: ["manual refresh"] }),
  );

  assert.equal(viewModel.summaryCards[3]?.value, "0/1 ready");
  assert.equal(viewModel.summaryCards[3]?.tone, "warning");
  assert.equal(viewModel.summaryCards[4]?.value, "Manual apply");
  assert.match(viewModel.statusCopy, /Preview is active/i);
  assert.match(viewModel.manualModeNotice ?? "", /Live update is currently disabled/i);
});

test("buildMasterStageViewModel treats fully loaded subliminals as ready", () => {
  const session = createSession({
    layers: [
      ...createSession().layers.slice(0, 2),
      createSubliminalLayer({
        enabled: true,
        source: createImportedAudioFile({ file_name: "night-loop.wav" }),
      }),
    ],
  });
  const viewModel = buildMasterStageViewModel(
    session,
    createPreviewSnapshot({ status: "paused" }),
  );

  assert.equal(viewModel.summaryCards[3]?.value, "1/1 ready");
  assert.equal(viewModel.summaryCards[3]?.tone, "good");
  assert.equal(viewModel.previewStatusRows[0]?.value, "Paused");
  assert.equal(viewModel.masterStatusRows[2]?.value, "Protected");
});
