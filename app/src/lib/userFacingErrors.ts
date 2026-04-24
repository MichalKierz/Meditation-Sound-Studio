const INTERNAL_ERROR_MESSAGE =
  "The app hit an internal state error. Try again. If it keeps happening, restart the app.";

const IMPORT_DECODE_MESSAGE =
  "The selected audio file could not be decoded. Use a valid WAV, MP3, FLAC or OGG file with a readable audio stream.";

const SUPPORTED_IMPORT_FORMATS =
  "Supported formats include WAV, MP3, FLAC, OGG, M4A, AAC, AIFF, CAF, ALAC and WebM.";

export function toUserFacingErrorMessage(error: unknown) {
  const rawMessage = extractRawErrorMessage(error);
  if (!rawMessage || rawMessage === "[object Object]") {
    return "An unexpected error occurred. Try again.";
  }

  const normalizedMessage = rawMessage.trim();
  if (normalizedMessage.includes(" | ")) {
    const validationMessage = formatValidationIssues(normalizedMessage);
    if (validationMessage) {
      return validationMessage;
    }
  }

  return translateRawMessage(normalizedMessage);
}

function formatValidationIssues(message: string) {
  const issues = message
    .split(" | ")
    .map((issue) => issue.trim())
    .filter(Boolean)
    .map(formatValidationIssue)
    .filter(Boolean);

  if (issues.length === 0) {
    return null;
  }

  const visibleIssues = issues.slice(0, 3);
  const suffix =
    issues.length > visibleIssues.length
      ? " Check the remaining settings in the current panel as well."
      : "";

  return `${visibleIssues.join(" ")}${suffix}`;
}

function formatValidationIssue(issue: string) {
  const separatorIndex = issue.indexOf(":");
  if (separatorIndex === -1) {
    return translateRawMessage(issue);
  }

  const path = issue.slice(0, separatorIndex).trim();
  const message = issue.slice(separatorIndex + 1).trim();
  const translatedMessage = translateValidationMessage(message);
  const label = validationLabel(path);

  if (!translatedMessage) {
    return label ? `${label}: check this setting.` : null;
  }

  return label ? `${label}: ${translatedMessage}` : translatedMessage;
}

function translateValidationMessage(message: string) {
  switch (message) {
    case "Session name cannot be empty.":
      return "Session name cannot be empty.";
    case "Sample rate must be one of 44100, 48000 or 96000 Hz.":
      return "Use 44100, 48000 or 96000 Hz.";
    case "Preview must remain continuous for the desktop player.":
      return "Continuous preview must stay enabled.";
    case "Export bitrate must be one of 128, 192, 256 or 320 kbps.":
      return "Use 128, 192, 256 or 320 kbps.";
    case "Export duration must be between 1 and 720 minutes.":
      return "Export duration must stay between 1 and 720 minutes.";
    case "Export file stem cannot be empty.":
      return "Export file name cannot be empty.";
    case "A session must contain at least one layer.":
      return "The session must contain at least one layer.";
    case "Layer id must be unique within the session.":
      return "Each layer must have a unique id.";
    case "Layer name cannot be empty.":
      return "Layer name cannot be empty.";
    case "Enabled subliminal layers must point to an imported audio file.":
      return "An enabled Audio Loop layer must point to an imported audio file.";
    case "Loop crossfade must stay between 0 and 10000 ms.":
      return "Loop crossfade must stay between 0 and 10000 ms.";
    case "High cut must stay above low cut.":
      return "High Cut must stay above Low Cut.";
    case "Imported audio path cannot be empty.":
      return "The imported audio path cannot be empty.";
    case "Imported audio file name cannot be empty.":
      return "The imported audio file name cannot be empty.";
    case "Imported audio file size must be greater than zero.":
      return "The imported audio file cannot be empty.";
    case "Imported audio container label cannot be empty.":
      return "The imported audio container is incomplete.";
    case "Imported audio codec label cannot be empty.":
      return "The imported audio codec is incomplete.";
    case "Imported audio must have at least one channel.":
      return "The imported audio file must have at least one channel.";
    case "Imported audio sample rate must be greater than zero.":
      return "The imported audio file must have a valid sample rate.";
    case "Imported audio must contain at least one frame.":
      return "The imported audio file does not contain any decoded frames.";
    case "Imported audio duration must be greater than zero.":
      return "The imported audio file cannot have zero duration.";
    case "Value must be greater than zero.":
      return "Value must be greater than zero.";
    default:
      if (message.startsWith("Value must stay between ")) {
        return message;
      }
      return null;
  }
}

function validationLabel(path: string) {
  if (path === "session.name") {
    return "Session";
  }
  if (path === "session.sample_rate") {
    return "Sample Rate";
  }
  if (path === "session.preview.continuous") {
    return "Continuous Preview";
  }
  if (path === "session.export.bitrate_kbps") {
    return "Export Bitrate";
  }
  if (path === "session.export.duration_minutes") {
    return "Export Duration";
  }
  if (path === "session.export.file_stem") {
    return "Export File";
  }
  if (/^session\.layers\[\d+\]\.name$/.test(path)) {
    return "Layer Name";
  }
  if (/^session\.layers\[\d+\]\.source$/.test(path)) {
    return "Audio Loop Source";
  }
  if (/^session\.layers\[\d+\]\.loop_settings\.crossfade_ms$/.test(path)) {
    return "Loop Crossfade";
  }
  if (path.endsWith(".high_cut_hz")) {
    return "High Cut";
  }
  if (path.endsWith(".low_cut_hz")) {
    return "Low Cut";
  }
  if (path.endsWith(".gain")) {
    return "Gain";
  }
  return null;
}

function translateRawMessage(message: string) {
  if (
    message.includes("lock was poisoned") ||
    message.includes("worker thread panicked")
  ) {
    return INTERNAL_ERROR_MESSAGE;
  }

  if (message === "No autosave session is available yet.") {
    return "No last state is available yet.";
  }

  if (message === "This session does not have a project file yet. Use Save As first.") {
    return "Manual project files are no longer part of this app. It now restores the last state automatically.";
  }

  if (message === "cannot control preview without a loaded session") {
    return "Load or create a session first.";
  }

  if (message === "continuous preview must stay enabled") {
    return "Continuous preview must stay enabled in this app.";
  }

  if (message === "no default output device was available") {
    return "No default audio output device is available.";
  }

  if (
    message.startsWith("failed to inspect output device configuration:") ||
    message.startsWith("failed to build preview audio stream:") ||
    message.startsWith("failed to start preview audio stream:") ||
    message.startsWith("unsupported output sample format:")
  ) {
    return "Preview could not start on the current audio device. Check your system audio output settings.";
  }

  if (message.startsWith("preview runtime failed:")) {
    return translateRawMessage(message.slice("preview runtime failed:".length).trim());
  }

  if (message.startsWith("audio path cannot be empty")) {
    return "No audio file was selected.";
  }

  if (message.startsWith("audio file extension is not supported:")) {
    return `This audio file type is not supported. ${SUPPORTED_IMPORT_FORMATS}`;
  }

  if (
    message.startsWith("audio file does not exist:") ||
    message.startsWith("audio path is not a regular file:")
  ) {
    return "The selected audio file does not exist or is not a valid file.";
  }

  if (message.startsWith("audio file access was denied while trying to ")) {
    return "The app cannot access the selected audio file. Check file permissions or choose a different location.";
  }

  if (
    message.startsWith("failed to read audio file metadata") ||
    message.startsWith("failed to open audio file")
  ) {
    return "The selected audio file could not be opened. Make sure the file is not blocked or already in use.";
  }

  if (message.startsWith("audio file is empty:")) {
    return "The selected audio file is empty.";
  }

  if (
    message.startsWith("failed to probe audio format:") ||
    message.startsWith("failed to decode audio stream:") ||
    message.startsWith("audio file does not contain a supported audio track:") ||
    message.startsWith("audio stream did not yield any decoded frames:") ||
    message.startsWith("audio metadata is missing sample rate:") ||
    message.startsWith("audio metadata is missing channel count:") ||
    message.startsWith("audio metadata is missing frame count:")
  ) {
    return IMPORT_DECODE_MESSAGE;
  }

  if (message === "crossfade cannot exceed file length") {
    return "Loop crossfade cannot be longer than the audio file itself.";
  }

  if (message === "audio target sample rate must be greater than zero") {
    return INTERNAL_ERROR_MESSAGE;
  }

  if (message === "output path cannot be empty") {
    return "No export destination was selected.";
  }

  if (message === "session export validation failed") {
    return "The export settings are invalid. Check the Export tab.";
  }

  if (message === "export is already running") {
    return "An export is already running. Wait for it to finish or cancel the current render.";
  }

  if (message === "WAV export would exceed the 4 GB file size limit") {
    return "This WAV export would exceed the 4 GB file size limit. Shorten the session or switch to MP3.";
  }

  if (message.startsWith("unsupported export bitrate:")) {
    return "The selected export bitrate is not supported. Use 128, 192, 256 or 320 kbps.";
  }

  if (message.startsWith("output file already exists:")) {
    return "The destination file already exists. Choose a different name or overwrite it from the export dialog.";
  }

  if (
    message.startsWith("failed to create export directory") ||
    message.startsWith("failed to prepare export output") ||
    message.startsWith("failed to write export output") ||
    message.startsWith("failed to finalize export output") ||
    message.startsWith("failed to move completed export into place")
  ) {
    return "The export file could not be written. Check folder permissions and available disk space.";
  }

  if (message.startsWith("offline render failed:")) {
    return translateRawMessage(message.slice("offline render failed:".length).trim());
  }

  if (
    message === "local autosave storage is full" ||
    message === "local last state storage is full"
  ) {
    return "There is not enough disk space to save the last state.";
  }

  if (message.includes("Permission denied") || message.includes("Access is denied")) {
    return "The app does not have permission to read or write in that location.";
  }

  if (
    message.includes("There is not enough space on the disk") ||
    message.includes("No space left on device") ||
    message.includes("storage is full")
  ) {
    return "There is not enough free disk space to finish this operation.";
  }

  if (message === "export was cancelled") {
    return "The export was cancelled.";
  }

  if (message.startsWith("failed to render layer")) {
    const detailsIndex = message.indexOf(":");
    if (detailsIndex !== -1) {
      return translateRawMessage(message.slice(detailsIndex + 1).trim());
    }
    return "One of the layers could not be rendered. Check its settings and audio source.";
  }

  if (message.startsWith("Unknown session template")) {
    return "The selected session template is no longer available.";
  }

  if (
    message === "failed to resolve local app data directory" ||
    message === "failed to resolve application state directory"
  ) {
    return "The app could not access its local data directory.";
  }

  if (
    message === "startup warning: local app data directory is unavailable" ||
    message === "startup warning: local state directory is unavailable"
  ) {
    return "The app started without local state storage because the system did not provide a writable app-data location.";
  }

  if (message === "startup warning: local project document state was reset") {
    return "A legacy local project-state file was unreadable and was skipped during startup.";
  }

  if (message === "startup warning: local project document state could not be quarantined") {
    return "A broken legacy local project-state file could not be quarantined, so the problem may return after restart.";
  }

  if (
    message === "startup warning: local autosave was skipped" ||
    message === "startup warning: local last state was skipped"
  ) {
    return "The last state was unreadable or unavailable, so the app started without restoring it.";
  }

  if (
    message === "startup warning: local autosave could not be quarantined" ||
    message === "startup warning: local last state could not be quarantined"
  ) {
    return "A broken last-state file could not be quarantined, so the problem may return after restart.";
  }

  if (
    message === "local session storage directory is not writable" ||
    message === "local state directory is not writable"
  ) {
    return "The app cannot write the last state into its local state folder.";
  }

  if (
    message === "failed to prepare local session storage directory" ||
    message === "failed to prepare local state directory"
  ) {
    return "The local state folder could not be prepared.";
  }

  if (
    message === "failed to serialize session data" ||
    message === "failed to serialize application state"
  ) {
    return INTERNAL_ERROR_MESSAGE;
  }

  if (message === "failed to serialize project document state") {
    return INTERNAL_ERROR_MESSAGE;
  }

  if (
    message === "local autosave storage is not writable" ||
    message === "local last state storage is not writable"
  ) {
    return "The app cannot save the last state. Check permissions for the local state folder.";
  }

  if (
    message === "local autosave storage is full" ||
    message === "local last state storage is full"
  ) {
    return "There is not enough disk space to save the last state.";
  }

  if (
    message === "failed to write local autosave session" ||
    message === "failed to write local last state"
  ) {
    return "The last state could not be saved.";
  }

  if (
    message === "local autosave session is not readable" ||
    message === "local last state is not readable"
  ) {
    return "The saved last state exists, but it could not be read. Check permissions for the local state folder.";
  }

  if (
    message === "failed to read local autosave session" ||
    message === "failed to read local last state"
  ) {
    return "The saved state could not be read.";
  }

  if (
    message === "local autosave session is invalid" ||
    message === "local last state is invalid"
  ) {
    return "The saved last state is corrupted or invalid.";
  }

  if (
    message === "local autosave metadata is not readable" ||
    message === "local last state metadata is not readable"
  ) {
    return "The last-state metadata could not be read.";
  }

  if (
    message === "failed to read local autosave metadata" ||
    message === "failed to read local last state metadata"
  ) {
    return "The last-state information could not be read.";
  }

  if (message === "local project document state is not writable") {
    return "A legacy local project-state file could not be written.";
  }

  if (message === "local project document storage is full") {
    return "There is not enough disk space to save the legacy project-state file.";
  }

  if (message === "failed to write local project document state") {
    return "A legacy local project-state file could not be written.";
  }

  if (message === "local project document state is not readable") {
    return "A legacy local project-state file exists, but it could not be read.";
  }

  if (message === "failed to read local project document state") {
    return "A legacy local project-state file could not be read.";
  }

  if (message === "local project document state is invalid") {
    return "A legacy local project-state file is corrupted or invalid.";
  }

  if (message === "project file does not exist") {
    return "The selected legacy session file no longer exists.";
  }

  if (message === "project file access was denied") {
    return "The app does not have access to the selected legacy session file.";
  }

  if (message === "failed to read project file") {
    return "The selected legacy session file could not be read.";
  }

  if (message === "project file is invalid") {
    return "The selected legacy session file is corrupted or invalid.";
  }

  if (message === "project directory is not writable") {
    return "The chosen folder for the legacy session file is not writable.";
  }

  if (message === "failed to prepare project directory") {
    return "The folder for the legacy session file could not be prepared.";
  }

  if (message === "project file is not writable") {
    return "The selected legacy session file is not writable.";
  }

  if (message === "project destination storage is full") {
    return "There is not enough disk space to save the legacy session file.";
  }

  if (message === "failed to write project file") {
    return "The legacy session file could not be written.";
  }

  if (message.startsWith("failed to ")) {
    return "The operation could not be completed. Try again.";
  }

  return message;
}

function extractRawErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return String(error);
}
