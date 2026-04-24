import {
  formatSectionFilterLabel,
  type InspectorSectionFilter,
  type InspectorSectionId,
  type InspectorViewModel,
} from "../../lib/inspectorViewModel";

interface InspectorNavigatorProps {
  viewModel: InspectorViewModel;
  sectionFilter: InspectorSectionFilter;
  onSetSectionFilter: (filter: InspectorSectionFilter) => void;
  onFocusSection: (sectionId: InspectorSectionId) => void;
  onResetSectionView: () => void;
}

export function InspectorNavigator({
  viewModel,
  sectionFilter,
  onSetSectionFilter,
  onFocusSection,
  onResetSectionView,
}: InspectorNavigatorProps) {
  return (
    <div className="inspector-nav">
      <div className="inspector-nav__summary">
        {viewModel.summaryCards.map((card) => (
          <article key={card.label} className="inspector-nav__summary-card">
            <span className="overview-card__label">{card.label}</span>
            <strong>{card.value}</strong>
            <p>{card.note}</p>
          </article>
        ))}
      </div>

      <div className="inspector-nav__toolbar">
        <div className="inspector-nav__filter-group">
          <span className="overview-card__label">Section Filter</span>
          <div className="inspector-nav__chip-row">
            <FilterButton
              label="All Controls"
              count={viewModel.groupCounts.all}
              isActive={sectionFilter === "all"}
              onClick={() => onSetSectionFilter("all")}
            />
            <FilterButton
              label="Core"
              count={viewModel.groupCounts.core}
              isActive={sectionFilter === "core"}
              disabled={viewModel.groupCounts.core === 0}
              onClick={() => onSetSectionFilter("core")}
            />
            <FilterButton
              label="Modulation"
              count={viewModel.groupCounts.modulation}
              isActive={sectionFilter === "modulation"}
              disabled={viewModel.groupCounts.modulation === 0}
              onClick={() => onSetSectionFilter("modulation")}
            />
            <FilterButton
              label="Source / Loop"
              count={viewModel.groupCounts.source}
              isActive={sectionFilter === "source"}
              disabled={viewModel.groupCounts.source === 0}
              onClick={() => onSetSectionFilter("source")}
            />
          </div>
        </div>

        <div className="inspector-nav__filter-group">
          <span className="overview-card__label">Section Focus</span>
          <div className="inspector-nav__chip-row">
            {viewModel.sections.map((section) => (
              <button
                key={section.id}
                type="button"
                className={[
                  "chip",
                  viewModel.focusedSection?.id === section.id ? "chip--active" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-pressed={viewModel.focusedSection?.id === section.id}
                onClick={() => onFocusSection(section.id)}
              >
                {section.label}
              </button>
            ))}
          </div>
        </div>

        <div className="inspector-nav__actions">
          <button
            type="button"
            className="chip"
            disabled={!viewModel.filtersActive}
            onClick={onResetSectionView}
          >
            Show All Sections
          </button>
        </div>
      </div>

      <p className="inspector-nav__status-copy">
        {formatInspectorStatusCopy(viewModel, sectionFilter)}
      </p>
    </div>
  );
}

function FilterButton({
  label,
  count,
  isActive,
  disabled = false,
  onClick,
}: {
  label: string;
  count: number;
  isActive: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={["chip", isActive ? "chip--active" : ""].filter(Boolean).join(" ")}
      aria-pressed={isActive}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
      <span className="inspector-nav__chip-count">{count}</span>
    </button>
  );
}

function formatInspectorStatusCopy(
  viewModel: InspectorViewModel,
  sectionFilter: InspectorSectionFilter,
) {
  if (viewModel.focusedSection) {
    return `Focused on ${viewModel.focusedSection.label}. The remaining ${formatCount(viewModel.hiddenSectionCount, "section")} ${viewModel.hiddenSectionCount === 1 ? "is" : "are"} temporarily hidden.`;
  }

  if (!viewModel.filtersActive) {
    return `Showing the full inspector: ${formatCount(viewModel.groupCounts.all, "section")}.`;
  }

  return `The ${formatSectionFilterLabel(sectionFilter)} filter shows ${viewModel.visibleSectionIds.length}/${viewModel.groupCounts.all} sections. ${formatCount(viewModel.hiddenSectionCount, "section")} hidden.`;
}

function formatCount(
  count: number,
  singular: string,
  plural = `${singular}s`,
) {
  return `${count} ${count === 1 ? singular : plural}`;
}
