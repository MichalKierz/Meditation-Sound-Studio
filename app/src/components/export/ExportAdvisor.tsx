import type { ExportProfileId } from "../../lib/exportProfiles";
import type { ExportStageViewModel } from "../../lib/exportStageViewModel";

interface ExportAdvisorProps {
  viewModel: ExportStageViewModel;
  disabled?: boolean;
  onApplyProfile: (profileId: ExportProfileId) => void;
  onSetDuration: (durationMinutes: number) => void;
}

export function ExportAdvisor({
  viewModel,
  disabled = false,
  onApplyProfile,
  onSetDuration,
}: ExportAdvisorProps) {
  return (
    <section className="export-advisor">
      <div className="export-advisor__summary">
        {viewModel.summaryCards.map((card) => (
          <article key={card.label} className="export-advisor__summary-card">
            <span className="overview-card__label">{card.label}</span>
            <strong>{card.value}</strong>
            <p>{card.note}</p>
          </article>
        ))}
      </div>

      <div className="export-advisor__toolbar">
        <div>
          <span className="eyebrow">Export Advisor</span>
          <p className="export-advisor__status-copy">{viewModel.statusCopy}</p>
        </div>

        <div className="export-advisor__duration">
          <span className="overview-card__label">Quick Duration</span>
          <div className="export-advisor__duration-row">
            {viewModel.durationPresets.map((preset) => (
              <button
                key={preset.minutes}
                type="button"
                className={[
                  "chip",
                  preset.isActive ? "chip--active" : "",
                ].filter(Boolean).join(" ")}
                aria-pressed={preset.isActive}
                disabled={disabled}
                onClick={() => onSetDuration(preset.minutes)}
              >
                {preset.isActive ? `Current ${preset.label}` : `Set ${preset.label}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="export-advisor__profile-grid">
        {viewModel.profileCards.map((profile) => (
          <article
            key={profile.id}
            className={[
              "export-advisor__profile-card",
              profile.isCurrent ? "export-advisor__profile-card--current" : "",
            ].filter(Boolean).join(" ")}
          >
            <div className="export-advisor__profile-top">
              <div>
                <span className="eyebrow">Curated Profile</span>
                <strong>{profile.title}</strong>
              </div>
              <span className="section-tag">
                {profile.isCurrent ? "Current profile" : profile.tag}
              </span>
            </div>

            <p>{profile.description}</p>

            <div className="export-advisor__profile-meta">
              <div>
                <span className="overview-card__label">Delivery</span>
                <strong>{profile.deliveryLabel}</strong>
              </div>
              <div>
                <span className="overview-card__label">Timeline</span>
                <strong>{profile.timelineLabel}</strong>
              </div>
              <div>
                <span className="overview-card__label">Approx. Size</span>
                <strong>{profile.sizeLabel}</strong>
              </div>
            </div>

            <p className="export-advisor__profile-note">{profile.compatibilityNote}</p>

            <div className="panel-actions">
              <button
                type="button"
                className={[
                  "action-button",
                  profile.isCurrent ? "" : "action-button--primary",
                ].filter(Boolean).join(" ")}
                disabled={disabled || profile.isCurrent}
                onClick={() => onApplyProfile(profile.id)}
              >
                {profile.isCurrent ? "Current Profile" : `Apply ${profile.title}`}
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
