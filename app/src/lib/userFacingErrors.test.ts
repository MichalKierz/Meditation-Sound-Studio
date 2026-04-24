import assert from "node:assert/strict";
import { test } from "node:test";
import { toUserFacingErrorMessage } from "./userFacingErrors";

test("translates unsupported audio extension into a concrete import hint", () => {
  const message = toUserFacingErrorMessage("audio file extension is not supported: txt");

  assert.match(message, /not supported/i);
  assert.match(message, /WAV/i);
  assert.match(message, /MP3/i);
});

test("translates denied audio file access into a user-facing permissions message", () => {
  const message = toUserFacingErrorMessage(
    "audio file access was denied while trying to open the audio file: C:\\secret\\voice.wav",
  );

  assert.match(message, /cannot access/i);
  assert.match(message, /permissions/i);
});

test("translates legacy project file errors into legacy session-file language", () => {
  const message = toUserFacingErrorMessage("project file is invalid");

  assert.equal(
    message,
    "The selected legacy session file is corrupted or invalid.",
  );
});

test("translates autosave storage full into a disk-space message", () => {
  const message = toUserFacingErrorMessage("local autosave storage is full");

  assert.equal(
    message,
    "There is not enough disk space to save the last state.",
  );
});

test("translates export permission-denied details even when they arrive inside writer errors", () => {
  const message = toUserFacingErrorMessage(
    "failed to write export output 'D:\\exports\\session.mp3': Permission denied (os error 5)",
  );

  assert.equal(
    message,
    "The export file could not be written. Check folder permissions and available disk space.",
  );
});

test("translates startup recovery warnings for skipped autosave", () => {
  const message = toUserFacingErrorMessage("startup warning: local autosave was skipped");

  assert.equal(
    message,
    "The last state was unreadable or unavailable, so the app started without restoring it.",
  );
});

test("keeps validation output in english for visible controls", () => {
  const message = toUserFacingErrorMessage(
    "session.export.duration_minutes: Export duration must be between 1 and 720 minutes. | session.layers[0].loop_settings.crossfade_ms: Loop crossfade must stay between 0 and 10000 ms.",
  );

  assert.match(message, /Export Duration: Export duration must stay between 1 and 720 minutes\./);
  assert.match(message, /Loop Crossfade: Loop crossfade must stay between 0 and 10000 ms\./);
});
