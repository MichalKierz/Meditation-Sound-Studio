import { MasterAdvisor } from "./master/MasterAdvisor";
import type { MasterProfileId } from "../lib/masterProfiles";
import { buildMasterStageViewModel } from "../lib/masterStageViewModel";
import type { PreviewSnapshot, Session } from "../types/session";
import { RangeField, SelectField, ToggleField } from "./FieldControls";

interface MasterStageProps {
  session: Session;
  preview: PreviewSnapshot | null;
  onApplyMasterProfile: (profileId: MasterProfileId) => void;
  onSetSampleRate: (value: number) => void;
  onSetPreviewGain: (value: number) => void;
  onSetPreviewSafeGain: (value: number) => void;
  onSetPreviewAutoRefresh: (value: boolean) => void;
  onSetMasterGain: (value: number) => void;
  onSetMasterLimiterEnabled: (value: boolean) => void;
  onSetMasterSoftClipDrive: (value: number) => void;
}

export function MasterStage({
  session,
  preview,
  onApplyMasterProfile,
  onSetSampleRate,
  onSetPreviewGain,
  onSetPreviewSafeGain,
  onSetPreviewAutoRefresh,
  onSetMasterGain,
  onSetMasterLimiterEnabled,
  onSetMasterSoftClipDrive,
}: MasterStageProps) {
  const viewModel = buildMasterStageViewModel(session, preview);
  const autoRefreshNote = session.preview.auto_refresh_on_change
    ? "Every session change can refresh the running preview without restarting transport."
    : "Session edits are still saved immediately, but you will hear them on the next preview start.";

  return (
    <section className="panel master-stage">
      <div className="panel__header panel__header--compact master-stage__header">
        <div>
          <span className="eyebrow">Global Control</span>
          <h2>Preview & Master Bus</h2>
        </div>
        <span className="section-tag">{viewModel.headerTag}</span>
      </div>

      <div className="panel__section">
        <MasterAdvisor
          viewModel={viewModel}
          onApplyProfile={onApplyMasterProfile}
        />
      </div>

      <div className="panel__section master-stage__layout">
        <div className="master-stage__column">
          <section className="master-stage__settings">
            <div className="section-title-row">
              <h2>Preview Engine</h2>
              <span className="section-tag">
                {session.preview.auto_refresh_on_change ? "Live sync" : "Manual apply"}
              </span>
            </div>
            <p className="master-stage__settings-copy">
              Use the profile as a starting point, then fine-tune sample rate, listening volume
              and live-update behavior here without breaking the full global routing setup.
            </p>

            <SelectField
              label="Sample Rate"
              value={String(session.sample_rate)}
              options={[
                { value: "44100", label: "44.1 kHz" },
                { value: "48000", label: "48 kHz" },
                { value: "96000", label: "96 kHz" },
              ]}
              note="Target session sample rate for preview and offline export."
              onChange={(value) => onSetSampleRate(Number(value))}
            />

            <RangeField
              label="Preview Gain"
              value={session.preview_gain}
              min={0}
              max={100}
              step={1}
              note="Listening volume used only while editing the session."
              onChange={onSetPreviewGain}
            />

            <RangeField
              label="Preview Safety Ceiling"
              value={session.preview.safe_gain}
              min={0}
              max={100}
              step={1}
              note="Hard safety ceiling for real-time preview."
              onChange={onSetPreviewSafeGain}
            />

            <ToggleField
              label="Live Update on Change"
              checked={session.preview.auto_refresh_on_change}
              note={autoRefreshNote}
              onChange={onSetPreviewAutoRefresh}
            />
          </section>

          <StatusCard
            title="Preview Status"
            note="Desktop preview stays continuous and does not time out after a few seconds."
            rows={viewModel.previewStatusRows}
          />
        </div>

        <div className="master-stage__column">
          <section className="master-stage__settings">
            <div className="section-title-row">
              <h2>Master Bus</h2>
              <span className="section-tag">
                {session.master.limiter_enabled ? "Protected" : "Open dynamics"}
              </span>
            </div>
            <p className="master-stage__settings-copy">
              This is the manual control layer for the global master chain. Adjust final level,
              limiter and drive here without touching layers one by one.
            </p>

            <RangeField
              label="Master Gain"
              value={session.master.gain}
              min={0}
              max={100}
              step={1}
              note="Global mix level before saving or listening to the full session."
              onChange={onSetMasterGain}
            />

            <ToggleField
              label="Limiter"
              checked={session.master.limiter_enabled}
              note="Controls peaks after many layers are summed into one master bus."
              onChange={onSetMasterLimiterEnabled}
            />

            <RangeField
              label="Soft Clip Drive"
              value={session.master.soft_clip_drive}
              min={0}
              max={36}
              step={0.1}
              note="Gentle saturation and end-stage drive without aggressive clipping."
              onChange={onSetMasterSoftClipDrive}
            />
          </section>

          <StatusCard
            title="Master Snapshot"
            note="This is the global session state, independent from the currently selected layer."
            rows={viewModel.masterStatusRows}
          />
        </div>
      </div>

      {viewModel.manualModeNotice ? (
        <div className="panel__section">
          <p className="master-stage__notice">
            {viewModel.manualModeNotice}
          </p>
        </div>
      ) : null}
    </section>
  );
}

function StatusCard({
  title,
  rows,
  note,
}: {
  title: string;
  rows: Array<{ label: string; value: string }>;
  note: string;
}) {
  return (
    <article className="status-card">
      <strong>{title}</strong>
      <div className="status-card__rows">
        {rows.map((row) => (
          <div key={row.label} className="status-card__row">
            <span>{row.label}</span>
            <strong>{row.value}</strong>
          </div>
        ))}
      </div>
      <p>{note}</p>
    </article>
  );
}
