import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyMasterProfile,
  detectMatchingMasterProfile,
  listMasterProfiles,
} from "./masterProfiles";
import { createSession } from "../test/fixtures/sessionFixtures";

test("applyMasterProfile updates preview and master routing atomically", () => {
  const session = createSession();
  const nextSession = applyMasterProfile(session, "high_detail_review");

  assert.equal(nextSession.sample_rate, 96_000);
  assert.equal(nextSession.preview_gain, 18);
  assert.equal(nextSession.preview.safe_gain, 20);
  assert.equal(nextSession.preview.auto_refresh_on_change, false);
  assert.equal(nextSession.master.gain, 74);
  assert.equal(nextSession.master.limiter_enabled, true);
  assert.equal(nextSession.master.soft_clip_drive, 10);
  assert.equal(nextSession.preview.continuous, session.preview.continuous);
});

test("detectMatchingMasterProfile recognizes curated routing presets", () => {
  const quietSession = applyMasterProfile(createSession(), "quiet_focus");
  const balancedSession = applyMasterProfile(createSession(), "balanced_flow");
  const customSession = createSession({
    preview_gain: 19,
    preview: {
      safe_gain: 23,
      continuous: true,
      auto_refresh_on_change: false,
    },
  });

  assert.equal(detectMatchingMasterProfile(quietSession), "quiet_focus");
  assert.equal(detectMatchingMasterProfile(balancedSession), "balanced_flow");
  assert.equal(detectMatchingMasterProfile(customSession), null);
});

test("listMasterProfiles exposes stable curated profile ids", () => {
  assert.deepEqual(
    listMasterProfiles().map((profile) => profile.id),
    ["quiet_focus", "balanced_flow", "high_detail_review"],
  );
});
