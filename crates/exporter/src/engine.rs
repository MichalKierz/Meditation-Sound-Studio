use crate::{estimate_render, writer::OutputWriter, ExportError, ExportReport, ExportRequest};
use audio_core::{
    LayerFailurePolicy, MeterSnapshot, RuntimeSessionRenderer, RuntimeSessionSummary,
    SessionRenderContext, StereoFrame,
};
use std::{
    fs,
    path::{Path, PathBuf},
};

const EXPORT_BLOCK_FRAMES: usize = 4_096;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ExportControl {
    Continue,
    Cancel,
}

#[derive(Clone, Debug)]
pub struct ExportProgressUpdate {
    pub processed_frames: u64,
    pub total_frames: u64,
    pub meter: MeterSnapshot,
    pub summary: RuntimeSessionSummary,
}

impl ExportProgressUpdate {
    pub fn progress_percent(&self) -> f32 {
        if self.total_frames == 0 {
            return 0.0;
        }

        (self.processed_frames as f64 / self.total_frames as f64 * 100.0).clamp(0.0, 100.0) as f32
    }
}

pub fn run_export(
    request: &ExportRequest,
    mut on_progress: impl FnMut(ExportProgressUpdate) -> ExportControl,
) -> Result<ExportReport, ExportError> {
    request.validate()?;
    let estimate = estimate_render(request)?;
    let output_path = PathBuf::from(&request.output_path);
    let output_path_display = output_path.to_string_lossy().to_string();

    if output_path.exists() && !request.overwrite {
        return Err(ExportError::OutputExists(output_path_display));
    }

    ensure_output_directory(&output_path)?;
    let staging_path = staging_output_path(&output_path);
    if staging_path.exists() {
        let _ = fs::remove_file(&staging_path);
    }

    let render_result = render_to_staging(request, &staging_path, &estimate, &mut on_progress);
    match render_result {
        Ok(report) => {
            commit_staging_output(&staging_path, &output_path, request.overwrite)?;
            Ok(report)
        }
        Err(error) => {
            let _ = fs::remove_file(&staging_path);
            Err(error)
        }
    }
}

fn render_to_staging(
    request: &ExportRequest,
    staging_path: &Path,
    estimate: &crate::RenderEstimate,
    on_progress: &mut impl FnMut(ExportProgressUpdate) -> ExportControl,
) -> Result<ExportReport, ExportError> {
    let mut render_context = SessionRenderContext::default();
    let mut renderer = RuntimeSessionRenderer::from_session(
        &request.session,
        &mut render_context,
        LayerFailurePolicy::Skip,
    )
    .map_err(|error| ExportError::Render(error.to_string()))?;
    let summary = renderer.summary();
    let mut meter_accumulator = MeterAccumulator::default();
    let mut rendered_frames = Vec::new();
    let mut processed_frames = 0_u64;

    if matches!(
        on_progress(ExportProgressUpdate {
            processed_frames,
            total_frames: estimate.total_frames,
            meter: MeterSnapshot::default(),
            summary: summary.clone(),
        }),
        ExportControl::Cancel
    ) {
        return Err(ExportError::Cancelled);
    }

    let mut writer = OutputWriter::create(
        &request.session.export.format,
        staging_path,
        request.session.sample_rate,
        request.session.export.bitrate_kbps,
        estimate.total_frames,
    )?;

    while processed_frames < estimate.total_frames {
        let block_frames =
            ((estimate.total_frames - processed_frames).min(EXPORT_BLOCK_FRAMES as u64)) as usize;
        renderer
            .render_into(&mut rendered_frames, block_frames)
            .map_err(|error| ExportError::Render(error.to_string()))?;
        writer.write_frames(&rendered_frames)?;
        meter_accumulator.push(&rendered_frames);
        processed_frames += block_frames as u64;

        let progress = ExportProgressUpdate {
            processed_frames,
            total_frames: estimate.total_frames,
            meter: meter_accumulator.snapshot(),
            summary: renderer.summary(),
        };
        if matches!(on_progress(progress), ExportControl::Cancel) {
            return Err(ExportError::Cancelled);
        }
    }

    let bytes_written = writer.finalize()?;
    let summary = renderer.summary();

    Ok(ExportReport {
        output_path: request.output_path.clone(),
        format: request.session.export.format.clone(),
        bytes_written,
        duration_seconds: estimate.duration_seconds,
        sample_rate: request.session.sample_rate,
        total_frames: estimate.total_frames,
        meter: meter_accumulator.snapshot(),
        active_layer_count: summary.active_layer_count,
        rendered_layer_count: summary.rendered_layer_count,
        skipped_layer_count: summary.skipped_layer_count,
        warnings: summary
            .warnings
            .into_iter()
            .map(|warning| warning.message)
            .collect(),
    })
}

fn ensure_output_directory(output_path: &Path) -> Result<(), ExportError> {
    let Some(parent) = output_path.parent() else {
        return Ok(());
    };
    if parent.as_os_str().is_empty() || parent.exists() {
        return Ok(());
    }

    fs::create_dir_all(parent).map_err(|error| ExportError::CreateDirectory {
        path: parent.to_string_lossy().to_string(),
        message: error.to_string(),
    })
}

fn staging_output_path(output_path: &Path) -> PathBuf {
    let file_name = output_path
        .file_name()
        .map(|name| {
            let mut staging = name.to_os_string();
            staging.push(".partial");
            staging
        })
        .unwrap_or_else(|| "export.partial".into());

    output_path.with_file_name(file_name)
}

fn commit_staging_output(
    staging_path: &Path,
    output_path: &Path,
    overwrite: bool,
) -> Result<(), ExportError> {
    if overwrite && output_path.exists() {
        fs::remove_file(output_path).map_err(|error| ExportError::CommitOutput {
            path: output_path.to_string_lossy().to_string(),
            message: error.to_string(),
        })?;
    }

    fs::rename(staging_path, output_path).map_err(|error| ExportError::CommitOutput {
        path: output_path.to_string_lossy().to_string(),
        message: error.to_string(),
    })
}

#[derive(Default)]
struct MeterAccumulator {
    peak_left: f32,
    peak_right: f32,
    sum_squares_left: f64,
    sum_squares_right: f64,
    frame_count: u64,
}

impl MeterAccumulator {
    fn push(&mut self, frames: &[StereoFrame]) {
        for frame in frames {
            let left = frame[0].abs();
            let right = frame[1].abs();
            self.peak_left = self.peak_left.max(left);
            self.peak_right = self.peak_right.max(right);
            self.sum_squares_left += f64::from(frame[0]) * f64::from(frame[0]);
            self.sum_squares_right += f64::from(frame[1]) * f64::from(frame[1]);
            self.frame_count += 1;
        }
    }

    fn snapshot(&self) -> MeterSnapshot {
        if self.frame_count == 0 {
            return MeterSnapshot::default();
        }

        let frame_count = self.frame_count as f64;
        MeterSnapshot {
            peak_left: self.peak_left,
            peak_right: self.peak_right,
            rms_left: (self.sum_squares_left / frame_count).sqrt() as f32,
            rms_right: (self.sum_squares_right / frame_count).sqrt() as f32,
        }
    }
}
