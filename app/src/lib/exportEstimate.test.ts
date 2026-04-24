import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateWavOutput, formatEstimatedWavContainer } from "./exportEstimate";
import { createSession } from "../test/fixtures/sessionFixtures";

test("estimateWavOutput stays on RIFF below the classic WAV limit", () => {
  const estimate = estimateWavOutput(
    createSession({
      sample_rate: 48_000,
      export: {
        format: "wav",
        bitrate_kbps: 320,
        duration_minutes: 60,
        file_stem: "riff-session",
      },
    }),
  );

  assert.equal(estimate.container, "riff");
  assert.equal(formatEstimatedWavContainer(estimate.container), "RIFF WAV");
  assert.ok(estimate.fileBytes > estimate.dataBytes);
});

test("estimateWavOutput switches to RF64 for very long high-rate renders", () => {
  const estimate = estimateWavOutput(
    createSession({
      sample_rate: 96_000,
      export: {
        format: "wav",
        bitrate_kbps: 320,
        duration_minutes: 720,
        file_stem: "rf64-session",
      },
    }),
  );

  assert.equal(estimate.container, "rf64");
  assert.equal(formatEstimatedWavContainer(estimate.container), "RF64 WAV");
});
