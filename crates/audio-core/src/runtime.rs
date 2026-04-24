use crate::{
    binaural::BinauralLayerRuntime,
    context::SessionRenderContext,
    mix::{audible_layer_count, layer_is_audible, session_has_solo},
    noise::NoiseLayerRuntime,
    render::{LayerFailurePolicy, SessionRenderError, SessionRenderWarning},
    safety::apply_master_bus,
    subliminal::SubliminalLayerRuntime,
    StereoFrame,
};
use session_schema::{Layer, LayerContent, MasterBus, Session};
use std::{collections::HashMap, mem};

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct RuntimeSessionSummary {
    pub active_layer_count: usize,
    pub rendered_layer_count: usize,
    pub skipped_layer_count: usize,
    pub warnings: Vec<SessionRenderWarning>,
}

pub struct RuntimeSessionRenderer {
    session_id: String,
    sample_rate: u32,
    master: MasterBus,
    preview_gain: f32,
    preview_safe_gain: f32,
    rendered_frame_count: u64,
    layers: Vec<RuntimeLayer>,
    summary: RuntimeSessionSummary,
}

impl RuntimeSessionRenderer {
    pub fn from_session(
        session: &Session,
        context: &mut SessionRenderContext,
        layer_failure_policy: LayerFailurePolicy,
    ) -> Result<Self, SessionRenderError> {
        session
            .validate()
            .map_err(SessionRenderError::InvalidSession)?;

        let mut renderer = Self {
            session_id: session.id.clone(),
            sample_rate: session.sample_rate,
            master: session.master.clone(),
            preview_gain: session.preview_gain,
            preview_safe_gain: session.preview.safe_gain,
            rendered_frame_count: 0,
            layers: Vec::new(),
            summary: RuntimeSessionSummary {
                active_layer_count: 0,
                rendered_layer_count: 0,
                skipped_layer_count: 0,
                warnings: Vec::new(),
            },
        };
        renderer.reconfigure(session, context, layer_failure_policy)?;
        Ok(renderer)
    }

    pub fn reconfigure(
        &mut self,
        session: &Session,
        context: &mut SessionRenderContext,
        layer_failure_policy: LayerFailurePolicy,
    ) -> Result<(), SessionRenderError> {
        session
            .validate()
            .map_err(SessionRenderError::InvalidSession)?;

        context.sync_session(session);

        let mut previous_layers = mem::take(&mut self.layers)
            .into_iter()
            .map(|layer| (layer.id().to_string(), layer))
            .collect::<HashMap<_, _>>();
        let has_solo = session_has_solo(session);
        let mut next_layers = Vec::new();
        let mut warnings = Vec::new();
        let mut skipped_layer_count = 0;

        for (index, layer) in session.layers.iter().enumerate() {
            if !layer_is_audible(layer, has_solo) {
                continue;
            }

            let previous = previous_layers.remove(&layer.id);
            match RuntimeLayer::from_previous(
                previous,
                &session.id,
                layer,
                session.sample_rate,
                context,
                self.rendered_frame_count,
            ) {
                Ok(runtime) => next_layers.push(runtime),
                Err(message) => match layer_failure_policy {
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

        self.session_id = session.id.clone();
        self.sample_rate = session.sample_rate;
        self.master = session.master.clone();
        self.preview_gain = session.preview_gain;
        self.preview_safe_gain = session.preview.safe_gain;
        self.summary = RuntimeSessionSummary {
            active_layer_count: audible_layer_count(session),
            rendered_layer_count: next_layers.len(),
            skipped_layer_count,
            warnings,
        };
        self.layers = next_layers;

        Ok(())
    }

    pub fn render_into(
        &mut self,
        output: &mut Vec<StereoFrame>,
        frame_count: usize,
    ) -> Result<(), SessionRenderError> {
        if frame_count == 0 {
            return Err(SessionRenderError::ZeroFrameCount);
        }

        output.clear();
        output.resize(frame_count, [0.0, 0.0]);

        for layer in &mut self.layers {
            layer.mix_into(output.as_mut_slice());
        }

        apply_master_bus(output.as_mut_slice(), &self.master);
        self.rendered_frame_count = self
            .rendered_frame_count
            .saturating_add(frame_count as u64);
        Ok(())
    }

    pub fn summary(&self) -> RuntimeSessionSummary {
        self.summary.clone()
    }

    pub fn effective_preview_gain(&self) -> f32 {
        let clamped = self
            .preview_gain
            .min(self.preview_safe_gain)
            .clamp(0.0, 100.0);
        clamped / 100.0
    }

    pub fn sample_rate(&self) -> u32 {
        self.sample_rate
    }
}

enum RuntimeLayer {
    Noise(NoiseLayerRuntime, String),
    Binaural(BinauralLayerRuntime, String),
    Subliminal(SubliminalLayerRuntime, String),
}

impl RuntimeLayer {
    fn from_previous(
        previous: Option<Self>,
        session_id: &str,
        layer: &Layer,
        sample_rate: u32,
        context: &mut SessionRenderContext,
        output_playhead_frames: u64,
    ) -> Result<Self, String> {
        match (&layer.content, previous) {
            (LayerContent::Noise(settings), Some(RuntimeLayer::Noise(mut runtime, _))) => {
                runtime.reconfigure(layer, settings, sample_rate);
                Ok(RuntimeLayer::Noise(runtime, layer.id.clone()))
            }
            (LayerContent::Noise(settings), _) => Ok(RuntimeLayer::Noise(
                NoiseLayerRuntime::new(layer, settings, sample_rate),
                layer.id.clone(),
            )),
            (LayerContent::Binaural(settings), Some(RuntimeLayer::Binaural(mut runtime, _))) => {
                runtime.reconfigure(layer, settings, sample_rate);
                Ok(RuntimeLayer::Binaural(runtime, layer.id.clone()))
            }
            (LayerContent::Binaural(settings), _) => Ok(RuntimeLayer::Binaural(
                BinauralLayerRuntime::new(layer, settings, sample_rate),
                layer.id.clone(),
            )),
            (
                LayerContent::Subliminal(settings),
                Some(RuntimeLayer::Subliminal(mut runtime, _)),
            ) => {
                runtime
                    .reconfigure(
                        session_id,
                        layer,
                        settings,
                        sample_rate,
                        context,
                        output_playhead_frames,
                    )
                    .map_err(|error| error.to_string())?;
                Ok(RuntimeLayer::Subliminal(runtime, layer.id.clone()))
            }
            (LayerContent::Subliminal(settings), _) => Ok(RuntimeLayer::Subliminal(
                SubliminalLayerRuntime::new_at_playhead(
                    session_id,
                    layer,
                    settings,
                    sample_rate,
                    context,
                    output_playhead_frames,
                )
                .map_err(|error| error.to_string())?,
                layer.id.clone(),
            )),
        }
    }

    fn id(&self) -> &str {
        match self {
            RuntimeLayer::Noise(_, id)
            | RuntimeLayer::Binaural(_, id)
            | RuntimeLayer::Subliminal(_, id) => id,
        }
    }

    fn mix_into(&mut self, output: &mut [StereoFrame]) {
        match self {
            RuntimeLayer::Noise(runtime, _) => runtime.mix_into(output),
            RuntimeLayer::Binaural(runtime, _) => runtime.mix_into(output),
            RuntimeLayer::Subliminal(runtime, _) => runtime.mix_into(output),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::{ImportedAudioFile, Session};
    use std::{
        env, fs,
        path::PathBuf,
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn runtime_renderer_continues_signal_between_blocks() {
        let session = Session::default_studio_session();
        let mut context = SessionRenderContext::default();
        let mut renderer =
            RuntimeSessionRenderer::from_session(&session, &mut context, LayerFailurePolicy::Skip)
                .expect("runtime should build");

        let mut first = Vec::new();
        let mut second = Vec::new();
        renderer
            .render_into(&mut first, 128)
            .expect("first block should render");
        renderer
            .render_into(&mut second, 128)
            .expect("second block should render");

        assert_ne!(first, second);
        assert_eq!(renderer.summary().rendered_layer_count, 2);
    }

    #[test]
    fn runtime_renderer_preserves_subliminal_layer_across_reconfigure() {
        let path = unique_test_path("audio-core-runtime-reconfigure.wav");
        write_test_wav_stereo(&path, 48_000, 48_000);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;

            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(ImportedAudioFile {
                    source_path: path.to_string_lossy().to_string(),
                    file_name: "voice.wav".into(),
                    file_size_bytes: fs::metadata(&path).expect("metadata should exist").len(),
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
        let mut renderer =
            RuntimeSessionRenderer::from_session(&session, &mut context, LayerFailurePolicy::Skip)
                .expect("runtime should build");

        let mut first = Vec::new();
        renderer
            .render_into(&mut first, 128)
            .expect("first block should render");

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.volume_trim_db = -3.0;
            }
        }

        renderer
            .reconfigure(&session, &mut context, LayerFailurePolicy::Skip)
            .expect("reconfigure should work");

        let mut second = Vec::new();
        renderer
            .render_into(&mut second, 128)
            .expect("second block should render");

        assert_ne!(first, second);
        assert_eq!(renderer.summary().rendered_layer_count, 3);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn runtime_renderer_reenabled_subliminal_joins_absolute_playhead() {
        let path = unique_test_path("audio-core-runtime-subliminal-playhead.wav");
        write_test_wav_stereo(&path, 48_000, 48_000);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;
        for layer in &mut session.layers {
            layer.enabled = false;
            layer.gain = 100.0;
        }

        let subliminal_index = session
            .layers
            .iter()
            .position(|layer| matches!(layer.content, LayerContent::Subliminal(_)))
            .expect("session should contain a subliminal layer");

        {
            let layer = &mut session.layers[subliminal_index];
            layer.enabled = true;
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(ImportedAudioFile {
                    source_path: path.to_string_lossy().to_string(),
                    file_name: "voice.wav".into(),
                    file_size_bytes: fs::metadata(&path).expect("metadata should exist").len(),
                    container: "WAV".into(),
                    codec: "PCM".into(),
                    channels: 2,
                    sample_rate,
                    frame_count: sample_rate as u64,
                    duration_seconds: 1.0,
                });
                settings.loop_settings.enabled = true;
                settings.loop_settings.crossfade_ms = 0;
                settings.playback_rate = 1.0;
                settings.volume_trim_db = 0.0;
                settings.stereo_width = 100.0;
                settings.pan = 0.0;
                settings.wobble.enabled = false;
            }
        }

        let mut second_loop = session.layers[subliminal_index].clone();
        second_loop.id = "layer-subliminal-secondary".into();
        second_loop.name = "Second Loop".into();
        session.layers.push(second_loop);

        let mut initial_session = session.clone();
        initial_session.layers[subliminal_index].enabled = false;

        let mut actual_context = SessionRenderContext::default();
        let mut actual_renderer = RuntimeSessionRenderer::from_session(
            &initial_session,
            &mut actual_context,
            LayerFailurePolicy::Skip,
        )
        .expect("initial runtime should build");
        let mut warmup = Vec::new();
        actual_renderer
            .render_into(&mut warmup, 384)
            .expect("warmup should render");

        actual_renderer
            .reconfigure(&session, &mut actual_context, LayerFailurePolicy::Skip)
            .expect("reenable reconfigure should succeed");
        let mut actual = Vec::new();
        actual_renderer
            .render_into(&mut actual, 128)
            .expect("actual block should render");

        let mut expected_context = SessionRenderContext::default();
        let mut expected_renderer =
            RuntimeSessionRenderer::from_session(&session, &mut expected_context, LayerFailurePolicy::Skip)
                .expect("expected runtime should build");
        let mut expected_warmup = Vec::new();
        expected_renderer
            .render_into(&mut expected_warmup, 384)
            .expect("expected warmup should render");
        let mut expected = Vec::new();
        expected_renderer
            .render_into(&mut expected, 128)
            .expect("expected block should render");

        assert_eq!(actual_renderer.summary().rendered_layer_count, 2);
        assert_frames_close(&actual, &expected, 0.000_001);

        let _ = fs::remove_file(path);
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
            let right = ((phase * 0.95).sin() * 0.4 * i16::MAX as f32) as i16;
            payload.extend_from_slice(&left.to_le_bytes());
            payload.extend_from_slice(&right.to_le_bytes());
        }

        fs::write(path, payload).expect("should write wav payload");
    }

    fn assert_frames_close(actual: &[[f32; 2]], expected: &[[f32; 2]], tolerance: f32) {
        assert_eq!(actual.len(), expected.len());

        for (index, (actual_frame, expected_frame)) in actual.iter().zip(expected).enumerate() {
            let left_delta = (actual_frame[0] - expected_frame[0]).abs();
            let right_delta = (actual_frame[1] - expected_frame[1]).abs();
            assert!(
                left_delta <= tolerance && right_delta <= tolerance,
                "frame {index} differs: actual {:?}, expected {:?}",
                actual_frame,
                expected_frame
            );
        }
    }
}
