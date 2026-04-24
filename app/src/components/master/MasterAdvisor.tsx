import type { MasterProfileId } from "../../lib/masterProfiles";
import type { MasterStageViewModel } from "../../lib/masterStageViewModel";

interface MasterAdvisorProps {
  viewModel: MasterStageViewModel;
  onApplyProfile: (profileId: MasterProfileId) => void;
}

export function MasterAdvisor({
  viewModel,
  onApplyProfile,
}: MasterAdvisorProps) {
  return (
    <section className="master-advisor">
      <div className="master-advisor__summary">
        {viewModel.summaryCards.map((card) => (
          <article
            key={card.label}
            className={[
              "master-advisor__summary-card",
              `master-advisor__summary-card--${card.tone}`,
            ].join(" ")}
          >
            <span className="overview-card__label">{card.label}</span>
            <strong>{card.value}</strong>
            <p>{card.note}</p>
          </article>
        ))}
      </div>

      <div className="master-advisor__toolbar">
        <div>
          <span className="eyebrow">Routing Advisor</span>
          <p className="master-advisor__status-copy">{viewModel.statusCopy}</p>
        </div>
        <span className="section-tag">{viewModel.headerTag}</span>
      </div>

      <div className="master-advisor__profile-grid">
        {viewModel.profileCards.map((profile) => (
          <article
            key={profile.id}
            className={[
              "master-advisor__profile-card",
              profile.isCurrent ? "master-advisor__profile-card--current" : "",
            ].filter(Boolean).join(" ")}
          >
            <div className="master-advisor__profile-top">
              <div>
                <span className="eyebrow">Master Profile</span>
                <strong>{profile.title}</strong>
              </div>
              <span className="section-tag">
                {profile.isCurrent ? "Current profile" : profile.tag}
              </span>
            </div>

            <p>{profile.description}</p>

            <div className="master-advisor__profile-meta">
              <div>
                <span className="overview-card__label">Engine</span>
                <strong>{profile.engineLabel}</strong>
              </div>
              <div>
                <span className="overview-card__label">Preview</span>
                <strong>{profile.previewLabel}</strong>
              </div>
              <div>
                <span className="overview-card__label">Master</span>
                <strong>{profile.masterLabel}</strong>
              </div>
            </div>

            <p className="master-advisor__profile-note">{profile.note}</p>

            <div className="panel-actions">
              <button
                type="button"
                className={[
                  "action-button",
                  profile.isCurrent ? "" : "action-button--primary",
                ].filter(Boolean).join(" ")}
                disabled={profile.isCurrent}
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
