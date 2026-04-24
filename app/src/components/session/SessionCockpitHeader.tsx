import type { SessionCockpitViewModel } from "../../lib/sessionCockpitViewModel";

interface SessionCockpitHeaderProps {
  viewModel: SessionCockpitViewModel;
}

export function SessionCockpitHeader({
  viewModel,
}: SessionCockpitHeaderProps) {
  return (
    <header className="session-strip">
      <div className="session-strip__hero">
        <div className="session-strip__headline-row">
          <div>
            <span className="eyebrow">{viewModel.appEyebrow}</span>
            <h1>{viewModel.title}</h1>
          </div>
          <span
            className={`section-tag section-tag--session section-tag--${viewModel.statusTone}`}
          >
            {viewModel.statusLabel}
          </span>
        </div>

        <p className="session-strip__lead">{viewModel.lead}</p>

        <div className="session-strip__badge-row">
          {viewModel.badges.map((badge) => (
            <span
              key={badge.label}
              className={`session-strip__badge session-strip__badge--${badge.tone}`}
            >
              {badge.label}
            </span>
          ))}
        </div>

        <p className="session-strip__status-copy">{viewModel.statusCopy}</p>
      </div>

      <div className="session-strip__summary">
        {viewModel.summaryCards.map((card) => (
          <article
            key={card.label}
            className={[
              "session-strip__summary-card",
              `session-strip__summary-card--${card.tone}`,
            ].join(" ")}
          >
            <span className="overview-card__label">{card.label}</span>
            <strong>{card.value}</strong>
            <p>{card.note}</p>
          </article>
        ))}
      </div>
    </header>
  );
}
