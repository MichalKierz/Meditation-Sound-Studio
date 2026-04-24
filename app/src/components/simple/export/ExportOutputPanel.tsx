import type { ExportSnapshot } from "../../../types/session";
import { TextRow } from "../CompactControls";

interface ExportOutputPanelProps {
  exportDirectory: string;
  exportSnapshot: ExportSnapshot | null;
  fileStem: string;
  outputPath: string;
  onCancelExport: () => void;
  onPickExportDirectory: () => void;
  onSetFileStem: (fileStem: string) => void;
  onStartExport: () => void;
}

export function ExportOutputPanel({
  exportDirectory,
  exportSnapshot,
  fileStem,
  outputPath,
  onCancelExport,
  onPickExportDirectory,
  onSetFileStem,
  onStartExport,
}: ExportOutputPanelProps) {
  const progressPercent = resolveProgressPercent(exportSnapshot);
  const statusLabel = formatOutputStatus(exportSnapshot);
  const progressLabel = exportSnapshot?.status === "running" || exportSnapshot?.status === "cancelling"
    ? `${Math.round(progressPercent)}%`
    : statusLabel;

  return (
    <div className="export-output-panel">
      <div className="export-output-panel__top">
        <TextRow
          label="File Name"
          value={fileStem}
          onChange={onSetFileStem}
        />
        <div className="compact-field">
          <div className="compact-field__header">
            <span>Export Folder</span>
          </div>
          <div className="export-output-panel__folder-row">
            <div className="export-output-panel__folder">{exportDirectory || "exported"}</div>
            <button
              type="button"
              className="desktop-button"
              onClick={onPickExportDirectory}
            >
              Browse
            </button>
          </div>
        </div>
      </div>

      <div className="export-output-panel__path-block">
        <span>Output Path</span>
        <strong>{outputPath}</strong>
      </div>

      <div className="export-progress">
        <div className="export-progress__header">
          <span>{statusLabel}</span>
          <strong>{progressLabel}</strong>
        </div>
        <div className="export-progress__bar" aria-hidden="true">
          <div
            className="export-progress__fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="export-progress__meta">
          <span>{formatFrameProgress(exportSnapshot)}</span>
          <span>{formatWarningSummary(exportSnapshot)}</span>
        </div>
      </div>

      <div className="export-output-panel__actions">
        <button
          type="button"
          className="desktop-button desktop-button--primary"
          onClick={onStartExport}
          disabled={
            exportSnapshot?.status === "running" ||
            exportSnapshot?.status === "cancelling"
          }
        >
          Start Export
        </button>
        <button
          type="button"
          className="desktop-button"
          onClick={onCancelExport}
          disabled={
            exportSnapshot?.status !== "running" &&
            exportSnapshot?.status !== "cancelling"
          }
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function resolveProgressPercent(exportSnapshot: ExportSnapshot | null) {
  switch (exportSnapshot?.status) {
    case "completed":
      return 100;
    case "failed":
    case "cancelled":
    case "idle":
      return exportSnapshot?.progress_percent ?? 0;
    case "running":
    case "cancelling":
      return Math.max(0, Math.min(100, exportSnapshot.progress_percent));
    default:
      return 0;
  }
}

function formatOutputStatus(exportSnapshot: ExportSnapshot | null) {
  switch (exportSnapshot?.status) {
    case "running":
      return "Export Running";
    case "cancelling":
      return "Cancelling Export";
    case "completed":
      return "Export Completed";
    case "failed":
      return "Export Failed";
    case "cancelled":
      return "Export Cancelled";
    case "idle":
    default:
      return "Ready To Export";
  }
}

function formatFrameProgress(exportSnapshot: ExportSnapshot | null) {
  if (!exportSnapshot || exportSnapshot.total_frames === 0) {
    return "Waiting To Start";
  }

  return `${exportSnapshot.processed_frames.toLocaleString()} / ${exportSnapshot.total_frames.toLocaleString()} frames`;
}

function formatWarningSummary(exportSnapshot: ExportSnapshot | null) {
  const warningCount = exportSnapshot?.warnings.length ?? 0;
  if (warningCount === 0) {
    return "No Warnings";
  }

  return warningCount === 1 ? "1 Warning" : `${warningCount} Warnings`;
}
