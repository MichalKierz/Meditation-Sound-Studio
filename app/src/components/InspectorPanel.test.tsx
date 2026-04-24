import assert from "node:assert/strict";
import { test } from "node:test";
import { InspectorPanel } from "./InspectorPanel";
import { buildInspectorViewModel } from "../lib/inspectorViewModel";
import { findBoundPresetForLayer } from "../lib/sessionPresets";
import {
  createImportedAudioFile,
  createNoiseLayer,
  createPresetCatalog,
  createSubliminalLayer,
} from "../test/fixtures/sessionFixtures";
import {
  changeValue,
  click,
  findButtonByText,
  findControlByLabel,
  renderComponent,
  treeIncludesText,
} from "../test/reactTree";
import type { Layer } from "../types/session";

test("InspectorPanel reapplies the bound preset without touching layer gain", () => {
  const presetCatalog = createPresetCatalog();
  let currentLayer: Layer = createNoiseLayer({
    name: "Custom Noise",
    gain: 77,
    preset_id: "pink",
    alpha: -0.4,
  });

  const tree = renderComponent(InspectorPanel, createInspectorPanelProps({
    layer: currentLayer,
    presetCatalog,
    onPatchLayer: (_layerId: string, recipe: (layer: Layer) => Layer) => {
      currentLayer = recipe(currentLayer);
    },
  }));

  click(findButtonByText(tree, "Reapply Preset"));

  assert.equal(currentLayer.kind, "noise");
  assert.equal(currentLayer.name, "Custom Noise");
  assert.equal(currentLayer.gain, 77);
  assert.equal(currentLayer.alpha, 0.85);
});

test("InspectorPanel keeps only wobble controls for noise modulation", () => {
  const presetCatalog = createPresetCatalog();
  let currentLayer: Layer = createNoiseLayer({
    wobble: {
      enabled: true,
      rate_hz: 6,
      depth: 38,
      phase_offset_degrees: 180,
    },
    brainwave: {
      enabled: true,
      rate_hz: 6,
      depth: 42,
      phase_offset_degrees: 180,
    },
  });

  const tree = renderComponent(InspectorPanel, createInspectorPanelProps({
    layer: currentLayer,
    presetCatalog,
    onPatchLayer: (_layerId: string, recipe: (layer: Layer) => Layer) => {
      currentLayer = recipe(currentLayer);
    },
  }));

  changeValue(findControlByLabel(tree, "Wobble Phase Offset"), "90");

  assert.equal(currentLayer.kind, "noise");
  assert.equal(currentLayer.wobble.phase_offset_degrees, 90);
  assert.equal(treeIncludesText(tree, "Brainwave Modulation"), false);
  assert.equal(treeIncludesText(tree, "Brainwave Phase Offset"), false);
});

test("InspectorPanel reset to default clears imported subliminal source", () => {
  const presetCatalog = createPresetCatalog();
  let currentLayer: Layer = createSubliminalLayer({
    name: "Loaded Subliminal",
    enabled: true,
    source: createImportedAudioFile({ file_name: "affirmation.wav" }),
    preset_id: "masked-wide",
  });

  const tree = renderComponent(InspectorPanel, createInspectorPanelProps({
    layer: currentLayer,
    presetCatalog,
    onPatchLayer: (_layerId: string, recipe: (layer: Layer) => Layer) => {
      currentLayer = recipe(currentLayer);
    },
  }));

  click(findButtonByText(tree, "Reset To Default"));

  assert.equal(currentLayer.kind, "subliminal");
  assert.equal(currentLayer.name, "Whisper Center");
  assert.equal(currentLayer.enabled, false);
  assert.equal(currentLayer.source, null);
});

test("InspectorPanel can focus a single section without hiding preset tools", () => {
  const presetCatalog = createPresetCatalog();
  const layer = createNoiseLayer();

  const tree = renderComponent(InspectorPanel, createInspectorPanelProps({
    layer,
    presetCatalog,
    sectionFilter: "modulation",
    focusedSectionId: "noise_wobble",
  }));

  assert.equal(treeIncludesText(tree, "Reapply Preset"), true);
  assert.equal(treeIncludesText(tree, "Noise Wobble"), true);
  assert.equal(treeIncludesText(tree, "Texture Shaping"), false);
  assert.equal(treeIncludesText(tree, "Brainwave Modulation"), false);
  assert.equal(treeIncludesText(tree, "Focused on Noise Wobble"), true);
});

function createInspectorPanelProps(
  overrides: Partial<InspectorPanelPropsFixture> & {
    layer: Layer;
    presetCatalog: ReturnType<typeof createPresetCatalog>;
  },
) {
  const boundPresetName =
    findBoundPresetForLayer(overrides.layer, overrides.presetCatalog)?.name ?? null;
  const sectionFilter = overrides.sectionFilter ?? "all";
  const viewModel =
    overrides.viewModel ??
    buildInspectorViewModel({
      layer: overrides.layer,
      boundPresetName,
      sectionFilter,
      focusedSectionId: overrides.focusedSectionId ?? null,
    });

  return {
    layer: overrides.layer,
    presetCatalog: overrides.presetCatalog,
    sectionFilter,
    viewModel,
    onRenameLayer: overrides.onRenameLayer ?? (() => undefined),
    onSetLayerFlag: overrides.onSetLayerFlag ?? (() => undefined),
    onSetLayerGain: overrides.onSetLayerGain ?? (() => undefined),
    onPatchLayer: overrides.onPatchLayer ?? (() => undefined),
    onPickSubliminalSource: overrides.onPickSubliminalSource ?? (() => undefined),
    onClearSubliminalSource: overrides.onClearSubliminalSource ?? (() => undefined),
    onSetSectionFilter: overrides.onSetSectionFilter ?? (() => undefined),
    onFocusSection: overrides.onFocusSection ?? (() => undefined),
    onResetSectionView: overrides.onResetSectionView ?? (() => undefined),
  };
}

interface InspectorPanelPropsFixture {
  sectionFilter: "all" | "core" | "modulation" | "source";
  focusedSectionId:
    | "basics"
    | "noise_texture"
    | "noise_wobble"
    | "binaural_pulse"
    | "subliminal_source"
    | "subliminal_loop"
    | "subliminal_wobble"
    | null;
  viewModel: ReturnType<typeof buildInspectorViewModel>;
  onRenameLayer: (layerId: string, nextName: string) => void;
  onSetLayerFlag: (layerId: string, flag: string, value: boolean) => void;
  onSetLayerGain: (layerId: string, nextGain: number) => void;
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void;
  onPickSubliminalSource: (layerId: string) => void;
  onClearSubliminalSource: (layerId: string) => void;
  onSetSectionFilter: (filter: "all" | "core" | "modulation" | "source") => void;
  onFocusSection: (sectionId: string) => void;
  onResetSectionView: () => void;
}
