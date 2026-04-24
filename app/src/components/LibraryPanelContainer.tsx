import { useDeferredValue, useState } from "react";
import {
  buildLibraryCatalogViewModel,
  type LibraryCatalogContentFilter,
  type LibraryCatalogPresetFilter,
} from "../lib/libraryCatalogView";
import type {
  Layer,
  PresetCatalog,
  LastStateSnapshot,
  Session,
} from "../types/session";
import { LibraryPanel } from "./LibraryPanel";

interface LibraryPanelContainerProps {
  session: Session;
  selectedLayerId: string;
  selectedLayer: Layer | null;
  presetCatalog: PresetCatalog | null;
  lastState: LastStateSnapshot | null;
  onAddLayer: (kind: Layer["kind"]) => void;
  onAddLayerFromPreset: (kind: Layer["kind"], presetId: string) => void;
  onSelectLayer: (layerId: string) => void;
  onApplySessionTemplate: (templateId: string) => void;
  onApplyLayerPreset: (presetId: string) => void;
  onSaveLastState: () => void;
  onRestoreLastState: () => void;
}

export function LibraryPanelContainer({
  session,
  selectedLayerId,
  selectedLayer,
  presetCatalog,
  lastState,
  onAddLayer,
  onAddLayerFromPreset,
  onSelectLayer,
  onApplySessionTemplate,
  onApplyLayerPreset,
  onSaveLastState,
  onRestoreLastState,
}: LibraryPanelContainerProps) {
  const [catalogSearchQuery, setCatalogSearchQuery] = useState("");
  const [catalogContentFilter, setCatalogContentFilter] =
    useState<LibraryCatalogContentFilter>("all");
  const [catalogPresetFilter, setCatalogPresetFilter] =
    useState<LibraryCatalogPresetFilter>("selected_layer");
  const deferredCatalogSearchQuery = useDeferredValue(catalogSearchQuery);

  const catalogViewModel = buildLibraryCatalogViewModel({
    presetCatalog,
    selectedLayer,
    searchQuery: deferredCatalogSearchQuery,
    contentFilter: catalogContentFilter,
    presetFilter: catalogPresetFilter,
  });

  return (
    <LibraryPanel
      session={session}
      selectedLayerId={selectedLayerId}
      lastState={lastState}
      catalogSearchQuery={catalogSearchQuery}
      catalogContentFilter={catalogContentFilter}
      catalogPresetFilter={catalogPresetFilter}
      catalogViewModel={catalogViewModel}
      onAddLayer={onAddLayer}
      onAddLayerFromPreset={onAddLayerFromPreset}
      onSelectLayer={onSelectLayer}
      onApplySessionTemplate={onApplySessionTemplate}
      onApplyLayerPreset={onApplyLayerPreset}
      onSaveLastState={onSaveLastState}
      onRestoreLastState={onRestoreLastState}
      onCatalogSearchQueryChange={setCatalogSearchQuery}
      onSetCatalogContentFilter={setCatalogContentFilter}
      onSetCatalogPresetFilter={setCatalogPresetFilter}
      onResetCatalogFilters={() => {
        setCatalogSearchQuery("");
        setCatalogContentFilter("all");
        setCatalogPresetFilter("selected_layer");
      }}
    />
  );
}
