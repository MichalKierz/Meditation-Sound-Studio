import type { DragEvent } from "react";
import { LayerStackBulkActions } from "./LayerStackBulkActions";
import type { LayerDropPosition } from "../lib/layerManagement";
import type { LayerBulkAction } from "../lib/layerBulkActions";
import {
  describeLayerForStack,
  type LayerStackKindFilter,
  type LayerStackStatusFilter,
  type LayerStackViewModel,
} from "../lib/layerStackView";
import type { LayerFlag } from "../types/session";
import { getLayerKindLabel } from "../types/session";

interface LayerStackProps {
  selectedLayerId: string;
  canDeleteLayers: boolean;
  searchQuery: string;
  kindFilter: LayerStackKindFilter;
  statusFilter: LayerStackStatusFilter;
  viewModel: LayerStackViewModel;
  draggingLayerId: string | null;
  dropTarget: {
    layerId: string;
    position: LayerDropPosition;
  } | null;
  canReorderVisibleStack: boolean;
  onSearchQueryChange: (query: string) => void;
  onSetKindFilter: (filter: LayerStackKindFilter) => void;
  onSetStatusFilter: (filter: LayerStackStatusFilter) => void;
  onResetFilters: () => void;
  onRevealSelectedLayer: () => void;
  onApplyBulkAction: (layerIds: string[], action: LayerBulkAction) => void;
  onSelectLayer: (layerId: string) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onMoveLayerUp: (layerId: string) => void;
  onMoveLayerDown: (layerId: string) => void;
  onSetLayerFlag: (layerId: string, flag: LayerFlag, value: boolean) => void;
  onSetLayerGain: (layerId: string, nextGain: number) => void;
  onStartDraggingLayer: (
    event: DragEvent<HTMLButtonElement>,
    layerId: string,
  ) => void;
  onDragOverLayer: (event: DragEvent<HTMLElement>, layerId: string) => void;
  onDropOnLayer: (event: DragEvent<HTMLElement>, layerId: string) => void;
  onClearDragState: () => void;
}

export function LayerStack({
  selectedLayerId,
  canDeleteLayers,
  searchQuery,
  kindFilter,
  statusFilter,
  viewModel,
  draggingLayerId,
  dropTarget,
  canReorderVisibleStack,
  onSearchQueryChange,
  onSetKindFilter,
  onSetStatusFilter,
  onResetFilters,
  onRevealSelectedLayer,
  onApplyBulkAction,
  onSelectLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayerUp,
  onMoveLayerDown,
  onSetLayerFlag,
  onSetLayerGain,
  onStartDraggingLayer,
  onDragOverLayer,
  onDropOnLayer,
  onClearDragState,
}: LayerStackProps) {
  const selectedLayerHidden = viewModel.filtersActive && !viewModel.selectedLayerVisible;

  return (
    <section className="panel panel--stack">
      <div className="panel__header panel__header--compact">
        <div>
          <span className="eyebrow">Session Mixer</span>
          <h2>Layer Stack</h2>
        </div>
        <p className="panel__lead panel__lead--compact">
          Each layer keeps its own gain, mute, solo and bypass state. Larger
          sessions can be searched, filtered and batch-edited without losing the
          currently selected layer.
        </p>
      </div>

      <div className="panel__section">
        <div className="layer-stack__tools">
          <label className="field layer-stack__search">
            <div className="field__label-row">
              <span>Find Layer</span>
              <strong>{viewModel.visibleCount} visible</strong>
            </div>
            <input
              className="field__input"
              type="text"
              value={searchQuery}
              placeholder="Search by name, type or summary"
              onChange={(event) => onSearchQueryChange(event.target.value)}
            />
            <small>Searches layer names, engine types and the short mix summary.</small>
          </label>

          <div className="layer-stack__filter-group">
            <span className="overview-card__label">Kind Filter</span>
            <div className="layer-stack__chip-row">
              <FilterButton
                label="All Kinds"
                count={viewModel.totalCount}
                isActive={kindFilter === "all"}
                onClick={() => onSetKindFilter("all")}
              />
              <FilterButton
                label="Noise"
                count={viewModel.kindCounts.noise}
                isActive={kindFilter === "noise"}
                onClick={() => onSetKindFilter("noise")}
              />
              <FilterButton
                label="Binaural"
                count={viewModel.kindCounts.binaural}
                isActive={kindFilter === "binaural"}
                onClick={() => onSetKindFilter("binaural")}
              />
              <FilterButton
                label="Subliminal"
                count={viewModel.kindCounts.subliminal}
                isActive={kindFilter === "subliminal"}
                onClick={() => onSetKindFilter("subliminal")}
              />
            </div>
          </div>

          <div className="layer-stack__filter-group">
            <span className="overview-card__label">State Filter</span>
            <div className="layer-stack__chip-row">
              <FilterButton
                label="Any State"
                count={viewModel.totalCount}
                isActive={statusFilter === "all"}
                onClick={() => onSetStatusFilter("all")}
              />
              <FilterButton
                label="Enabled"
                count={viewModel.statusCounts.enabled}
                isActive={statusFilter === "enabled"}
                onClick={() => onSetStatusFilter("enabled")}
              />
              <FilterButton
                label="Muted"
                count={viewModel.statusCounts.muted}
                isActive={statusFilter === "muted"}
                onClick={() => onSetStatusFilter("muted")}
              />
              <FilterButton
                label="Solo"
                count={viewModel.statusCounts.solo}
                isActive={statusFilter === "solo"}
                onClick={() => onSetStatusFilter("solo")}
              />
              <FilterButton
                label="Bypassed"
                count={viewModel.statusCounts.bypassed}
                isActive={statusFilter === "bypassed"}
                onClick={() => onSetStatusFilter("bypassed")}
              />
              <FilterButton
                label="Needs Source"
                count={viewModel.statusCounts.needs_source}
                isActive={statusFilter === "needs_source"}
                onClick={() => onSetStatusFilter("needs_source")}
              />
            </div>
          </div>

          <div className="layer-stack__actions">
            <button
              type="button"
              className="chip"
              onClick={onResetFilters}
              disabled={!viewModel.filtersActive}
            >
              Reset Filters
            </button>
            {selectedLayerHidden ? (
              <button
                type="button"
                className="chip chip--active"
                onClick={onRevealSelectedLayer}
              >
                Reveal Selected Layer
              </button>
            ) : null}
          </div>

          <LayerStackBulkActions
            viewModel={viewModel}
            onApplyBulkAction={onApplyBulkAction}
          />
        </div>

        <p className="layer-stack__status-copy">
          {formatLayerStackSummary(
            viewModel.visibleCount,
            viewModel.totalCount,
            viewModel.hiddenCount,
            viewModel.filtersActive,
          )}
        </p>

        {selectedLayerHidden ? (
          <div className="layer-stack__notice">
            The selected layer "{viewModel.selectedLayerName ?? "Unknown Layer"}"
            is hidden by the active filters. Use Reveal Selected Layer to restore
            the full stack and sync the view with the inspector.
          </div>
        ) : null}

        {!canReorderVisibleStack ? (
          <div className="layer-stack__notice">
            Reordering is temporarily locked while search or filters are active.
            That is intentional: a filtered view does not show the full stack, so
            drag-and-drop or move up/down could produce misleading results.
          </div>
        ) : null}
      </div>

      {viewModel.visibleEntries.length === 0 ? (
        <div className="panel__section">
          <div className="layer-stack__empty">
            <strong>No layers match the current filters.</strong>
            <p>
              This view is currently hiding every layer. Change the search, kind
              or state filters, or reset everything to return to the full mixer.
            </p>
            <div className="panel-actions">
              <button
                type="button"
                className="action-button action-button--primary"
                onClick={onResetFilters}
              >
                Show Full Stack
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="layer-list">
          {viewModel.visibleEntries.map(({ layer, sessionIndex }) => (
            <article
              key={layer.id}
              className={[
                "layer-card",
                layer.id === selectedLayerId ? "is-selected" : "",
                !layer.enabled ? "is-dimmed" : "",
                draggingLayerId === layer.id ? "is-dragging" : "",
                dropTarget?.layerId === layer.id && dropTarget.position === "before"
                  ? "is-drop-before"
                  : "",
                dropTarget?.layerId === layer.id && dropTarget.position === "after"
                  ? "is-drop-after"
                  : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSelectLayer(layer.id)}
              onDragOver={(event) => onDragOverLayer(event, layer.id)}
              onDrop={(event) => onDropOnLayer(event, layer.id)}
            >
              <div className="layer-card__header">
                <div>
                  <div className="layer-card__meta">
                    <span className="track-index">
                      {String(sessionIndex + 1).padStart(2, "0")}
                    </span>
                    <span className={`kind-pill kind-pill--${layer.kind}`}>
                      {getLayerKindLabel(layer.kind)}
                    </span>
                  </div>
                  <h3>{layer.name}</h3>
                  <p>{describeLayerForStack(layer)}</p>
                </div>

                <div className="layer-card__utility">
                  <button
                    type="button"
                    draggable={canReorderVisibleStack}
                    disabled={!canReorderVisibleStack}
                    className="reorder-handle"
                    title={
                      canReorderVisibleStack
                        ? "Drag this handle to reorder the layer"
                        : "Clear filters to reorder layers in the full stack"
                    }
                    onClick={(event) => event.stopPropagation()}
                    onDragStart={(event) => onStartDraggingLayer(event, layer.id)}
                    onDragEnd={onClearDragState}
                  >
                    Drag
                  </button>
                  <label
                    className="switch switch--inline"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={layer.enabled}
                      onChange={(event) =>
                        onSetLayerFlag(layer.id, "enabled", event.target.checked)
                      }
                    />
                    <span>Enabled</span>
                  </label>
                </div>
              </div>

              <div className="chip-row">
                <button
                  type="button"
                  className="chip"
                  onClick={(event) => {
                    event.stopPropagation();
                    onMoveLayerUp(layer.id);
                  }}
                  disabled={!canReorderVisibleStack || sessionIndex === 0}
                  title={
                    canReorderVisibleStack
                      ? "Move layer up in the stack"
                      : "Clear filters to reorder layers in the full stack"
                  }
                >
                  Move Up
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={(event) => {
                    event.stopPropagation();
                    onMoveLayerDown(layer.id);
                  }}
                  disabled={
                    !canReorderVisibleStack ||
                    sessionIndex === viewModel.totalCount - 1
                  }
                  title={
                    canReorderVisibleStack
                      ? "Move layer down in the stack"
                      : "Clear filters to reorder layers in the full stack"
                  }
                >
                  Move Down
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDuplicateLayer(layer.id);
                  }}
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  className={chipClass(false, "chip--danger")}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDeleteLayer(layer.id);
                  }}
                  disabled={!canDeleteLayers}
                  title={
                    canDeleteLayers
                      ? "Remove this layer from the session"
                      : "A session must keep at least one layer"
                  }
                >
                  Remove
                </button>
                <button
                  type="button"
                  className={chipClass(layer.mute)}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSetLayerFlag(layer.id, "mute", !layer.mute);
                  }}
                >
                  Mute
                </button>
                <button
                  type="button"
                  className={chipClass(layer.solo)}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSetLayerFlag(layer.id, "solo", !layer.solo);
                  }}
                >
                  Solo
                </button>
                <button
                  type="button"
                  className={chipClass(layer.bypass)}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSetLayerFlag(layer.id, "bypass", !layer.bypass);
                  }}
                >
                  Bypass
                </button>
              </div>

              <label className="range-control" onClick={(event) => event.stopPropagation()}>
                <div className="range-control__top">
                  <span>Layer Gain</span>
                  <strong>{Math.round(layer.gain)}%</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={layer.gain}
                  onChange={(event) =>
                    onSetLayerGain(layer.id, Number(event.target.value))
                  }
                />
              </label>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function FilterButton({
  label,
  count,
  isActive,
  onClick,
}: {
  label: string;
  count: number;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={["chip", isActive ? "chip--active" : ""].filter(Boolean).join(" ")}
      aria-pressed={isActive}
      onClick={onClick}
    >
      {label}
      <span className="layer-stack__chip-count">{count}</span>
    </button>
  );
}

function formatLayerStackSummary(
  visibleCount: number,
  totalCount: number,
  hiddenCount: number,
  filtersActive: boolean,
) {
  if (!filtersActive) {
    return `Showing the full stack: ${totalCount} ${formatCount(totalCount, "layer")}.`;
  }

  return `Visible layers: ${visibleCount}/${totalCount}. Filters are hiding ${hiddenCount} ${formatCount(hiddenCount, "entry")}.`;
}

function formatCount(
  count: number,
  singular: string,
  plural = `${singular}s`,
) {
  return count === 1 ? singular : plural;
}

function chipClass(active: boolean, variant?: string) {
  return ["chip", active ? "chip--active" : "", variant ?? ""].filter(Boolean).join(" ");
}
