use audio_core::MeterSnapshot;
use serde::{Deserialize, Serialize};
use session_schema::{ExportFormat, Session, ValidationIssue};
use thiserror::Error;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ExportRequest {
    pub output_path: String,
    pub overwrite: bool,
    pub session: Session,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct RenderEstimate {
    pub output_path: String,
    pub format: ExportFormat,
    pub duration_minutes: u32,
    pub duration_seconds: u32,
    pub total_frames: u64,
    pub sample_rate: u32,
    pub layer_count: usize,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ExportStatus {
    Idle,
    Running,
    Cancelling,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ExportSnapshot {
    pub status: ExportStatus,
    pub output_path: Option<String>,
    pub format: Option<ExportFormat>,
    pub progress_percent: f32,
    pub processed_frames: u64,
    pub total_frames: u64,
    pub meter: MeterSnapshot,
    pub active_layer_count: usize,
    pub rendered_layer_count: usize,
    pub skipped_layer_count: usize,
    pub warnings: Vec<String>,
    pub error_message: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ExportReport {
    pub output_path: String,
    pub format: ExportFormat,
    pub bytes_written: u64,
    pub duration_seconds: u32,
    pub sample_rate: u32,
    pub total_frames: u64,
    pub meter: MeterSnapshot,
    pub active_layer_count: usize,
    pub rendered_layer_count: usize,
    pub skipped_layer_count: usize,
    pub warnings: Vec<String>,
}

#[derive(Debug, Error)]
pub enum ExportError {
    #[error("output path cannot be empty")]
    MissingOutputPath,
    #[error("session export validation failed")]
    InvalidSession(Vec<ValidationIssue>),
    #[error("export is already running")]
    AlreadyRunning,
    #[error("output file already exists: {0}")]
    OutputExists(String),
    #[error("unsupported export bitrate: {0} kbps")]
    UnsupportedBitrate(u32),
    #[error("WAV export exceeded supported container size limits")]
    WavSizeOverflow,
    #[error("AIFF export exceeded supported container size limits")]
    AiffSizeOverflow,
    #[error("failed to create export directory '{path}': {message}")]
    CreateDirectory { path: String, message: String },
    #[error("failed to prepare export output '{path}': {message}")]
    CreateOutput { path: String, message: String },
    #[error("failed to write export output '{path}': {message}")]
    WriteOutput { path: String, message: String },
    #[error("failed to finalize export output '{path}': {message}")]
    FinalizeOutput { path: String, message: String },
    #[error("failed to move completed export into place '{path}': {message}")]
    CommitOutput { path: String, message: String },
    #[error("offline render failed: {0}")]
    Render(String),
    #[error("export was cancelled")]
    Cancelled,
    #[error("export worker thread panicked")]
    WorkerPanicked,
}

impl ExportRequest {
    pub fn validate(&self) -> Result<(), ExportError> {
        if self.output_path.trim().is_empty() {
            return Err(ExportError::MissingOutputPath);
        }
        self.session
            .validate()
            .map_err(ExportError::InvalidSession)?;

        Ok(())
    }
}

impl Default for ExportStatus {
    fn default() -> Self {
        Self::Idle
    }
}

impl Default for ExportSnapshot {
    fn default() -> Self {
        Self {
            status: ExportStatus::Idle,
            output_path: None,
            format: None,
            progress_percent: 0.0,
            processed_frames: 0,
            total_frames: 0,
            meter: MeterSnapshot::default(),
            active_layer_count: 0,
            rendered_layer_count: 0,
            skipped_layer_count: 0,
            warnings: Vec::new(),
            error_message: None,
        }
    }
}

pub fn estimate_render(request: &ExportRequest) -> Result<RenderEstimate, ExportError> {
    request.validate()?;

    let duration_seconds = request.session.export.duration_minutes.saturating_mul(60);
    let total_frames = u64::from(request.session.sample_rate) * u64::from(duration_seconds);

    Ok(RenderEstimate {
        output_path: request.output_path.clone(),
        format: request.session.export.format.clone(),
        duration_minutes: request.session.export.duration_minutes,
        duration_seconds,
        total_frames,
        sample_rate: request.session.sample_rate,
        layer_count: request.session.layers.len(),
    })
}
