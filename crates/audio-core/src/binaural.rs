use crate::{
    mix::normalized_gain, modulation::MonoEnvelopeModulator, safety::soft_limit_sample, StereoFrame,
};
use session_schema::{BinauralLayerSettings, Layer};
use std::f32::consts::TAU;

pub fn render_binaural_layer(
    layer: &Layer,
    settings: &BinauralLayerSettings,
    sample_rate: u32,
    frame_count: usize,
) -> Vec<StereoFrame> {
    let mut runtime = BinauralLayerRuntime::new(layer, settings, sample_rate);
    runtime.render_block(frame_count)
}

pub(crate) struct BinauralLayerRuntime {
    layer_id: String,
    sample_rate: u32,
    layer_gain: f32,
    voice: BinauralVoice,
}

impl BinauralLayerRuntime {
    pub fn new(layer: &Layer, settings: &BinauralLayerSettings, sample_rate: u32) -> Self {
        Self {
            layer_id: layer.id.clone(),
            sample_rate,
            layer_gain: normalized_gain(layer.gain),
            voice: BinauralVoice::new(settings, sample_rate),
        }
    }

    pub fn reconfigure(
        &mut self,
        layer: &Layer,
        settings: &BinauralLayerSettings,
        sample_rate: u32,
    ) {
        if self.layer_id != layer.id || self.sample_rate != sample_rate {
            *self = Self::new(layer, settings, sample_rate);
            return;
        }

        self.layer_gain = normalized_gain(layer.gain);
        self.voice.reconfigure(settings, sample_rate);
    }

    pub fn render_block(&mut self, frame_count: usize) -> Vec<StereoFrame> {
        let mut frames = vec![[0.0, 0.0]; frame_count];
        self.mix_into(&mut frames);
        frames
    }

    pub fn mix_into(&mut self, output: &mut [StereoFrame]) {
        for frame in output.iter_mut() {
            let [left, right] = self.voice.next_frame();
            frame[0] += soft_limit_sample(left * self.layer_gain, 1.05);
            frame[1] += soft_limit_sample(right * self.layer_gain, 1.05);
        }
    }
}

struct BinauralVoice {
    sample_rate: u32,
    phase_left: f32,
    phase_right: f32,
    carrier_frequency_hz: f32,
    beat_frequency_hz: f32,
    harmonics_amount: f32,
    stereo_spread: f32,
    phase_offset_radians: f32,
    drift_phase: f32,
    drift_step: f32,
    drift_depth: f32,
    isochronic: MonoEnvelopeModulator,
}

impl BinauralVoice {
    fn new(settings: &BinauralLayerSettings, sample_rate: u32) -> Self {
        Self {
            sample_rate,
            phase_left: 0.0,
            phase_right: 0.0,
            carrier_frequency_hz: settings.carrier_frequency_hz.max(0.1),
            beat_frequency_hz: settings.beat_frequency_hz.max(0.1),
            harmonics_amount: (settings.harmonics_amount / 100.0).clamp(0.0, 1.0),
            stereo_spread: (settings.stereo_spread / 100.0).clamp(0.0, 1.0),
            phase_offset_radians: settings.phase_offset_degrees.rem_euclid(360.0).to_radians(),
            drift_phase: 0.0,
            drift_step: TAU * settings.drift_rate_hz.max(0.1) / sample_rate.max(1) as f32,
            drift_depth: (settings.drift_depth / 100.0).clamp(0.0, 1.0),
            isochronic: MonoEnvelopeModulator::new(
                settings.isochronic_depth > 0.0,
                settings.beat_frequency_hz.max(0.1),
                settings.isochronic_depth,
                sample_rate,
            ),
        }
    }

    fn reconfigure(&mut self, settings: &BinauralLayerSettings, sample_rate: u32) {
        self.sample_rate = sample_rate;
        self.carrier_frequency_hz = settings.carrier_frequency_hz.max(0.1);
        self.beat_frequency_hz = settings.beat_frequency_hz.max(0.1);
        self.harmonics_amount = (settings.harmonics_amount / 100.0).clamp(0.0, 1.0);
        self.stereo_spread = (settings.stereo_spread / 100.0).clamp(0.0, 1.0);
        self.phase_offset_radians = settings.phase_offset_degrees.rem_euclid(360.0).to_radians();
        self.drift_step = TAU * settings.drift_rate_hz.max(0.1) / sample_rate.max(1) as f32;
        self.drift_depth = (settings.drift_depth / 100.0).clamp(0.0, 1.0);
        self.isochronic.reconfigure(
            settings.isochronic_depth > 0.0,
            settings.beat_frequency_hz.max(0.1),
            settings.isochronic_depth,
            sample_rate,
        );
    }

    fn next_frame(&mut self) -> StereoFrame {
        let [left_frequency, right_frequency] = self.channel_frequencies();
        let mut left = self.phase_left.sin();
        let mut right = (self.phase_right + self.phase_offset_radians).sin();

        if self.harmonics_amount > 0.0 {
            let harmonic_depth = self.harmonics_amount;
            left += (self.phase_left * 0.5).sin() * (harmonic_depth * 0.4);
            left += (self.phase_left * 2.0).sin() * (harmonic_depth * 0.15);
            right += (self.phase_right * 0.5).sin() * (harmonic_depth * 0.4);
            right += (self.phase_right * 2.0).sin() * (harmonic_depth * 0.15);

            let normalization = 1.0 + harmonic_depth * 0.55;
            left /= normalization;
            right /= normalization;
        }

        let isochronic = self.isochronic.next_value();
        left *= isochronic;
        right *= isochronic;

        self.phase_left = wrap_phase(
            self.phase_left + TAU * left_frequency / self.sample_rate.max(1) as f32,
        );
        self.phase_right = wrap_phase(
            self.phase_right + TAU * right_frequency / self.sample_rate.max(1) as f32,
        );
        self.drift_phase = wrap_phase(self.drift_phase + self.drift_step);

        [left, right]
    }

    fn channel_frequencies(&self) -> [f32; 2] {
        let split = self.beat_frequency_hz * 0.5 * self.stereo_spread;
        let drift_span_hz = (0.6 + self.beat_frequency_hz * 0.12).min(9.0) * self.drift_depth;
        let drift_hz = self.drift_phase.sin() * drift_span_hz;
        let center = (self.carrier_frequency_hz + drift_hz).max(0.1);

        [(center - split).max(0.1), center + split]
    }
}

fn wrap_phase(phase: f32) -> f32 {
    phase.rem_euclid(TAU)
}

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::{BinauralLayerSettings, LayerContent, Session};

    #[test]
    fn binaural_render_is_not_silent() {
        let session = Session::default_studio_session();
        let layer = &session.layers[1];
        let settings = match &layer.content {
            session_schema::LayerContent::Binaural(settings) => settings,
            _ => panic!("expected binaural layer"),
        };

        let frames = render_binaural_layer(layer, settings, session.sample_rate, 512);
        assert_eq!(frames.len(), 512);
        assert!(frames
            .iter()
            .all(|frame| frame[0].abs() <= 1.0 && frame[1].abs() <= 1.0));
        assert!(frames.iter().any(|frame| frame[0].abs() > 0.1));
    }

    #[test]
    fn runtime_binaural_advances_phase_between_blocks() {
        let session = Session::default_studio_session();
        let layer = &session.layers[1];
        let settings = match &layer.content {
            session_schema::LayerContent::Binaural(settings) => settings,
            _ => panic!("expected binaural layer"),
        };
        let mut runtime = BinauralLayerRuntime::new(layer, settings, session.sample_rate);

        let first = runtime.render_block(64);
        let second = runtime.render_block(64);

        assert_ne!(first, second);
    }

    #[test]
    fn phase_steps_split_carrier_around_center_frequency() {
        let settings = BinauralLayerSettings {
            preset_id: "test".into(),
            carrier_frequency_hz: 200.0,
            beat_frequency_hz: 4.0,
            isochronic_depth: 0.0,
            harmonics_amount: 0.0,
            stereo_spread: 100.0,
            phase_offset_degrees: 0.0,
            drift_rate_hz: 0.4,
            drift_depth: 0.0,
        };
        let voice = BinauralVoice::new(&settings, 48_000);
        let [left_frequency, right_frequency] = voice.channel_frequencies();

        assert_close(left_frequency, 198.0);
        assert_close(right_frequency, 202.0);
    }

    #[test]
    fn binaural_voice_reconfigure_preserves_phase_progress() {
        let settings = BinauralLayerSettings {
            preset_id: "test".into(),
            carrier_frequency_hz: 1.5,
            beat_frequency_hz: 1.0,
            isochronic_depth: 0.0,
            harmonics_amount: 0.0,
            stereo_spread: 100.0,
            phase_offset_degrees: 0.0,
            drift_rate_hz: 0.4,
            drift_depth: 0.0,
        };
        let mut voice = BinauralVoice::new(&settings, 8);

        assert_eq!(voice.next_frame(), [0.0, 0.0]);
        voice.reconfigure(&settings, 8);

        let next = voice.next_frame();
        assert!(next[0] > 0.7 && next[0] < 0.71);
        assert!(next[1] > 0.99 && next[1] <= 1.0);
    }

    #[test]
    fn harmonics_and_isochronic_change_binaural_waveform_shape() {
        let mut session = Session::default_studio_session();

        let base_frames = {
            let layer = &mut session.layers[1];
            if let LayerContent::Binaural(settings) = &mut layer.content {
                settings.harmonics_amount = 0.0;
                settings.isochronic_depth = 0.0;
            }

            let layer = &session.layers[1];
            let settings = match &layer.content {
                LayerContent::Binaural(settings) => settings,
                _ => panic!("expected binaural layer"),
            };
            render_binaural_layer(layer, settings, session.sample_rate, 512)
        };

        let enhanced_frames = {
            let layer = &mut session.layers[1];
            if let LayerContent::Binaural(settings) = &mut layer.content {
                settings.harmonics_amount = 100.0;
                settings.isochronic_depth = 100.0;
            }

            let layer = &session.layers[1];
            let settings = match &layer.content {
                LayerContent::Binaural(settings) => settings,
                _ => panic!("expected binaural layer"),
            };
            render_binaural_layer(layer, settings, session.sample_rate, 512)
        };

        assert_ne!(base_frames, enhanced_frames);
        assert!(enhanced_frames
            .iter()
            .all(|frame| frame[0].abs() <= 1.0 && frame[1].abs() <= 1.0));
    }

    #[test]
    fn stereo_spread_can_collapse_binaural_split_back_to_carrier() {
        let wide = BinauralVoice::new(
            &BinauralLayerSettings {
                preset_id: "wide".into(),
                carrier_frequency_hz: 200.0,
                beat_frequency_hz: 8.0,
                isochronic_depth: 0.0,
                harmonics_amount: 0.0,
                stereo_spread: 100.0,
                phase_offset_degrees: 0.0,
                drift_rate_hz: 0.4,
                drift_depth: 0.0,
            },
            48_000,
        );
        let centered = BinauralVoice::new(
            &BinauralLayerSettings {
                preset_id: "centered".into(),
                carrier_frequency_hz: 200.0,
                beat_frequency_hz: 8.0,
                isochronic_depth: 0.0,
                harmonics_amount: 0.0,
                stereo_spread: 0.0,
                phase_offset_degrees: 0.0,
                drift_rate_hz: 0.4,
                drift_depth: 0.0,
            },
            48_000,
        );

        assert_eq!(centered.channel_frequencies(), [200.0, 200.0]);
        assert_eq!(wide.channel_frequencies(), [196.0, 204.0]);
    }

    #[test]
    fn drift_depth_modulates_channel_frequencies_over_time() {
        let mut voice = BinauralVoice::new(
            &BinauralLayerSettings {
                preset_id: "drift".into(),
                carrier_frequency_hz: 180.0,
                beat_frequency_hz: 6.0,
                isochronic_depth: 0.0,
                harmonics_amount: 0.0,
                stereo_spread: 100.0,
                phase_offset_degrees: 0.0,
                drift_rate_hz: 1.0,
                drift_depth: 100.0,
            },
            48_000,
        );

        let first = voice.channel_frequencies();
        for _ in 0..12_000 {
            let _ = voice.next_frame();
        }
        let later = voice.channel_frequencies();

        assert_ne!(first, later);
    }

    fn assert_close(actual: f32, expected: f32) {
        assert!(
            (actual - expected).abs() <= 0.000_001,
            "expected {expected}, received {actual}"
        );
    }
}
