import { ExportAdvisor } from "./export/ExportAdvisor";
import { toUserFacingErrorMessage } from "../lib/userFacingErrors";
import { estimateWavOutput } from "../lib/exportEstimate";
import {
  formatExportMinutes,
  getExportContainerLabel,
  getExportSizeLabel,
} from "../lib/exportPresentation";
import type { ExportProfileId } from "../lib/exportProfiles";
import { buildExportStageViewModel } from "../lib/exportStageViewModel";
import type { ExportSnapshot, Session } from "../types/session";

interface ExportStageProps {
  session: Session;
  exportSnapshot: ExportSnapshot | null;
  onApplyExportProfile: (profileId: ExportProfileId) => void;
  onSetFormat: (format: Session["export"]["format"]) => void;
  onSetBitrate: (bitrateKbps: number) => void;
  onSetDuration: (durationMinutes: number) => void;
  onSetFileStem: (fileStem: string) => void;
  onStartExport: () => void;
  onCancelExport: () => void;
}

export function ExportStage({
  session,
  exportSnapshot,
  onApplyExportProfile,
  onSetFormat,
  onSetBitrate,
  onSetDuration,
  onSetFileStem,
  onStartExport,
  onCancelExport,
}: ExportStageProps) {
  const status = exportSnapshot?.status ?? "idle";
  const isBusy = status === "running" || status === "cancelling";
  const viewModel = buildExportStageViewModel(session, exportSnapshot);
  const wavEstimate = estimateWavOutput(session);
  const usesRf64Container =
    session.export.format === "wav" && wavEstimate.container === "rf64";
  const currentContainerLabel = getExportContainerLabel(session);
  const currentSizeLabel = getExportSizeLabel(session);
  const progressPercent = Math.round(exportSnapshot?.progress_percent ?? 0);
  const exportErrorMessage = exportSnapshot?.error_message
    ? toUserFacingErrorMessage(exportSnapshot.error_message)
    : null;
  const exportWarningCount = exportSnapshot?.warnings.length ?? 0;
  const skippedLayerCount = exportSnapshot?.skipped_layer_count ?? 0;
  const exportWarningSummary =
    exportErrorMessage || (exportWarningCount === 0 && skippedLayerCount === 0)
      ? null
      : formatExportWarningSummary(exportWarningCount, skippedLayerCount);

  return (
    <section className="panel export-stage">
      <div className="panel__header panel__header--compact export-stage__header">
        <div>
          <span className="eyebrow">Offline Export</span>
          <h2>Final Render Pipeline</h2>
        </div>
        <span className={`section-tag section-tag--export section-tag--${status}`}>
          {formatStatus(status)}
        </span>
      </div>

      <div className="panel__section export-stage__layout">
        <div className="export-stage__controls">
          <ExportAdvisor
            viewModel={viewModel}
            disabled={isBusy}
            onApplyProfile={onApplyExportProfile}
            onSetDuration={onSetDuration}
          />

          <div className="export-stage__settings">
            <div className="section-title-row">
              <h2>Manual Overrides</h2>
              <span className="section-tag">
                {viewModel.currentProfileId ? "Profile matched" : "Custom"}
              </span>
            </div>
            <p className="export-stage__settings-copy">
              Use the profile as a starting point, then refine the final format, timeline and file
              name here without breaking the export pipeline.
            </p>

            <SelectField
              label="Format"
              value={session.export.format}
              disabled={isBusy}
              options={[
                { value: "mp3", label: "MP3" },
                { value: "wav", label: "WAV" },
              ]}
              note="Final output file format selected at export time."
              onChange={(nextValue) =>
                onSetFormat(nextValue as Session["export"]["format"])
              }
            />

            <SelectField
              label="Bitrate"
              value={String(session.export.bitrate_kbps)}
              disabled={isBusy || session.export.format === "wav"}
              options={[
                { value: "128", label: "128 kbps" },
                { value: "192", label: "192 kbps" },
                { value: "256", label: "256 kbps" },
                { value: "320", label: "320 kbps" },
              ]}
              note={
                session.export.format === "wav"
                  ? "WAV does not use lossy bitrate settings."
                  : "Select the target quality for MP3 export."
              }
              onChange={(nextValue) => onSetBitrate(Number(nextValue))}
            />

            <NumberField
              label="Duration"
              value={session.export.duration_minutes}
              min={1}
              max={720}
              step={1}
              disabled={isBusy}
              suffix="min"
              note="The full offline render uses the same layer logic as preview."
              onChange={onSetDuration}
            />

            <TextField
              label="File Stem"
              value={session.export.file_stem}
              disabled={isBusy}
              note="This name becomes the suggested file name in the save dialog."
              onChange={onSetFileStem}
            />
          </div>

          <article className="export-stage__estimate">
            <div>
              <span className="overview-card__label">Timeline</span>
              <strong>{formatExportMinutes(session.export.duration_minutes)}</strong>
            </div>
            <div>
              <span className="overview-card__label">Container</span>
              <strong>{currentContainerLabel}</strong>
            </div>
            <div>
              <span className="overview-card__label">Approx. Size</span>
              <strong>{currentSizeLabel}</strong>
            </div>
          </article>

          {usesRf64Container ? (
            <p className="export-stage__warning">
              This render goes beyond the classic RIFF limit, so the exporter will switch
              automatically to <strong>RF64 WAV</strong>. For older players it may still make
              sense to choose MP3 or shorten the export length.
            </p>
          ) : null}
        </div>

        <div className="export-stage__status">
          <article className="export-status-card">
            <div className="section-title-row">
              <h2>Render Status</h2>
              <span className="section-tag">
                {progressPercent}% completed
              </span>
            </div>

            <div className="export-progress">
              <div
                className="export-progress__fill"
                style={{ width: `${Math.max(progressPercent, 3)}%` }}
                aria-hidden="true"
              />
            </div>

            <div className="export-status-card__metrics">
              <Metric
                label="Output"
                value={exportSnapshot?.output_path ?? "Waiting for save target"}
              />
              <Metric
                label="Container"
                value={currentContainerLabel}
              />
              <Metric
                label="Frames"
                value={
                  exportSnapshot?.total_frames
                    ? `${formatLargeNumber(
                        exportSnapshot.processed_frames,
                      )} / ${formatLargeNumber(exportSnapshot.total_frames)}`
                    : "Not started"
                }
              />
              <Metric
                label="Rendered Layers"
                value={
                  exportSnapshot
                    ? `${exportSnapshot.rendered_layer_count}/${exportSnapshot.active_layer_count}`
                    : "--"
                }
              />
              <Metric
                label="Warnings"
                value={String(exportSnapshot?.warnings.length ?? 0)}
              />
              <Metric
                label="Peak L/R"
                value={
                  exportSnapshot
                    ? formatStereoLevel(
                        exportSnapshot.meter.peak_left,
                        exportSnapshot.meter.peak_right,
                      )
                    : "--"
                }
              />
              <Metric
                label="RMS L/R"
                value={
                  exportSnapshot
                    ? formatStereoLevel(
                        exportSnapshot.meter.rms_left,
                        exportSnapshot.meter.rms_right,
                      )
                    : "--"
                }
              />
            </div>

            <div className="panel-actions">
              <button
                type="button"
                className="action-button action-button--primary"
                onClick={onStartExport}
                disabled={isBusy}
              >
                Export Audio
              </button>
              <button
                type="button"
                className="action-button"
                onClick={onCancelExport}
                disabled={!isBusy}
              >
                Cancel Render
              </button>
            </div>

            {exportErrorMessage ? (
              <p className="export-stage__error">{exportErrorMessage}</p>
            ) : null}
            {exportWarningSummary ? (
              <p className="export-stage__warning">{exportWarningSummary}</p>
            ) : null}
          </article>
        </div>
      </div>
    </section>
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

interface SelectFieldProps {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  note: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

function SelectField({
  label,
  value,
  options,
  note,
  disabled = false,
  onChange,
}: SelectFieldProps) {
  return (
    <label className={["field", disabled ? "field--disabled" : ""].filter(Boolean).join(" ")}>
      <div className="field__label-row">
        <span>{label}</span>
        <strong>{options.find((option) => option.value === value)?.label ?? value}</strong>
      </div>
      <select
        className="field__input"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <small>{note}</small>
    </label>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  note: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  suffix,
  note,
  disabled = false,
  onChange,
}: NumberFieldProps) {
  return (
    <label className={["field", disabled ? "field--disabled" : ""].filter(Boolean).join(" ")}>
      <div className="field__label-row">
        <span>{label}</span>
        <strong>
          {value} {suffix}
        </strong>
      </div>
      <input
        className="field__input"
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <small>{note}</small>
    </label>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  note: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

function TextField({
  label,
  value,
  note,
  disabled = false,
  onChange,
}: TextFieldProps) {
  return (
    <label className={["field", disabled ? "field--disabled" : ""].filter(Boolean).join(" ")}>
      <div className="field__label-row">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <input
        className="field__input"
        type="text"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      <small>{note}</small>
    </label>
  );
}

function formatStatus(status: ExportSnapshot["status"] | "idle") {
  switch (status) {
    case "running":
      return "Rendering";
    case "cancelling":
      return "Cancelling";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    case "idle":
      return "Idle";
  }
}

function formatStereoLevel(left: number, right: number) {
  return `${Math.round(left * 100)}% / ${Math.round(right * 100)}%`;
}

function formatLargeNumber(value: number) {
  return value.toLocaleString();
}

function formatExportWarningSummary(
  exportWarningCount: number,
  skippedLayerCount: number,
) {
  if (exportWarningCount > 0 && skippedLayerCount > 0) {
    return `Render reported ${formatCount(exportWarningCount, "warning")} and skipped ${formatCount(skippedLayerCount, "layer")}. Details are in Session Health.`;
  }

  if (exportWarningCount > 0) {
    return `Render reported ${formatCount(exportWarningCount, "warning")}. Details are in Session Health.`;
  }

  return `Render skipped ${formatCount(skippedLayerCount, "layer")}. Details are in Session Health.`;
}

function formatCount(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}
