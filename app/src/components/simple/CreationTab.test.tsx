import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSimpleSessionViewModel } from "../../lib/simpleSessionView";
import { CreationTab } from "./CreationTab";
import {
  createImportedAudioFile,
  createNoiseLayer,
  createPresetCatalog,
  createSession,
  createSubliminalLayer,
} from "../../test/fixtures/sessionFixtures";
import {
  click,
  findAllButtonsByText,
  findButtonByText,
  renderComponent,
  treeIncludesText,
} from "../../test/reactTree";

test("CreationTab renders every layer instead of collapsing duplicate kinds", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createNoiseLayer({
        id: "layer-noise-secondary",
        name: "Pink Wash",
        enabled: false,
      }),
      createSubliminalLayer({
        id: "layer-subliminal-a",
        name: "Loop A",
        enabled: true,
        source: createImportedAudioFile({ file_name: "loop-a.mp3", duration_seconds: 12.4 }),
      }),
      createSubliminalLayer({
        id: "layer-subliminal-b",
        name: "Loop B",
        enabled: true,
        source: null,
      }),
    ],
  });
  const tree = renderComponent(CreationTab, {
    loadingSubliminalSourceLayerIds: [],
    session,
    presetCatalog: createPresetCatalog(),
    viewModel: buildSimpleSessionViewModel({
      session,
    }),
    onAddLayer: () => undefined,
    onClearSubliminalSource: () => undefined,
    onDeleteLayer: () => undefined,
    onPatchLayer: () => undefined,
    onPickSubliminalSource: () => undefined,
    onSaveLayerPreset: async () => undefined,
    onSetLayerFlag: () => undefined,
    onSetLayerGain: () => undefined,
    onSetMasterGain: () => undefined,
    onSetSampleRate: () => undefined,
  });

  assert.equal(treeIncludesText(tree, "Noise 2"), true);
  assert.equal(treeIncludesText(tree, "Audio Loop 1"), true);
  assert.equal(treeIncludesText(tree, "Audio Loop 2"), true);
  assert.equal(treeIncludesText(tree, "2 Layers"), true);
  assert.equal(treeIncludesText(tree, "1 Waiting"), true);
  assert.equal(treeIncludesText(tree, "loop-a.mp3"), true);
  assert.equal(treeIncludesText(tree, "Preset"), true);
  assert.equal(treeIncludesText(tree, "Color Bias"), true);
  assert.equal(treeIncludesText(tree, "Tilt"), true);
  assert.equal(treeIncludesText(tree, "Wobble Phase Offset"), true);
  assert.equal(treeIncludesText(tree, "Trim"), false);
  assert.equal(treeIncludesText(tree, "Crossfade"), true);
  assert.equal(treeIncludesText(tree, "Brainwave Modulation"), false);
  assert.equal(treeIncludesText(tree, "Brainwave Phase Offset"), false);
  assert.equal(treeIncludesText(tree, "This Simple View Controls The First Layer In"), false);
});

test("CreationTab exposes add and remove actions for flat multi-layer editing", () => {
  const calls: string[] = [];
  const session = createSession();
  const tree = renderComponent(CreationTab, {
    loadingSubliminalSourceLayerIds: [],
    session,
    presetCatalog: createPresetCatalog(),
    viewModel: buildSimpleSessionViewModel({
      session,
    }),
    onAddLayer: (kind) => calls.push(`add:${kind}`),
    onClearSubliminalSource: () => undefined,
    onDeleteLayer: (layerId) => calls.push(`delete:${layerId}`),
    onPatchLayer: () => undefined,
    onPickSubliminalSource: () => undefined,
    onSaveLayerPreset: async () => undefined,
    onSetLayerFlag: () => undefined,
    onSetLayerGain: () => undefined,
    onSetMasterGain: () => undefined,
    onSetSampleRate: () => undefined,
  });

  click(findButtonByText(tree, "Add Noise Layer"));
  click(findButtonByText(tree, "Add Audio Loop"));
  click(findAllButtonsByText(tree, "Remove")[0]!);

  assert.deepEqual(calls, [
    "add:noise",
    "add:subliminal",
    "delete:layer-noise-main",
  ]);
});

test("CreationTab shows import progress for the active audio-loop layer", () => {
  const session = createSession({
    layers: [
      createNoiseLayer(),
      createSubliminalLayer({
        id: "layer-subliminal-b",
        name: "Loop B",
        enabled: true,
        source: null,
      }),
    ],
  });

  const tree = renderComponent(CreationTab, {
    loadingSubliminalSourceLayerIds: ["layer-subliminal-b"],
    session,
    presetCatalog: createPresetCatalog(),
    viewModel: buildSimpleSessionViewModel({
      session,
    }),
    onAddLayer: () => undefined,
    onClearSubliminalSource: () => undefined,
    onDeleteLayer: () => undefined,
    onPatchLayer: () => undefined,
    onPickSubliminalSource: () => undefined,
    onSaveLayerPreset: async () => undefined,
    onSetLayerFlag: () => undefined,
    onSetLayerGain: () => undefined,
    onSetMasterGain: () => undefined,
    onSetSampleRate: () => undefined,
  });

  const analyzeButton = findButtonByText(tree, "Analyzing File...");
  assert.equal(treeIncludesText(tree, "Analyzing..."), true);
  assert.equal(analyzeButton.props.disabled, true);
});
