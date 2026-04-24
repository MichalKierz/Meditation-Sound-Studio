import type { ImportedAudioFile } from "../../types/session";

interface SourceFieldProps {
  source: ImportedAudioFile | null;
  loopEnabled: boolean;
  onPick: () => void;
  onClear: () => void;
}

export function SourceField({ source, loopEnabled, onPick, onClear }: SourceFieldProps) {
  return (
    <article className="field source-field">
      <div className="source-field__header">
        <div>
          <span>Imported Source</span>
          <strong>{source ? source.file_name : "No audio imported yet"}</strong>
        </div>
        <span className="section-tag">{loopEnabled ? "Loop armed" : "Loop off"}</span>
      </div>

      <p className="source-field__description">
        {source
          ? source.source_path
          : "Import your own audio file into the Audio Loop section. After import the app shows the format, duration and basic metadata needed for looping."}
      </p>

      {source ? (
        <div className="source-metadata-grid">
          <MetadataCell label="Container" value={source.container} />
          <MetadataCell label="Codec" value={source.codec} />
          <MetadataCell label="Channels" value={`${source.channels}`} />
          <MetadataCell label="Sample Rate" value={`${source.sample_rate.toLocaleString()} Hz`} />
          <MetadataCell label="Duration" value={formatDuration(source.duration_seconds)} />
          <MetadataCell label="File Size" value={formatFileSize(source.file_size_bytes)} />
        </div>
      ) : null}

      <div className="panel-actions">
        <button type="button" className="action-button action-button--primary" onClick={onPick}>
          {source ? "Replace Audio" : "Import Audio"}
        </button>
        <button
          type="button"
          className="action-button"
          onClick={onClear}
          disabled={!source}
        >
          Clear Source
        </button>
      </div>
    </article>
  );
}

function MetadataCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="source-meta-cell">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatDuration(durationSeconds: number) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return "--";
  }

  if (durationSeconds < 60) {
    return `${durationSeconds.toFixed(2)} s`;
  }

  const totalSeconds = Math.round(durationSeconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = (totalSeconds % 60)
    .toString()
    .padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds}`;
  }

  return `${minutes}:${seconds}`;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
