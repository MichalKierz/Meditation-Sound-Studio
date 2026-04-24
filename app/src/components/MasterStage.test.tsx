import assert from "node:assert/strict";
import { test } from "node:test";
import { MasterStage } from "./MasterStage";
import { createPreviewSnapshot, createSession } from "../test/fixtures/sessionFixtures";
import {
  changeValue,
  click,
  findButtonByText,
  findControlByLabel,
  renderComponent,
  treeIncludesText,
} from "../test/reactTree";

test("MasterStage routes preview and master control changes to handlers", () => {
  const masterProfileChanges: string[] = [];
  const sampleRateChanges: number[] = [];
  const previewGainChanges: number[] = [];
  const previewSafeGainChanges: number[] = [];
  const previewAutoRefreshChanges: boolean[] = [];
  const masterGainChanges: number[] = [];
  const masterLimiterChanges: boolean[] = [];
  const masterSoftClipChanges: number[] = [];

  const tree = renderComponent(MasterStage, {
    session: createSession(),
    preview: createPreviewSnapshot({ status: "running" }),
    onApplyMasterProfile: (profileId) => masterProfileChanges.push(profileId),
    onSetSampleRate: (value) => sampleRateChanges.push(value),
    onSetPreviewGain: (value) => previewGainChanges.push(value),
    onSetPreviewSafeGain: (value) => previewSafeGainChanges.push(value),
    onSetPreviewAutoRefresh: (value) => previewAutoRefreshChanges.push(value),
    onSetMasterGain: (value) => masterGainChanges.push(value),
    onSetMasterLimiterEnabled: (value) => masterLimiterChanges.push(value),
    onSetMasterSoftClipDrive: (value) => masterSoftClipChanges.push(value),
  });

  click(findButtonByText(tree, "Apply Quiet Focus"));
  changeValue(findControlByLabel(tree, "Sample Rate"), "96000");
  changeValue(findControlByLabel(tree, "Preview Gain"), "24");
  changeValue(findControlByLabel(tree, "Preview Safety Ceiling"), "18");
  changeValue(findControlByLabel(tree, "Live Update on Change"), "", false);
  changeValue(findControlByLabel(tree, "Master Gain"), "80");
  changeValue(findControlByLabel(tree, "Limiter"), "", false);
  changeValue(findControlByLabel(tree, "Soft Clip Drive"), "22.4");

  assert.deepEqual(masterProfileChanges, ["quiet_focus"]);
  assert.deepEqual(sampleRateChanges, [96_000]);
  assert.deepEqual(previewGainChanges, [24]);
  assert.deepEqual(previewSafeGainChanges, [18]);
  assert.deepEqual(previewAutoRefreshChanges, [false]);
  assert.deepEqual(masterGainChanges, [80]);
  assert.deepEqual(masterLimiterChanges, [false]);
  assert.deepEqual(masterSoftClipChanges, [22.4]);
});

test("MasterStage warns when running preview waits for manual restart", () => {
  const tree = renderComponent(MasterStage, {
    session: createSession({
      preview: {
        safe_gain: 10,
        continuous: true,
        auto_refresh_on_change: false,
      },
    }),
    preview: createPreviewSnapshot({ status: "running" }),
    onApplyMasterProfile: () => undefined,
    onSetSampleRate: () => undefined,
    onSetPreviewGain: () => undefined,
    onSetPreviewSafeGain: () => undefined,
    onSetPreviewAutoRefresh: () => undefined,
    onSetMasterGain: () => undefined,
    onSetMasterLimiterEnabled: () => undefined,
    onSetMasterSoftClipDrive: () => undefined,
  });

  assert.equal(treeIncludesText(tree, "Live update is currently disabled."), true);
  assert.equal(treeIncludesText(tree, "Current Profile"), true);
  assert.equal(treeIncludesText(tree, "Master Snapshot"), true);
});
