import type { TransportViewModel } from "../../lib/transportViewModel";

interface TransportCommandCenterProps {
  viewModel: TransportViewModel;
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
}

export function TransportCommandCenter({
  viewModel,
  onStart,
  onPause,
  onStop,
}: TransportCommandCenterProps) {
  return (
    <>
      <div className="transport-bar__summary">
        {viewModel.summaryCards.map((card) => (
          <article
            key={card.label}
            className={[
              "transport-bar__summary-card",
              `transport-bar__summary-card--${card.tone}`,
            ].join(" ")}
          >
            <span className="overview-card__label">{card.label}</span>
            <strong>{card.value}</strong>
            <p>{card.note}</p>
          </article>
        ))}
      </div>

      <div className="transport-bar__layout">
        <article className="transport-bar__command-card">
          <div className="transport-bar__command-header">
            <div>
              <span className="eyebrow">Continuous Preview</span>
              <strong>{viewModel.statusLabel}</strong>
            </div>
            <span
              className={`section-tag section-tag--transport section-tag--${viewModel.statusTone}`}
            >
              {viewModel.statusLabel}
            </span>
          </div>

          <p className="transport-bar__command-copy">{viewModel.statusCopy}</p>
          <p className="transport-bar__command-hint">{viewModel.actionHint}</p>

          <div className="transport-bar__buttons">
            <button
              type="button"
              className="transport-button transport-button--primary"
              onClick={onStart}
              disabled={!viewModel.canStart}
            >
              Start Preview
            </button>
            <button
              type="button"
              className="transport-button"
              onClick={onPause}
              disabled={!viewModel.canPause}
            >
              Pause
            </button>
            <button
              type="button"
              className="transport-button"
              onClick={onStop}
              disabled={!viewModel.canStop}
            >
              Stop
            </button>
          </div>
        </article>

        <div className="transport-bar__group-grid">
          {viewModel.metricGroups.map((group) => (
            <article key={group.id} className="transport-bar__group-card">
              <div className="transport-bar__group-header">
                <div>
                  <span className="eyebrow">Transport Insight</span>
                  <strong>{group.title}</strong>
                </div>
                <span className="section-tag">{group.tag}</span>
              </div>

              <div className="transport-bar__group-metrics">
                {group.metrics.map((metric) => (
                  <Metric
                    key={`${group.id}-${metric.label}`}
                    label={metric.label}
                    value={metric.value}
                  />
                ))}
              </div>

              <p className="transport-bar__group-note">{group.note}</p>
            </article>
          ))}
        </div>
      </div>

      {viewModel.warningSummary ? (
        <p className="transport-bar__warning">{viewModel.warningSummary}</p>
      ) : null}
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
