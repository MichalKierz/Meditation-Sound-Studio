import { buildProjectWorkflowViewModel } from "../../lib/projectWorkflowView";
import type { Session, LastStateSnapshot } from "../../types/session";

interface ProjectWorkflowCockpitProps {
  session: Session;
  lastState: LastStateSnapshot | null;
  onSaveLastState: () => void;
  onRestoreLastState: () => void;
}

export function ProjectWorkflowCockpit({
  session,
  lastState,
  onSaveLastState,
  onRestoreLastState,
}: ProjectWorkflowCockpitProps) {
  const viewModel = buildProjectWorkflowViewModel({
    session,
    lastState,
  });

  return (
    <section className="project-workflow">
      <div className="project-workflow__summary">
        {viewModel.summaryCards.map((card) => (
          <article
            key={card.label}
            className={[
              "project-workflow__summary-card",
              `project-workflow__summary-card--${card.tone}`,
            ].join(" ")}
          >
            <span className="overview-card__label">{card.label}</span>
            <strong>{card.value}</strong>
            <p>{card.note}</p>
          </article>
        ))}
      </div>

      <div className="project-workflow__toolbar">
        <div>
          <span className="eyebrow">Last State</span>
          <p className="project-workflow__status-copy">{viewModel.statusCopy}</p>
        </div>
        <span className="section-tag">{viewModel.headerTag}</span>
      </div>

      <article className="project-workflow__card">
        <div className="project-workflow__card-header">
          <div>
            <span className="eyebrow">{viewModel.documentCard.eyebrow}</span>
            <strong>{viewModel.documentCard.title}</strong>
          </div>
          <span className="section-tag">{viewModel.documentCard.tag}</span>
        </div>

        <p>{viewModel.documentCard.description}</p>

        <div className="project-workflow__rows">
          {viewModel.documentCard.rows.map((row) => (
            <div key={row.label} className="project-workflow__row">
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </div>
          ))}
        </div>

        <p className="project-workflow__note">{viewModel.documentCard.note}</p>
      </article>

      <article className="project-workflow__card project-workflow__card--memory">
        <div className="project-workflow__card-header">
          <div>
            <span className="eyebrow">{viewModel.lastStateCard.eyebrow}</span>
            <strong>{viewModel.lastStateCard.title}</strong>
          </div>
          <span className="section-tag">{viewModel.lastStateCard.tag}</span>
        </div>

        <p>{viewModel.lastStateCard.description}</p>

        <div className="project-workflow__rows">
          {viewModel.lastStateCard.rows.map((row) => (
            <div key={row.label} className="project-workflow__row">
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </div>
          ))}
        </div>

        <p className="project-workflow__note">{viewModel.lastStateCard.note}</p>

        <div className="panel-actions">
          <button
            type="button"
            className="action-button action-button--primary"
            onClick={onSaveLastState}
          >
            {viewModel.snapshotSaveLabel}
          </button>
          <button
            type="button"
            className="action-button"
            onClick={onRestoreLastState}
            disabled={!viewModel.canRestoreLastState}
          >
            Restore Last State
          </button>
        </div>
      </article>
    </section>
  );
}
