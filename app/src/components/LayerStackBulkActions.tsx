import type { LayerBulkAction } from "../lib/layerBulkActions";
import type { LayerStackViewModel } from "../lib/layerStackView";

interface LayerStackBulkActionsProps {
  viewModel: LayerStackViewModel;
  onApplyBulkAction: (layerIds: string[], action: LayerBulkAction) => void;
}

const BULK_ACTION_GROUPS: Array<{
  key: string;
  title: string;
  description: string;
  tone: "power" | "mute" | "solo" | "bypass";
  actions: Array<{
    key: LayerBulkAction;
    label: string;
  }>;
}> = [
  {
    key: "power",
    title: "Power",
    description:
      "Enable or temporarily silence the whole visible selection without opening each layer one by one.",
    tone: "power",
    actions: [
      { key: "enable_visible", label: "Enable Visible" },
      { key: "disable_visible", label: "Disable Visible" },
    ],
  },
  {
    key: "mute",
    title: "Mute",
    description:
      "Quickly mute or restore audibility for the full filtered block of layers.",
    tone: "mute",
    actions: [
      { key: "mute_visible", label: "Mute Visible" },
      { key: "unmute_visible", label: "Unmute Visible" },
    ],
  },
  {
    key: "solo",
    title: "Solo",
    description:
      "Turn only the current visible view into the active listening area, or clear solo on visible layers.",
    tone: "solo",
    actions: [
      { key: "solo_visible_only", label: "Solo Visible Only" },
      { key: "clear_visible_solo", label: "Clear Visible Solo" },
    ],
  },
  {
    key: "bypass",
    title: "Bypass",
    description:
      "Compare mix variants in bulk by cutting the visible set out or restoring it with one click.",
    tone: "bypass",
    actions: [
      { key: "bypass_visible", label: "Bypass Visible" },
      { key: "restore_visible", label: "Restore Visible" },
    ],
  },
];

export function LayerStackBulkActions({
  viewModel,
  onApplyBulkAction,
}: LayerStackBulkActionsProps) {
  const targetLayerIds = viewModel.visibleLayerIds;
  const actionDisabled = buildDisabledActionMap(viewModel);

  return (
    <div className="layer-stack__bulk">
      <div className="layer-stack__bulk-header">
        <span className="overview-card__label">Bulk Edit Visible Layers</span>
        <p className="layer-stack__bulk-copy">
          {formatBulkSelectionCopy(
            viewModel.visibleCount,
            viewModel.totalCount,
            viewModel.filtersActive,
          )}
        </p>
        <p className="layer-stack__bulk-note">
          Solo Visible Only applies solo to the visible set and clears it outside that set so
          preview does not depend on hidden layers.
        </p>
      </div>

      <div className="layer-stack__bulk-grid">
        {BULK_ACTION_GROUPS.map((group) => (
          <section
            key={group.key}
            className={`layer-stack__bulk-card layer-stack__bulk-card--${group.tone}`}
          >
            <div className="layer-stack__bulk-card-copy">
              <span className="overview-card__label">{group.title}</span>
              <strong>{group.title} Actions</strong>
              <p>{group.description}</p>
            </div>

            <div className="layer-stack__bulk-actions">
              {group.actions.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  className="action-button"
                  disabled={actionDisabled[action.key]}
                  onClick={() => onApplyBulkAction(targetLayerIds, action.key)}
                >
                  {action.label}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function buildDisabledActionMap(viewModel: LayerStackViewModel) {
  const hasVisibleLayers = viewModel.visibleCount > 0;
  const visibleCount = viewModel.visibleCount;
  const visibleStatusCounts = viewModel.visibleStatusCounts;

  return {
    enable_visible:
      !hasVisibleLayers || visibleStatusCounts.enabled === visibleCount,
    disable_visible:
      !hasVisibleLayers || visibleStatusCounts.enabled === 0,
    mute_visible: !hasVisibleLayers || visibleStatusCounts.muted === visibleCount,
    unmute_visible: !hasVisibleLayers || visibleStatusCounts.muted === 0,
    solo_visible_only:
      !hasVisibleLayers ||
      (visibleStatusCounts.solo === visibleCount &&
        viewModel.statusCounts.solo === visibleCount),
    clear_visible_solo: !hasVisibleLayers || visibleStatusCounts.solo === 0,
    bypass_visible:
      !hasVisibleLayers || visibleStatusCounts.bypassed === visibleCount,
    restore_visible: !hasVisibleLayers || visibleStatusCounts.bypassed === 0,
  } satisfies Record<LayerBulkAction, boolean>;
}

function formatBulkSelectionCopy(
  visibleCount: number,
  totalCount: number,
  filtersActive: boolean,
) {
  if (visibleCount === 0) {
    return "Bulk edit is unavailable right now because the current view does not show any layers.";
  }

  if (!filtersActive) {
    return `Bulk actions currently target the full stack: ${formatCount(visibleCount, "layer")}.`;
  }

  return `Bulk actions currently target only the filtered view: ${visibleCount} of ${formatCount(totalCount, "layer")}.`;
}

function formatCount(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}
