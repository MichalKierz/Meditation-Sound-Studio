import type { ExportSnapshot, Session } from "../../types/session";
import {
  ActionRow,
  CompactSection,
  SelectRow,
  SliderRow,
} from "./CompactControls";
import { ExportOutputPanel } from "./export/ExportOutputPanel";
import {
  getExportContainerLabel,
  getExportSizeLabel,
} from "../../lib/exportPresentation";
import { isLosslessExportFormat } from "../../lib/exportEstimate";

interface ExportTabProps {
  defaultExportDirectory: string;
  session: Session;
  exportSnapshot: ExportSnapshot | null;
  onCancelExport: () => void;
  onPickExportDirectory: () => void;
  onSetExportBitrate: (bitrate: number) => void;
  onSetExportDuration: (minutes: number) => void;
  onSetExportFileStem: (fileStem: string) => void;
  onSetExportFormat: (format: Session["export"]["format"]) => void;
  onStartExport: () => void;
}

export function ExportTab({
  defaultExportDirectory,
  session,
  exportSnapshot,
  onCancelExport,
  onPickExportDirectory,
  onSetExportBitrate,
  onSetExportDuration,
  onSetExportFileStem,
  onSetExportFormat,
  onStartExport,
}: ExportTabProps) {
  const exportDirectory = session.export.output_directory || defaultExportDirectory;
  const outputPath = buildOutputPath(
    exportDirectory,
    session.export.file_stem,
    session.export.format,
  );
  const exportContainerLabel = getExportContainerLabel(session);
  const exportSizeLabel = getExportSizeLabel(session);

  return (
    <div className="simple-tab simple-tab--export">
      <CompactSection title="Export Settings" status={formatExportStatus(exportSnapshot)}>
        <div className="compact-grid">
          <SelectRow
            label="Format"
            value={session.export.format}
            options={[
              { value: "mp3", label: "MP3" },
              { value: "wav", label: "WAV" },
              { value: "aiff", label: "AIFF" },
            ]}
            onChange={(format) => onSetExportFormat(format as Session["export"]["format"])}
          />
          {session.export.format === "mp3" ? (
            <SliderRow
              label="Bitrate"
              value={session.export.bitrate_kbps}
              min={128}
              max={320}
              step={64}
              suffix=" kbps"
              onChange={onSetExportBitrate}
            />
          ) : (
            <ActionRow
              label="Encoding"
              value={isLosslessExportFormat(session.export.format) ? exportContainerLabel : "MP3"}
            >
              <span className="export-static-value">
                {isLosslessExportFormat(session.export.format)
                  ? "Lossless PCM"
                  : "Compressed"}
              </span>
            </ActionRow>
          )}
          <SliderRow
            label="Duration"
            value={session.export.duration_minutes}
            min={1}
            max={720}
            step={1}
            suffix=" min"
            onChange={onSetExportDuration}
          />
          <ActionRow label="Estimated Size" value={exportSizeLabel}>
            <span className="export-static-value">{exportContainerLabel}</span>
          </ActionRow>
        </div>
      </CompactSection>

      <CompactSection
        title="Output File"
        status={formatOutputStatus(exportSnapshot)}
      >
        <ExportOutputPanel
          exportDirectory={exportDirectory}
          exportSnapshot={exportSnapshot}
          fileStem={session.export.file_stem}
          outputPath={exportSnapshot?.output_path ?? outputPath}
          onCancelExport={onCancelExport}
          onPickExportDirectory={onPickExportDirectory}
          onSetFileStem={onSetExportFileStem}
          onStartExport={onStartExport}
        />
      </CompactSection>
    </div>
  );
}

function buildOutputPath(directory: string, fileStem: string, format: Session["export"]["format"]) {
  const normalizedDirectory = directory.trim();
  const normalizedFileStem = fileStem.trim() || "track";
  const separator = normalizedDirectory.includes("\\") ? "\\" : "/";

  if (!normalizedDirectory) {
    return `${normalizedFileStem}.${formatExtension(format)}`;
  }

  const trimmedDirectory = normalizedDirectory.replace(/[\\/]+$/g, "");
  return `${trimmedDirectory}${separator}${normalizedFileStem}.${formatExtension(format)}`;
}

function formatExtension(format: Session["export"]["format"]) {
  switch (format) {
    case "mp3":
      return "mp3";
    case "wav":
      return "wav";
    case "aiff":
      return "aiff";
  }
}

function formatExportStatus(exportSnapshot: ExportSnapshot | null) {
  switch (exportSnapshot?.status) {
    case "running":
      return `Rendering ${Math.round(exportSnapshot.progress_percent)}%`;
    case "cancelling":
      return "Cancelling";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    case "idle":
    default:
      return "Ready";
  }
}

function formatOutputStatus(exportSnapshot: ExportSnapshot | null) {
  switch (exportSnapshot?.status) {
    case "running":
      return `Writing ${Math.round(exportSnapshot.progress_percent)}%`;
    case "cancelling":
      return "Stopping Render";
    case "completed":
      return "File Ready";
    case "failed":
      return "Output Error";
    case "cancelled":
      return "Stopped";
    case "idle":
    default:
      return "Path And Progress";
  }
}
