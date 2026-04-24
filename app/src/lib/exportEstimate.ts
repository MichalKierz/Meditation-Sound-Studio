import type { Session } from "../types/session";

const WAV_BYTES_PER_FRAME = 4;
const RIFF_WAV_HEADER_BYTES = 44;
const RF64_WAV_HEADER_BYTES = 80;
const RIFF_WAV_MAX_DATA_BYTES = 0xffff_ffff - 36;
const AIFF_HEADER_BYTES = 54;

export type EstimatedWavContainer = "riff" | "rf64";
export type EstimatedLosslessContainer = EstimatedWavContainer | "aiff";

export interface WavOutputEstimate {
  container: EstimatedWavContainer;
  dataBytes: number;
  fileBytes: number;
}

export interface LosslessOutputEstimate {
  container: EstimatedLosslessContainer;
  dataBytes: number;
  fileBytes: number;
}

export function estimateWavOutput(session: Pick<Session, "sample_rate" | "export">) {
  const totalFrames = session.sample_rate * session.export.duration_minutes * 60;
  const dataBytes = totalFrames * WAV_BYTES_PER_FRAME;
  const container: EstimatedWavContainer =
    dataBytes <= RIFF_WAV_MAX_DATA_BYTES ? "riff" : "rf64";

  return {
    container,
    dataBytes,
    fileBytes: dataBytes + headerBytesForContainer(container),
  } satisfies WavOutputEstimate;
}

export function headerBytesForContainer(container: EstimatedWavContainer) {
  return container === "riff" ? RIFF_WAV_HEADER_BYTES : RF64_WAV_HEADER_BYTES;
}

export function formatEstimatedWavContainer(container: EstimatedWavContainer) {
  return container === "riff" ? "RIFF WAV" : "RF64 WAV";
}

export function estimateLosslessOutput(session: Pick<Session, "sample_rate" | "export">) {
  if (session.export.format === "aiff") {
    const totalFrames = session.sample_rate * session.export.duration_minutes * 60;
    const dataBytes = totalFrames * WAV_BYTES_PER_FRAME;

    return {
      container: "aiff",
      dataBytes,
      fileBytes: dataBytes + AIFF_HEADER_BYTES,
    } satisfies LosslessOutputEstimate;
  }

  return estimateWavOutput(session);
}

export function isLosslessExportFormat(format: Session["export"]["format"]) {
  return format === "wav" || format === "aiff";
}
