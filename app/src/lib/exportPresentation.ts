import {
  estimateLosslessOutput,
  estimateWavOutput,
  formatEstimatedWavContainer,
} from "./exportEstimate";
import type { Session } from "../types/session";

export function formatExportMinutes(durationMinutes: number) {
  if (durationMinutes < 60) {
    return `${durationMinutes} min`;
  }

  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;

  if (minutes === 0) {
    return `${hours} h`;
  }

  return `${hours} h ${minutes} min`;
}

export function formatExportFileSize(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatApproximateMp3Size(session: Pick<Session, "export">) {
  const seconds = session.export.duration_minutes * 60;
  const bytes = (session.export.bitrate_kbps * 1000 * seconds) / 8;
  return formatExportFileSize(bytes);
}

export function getExportContainerLabel(
  session: Pick<Session, "sample_rate" | "export">,
) {
  switch (session.export.format) {
    case "wav":
      return formatEstimatedWavContainer(estimateWavOutput(session).container);
    case "aiff":
      return "AIFF";
    case "mp3":
    default:
      return "MP3";
  }
}

export function getExportSizeLabel(
  session: Pick<Session, "sample_rate" | "export">,
) {
  return session.export.format === "mp3"
    ? formatApproximateMp3Size(session)
    : formatExportFileSize(estimateLosslessOutput(session).fileBytes);
}
