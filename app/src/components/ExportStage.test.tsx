import assert from "node:assert/strict";
import { test } from "node:test";
import { ExportStage } from "./ExportStage";
import {
  createExportSnapshot,
  createSession,
} from "../test/fixtures/sessionFixtures";
import {
  changeValue,
  click,
  findButtonByText,
  findControlByLabel,
  renderComponent,
  treeIncludesText,
} from "../test/reactTree";

test("ExportStage announces RF64 WAV for very long renders and keeps export available", () => {
  const session = createSession({
    sample_rate: 96_000,
    export: {
      format: "wav",
      bitrate_kbps: 320,
      duration_minutes: 720,
      file_stem: "very-long-session",
    },
  });

  const tree = renderComponent(ExportStage, {
    session,
    exportSnapshot: createExportSnapshot(),
    onApplyExportProfile: () => undefined,
    onSetFormat: () => undefined,
    onSetBitrate: () => undefined,
    onSetDuration: () => undefined,
    onSetFileStem: () => undefined,
    onStartExport: () => undefined,
    onCancelExport: () => undefined,
  });

  const exportButton = findButtonByText(tree, "Export Audio");
  assert.notEqual(exportButton.props.disabled, true);
  assert.equal(treeIncludesText(tree, "RF64 WAV"), true);
});

test("ExportStage routes control changes and render actions to handlers", () => {
  const exportProfiles: string[] = [];
  const formatChanges: string[] = [];
  const bitrateChanges: number[] = [];
  const durationChanges: number[] = [];
  const fileStemChanges: string[] = [];
  const actions: string[] = [];

  const tree = renderComponent(ExportStage, {
    session: createSession(),
    exportSnapshot: createExportSnapshot(),
    onApplyExportProfile: (profileId) => exportProfiles.push(profileId),
    onSetFormat: (format) => formatChanges.push(format),
    onSetBitrate: (bitrate) => bitrateChanges.push(bitrate),
    onSetDuration: (duration) => durationChanges.push(duration),
    onSetFileStem: (fileStem) => fileStemChanges.push(fileStem),
    onStartExport: () => actions.push("start"),
    onCancelExport: () => actions.push("cancel"),
  });

  click(findButtonByText(tree, "Apply Focus Review MP3"));
  changeValue(findControlByLabel(tree, "Format"), "wav");
  changeValue(findControlByLabel(tree, "Bitrate"), "256");
  changeValue(findControlByLabel(tree, "Duration"), "90");
  changeValue(findControlByLabel(tree, "File Stem"), "night-stack");

  click(findButtonByText(tree, "Export Audio"));

  assert.deepEqual(exportProfiles, ["focus_review_mp3"]);
  assert.deepEqual(formatChanges, ["wav"]);
  assert.deepEqual(bitrateChanges, [256]);
  assert.deepEqual(durationChanges, [90]);
  assert.deepEqual(fileStemChanges, ["night-stack"]);
  assert.deepEqual(actions, ["start"]);
});

test("ExportStage translates backend export failures before showing them to the user", () => {
  const tree = renderComponent(ExportStage, {
    session: createSession(),
    exportSnapshot: createExportSnapshot({
      status: "failed",
      error_message:
        "failed to write export output 'D:\\exports\\session.mp3': Permission denied (os error 5)",
    }),
    onApplyExportProfile: () => undefined,
    onSetFormat: () => undefined,
    onSetBitrate: () => undefined,
    onSetDuration: () => undefined,
    onSetFileStem: () => undefined,
    onStartExport: () => undefined,
    onCancelExport: () => undefined,
  });

  assert.equal(
    treeIncludesText(
      tree,
      "The export file could not be written. Check folder permissions and available disk space.",
    ),
    true,
  );
  assert.equal(treeIncludesText(tree, "Permission denied"), false);
});

test("ExportStage summarizes runtime warnings instead of duplicating backend details", () => {
  const tree = renderComponent(ExportStage, {
    session: createSession(),
    exportSnapshot: createExportSnapshot({
      warnings: ["export was cancelled"],
      skipped_layer_count: 1,
    }),
    onApplyExportProfile: () => undefined,
    onSetFormat: () => undefined,
    onSetBitrate: () => undefined,
    onSetDuration: () => undefined,
    onSetFileStem: () => undefined,
    onStartExport: () => undefined,
    onCancelExport: () => undefined,
  });

  assert.equal(
    treeIncludesText(
      tree,
      "Render reported 1 warning and skipped 1 layer. Details are in Session Health.",
    ),
    true,
  );
  assert.equal(treeIncludesText(tree, "export was cancelled"), false);
});

test("ExportStage exposes quick duration presets through the export advisor", () => {
  const durationChanges: number[] = [];

  const tree = renderComponent(ExportStage, {
    session: createSession(),
    exportSnapshot: createExportSnapshot(),
    onApplyExportProfile: () => undefined,
    onSetFormat: () => undefined,
    onSetBitrate: () => undefined,
    onSetDuration: (duration) => durationChanges.push(duration),
    onSetFileStem: () => undefined,
    onStartExport: () => undefined,
    onCancelExport: () => undefined,
  });

  click(findButtonByText(tree, "Set 45 min"));

  assert.deepEqual(durationChanges, [45]);
});
