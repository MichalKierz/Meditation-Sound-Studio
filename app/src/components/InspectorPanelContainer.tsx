import { useEffect, useMemo, useState } from "react";
import { findBoundPresetForLayer } from "../lib/sessionPresets";
import {
  buildInspectorViewModel,
  type InspectorSectionFilter,
  type InspectorSectionId,
} from "../lib/inspectorViewModel";
import type {
  Layer,
  LayerFlag,
  PresetCatalog,
} from "../types/session";
import { InspectorPanel } from "./InspectorPanel";

interface InspectorPanelContainerProps {
  layer: Layer | null;
  presetCatalog: PresetCatalog | null;
  onRenameLayer: (layerId: string, nextName: string) => void;
  onSetLayerFlag: (layerId: string, flag: LayerFlag, value: boolean) => void;
  onSetLayerGain: (layerId: string, nextGain: number) => void;
  onPatchLayer: (layerId: string, recipe: (layer: Layer) => Layer) => void;
  onPickSubliminalSource: (layerId: string) => Promise<void> | void;
  onClearSubliminalSource: (layerId: string) => void;
}

export function InspectorPanelContainer({
  layer,
  presetCatalog,
  onRenameLayer,
  onSetLayerFlag,
  onSetLayerGain,
  onPatchLayer,
  onPickSubliminalSource,
  onClearSubliminalSource,
}: InspectorPanelContainerProps) {
  const [sectionFilter, setSectionFilter] = useState<InspectorSectionFilter>("all");
  const [focusedSectionId, setFocusedSectionId] = useState<InspectorSectionId | null>(null);

  const boundPresetName = useMemo(
    () => (layer ? findBoundPresetForLayer(layer, presetCatalog)?.name ?? null : null),
    [layer, presetCatalog],
  );

  const viewModel = useMemo(
    () =>
      layer
        ? buildInspectorViewModel({
            layer,
            boundPresetName,
            sectionFilter,
            focusedSectionId,
          })
        : null,
    [boundPresetName, focusedSectionId, layer, sectionFilter],
  );

  useEffect(() => {
    if (!layer) {
      setSectionFilter("all");
      setFocusedSectionId(null);
      return;
    }

    if (viewModel && focusedSectionId && !viewModel.sections.some((section) => section.id === focusedSectionId)) {
      setFocusedSectionId(null);
    }

    if (viewModel && sectionFilter !== "all" && viewModel.groupCounts[sectionFilter] === 0) {
      setSectionFilter("all");
    }
  }, [focusedSectionId, layer, sectionFilter, viewModel]);

  return (
    <InspectorPanel
      layer={layer}
      presetCatalog={presetCatalog}
      sectionFilter={sectionFilter}
      viewModel={viewModel}
      onRenameLayer={onRenameLayer}
      onSetLayerFlag={onSetLayerFlag}
      onSetLayerGain={onSetLayerGain}
      onPatchLayer={onPatchLayer}
      onPickSubliminalSource={onPickSubliminalSource}
      onClearSubliminalSource={onClearSubliminalSource}
      onSetSectionFilter={(nextFilter) => {
        setFocusedSectionId(null);
        setSectionFilter(nextFilter);
      }}
      onFocusSection={(sectionId) => {
        setFocusedSectionId((current) => (current === sectionId ? null : sectionId));
      }}
      onResetSectionView={() => {
        setFocusedSectionId(null);
        setSectionFilter("all");
      }}
    />
  );
}
