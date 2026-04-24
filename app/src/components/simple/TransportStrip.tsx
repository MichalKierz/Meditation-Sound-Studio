import type { PreviewSnapshot, Session } from "../../types/session";

interface TransportStripProps {
  isStartingPreview: boolean;
  session: Session;
  preview: PreviewSnapshot | null;
  onPause: () => void;
  onSetPreviewVolume: (value: number) => void;
  onStart: () => void;
  onStop: () => void;
}

export function TransportStrip({
  isStartingPreview,
  session,
  preview,
  onPause,
  onSetPreviewVolume,
  onStart,
  onStop,
}: TransportStripProps) {
  const isRunning = preview?.status === "running";
  const isPaused = preview?.status === "paused";
  const warningCount = preview?.warnings.length ?? 0;
  const isUpdatingPreview = Boolean(preview?.refresh_pending);

  return (
    <footer className="transport-strip">
      <div className="transport-strip__group">
        <span className="transport-strip__label">Continuous Preview</span>
        <button
          type="button"
          className="desktop-button desktop-button--primary"
          onClick={onStart}
          disabled={isRunning || isStartingPreview}
        >
          {isStartingPreview ? "Preparing..." : "Play"}
        </button>
        <button
          type="button"
          className="desktop-button"
          onClick={onPause}
          disabled={!isRunning}
        >
          Pause
        </button>
        <button
          type="button"
          className="desktop-button"
          onClick={onStop}
          disabled={!isRunning && !isPaused}
        >
          Stop
        </button>
      </div>

      <div className="transport-strip__status">
        <span>{formatPreviewStatus(preview, isStartingPreview, isUpdatingPreview)}</span>
        <span>
          {preview?.continuous || session.preview.continuous
            ? "Infinite Loop"
            : "Finite Preview"}
        </span>
        <span>{warningCount > 0 ? `${warningCount} Warning` : "No Warnings"}</span>
      </div>

      <label className="transport-strip__volume">
        <span>Preview Volume</span>
        <div className="transport-strip__volume-controls">
          <input
            className="transport-strip__range"
            type="range"
            min={0}
            max={100}
            step={1}
            value={session.preview_gain}
            onChange={(event) => onSetPreviewVolume(Number(event.target.value))}
          />
          <div className="transport-strip__number-wrap">
            <input
              className="transport-strip__number"
              type="number"
              min={0}
              max={100}
              step={1}
              value={session.preview_gain}
              onChange={(event) => {
                const nextValue = Number(event.target.value);
                if (Number.isFinite(nextValue)) {
                  onSetPreviewVolume(nextValue);
                }
              }}
            />
            <span>%</span>
          </div>
        </div>
      </label>
    </footer>
  );
}

function formatPreviewStatus(
  preview: PreviewSnapshot | null,
  isStartingPreview: boolean,
  isUpdatingPreview: boolean,
) {
  if (isStartingPreview) {
    return "Preparing Preview";
  }

  if (isUpdatingPreview) {
    return "Updating Preview...";
  }

  switch (preview?.status) {
    case "running":
      return "Preview Playing";
    case "paused":
      return "Preview Paused";
    case "stopped":
      return "Preview Stopped";
    default:
      return "Preview Booting";
  }
}
