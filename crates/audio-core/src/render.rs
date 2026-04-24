use crate::{
    binaural::render_binaural_layer,
    context::SessionRenderContext,
    meter::{meter_snapshot, MeterSnapshot},
    mix::{audible_layer_count, layer_is_audible, mix_stereo_buffers, session_has_solo, MixError},
    noise::render_noise_layer,
    safety::apply_master_bus,
    subliminal::render_subliminal_layer,
    StereoFrame,
};
use session_schema::{LayerContent, Session, ValidationIssue};
use thiserror::Error;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LayerFailurePolicy {
    Error,
    Skip,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SessionRenderOptions {
    pub frame_count: usize,
    pub layer_failure_policy: LayerFailurePolicy,
}

impl Default for SessionRenderOptions {
    fn default() -> Self {
        Self {
            frame_count: 2_048,
            layer_failure_policy: LayerFailurePolicy::Error,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SessionRenderWarning {
    pub index: usize,
    pub kind: &'static str,
    pub message: String,
}

#[derive(Clone, Debug, PartialEq)]
pub struct SessionRenderReport {
    pub frames: Vec<StereoFrame>,
    pub meter: MeterSnapshot,
    pub audible_layer_count: usize,
    pub rendered_layer_count: usize,
    pub skipped_layer_count: usize,
    pub warnings: Vec<SessionRenderWarning>,
}

#[derive(Debug, Error)]
pub enum SessionRenderError {
    #[error("session render requires at least one frame")]
    ZeroFrameCount,
    #[error("session validation failed")]
    InvalidSession(Vec<ValidationIssue>),
    #[error("failed to render layer {index} ({kind}): {message}")]
    LayerRender {
        index: usize,
        kind: &'static str,
        message: String,
    },
    #[error(transparent)]
    Mix(#[from] MixError),
}

pub fn probe_session_render(
    session: &Session,
    frame_count: usize,
) -> Result<SessionRenderReport, SessionRenderError> {
    let mut context = SessionRenderContext::default();
    probe_session_render_with_context(session, frame_count, &mut context)
}

pub fn probe_session_render_with_context(
    session: &Session,
    frame_count: usize,
    context: &mut SessionRenderContext,
) -> Result<SessionRenderReport, SessionRenderError> {
    render_session_with_context(
        session,
        SessionRenderOptions {
            frame_count,
            layer_failure_policy: LayerFailurePolicy::Skip,
        },
        context,
    )
}

pub fn render_session(
    session: &Session,
    options: SessionRenderOptions,
) -> Result<SessionRenderReport, SessionRenderError> {
    let mut context = SessionRenderContext::default();
    render_session_with_context(session, options, &mut context)
}

pub fn render_session_with_context(
    session: &Session,
    options: SessionRenderOptions,
    context: &mut SessionRenderContext,
) -> Result<SessionRenderReport, SessionRenderError> {
    if options.frame_count == 0 {
        return Err(SessionRenderError::ZeroFrameCount);
    }

    session
        .validate()
        .map_err(SessionRenderError::InvalidSession)?;
    context.sync_session(session);

    let has_solo = session_has_solo(session);
    let mut rendered_buffers = Vec::new();
    let mut rendered_layer_count = 0;
    let mut skipped_layer_count = 0;
    let mut warnings = Vec::new();

    for (index, layer) in session.layers.iter().enumerate() {
        if !layer_is_audible(layer, has_solo) {
            continue;
        }

        let render_result = match &layer.content {
            LayerContent::Noise(settings) => Ok(render_noise_layer(
                layer,
                settings,
                session.sample_rate,
                options.frame_count,
            )),
            LayerContent::Binaural(settings) => Ok(render_binaural_layer(
                layer,
                settings,
                session.sample_rate,
                options.frame_count,
            )),
            LayerContent::Subliminal(settings) => render_subliminal_layer(
                &session.id,
                layer,
                settings,
                session.sample_rate,
                options.frame_count,
                context,
            )
            .map_err(|error| error.to_string()),
        };

        match render_result {
            Ok(buffer) => {
                rendered_buffers.push(buffer);
                rendered_layer_count += 1;
            }
            Err(message) => match options.layer_failure_policy {
                LayerFailurePolicy::Error => {
                    return Err(SessionRenderError::LayerRender {
                        index,
                        kind: layer.content.kind_label(),
                        message,
                    })
                }
                LayerFailurePolicy::Skip => {
                    skipped_layer_count += 1;
                    warnings.push(SessionRenderWarning {
                        index,
                        kind: layer.content.kind_label(),
                        message,
                    });
                }
            },
        }
    }

    let mut frames = if rendered_buffers.is_empty() {
        vec![[0.0, 0.0]; options.frame_count]
    } else {
        mix_stereo_buffers(&rendered_buffers, 100.0)?
    };

    apply_master_bus(&mut frames, &session.master);

    Ok(SessionRenderReport {
        meter: meter_snapshot(&frames),
        audible_layer_count: audible_layer_count(session),
        rendered_layer_count,
        skipped_layer_count,
        warnings,
        frames,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::{ImportedAudioFile, Session};

    #[test]
    fn session_render_is_deterministic_for_same_session() {
        let session = Session::default_studio_session();
        let left = probe_session_render(&session, 256).expect("probe should succeed");
        let right = probe_session_render(&session, 256).expect("probe should succeed");

        assert_eq!(left.frames, right.frames);
        assert_eq!(left.rendered_layer_count, 2);
        assert_eq!(left.skipped_layer_count, 0);
        assert!(left.warnings.is_empty());
    }

    #[test]
    fn render_includes_subliminal_layer_when_file_is_available() {
        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;
        let path = unique_test_path("audio-core-render-subliminal.wav");
        write_test_wav_stereo(&path, sample_rate, sample_rate);

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(ImportedAudioFile {
                    source_path: path.to_string_lossy().to_string(),
                    file_name: "voice.wav".into(),
                    file_size_bytes: std::fs::metadata(&path)
                        .expect("metadata should exist")
                        .len(),
                    container: "WAV".into(),
                    codec: "PCM".into(),
                    channels: 2,
                    sample_rate,
                    frame_count: sample_rate as u64 * 2,
                    duration_seconds: 2.0,
                });
            }
        }

        let report = probe_session_render(&session, 256).expect("probe should render subliminal");
        assert_eq!(report.audible_layer_count, 3);
        assert_eq!(report.rendered_layer_count, 3);
        assert_eq!(report.skipped_layer_count, 0);
        assert!(report.warnings.is_empty());

        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn probe_skips_broken_subliminal_layer_and_reports_warning() {
        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(ImportedAudioFile {
                    source_path: "voice.wav".into(),
                    file_name: "voice.wav".into(),
                    file_size_bytes: 1_024,
                    container: "WAV".into(),
                    codec: "PCM".into(),
                    channels: 2,
                    sample_rate,
                    frame_count: sample_rate as u64 * 2,
                    duration_seconds: 2.0,
                });
            }
        }

        let report = probe_session_render(&session, 256).expect("probe should skip broken layer");
        assert_eq!(report.rendered_layer_count, 2);
        assert_eq!(report.skipped_layer_count, 1);
        assert_eq!(report.warnings.len(), 1);
        assert_eq!(report.warnings[0].kind, "Subliminal");
    }

    #[test]
    fn render_context_reuses_prepared_audio_between_renders() {
        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;
        let path = unique_test_path("audio-core-context-cache.wav");
        write_test_wav_stereo(&path, sample_rate, sample_rate);

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(ImportedAudioFile {
                    source_path: path.to_string_lossy().to_string(),
                    file_name: "voice.wav".into(),
                    file_size_bytes: std::fs::metadata(&path)
                        .expect("metadata should exist")
                        .len(),
                    container: "WAV".into(),
                    codec: "PCM".into(),
                    channels: 2,
                    sample_rate,
                    frame_count: sample_rate as u64,
                    duration_seconds: 1.0,
                });
            }
        }

        let mut context = SessionRenderContext::default();
        let first =
            probe_session_render_with_context(&session, 256, &mut context).expect("first render");
        let second =
            probe_session_render_with_context(&session, 256, &mut context).expect("second render");

        assert_eq!(first.frames, second.frames);
        assert_eq!(context.prepared_audio_cache_stats().entries, 1);
        assert_eq!(context.prepared_audio_cache_stats().misses, 1);
        assert_eq!(context.prepared_audio_cache_stats().hits, 1);

        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn strict_render_rejects_broken_audible_layer() {
        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(ImportedAudioFile {
                    source_path: "voice.wav".into(),
                    file_name: "voice.wav".into(),
                    file_size_bytes: 1_024,
                    container: "WAV".into(),
                    codec: "PCM".into(),
                    channels: 2,
                    sample_rate,
                    frame_count: sample_rate as u64 * 2,
                    duration_seconds: 2.0,
                });
            }
        }

        let error = render_session(&session, SessionRenderOptions::default())
            .expect_err("strict render should reject broken subliminal layer");

        assert!(matches!(
            error,
            SessionRenderError::LayerRender {
                index: 2,
                kind: "Subliminal",
                ..
            }
        ));
    }

    #[test]
    fn master_bus_keeps_rendered_signal_limited() {
        let mut session = Session::default_studio_session();
        session.master.gain = 100.0;
        session.master.soft_clip_drive = 36.0;

        let report = probe_session_render(&session, 256).expect("probe should succeed");
        assert!(report
            .frames
            .iter()
            .all(|frame| frame[0].abs() <= 1.0 && frame[1].abs() <= 1.0));
    }

    fn unique_test_path(file_name: &str) -> std::path::PathBuf {
        let mut path = std::env::temp_dir();
        let unique = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("time should move forward")
            .as_nanos();
        path.push(format!("{unique}-{file_name}"));
        path
    }

    fn write_test_wav_stereo(path: &std::path::Path, sample_rate: u32, frames: u32) {
        let channels = 2_u16;
        let bits_per_sample = 16_u16;
        let bytes_per_sample = u32::from(bits_per_sample / 8);
        let byte_rate = sample_rate * u32::from(channels) * bytes_per_sample;
        let block_align = channels * (bits_per_sample / 8);
        let data_size = frames * u32::from(channels) * bytes_per_sample;
        let riff_size = 36 + data_size;

        let mut payload = Vec::with_capacity((44 + data_size) as usize);
        payload.extend_from_slice(b"RIFF");
        payload.extend_from_slice(&riff_size.to_le_bytes());
        payload.extend_from_slice(b"WAVE");
        payload.extend_from_slice(b"fmt ");
        payload.extend_from_slice(&16_u32.to_le_bytes());
        payload.extend_from_slice(&1_u16.to_le_bytes());
        payload.extend_from_slice(&channels.to_le_bytes());
        payload.extend_from_slice(&sample_rate.to_le_bytes());
        payload.extend_from_slice(&byte_rate.to_le_bytes());
        payload.extend_from_slice(&block_align.to_le_bytes());
        payload.extend_from_slice(&bits_per_sample.to_le_bytes());
        payload.extend_from_slice(b"data");
        payload.extend_from_slice(&data_size.to_le_bytes());

        for index in 0..frames {
            let phase = index as f32 / sample_rate as f32 * std::f32::consts::TAU * 160.0;
            let left = (phase.sin() * 0.5 * i16::MAX as f32) as i16;
            let right = ((phase * 0.85).sin() * 0.4 * i16::MAX as f32) as i16;
            payload.extend_from_slice(&left.to_le_bytes());
            payload.extend_from_slice(&right.to_le_bytes());
        }

        std::fs::write(path, payload).expect("should write wav payload");
    }
}
