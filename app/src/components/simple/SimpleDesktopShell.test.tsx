import assert from "node:assert/strict";
import { test } from "node:test";
import { SimpleDesktopShell } from "./SimpleDesktopShell";
import {
  createExportSnapshot,
  createPresetCatalog,
  createPreviewSnapshot,
  createSession,
} from "../../test/fixtures/sessionFixtures";
import {
  click,
  findButtonByText,
  findControlByLabel,
  renderComponent,
  treeIncludesText,
} from "../../test/reactTree";

test("SimpleDesktopShell renders the flat creator workflow and transport strip", () => {
  const calls: string[] = [];
  const tree = renderComponent(SimpleDesktopShell, {
    activeTab: "creator",
    defaultExportDirectory: "D:\\exports",
    errorMessage: null,
    exportSnapshot: createExportSnapshot(),
    isStartingPreview: false,
    loadingSubliminalSourceLayerIds: [],
    presetCatalog: createPresetCatalog(),
    preview: createPreviewSnapshot({ status: "running" }),
    session: createSession(),
    startupNotice: null,
    onAddLayer: () => undefined,
    onCancelExport: () => undefined,
    onClearSubliminalSource: () => undefined,
    onDeleteLayer: () => undefined,
    onPatchLayer: () => undefined,
    onPausePreview: () => calls.push("Pause"),
    onPickExportDirectory: () => undefined,
    onPickSubliminalSource: () => undefined,
    onSaveLayerPreset: async () => undefined,
    onSetActiveTab: (tab) => calls.push(tab),
    onSetExportBitrate: () => undefined,
    onSetExportDuration: () => undefined,
    onSetExportFileStem: () => undefined,
    onSetExportFormat: () => undefined,
    onSetLayerFlag: () => undefined,
    onSetLayerGain: () => undefined,
    onSetMasterGain: () => undefined,
    onSetPreviewVolume: () => undefined,
    onSetSampleRate: () => undefined,
    onStartExport: () => undefined,
    onStartPreview: () => undefined,
    onStopPreview: () => undefined,
  });

  assert.equal(treeIncludesText(tree, "Noise"), true);
  assert.equal(treeIncludesText(tree, "Binaural Beats"), true);
  assert.equal(treeIncludesText(tree, "Audio Loops"), true);
  assert.equal(treeIncludesText(tree, "Continuous Preview"), true);
  assert.notEqual(findControlByLabel(tree, "Preview Volume"), null);

  click(findButtonByText(tree, "Export"));
  click(findButtonByText(tree, "Pause"));

  assert.deepEqual(calls, ["export", "Pause"]);
});

test("SimpleDesktopShell exposes export controls without project-file actions", () => {
  const calls: string[] = [];
  const tree = renderComponent(SimpleDesktopShell, {
    activeTab: "export",
    defaultExportDirectory: "D:\\exports",
    errorMessage: "Test Error",
    exportSnapshot: createExportSnapshot({ status: "running", progress_percent: 32 }),
    isStartingPreview: false,
    loadingSubliminalSourceLayerIds: [],
    presetCatalog: createPresetCatalog(),
    preview: createPreviewSnapshot({ status: "stopped" }),
    session: createSession(),
    startupNotice: "Test Warning",
    onAddLayer: () => undefined,
    onCancelExport: () => calls.push("Cancel"),
    onClearSubliminalSource: () => undefined,
    onDeleteLayer: () => undefined,
    onPatchLayer: () => undefined,
    onPausePreview: () => undefined,
    onPickExportDirectory: () => undefined,
    onPickSubliminalSource: () => undefined,
    onSaveLayerPreset: async () => undefined,
    onSetActiveTab: () => undefined,
    onSetExportBitrate: () => undefined,
    onSetExportDuration: () => undefined,
    onSetExportFileStem: () => undefined,
    onSetExportFormat: () => undefined,
    onSetLayerFlag: () => undefined,
    onSetLayerGain: () => undefined,
    onSetMasterGain: () => undefined,
    onSetPreviewVolume: () => undefined,
    onSetSampleRate: () => undefined,
    onStartExport: () => calls.push("Start Export"),
    onStartPreview: () => undefined,
    onStopPreview: () => undefined,
  });

  assert.equal(treeIncludesText(tree, "Test Error"), true);
  assert.equal(treeIncludesText(tree, "Test Warning"), true);
  assert.equal(treeIncludesText(tree, "Export Settings"), true);
  assert.equal(treeIncludesText(tree, "Rendering 32%"), true);
  assert.equal(treeIncludesText(tree, "Continuous Preview"), true);
  assert.equal(treeIncludesText(tree, "Open"), false);
  assert.equal(treeIncludesText(tree, "Save As"), false);
  assert.equal(treeIncludesText(tree, "Soft Clip"), false);

  click(findButtonByText(tree, "Cancel"));

  assert.deepEqual(calls, ["Cancel"]);
});

test("SimpleDesktopShell exposes preparing preview state while play waits for runtime warmup", () => {
  const tree = renderComponent(SimpleDesktopShell, {
    activeTab: "creator",
    defaultExportDirectory: "D:\\exports",
    errorMessage: null,
    exportSnapshot: createExportSnapshot(),
    isStartingPreview: true,
    loadingSubliminalSourceLayerIds: [],
    presetCatalog: createPresetCatalog(),
    preview: createPreviewSnapshot({ status: "stopped" }),
    session: createSession(),
    startupNotice: null,
    onAddLayer: () => undefined,
    onCancelExport: () => undefined,
    onClearSubliminalSource: () => undefined,
    onDeleteLayer: () => undefined,
    onPatchLayer: () => undefined,
    onPausePreview: () => undefined,
    onPickExportDirectory: () => undefined,
    onPickSubliminalSource: () => undefined,
    onSaveLayerPreset: async () => undefined,
    onSetActiveTab: () => undefined,
    onSetExportBitrate: () => undefined,
    onSetExportDuration: () => undefined,
    onSetExportFileStem: () => undefined,
    onSetExportFormat: () => undefined,
    onSetLayerFlag: () => undefined,
    onSetLayerGain: () => undefined,
    onSetMasterGain: () => undefined,
    onSetPreviewVolume: () => undefined,
    onSetSampleRate: () => undefined,
    onStartExport: () => undefined,
    onStartPreview: () => undefined,
    onStopPreview: () => undefined,
  });

  const preparingButton = findButtonByText(tree, "Preparing...");
  assert.equal(preparingButton.props.disabled, true);
  assert.equal(treeIncludesText(tree, "Preparing Preview"), true);
});
