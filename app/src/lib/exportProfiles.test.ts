import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyExportProfile,
  detectMatchingExportProfile,
  listExportProfiles,
} from "./exportProfiles";
import { createSession } from "../test/fixtures/sessionFixtures";

test("applyExportProfile updates format, bitrate and duration in one session mutation", () => {
  const session = createSession();

  const nextSession = applyExportProfile(session, "long_form_archive_wav");

  assert.equal(nextSession.export.format, "wav");
  assert.equal(nextSession.export.bitrate_kbps, 320);
  assert.equal(nextSession.export.duration_minutes, 240);
});

test("detectMatchingExportProfile ignores bitrate for wav profiles but keeps mp3 matching strict", () => {
  const wavSession = createSession({
    export: {
      format: "wav",
      bitrate_kbps: 128,
      duration_minutes: 60,
      file_stem: "master",
    },
  });
  const mp3Session = createSession({
    export: {
      format: "mp3",
      bitrate_kbps: 320,
      duration_minutes: 90,
      file_stem: "night-session",
    },
  });
  const customMp3Session = createSession({
    export: {
      format: "mp3",
      bitrate_kbps: 256,
      duration_minutes: 90,
      file_stem: "night-session",
    },
  });

  assert.equal(detectMatchingExportProfile(wavSession), "studio_master_wav");
  assert.equal(detectMatchingExportProfile(mp3Session), "night_session_mp3");
  assert.equal(detectMatchingExportProfile(customMp3Session), null);
});

test("listExportProfiles returns the curated export advisor catalog", () => {
  assert.deepEqual(
    listExportProfiles().map((profile) => profile.id),
    [
      "focus_review_mp3",
      "night_session_mp3",
      "studio_master_wav",
      "long_form_archive_wav",
    ],
  );
});
