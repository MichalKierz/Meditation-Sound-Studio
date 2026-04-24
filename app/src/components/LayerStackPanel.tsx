import { useState, type DragEvent } from "react";
import type { LayerDropPosition } from "../lib/layerManagement";
import type { LayerBulkAction } from "../lib/layerBulkActions";
import {
  buildLayerStackViewModel,
  type LayerStackKindFilter,
  type LayerStackStatusFilter,
} from "../lib/layerStackView";
import type { LayerFlag, Session } from "../types/session";
import { LayerStack } from "./LayerStack";

interface LayerStackPanelProps {
  session: Session;
  selectedLayerId: string;
  canDeleteLayers: boolean;
  onSelectLayer: (layerId: string) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onMoveLayerUp: (layerId: string) => void;
  onMoveLayerDown: (layerId: string) => void;
  onReorderLayer: (
    draggedLayerId: string,
    targetLayerId: string,
    position: LayerDropPosition,
  ) => void;
  onApplyBulkAction: (layerIds: string[], action: LayerBulkAction) => void;
  onSetLayerFlag: (layerId: string, flag: LayerFlag, value: boolean) => void;
  onSetLayerGain: (layerId: string, nextGain: number) => void;
}

export function LayerStackPanel({
  session,
  selectedLayerId,
  canDeleteLayers,
  onSelectLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayerUp,
  onMoveLayerDown,
  onReorderLayer,
  onApplyBulkAction,
  onSetLayerFlag,
  onSetLayerGain,
}: LayerStackPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<LayerStackKindFilter>("all");
  const [statusFilter, setStatusFilter] = useState<LayerStackStatusFilter>("all");
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    layerId: string;
    position: LayerDropPosition;
  } | null>(null);

  const viewModel = buildLayerStackViewModel({
    session,
    selectedLayerId,
    searchQuery,
    kindFilter,
    statusFilter,
  });

  const canReorderVisibleStack = !viewModel.filtersActive;

  const clearDragState = () => {
    setDraggingLayerId(null);
    setDropTarget(null);
  };

  const updateDropTarget = (
    event: DragEvent<HTMLElement>,
    targetLayerId: string,
  ) => {
    if (!canReorderVisibleStack || !draggingLayerId || draggingLayerId === targetLayerId) {
      setDropTarget(null);
      return null;
    }

    const nextTarget = {
      layerId: targetLayerId,
      position: resolveDropPosition(event),
    } satisfies { layerId: string; position: LayerDropPosition };

    setDropTarget((current) =>
      current?.layerId === nextTarget.layerId &&
      current.position === nextTarget.position
        ? current
        : nextTarget,
    );

    return nextTarget;
  };

  const resetFilters = () => {
    clearDragState();
    setSearchQuery("");
    setKindFilter("all");
    setStatusFilter("all");
  };

  return (
    <LayerStack
      selectedLayerId={selectedLayerId}
      canDeleteLayers={canDeleteLayers}
      searchQuery={searchQuery}
      kindFilter={kindFilter}
      statusFilter={statusFilter}
      viewModel={viewModel}
      draggingLayerId={draggingLayerId}
      dropTarget={dropTarget}
      canReorderVisibleStack={canReorderVisibleStack}
      onSearchQueryChange={(nextQuery) => {
        clearDragState();
        setSearchQuery(nextQuery);
      }}
      onSetKindFilter={(nextFilter) => {
        clearDragState();
        setKindFilter(nextFilter);
      }}
      onSetStatusFilter={(nextFilter) => {
        clearDragState();
        setStatusFilter(nextFilter);
      }}
      onResetFilters={resetFilters}
      onRevealSelectedLayer={resetFilters}
      onApplyBulkAction={(layerIds, action) => {
        clearDragState();
        onApplyBulkAction(layerIds, action);
      }}
      onSelectLayer={onSelectLayer}
      onDuplicateLayer={onDuplicateLayer}
      onDeleteLayer={onDeleteLayer}
      onMoveLayerUp={onMoveLayerUp}
      onMoveLayerDown={onMoveLayerDown}
      onSetLayerFlag={onSetLayerFlag}
      onSetLayerGain={onSetLayerGain}
      onStartDraggingLayer={(event, layerId) => {
        if (!canReorderVisibleStack) {
          event.preventDefault();
          return;
        }

        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", layerId);
        }

        setDraggingLayerId(layerId);
        setDropTarget(null);
      }}
      onDragOverLayer={(event, layerId) => {
        if (!canReorderVisibleStack || !draggingLayerId) {
          return;
        }

        event.preventDefault();
        updateDropTarget(event, layerId);
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
      }}
      onDropOnLayer={(event, layerId) => {
        if (!canReorderVisibleStack) {
          event.preventDefault();
          clearDragState();
          return;
        }

        event.preventDefault();
        const resolvedTarget = updateDropTarget(event, layerId);
        if (draggingLayerId && resolvedTarget) {
          onReorderLayer(
            draggingLayerId,
            resolvedTarget.layerId,
            resolvedTarget.position,
          );
        }
        clearDragState();
      }}
      onClearDragState={clearDragState}
    />
  );
}

function resolveDropPosition(event: DragEvent<HTMLElement>): LayerDropPosition {
  const bounds = event.currentTarget.getBoundingClientRect();
  const offsetY = event.clientY - bounds.top;
  return offsetY < bounds.height / 2 ? "before" : "after";
}
