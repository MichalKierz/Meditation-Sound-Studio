import assert from "node:assert/strict";
import { test } from "node:test";
import { buildExportStageViewModel } from "./exportStageViewModel";
import {
  createExportSnapshot,
  createSession,
} from "../test/fixtures/sessionFixtures";

test("buildExportStageViewModel marks matching export profiles and creates duration presets", () => {
  const session = createSession({
    export: {
      format: "mp3",
      bitrate_kbps: 320,
      duration_minutes: 90,
      file_stem: "night-stack",
    },
  });

  const viewModel = buildExportStageViewModel(session, createExportSnapshot());

  assert.equal(viewModel.currentProfileId, "night_session_mp3");
  assert.equal(
    viewModel.profileCards.find((profile) => profile.id === "night_session_mp3")?.isCurrent,
    true,
  );
  assert.equal(
    viewModel.durationPresets.find((preset) => preset.minutes === 90)?.isActive,
    true,
  );
  assert.equal(viewModel.summaryCards[0].value, "Night Session MP3");
});

test("buildExportStageViewModel surfaces RF64 compatibility notes for long wav renders", () => {
  const session = createSession({
    sample_rate: 96_000,
    export: {
      format: "wav",
      bitrate_kbps: 320,
      duration_minutes: 240,
      file_stem: "archive",
    },
  });

  const viewModel = buildExportStageViewModel(session, null);

  assert.equal(viewModel.currentProfileId, "long_form_archive_wav");
  assert.equal(viewModel.summaryCards[1].value, "RF64 WAV");
  assert.equal(viewModel.summaryCards[2].value, "Modern players");
  assert.equal(viewModel.statusCopy.includes("RF64 WAV"), true);
});
