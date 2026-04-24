import type {
  SessionHealthSeverity,
  SessionHealthSnapshot,
  SessionHealthSource,
} from "../lib/sessionHealth";
import {
  SESSION_HEALTH_SEVERITY_ORDER,
  SESSION_HEALTH_SOURCE_ORDER,
  type SessionHealthSeverityFilter,
  type SessionHealthSourceFilters,
  type SessionHealthViewModel,
} from "../lib/sessionHealthViewModel";

interface SessionHealthCenterProps {
  health: SessionHealthSnapshot;
  viewModel: SessionHealthViewModel;
  severityFilter: SessionHealthSeverityFilter;
  sourceFilters: SessionHealthSourceFilters;
  selectedLayerId?: string | null;
  onSelectLayer?: (layerId: string) => void;
  onSetSeverityFilter?: (severity: SessionHealthSeverityFilter) => void;
  onToggleSource?: (source: SessionHealthSource) => void;
  onResetFilters?: () => void;
  onCollapseAll?: () => void;
  onExpandAll?: () => void;
  onToggleSectionCollapsed?: (severity: SessionHealthSeverity) => void;
}

export function SessionHealthCenter({
  health,
  viewModel,
  severityFilter,
  sourceFilters,
  selectedLayerId = null,
  onSelectLayer,
  onSetSeverityFilter,
  onToggleSource,
  onResetFilters,
  onCollapseAll,
  onExpandAll,
  onToggleSectionCollapsed,
}: SessionHealthCenterProps) {
  const hasItems = health.items.length > 0;

  return (
    <section className="panel session-health">
      <div className="panel__header panel__header--compact session-health__header">
        <div>
          <span className="eyebrow">Session Health</span>
          <h2>Warnings & Readiness</h2>
        </div>
        <span className={`section-tag section-tag--health section-tag--${health.status}`}>
          {formatHealthStatus(health.status)}
        </span>
      </div>

      <div className="panel__section">
        <div className="session-health__summary">
          <SummaryMetric tone="critical" label="Critical" value={String(health.counts.critical)} />
          <SummaryMetric tone="warning" label="Warnings" value={String(health.counts.warning)} />
          <SummaryMetric tone="info" label="Notes" value={String(health.counts.info)} />
          <SummaryMetric tone="neutral" label="Tracked Items" value={String(health.items.length)} />
        </div>
      </div>

      {hasItems ? (
        <div className="panel__section">
          <div className="session-health__toolbar">
            <div className="session-health__filter-group">
              <span className="overview-card__label">Severity Filter</span>
              <div className="session-health__chip-row">
                <FilterButton
                  label="Everything"
                  count={health.items.length}
                  isActive={severityFilter === "all"}
                  isDisabled={!onSetSeverityFilter}
                  onClick={() => onSetSeverityFilter?.("all")}
                />
                {SESSION_HEALTH_SEVERITY_ORDER.map((severity) => (
                  <FilterButton
                    key={severity}
                    label={formatSeverityFilterLabel(severity)}
                    count={health.counts[severity]}
                    isActive={severityFilter === severity}
                    isDisabled={!onSetSeverityFilter}
                    onClick={() => onSetSeverityFilter?.(severity)}
                  />
                ))}
              </div>
            </div>

            <div className="session-health__filter-group">
              <span className="overview-card__label">Source Filter</span>
              <div className="session-health__chip-row">
                {SESSION_HEALTH_SOURCE_ORDER.map((source) => (
                  <FilterButton
                    key={source}
                    label={formatHealthSource(source)}
                    count={viewModel.sourceCounts[source]}
                    isActive={sourceFilters[source]}
                    isDisabled={!onToggleSource}
                    onClick={() => onToggleSource?.(source)}
                  />
                ))}
              </div>
            </div>

            <div className="session-health__actions">
              <button
                type="button"
                className="chip"
                onClick={onResetFilters}
                disabled={!viewModel.filtersActive || !onResetFilters}
              >
                Reset Filters
              </button>
              <button
                type="button"
                className="chip"
                onClick={onCollapseAll}
                disabled={viewModel.sections.length === 0 || !onCollapseAll}
              >
                Collapse All
              </button>
              <button
                type="button"
                className="chip"
                onClick={onExpandAll}
                disabled={viewModel.sections.length === 0 || !onExpandAll}
              >
                Expand All
              </button>
            </div>
          </div>

          <p className="session-health__status-copy">
            {formatVisibleSummary(
              viewModel.visibleItemCount,
              viewModel.totalItemCount,
              viewModel.hiddenItemCount,
              viewModel.filtersActive,
            )}
          </p>
        </div>
      ) : null}

      <div className="panel__section">
        {!hasItems ? (
          <article className="session-health__empty">
            <strong>Session looks coherent.</strong>
            <p>
              Preview and export are not reporting warnings right now, and the current layer setup
              does not show configuration risks that need intervention.
            </p>
          </article>
        ) : viewModel.visibleItemCount === 0 ? (
          <article className="session-health__empty session-health__empty--filtered">
            <strong>No diagnostics match current filters.</strong>
            <p>
              The active severity or source filters are hiding every item. Reset the filters to see
              the full diagnostic list again.
            </p>
            <div className="panel-actions">
              <button
                type="button"
                className="action-button"
                onClick={onResetFilters}
                disabled={!onResetFilters}
              >
                Clear Filters & Show All
              </button>
            </div>
          </article>
        ) : (
          <div className="session-health__sections">
            {viewModel.sections.map((section) => (
              <section
                key={section.severity}
                className={`session-health__section session-health__section--${section.severity}`}
              >
                <div className="session-health__section-header">
                  <div>
                    <span className="eyebrow">{formatSeveritySectionTag(section.severity)}</span>
                    <strong>{formatSeveritySectionTitle(section.severity)}</strong>
                  </div>
                  <div className="session-health__section-actions">
                    <span className="section-tag">{formatSeverityCount(section.count)}</span>
                    <button
                      type="button"
                      className="chip"
                      onClick={() => onToggleSectionCollapsed?.(section.severity)}
                      disabled={!onToggleSectionCollapsed}
                    >
                      {section.collapsed
                        ? `Expand ${formatSeveritySectionTag(section.severity)}`
                        : `Collapse ${formatSeveritySectionTag(section.severity)}`}
                    </button>
                  </div>
                </div>

                <p className="session-health__section-copy">
                  {formatSeveritySectionCopy(section.severity)}
                </p>

                {section.collapsed ? (
                  <p className="session-health__section-note">
                    Section is collapsed. Hidden: {formatSeverityCount(section.count).toLowerCase()}.
                  </p>
                ) : (
                  <div className="session-health__section-list">
                    {section.items.map((item) => (
                      <article
                        key={item.id}
                        className={`session-health__item session-health__item--${item.severity}`}
                      >
                        <div className="session-health__item-top">
                          <div>
                            <span className="eyebrow">{formatHealthSource(item.source)}</span>
                            <strong>{item.title}</strong>
                          </div>
                        </div>

                        {item.layerName || (item.layerId && onSelectLayer) ? (
                          <div className="session-health__meta">
                            {item.layerName ? (
                              <span className="section-tag">{item.layerName}</span>
                            ) : null}
                            {item.layerId && onSelectLayer ? (
                              <button
                                type="button"
                                className={[
                                  "chip",
                                  selectedLayerId === item.layerId ? "chip--active" : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                                onClick={() => onSelectLayer(item.layerId!)}
                                disabled={!onSelectLayer}
                              >
                                {selectedLayerId === item.layerId
                                  ? "Layer Selected"
                                  : "Focus Layer"}
                              </button>
                            ) : null}
                          </div>
                        ) : null}

                        <p>{item.message}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function SummaryMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "critical" | "warning" | "info" | "neutral";
}) {
  return (
    <article className={`session-health__metric session-health__metric--${tone}`}>
      <span className="overview-card__label">{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function FilterButton({
  label,
  count,
  isActive,
  isDisabled,
  onClick,
}: {
  label: string;
  count: number;
  isActive: boolean;
  isDisabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={["chip", isActive ? "chip--active" : ""].filter(Boolean).join(" ")}
      aria-pressed={isActive}
      disabled={isDisabled}
      onClick={onClick}
    >
      {label}
      <span className="session-health__chip-count">{count}</span>
    </button>
  );
}

function formatHealthStatus(status: SessionHealthSnapshot["status"]) {
  switch (status) {
    case "clear":
      return "All clear";
    case "attention":
      return "Attention";
    case "critical":
      return "Critical";
  }
}

function formatHealthSource(source: SessionHealthSource) {
  switch (source) {
    case "preview":
      return "Preview";
    case "export":
      return "Export";
    case "session":
      return "Session";
    case "memory":
      return "Last State";
  }
}

function formatSeverityFilterLabel(severity: SessionHealthSeverity) {
  switch (severity) {
    case "critical":
      return "Critical Only";
    case "warning":
      return "Warnings Only";
    case "info":
      return "Notes Only";
  }
}

function formatSeveritySectionTag(severity: SessionHealthSeverity) {
  switch (severity) {
    case "critical":
      return "Critical";
    case "warning":
      return "Warnings";
    case "info":
      return "Notes";
  }
}

function formatSeveritySectionTitle(severity: SessionHealthSeverity) {
  switch (severity) {
    case "critical":
      return "Issues that should be fixed before serious use";
    case "warning":
      return "Warnings worth reviewing before long preview or export";
    case "info":
      return "Last-state and workflow notes";
  }
}

function formatSeveritySectionCopy(severity: SessionHealthSeverity) {
  switch (severity) {
    case "critical":
      return "These items point to configuration problems that can break preview, export or the session itself.";
    case "warning":
      return "These items do not always block work, but they signal real quality or compatibility risks.";
    case "info":
      return "These items help you understand the current session state and recovery readiness.";
  }
}

function formatSeverityCount(count: number) {
  return formatCount(count, "item");
}

function formatVisibleSummary(
  visibleItemCount: number,
  totalItemCount: number,
  hiddenItemCount: number,
  filtersActive: boolean,
) {
  if (!filtersActive) {
    return `Showing all ${formatCount(totalItemCount, "diagnostic")}.`;
  }

  return `Showing ${visibleItemCount} of ${totalItemCount} diagnostics. Filters are hiding ${formatCount(hiddenItemCount, "entry")}.`;
}

function formatCount(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}
