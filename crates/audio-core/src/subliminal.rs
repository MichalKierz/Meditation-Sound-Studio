use crate::{
    context::SessionRenderContext, mix::normalized_gain, modulation::StereoEnvelopeModulator,
    safety::soft_limit_sample, StereoFrame,
};
use audio_io::{AudioIoError, PreparedAudioBuffer};
use session_schema::{Layer, SubliminalLayerSettings};
use std::{
    f32::consts::{FRAC_PI_4, SQRT_2},
    sync::Arc,
};

pub fn render_subliminal_layer(
    session_id: &str,
    layer: &Layer,
    settings: &SubliminalLayerSettings,
    sample_rate: u32,
    frame_count: usize,
    context: &mut SessionRenderContext,
) -> Result<Vec<StereoFrame>, AudioIoError> {
    let mut runtime =
        SubliminalLayerRuntime::new(session_id, layer, settings, sample_rate, context)?;
    Ok(runtime.render_block(frame_count))
}

pub(crate) struct SubliminalLayerRuntime {
    layer_id: String,
    sample_rate: u32,
    prepared: Arc<PreparedAudioBuffer>,
    playback_rate: f32,
    layer_gain: f32,
    width: f32,
    pan: f32,
    wobble: StereoEnvelopeModulator,
    position: f32,
}

impl SubliminalLayerRuntime {
    pub fn new(
        session_id: &str,
        layer: &Layer,
        settings: &SubliminalLayerSettings,
        sample_rate: u32,
        context: &mut SessionRenderContext,
    ) -> Result<Self, AudioIoError> {
        Self::new_at_playhead(session_id, layer, settings, sample_rate, context, 0)
    }

    pub(crate) fn new_at_playhead(
        session_id: &str,
        layer: &Layer,
        settings: &SubliminalLayerSettings,
        sample_rate: u32,
        context: &mut SessionRenderContext,
        output_playhead_frames: u64,
    ) -> Result<Self, AudioIoError> {
        let source = settings.source.as_ref().ok_or(AudioIoError::MissingPath)?;
        let prepared = context.prepare_imported_audio(
            session_id,
            &layer.id,
            source,
            &settings.loop_settings,
            sample_rate,
        )?;

        let mut runtime = Self {
            layer_id: layer.id.clone(),
            sample_rate,
            prepared,
            playback_rate: settings.playback_rate.clamp(0.25, 2.0),
            layer_gain: normalized_gain(layer.gain) * decibels_to_linear(settings.volume_trim_db),
            width: (settings.stereo_width / 100.0).clamp(0.0, 1.0),
            pan: (settings.pan / 100.0).clamp(-1.0, 1.0),
            wobble: StereoEnvelopeModulator::from_wobble(&settings.wobble, sample_rate),
            position: 0.0,
        };
        runtime.seek_to_output_playhead(output_playhead_frames);
        Ok(runtime)
    }

    pub fn reconfigure(
        &mut self,
        session_id: &str,
        layer: &Layer,
        settings: &SubliminalLayerSettings,
        sample_rate: u32,
        context: &mut SessionRenderContext,
        output_playhead_frames: u64,
    ) -> Result<(), AudioIoError> {
        let source = settings.source.as_ref().ok_or(AudioIoError::MissingPath)?;
        let prepared = context.prepare_imported_audio(
            session_id,
            &layer.id,
            source,
            &settings.loop_settings,
            sample_rate,
        )?;

        if self.layer_id != layer.id || self.sample_rate != sample_rate {
            *self = Self::new_at_playhead(
                session_id,
                layer,
                settings,
                sample_rate,
                context,
                output_playhead_frames,
            )?;
            return Ok(());
        }

        self.prepared = prepared;
        self.playback_rate = settings.playback_rate.clamp(0.25, 2.0);
        self.layer_gain = normalized_gain(layer.gain) * decibels_to_linear(settings.volume_trim_db);
        self.width = (settings.stereo_width / 100.0).clamp(0.0, 1.0);
        self.pan = (settings.pan / 100.0).clamp(-1.0, 1.0);
        self.wobble
            .reconfigure_from_wobble(&settings.wobble, sample_rate);
        self.position = normalize_position(self.position, &self.prepared);

        Ok(())
    }

    pub fn render_block(&mut self, frame_count: usize) -> Vec<StereoFrame> {
        let mut frames = vec![[0.0, 0.0]; frame_count];
        self.mix_into(&mut frames);
        frames
    }

    pub fn mix_into(&mut self, output: &mut [StereoFrame]) {
        for frame in output.iter_mut() {
            let mut sample = if self.prepared.loop_plan.enabled {
                sample_looped_frame(&self.prepared, self.position)
            } else {
                sample_one_shot_frame(&self.prepared.frames, self.position)
            };

            sample = apply_stereo_width(sample, self.width);
            sample = apply_balance_pan(sample, self.pan);

            let [wobble_left, wobble_right] = self.wobble.next_values();
            frame[0] += soft_limit_sample(sample[0] * self.layer_gain * wobble_left, 1.02);
            frame[1] += soft_limit_sample(sample[1] * self.layer_gain * wobble_right, 1.02);

            self.position += self.playback_rate;
            if self.prepared.loop_plan.enabled {
                self.position = normalize_position(self.position, &self.prepared);
            }
        }
    }

    fn seek_to_output_playhead(&mut self, output_playhead_frames: u64) {
        let source_position = output_playhead_frames as f64 * f64::from(self.playback_rate);
        self.position = normalize_position(source_position as f32, &self.prepared);
        self.wobble.seek_to_frame(output_playhead_frames);
    }
}

fn normalize_position(position: f32, prepared: &PreparedAudioBuffer) -> f32 {
    if prepared.loop_plan.enabled {
        let loop_len = prepared.loop_plan.end_frame.max(1) as f32;
        position.rem_euclid(loop_len)
    } else {
        position.max(0.0)
    }
}

fn sample_one_shot_frame(frames: &[StereoFrame], position: f32) -> StereoFrame {
    if frames.is_empty() {
        return [0.0, 0.0];
    }
    if frames.len() == 1 {
        return frames[0];
    }
    if position > frames.len().saturating_sub(1) as f32 {
        return [0.0, 0.0];
    }

    interpolate_frame(frames, position)
}

fn sample_looped_frame(prepared: &PreparedAudioBuffer, position: f32) -> StereoFrame {
    let frames = &prepared.frames;
    let plan = &prepared.loop_plan;
    if frames.is_empty() {
        return [0.0, 0.0];
    }
    if frames.len() == 1 || plan.end_frame <= 1 {
        return frames[0];
    }

    let loop_len = plan.end_frame as f32;
    let wrapped_position = position.rem_euclid(loop_len);

    if plan.crossfade_frames == 0 {
        return interpolate_frame(frames, wrapped_position);
    }

    let seam_start = plan.end_frame.saturating_sub(plan.crossfade_frames) as f32;
    if wrapped_position < seam_start {
        return interpolate_frame(frames, wrapped_position);
    }

    let blend = (wrapped_position - seam_start) / plan.crossfade_frames as f32;
    let tail = interpolate_frame(frames, wrapped_position);
    let head = interpolate_frame(frames, wrapped_position - seam_start);

    [lerp(tail[0], head[0], blend), lerp(tail[1], head[1], blend)]
}

fn interpolate_frame(frames: &[StereoFrame], position: f32) -> StereoFrame {
    if frames.is_empty() {
        return [0.0, 0.0];
    }

    let clamped = position.clamp(0.0, frames.len().saturating_sub(1) as f32);
    let lower_index = clamped.floor() as usize;
    let upper_index = (lower_index + 1).min(frames.len() - 1);
    let fraction = clamped - lower_index as f32;

    [
        lerp(frames[lower_index][0], frames[upper_index][0], fraction),
        lerp(frames[lower_index][1], frames[upper_index][1], fraction),
    ]
}

fn apply_stereo_width(frame: StereoFrame, width: f32) -> StereoFrame {
    let mid = (frame[0] + frame[1]) * 0.5;
    let side = (frame[0] - frame[1]) * 0.5 * width;
    [mid + side, mid - side]
}

fn apply_balance_pan(frame: StereoFrame, pan: f32) -> StereoFrame {
    let mid = (frame[0] + frame[1]) * 0.5;
    let side = (frame[0] - frame[1]) * 0.5;
    let angle = (pan + 1.0) * FRAC_PI_4;
    let left_gain = angle.cos() * SQRT_2;
    let right_gain = angle.sin() * SQRT_2;

    [mid * left_gain + side, mid * right_gain - side]
}

fn decibels_to_linear(decibels: f32) -> f32 {
    10.0_f32.powf(decibels / 20.0)
}

fn lerp(start: f32, end: f32, fraction: f32) -> f32 {
    start + (end - start) * fraction
}

#[cfg(test)]
mod tests {
    use super::*;
    use audio_io::{LoopPlan, PreparedAudioCache, PreparedAudioScope};
    use session_schema::{ImportedAudioFile, LayerContent, LoopSettings, Session};
    use std::{
        env, fs,
        path::{Path, PathBuf},
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn subliminal_render_uses_real_audio_source() {
        let path = unique_test_path("audio-core-subliminal.wav");
        write_test_wav_stereo(&path, 48_000, 48_000);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;
            layer.gain = 64.0;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(imported_audio_file(&path, sample_rate, 48_000));
                settings.loop_settings = LoopSettings {
                    enabled: true,
                    crossfade_ms: 40,
                };
                settings.volume_trim_db = -6.0;
                settings.stereo_width = 60.0;
                settings.pan = 20.0;
                settings.wobble.enabled = true;
            }
        }

        let layer = &session.layers[2];
        let settings = match &layer.content {
            LayerContent::Subliminal(settings) => settings,
            _ => panic!("expected subliminal layer"),
        };
        let mut context = SessionRenderContext::default();

        let frames =
            render_subliminal_layer(&session.id, layer, settings, sample_rate, 512, &mut context)
                .expect("render should work");
        assert_eq!(frames.len(), 512);
        assert!(frames
            .iter()
            .any(|frame| frame[0].abs() > 0.001 || frame[1].abs() > 0.001));

        let _ = fs::remove_file(path);
    }

    #[test]
    fn one_shot_subliminal_falls_to_silence_after_source_end() {
        let frames = vec![[0.5, -0.5], [0.25, -0.25]];
        assert_eq!(sample_one_shot_frame(&frames, 10.0), [0.0, 0.0]);
    }

    #[test]
    fn loop_crossfade_blends_tail_into_head() {
        let prepared = PreparedAudioBuffer {
            source_path: "voice.wav".into(),
            sample_rate: 48_000,
            frame_count: 4,
            loop_plan: LoopPlan {
                enabled: true,
                start_frame: 0,
                end_frame: 4,
                crossfade_frames: 2,
                crossfade_ms: 40,
            },
            frames: vec![[0.0, 0.0], [0.0, 0.0], [1.0, -1.0], [1.0, -1.0]],
        };

        let frame = sample_looped_frame(&prepared, 3.5);
        assert!(frame[0] < 1.0 && frame[0] > 0.0);
        assert!(frame[1] > -1.0 && frame[1] < 0.0);
    }

    #[test]
    fn looped_subliminal_continues_emitting_after_source_end() {
        let path = unique_test_path("audio-core-subliminal-loop.wav");
        write_test_wav_stereo(&path, 48_000, 96);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;
            layer.gain = 100.0;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(imported_audio_file(&path, sample_rate, 96));
                settings.loop_settings = LoopSettings {
                    enabled: true,
                    crossfade_ms: 1,
                };
                settings.volume_trim_db = 0.0;
                settings.stereo_width = 100.0;
                settings.pan = 0.0;
                settings.wobble.enabled = false;
            }
        }

        let layer = &session.layers[2];
        let settings = match &layer.content {
            LayerContent::Subliminal(settings) => settings,
            _ => panic!("expected subliminal layer"),
        };
        let mut context = SessionRenderContext::default();

        let frames =
            render_subliminal_layer(&session.id, layer, settings, sample_rate, 512, &mut context)
                .expect("looped render should work");

        assert!(frames
            .iter()
            .skip(160)
            .any(|frame| frame[0].abs() > 0.001 || frame[1].abs() > 0.001));

        let _ = fs::remove_file(path);
    }

    #[test]
    fn volume_trim_scales_subliminal_output_energy() {
        let path = unique_test_path("audio-core-subliminal-volume.wav");
        write_test_wav_stereo(&path, 48_000, 48_000);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;
            layer.gain = 100.0;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(imported_audio_file(&path, sample_rate, 48_000));
                settings.loop_settings = LoopSettings {
                    enabled: false,
                    crossfade_ms: 0,
                };
                settings.playback_rate = 1.0;
                settings.volume_trim_db = 0.0;
                settings.stereo_width = 100.0;
                settings.pan = 0.0;
                settings.wobble.enabled = false;
            }
        }

        let loud_frames = {
            let layer = &session.layers[2];
            let settings = match &layer.content {
                LayerContent::Subliminal(settings) => settings,
                _ => panic!("expected subliminal layer"),
            };
            let mut context = SessionRenderContext::default();
            render_subliminal_layer(&session.id, layer, settings, sample_rate, 512, &mut context)
                .expect("loud render should work")
        };

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.volume_trim_db = -12.0;
            }
        }

        let quiet_frames = {
            let layer = &session.layers[2];
            let settings = match &layer.content {
                LayerContent::Subliminal(settings) => settings,
                _ => panic!("expected subliminal layer"),
            };
            let mut context = SessionRenderContext::default();
            render_subliminal_layer(&session.id, layer, settings, sample_rate, 512, &mut context)
                .expect("quiet render should work")
        };

        let loud_energy = average_abs_amplitude(&loud_frames);
        let quiet_energy = average_abs_amplitude(&quiet_frames);
        let ratio = quiet_energy / loud_energy;

        assert!(loud_energy > 0.01);
        assert!(
            (0.23..0.27).contains(&ratio),
            "expected roughly -12 dB linear scaling, got ratio {ratio}"
        );

        let _ = fs::remove_file(path);
    }

    #[test]
    fn runtime_subliminal_keeps_position_between_blocks() {
        let path = unique_test_path("audio-core-subliminal-runtime.wav");
        write_test_wav_stereo(&path, 48_000, 48_000);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(imported_audio_file(&path, sample_rate, 48_000));
            }
        }

        let layer = &session.layers[2];
        let settings = match &layer.content {
            LayerContent::Subliminal(settings) => settings,
            _ => panic!("expected subliminal layer"),
        };
        let mut context = SessionRenderContext::default();
        let mut runtime =
            SubliminalLayerRuntime::new(&session.id, layer, settings, sample_rate, &mut context)
                .expect("runtime should build");

        let first = runtime.render_block(128);
        let second = runtime.render_block(128);

        assert_ne!(first, second);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn prewarmed_audio_cache_is_reused_by_subliminal_runtime() {
        let path = unique_test_path("audio-core-subliminal-prewarm.wav");
        write_test_wav_stereo(&path, 48_000, 48_000);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(imported_audio_file(&path, sample_rate, 48_000));
            }
        }

        let layer = &session.layers[2];
        let settings = match &layer.content {
            LayerContent::Subliminal(settings) => settings,
            _ => panic!("expected subliminal layer"),
        };
        let source = settings
            .source
            .as_ref()
            .expect("subliminal source should exist");
        let cache = PreparedAudioCache::default();
        cache
            .prepare(
                PreparedAudioScope::new(&session.id, &layer.id),
                source,
                &settings.loop_settings,
                sample_rate,
            )
            .expect("prewarm should prepare audio");

        let mut context = SessionRenderContext::with_prepared_audio_cache(cache.clone());
        let frames =
            render_subliminal_layer(&session.id, layer, settings, sample_rate, 512, &mut context)
                .expect("runtime should reuse the prewarmed cache");

        assert_eq!(frames.len(), 512);
        assert!(frames
            .iter()
            .any(|frame| frame[0].abs() > 0.001 || frame[1].abs() > 0.001));
        assert_eq!(cache.stats().hits, 1);
        assert_eq!(cache.stats().misses, 1);

        let _ = fs::remove_file(path);
    }

    fn imported_audio_file(path: &Path, sample_rate: u32, frame_count: u64) -> ImportedAudioFile {
        ImportedAudioFile {
            source_path: path.to_string_lossy().to_string(),
            file_name: path
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("import.wav")
                .to_string(),
            file_size_bytes: fs::metadata(path).expect("metadata should exist").len(),
            container: "WAV".into(),
            codec: "PCM".into(),
            channels: 2,
            sample_rate,
            frame_count,
            duration_seconds: frame_count as f64 / sample_rate as f64,
        }
    }

    fn unique_test_path(file_name: &str) -> PathBuf {
        let mut path = env::temp_dir();
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time should move forward")
            .as_nanos();
        path.push(format!("{unique}-{file_name}"));
        path
    }

    fn average_abs_amplitude(frames: &[StereoFrame]) -> f32 {
        let sum = frames
            .iter()
            .map(|frame| frame[0].abs() + frame[1].abs())
            .sum::<f32>();
        sum / (frames.len().max(1) as f32 * 2.0)
    }

    fn write_test_wav_stereo(path: &Path, sample_rate: u32, frames: u32) {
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
            let phase = index as f32 / sample_rate as f32 * std::f32::consts::TAU * 180.0;
            let left = (phase.sin() * 0.6 * i16::MAX as f32) as i16;
            let right = ((phase * 1.25).sin() * 0.4 * i16::MAX as f32) as i16;
            payload.extend_from_slice(&left.to_le_bytes());
            payload.extend_from_slice(&right.to_le_bytes());
        }

        fs::write(path, payload).expect("should write wav payload");
    }
}
