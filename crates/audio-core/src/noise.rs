use crate::{
    filters::DualStageFilter,
    mix::normalized_gain,
    modulation::StereoEnvelopeModulator,
    rng::XorShift64,
    safety::soft_limit_sample,
    seed::stable_seed,
    smoothing::{smoothing_samples, SmoothedValue},
    StereoFrame,
};
use session_schema::{Layer, NoiseLayerSettings};

const NOISE_RUNTIME_SMOOTH_MS: u32 = 18;
const NOISE_TARGET_RMS: f32 = 0.22;
const NOISE_LEVEL_TRACK_MS: u32 = 140;
const NOISE_LEVEL_GAIN_ATTACK_MS: u32 = 18;
const NOISE_LEVEL_GAIN_RELEASE_MS: u32 = 180;
const NOISE_MIN_AUTO_GAIN: f32 = 0.28;
const NOISE_MAX_AUTO_GAIN: f32 = 3.2;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum NoiseSpectralProfile {
    Black,
    Red,
    Brown,
    Pink,
    White,
    Grey,
    Green,
    Blue,
    Violet,
    Velvet,
}

pub fn render_noise_layer(
    layer: &Layer,
    settings: &NoiseLayerSettings,
    sample_rate: u32,
    frame_count: usize,
) -> Vec<StereoFrame> {
    let mut runtime = NoiseLayerRuntime::new(layer, settings, sample_rate);
    runtime.render_block(frame_count)
}

pub(crate) struct NoiseLayerRuntime {
    layer_id: String,
    sample_rate: u32,
    width: SmoothedValue,
    movement_amount: SmoothedValue,
    layer_gain: SmoothedValue,
    wobble: StereoEnvelopeModulator,
    brainwave: StereoEnvelopeModulator,
    mid_voice: NoiseMonoVoice,
    side_voice: NoiseMonoVoice,
    motion_rng: XorShift64,
    motion_balance_state: f32,
    motion_width_state: f32,
    mid_scratch: Vec<f32>,
    side_scratch: Vec<f32>,
}

impl NoiseLayerRuntime {
    pub fn new(layer: &Layer, settings: &NoiseLayerSettings, sample_rate: u32) -> Self {
        let width = (settings.stereo_width / 100.0).clamp(0.0, 1.0) * 0.72;
        let layer_gain = normalized_gain(layer.gain);

        Self {
            layer_id: layer.id.clone(),
            sample_rate,
            width: SmoothedValue::new(width),
            movement_amount: SmoothedValue::new((settings.movement_amount / 100.0).clamp(0.0, 1.0)),
            layer_gain: SmoothedValue::new(layer_gain),
            wobble: StereoEnvelopeModulator::from_wobble(&settings.wobble, sample_rate),
            brainwave: StereoEnvelopeModulator::from_brainwave(&settings.brainwave, sample_rate),
            mid_voice: NoiseMonoVoice::new(
                stable_seed(&format!("{}:noise:mid", layer.id)),
                sample_rate,
                settings,
            ),
            side_voice: NoiseMonoVoice::new(
                stable_seed(&format!("{}:noise:side", layer.id)),
                sample_rate,
                settings,
            ),
            motion_rng: XorShift64::seeded(stable_seed(&format!("{}:noise:motion", layer.id))),
            motion_balance_state: 0.0,
            motion_width_state: 0.0,
            mid_scratch: Vec::new(),
            side_scratch: Vec::new(),
        }
    }

    pub fn reconfigure(&mut self, layer: &Layer, settings: &NoiseLayerSettings, sample_rate: u32) {
        if self.layer_id != layer.id || self.sample_rate != sample_rate {
            *self = Self::new(layer, settings, sample_rate);
            return;
        }

        let smoothing = smoothing_samples(sample_rate, NOISE_RUNTIME_SMOOTH_MS);
        self.width.set_target(
            (settings.stereo_width / 100.0).clamp(0.0, 1.0) * 0.72,
            smoothing,
        );
        self.movement_amount.set_target(
            (settings.movement_amount / 100.0).clamp(0.0, 1.0),
            smoothing,
        );
        self.layer_gain
            .set_target(normalized_gain(layer.gain), smoothing);
        self.wobble
            .reconfigure_from_wobble(&settings.wobble, sample_rate);
        self.brainwave
            .reconfigure_from_brainwave(&settings.brainwave, sample_rate);
        self.mid_voice.reconfigure(sample_rate, settings);
        self.side_voice.reconfigure(sample_rate, settings);
    }

    pub fn render_block(&mut self, frame_count: usize) -> Vec<StereoFrame> {
        let mut frames = vec![[0.0, 0.0]; frame_count];
        self.mix_into(&mut frames);
        frames
    }

    pub fn mix_into(&mut self, output: &mut [StereoFrame]) {
        self.mid_voice
            .fill_block(&mut self.mid_scratch, output.len());
        self.side_voice
            .fill_block(&mut self.side_scratch, output.len());

        for (index, frame) in output.iter_mut().enumerate() {
            let [wobble_left, wobble_right] = self.wobble.next_values();
            let [brainwave_left, brainwave_right] = self.brainwave.next_values();
            let width = self.width.next_value();
            let movement_amount = self.movement_amount.next_value();
            let layer_gain = self.layer_gain.next_value();
            let stereo_presence = (width / 0.72).clamp(0.0, 1.0);
            let (left_motion, right_motion, width_motion) =
                self.next_motion_profile(movement_amount, stereo_presence);

            let side = self.side_scratch[index] * width * width_motion;
            let mut left = self.mid_scratch[index] + side;
            let mut right = self.mid_scratch[index] - side;

            left *= left_motion * wobble_left * brainwave_left * layer_gain;
            right *= right_motion * wobble_right * brainwave_right * layer_gain;

            frame[0] += soft_limit_sample(left, 1.05);
            frame[1] += soft_limit_sample(right, 1.05);
        }
    }

    fn next_motion_profile(&mut self, amount: f32, stereo_presence: f32) -> (f32, f32, f32) {
        if amount <= 0.000_1 {
            self.motion_balance_state *= 0.98;
            self.motion_width_state *= 0.98;
            return (1.0, 1.0, 1.0);
        }

        let balance_leak = 0.9991 - 0.00035 * amount;
        let width_leak = 0.9993 - 0.00028 * amount;
        self.motion_balance_state = self.motion_balance_state * balance_leak
            + self.motion_rng.next_bipolar() * (0.0045 + 0.018 * amount);
        self.motion_width_state =
            self.motion_width_state * width_leak
                + self.motion_rng.next_bipolar() * (0.003 + 0.012 * amount);

        let balance =
            self.motion_balance_state.clamp(-1.5, 1.5) * (0.14 + 0.80 * amount) * stereo_presence;
        let width_scale = (1.0
            + self.motion_width_state.clamp(-1.5, 1.5)
                * (0.10 + 0.38 * amount)
                * stereo_presence)
            .clamp(0.35, 1.95);

        (
            (1.0 + balance).clamp(0.45, 1.55),
            (1.0 - balance).clamp(0.45, 1.55),
            width_scale,
        )
    }
}

struct NoiseMonoVoice {
    color_rng: XorShift64,
    motion_rng: XorShift64,
    filter: DualStageFilter,
    profile: NoiseSpectralProfile,
    effective_alpha: SmoothedValue,
    movement_amount: SmoothedValue,
    black_state: f32,
    brown_state: f32,
    pink_low_1: f32,
    pink_low_2: f32,
    prev_white: f32,
    prev_blue: f32,
    movement_state: f32,
    leveler: NoiseAutoLeveler,
}

impl NoiseMonoVoice {
    fn new(seed: u64, sample_rate: u32, settings: &NoiseLayerSettings) -> Self {
        let effective_alpha = (settings.alpha + settings.tilt).clamp(-2.0, 2.0);
        let movement_amount = (settings.movement_amount / 100.0).clamp(0.0, 1.0);

        Self {
            color_rng: XorShift64::seeded(seed),
            motion_rng: XorShift64::seeded(seed ^ 0x9e37_79b9_7f4a_7c15),
            filter: DualStageFilter::new(sample_rate, settings.low_cut_hz, settings.high_cut_hz),
            profile: NoiseSpectralProfile::from_settings(settings),
            effective_alpha: SmoothedValue::new(effective_alpha),
            movement_amount: SmoothedValue::new(movement_amount),
            black_state: 0.0,
            brown_state: 0.0,
            pink_low_1: 0.0,
            pink_low_2: 0.0,
            prev_white: 0.0,
            prev_blue: 0.0,
            movement_state: 0.0,
            leveler: NoiseAutoLeveler::new(sample_rate),
        }
    }

    fn reconfigure(&mut self, sample_rate: u32, settings: &NoiseLayerSettings) {
        let smoothing = smoothing_samples(sample_rate, NOISE_RUNTIME_SMOOTH_MS);
        self.filter
            .reconfigure(sample_rate, settings.low_cut_hz, settings.high_cut_hz);
        self.profile = NoiseSpectralProfile::from_settings(settings);
        self.effective_alpha
            .set_target((settings.alpha + settings.tilt).clamp(-2.0, 2.0), smoothing);
        self.movement_amount.set_target(
            (settings.movement_amount / 100.0).clamp(0.0, 1.0),
            smoothing,
        );
        self.leveler.reconfigure(sample_rate);
    }

    fn fill_block(&mut self, output: &mut Vec<f32>, frame_count: usize) {
        output.clear();
        output.reserve(frame_count.saturating_sub(output.capacity()));

        for _ in 0..frame_count {
            output.push(self.next_sample());
        }
    }

    fn next_sample(&mut self) -> f32 {
        let effective_alpha = self.effective_alpha.next_value();
        let movement_amount = self.movement_amount.next_value();
        let white = self.color_rng.next_bipolar();
        self.black_state = self.black_state * 0.99965 + white * 0.018;
        self.brown_state = self.brown_state * 0.9992 + white * 0.035;
        self.pink_low_1 = self.pink_low_1 * 0.910 + white * 0.090;
        self.pink_low_2 = self.pink_low_2 * 0.960 + white * 0.040;

        let black = self.black_state * 1.72;
        let brown = self.brown_state * 1.35;
        let pink = 0.58 * white + 0.22 * self.pink_low_1 + 0.10 * self.pink_low_2 + 0.18 * brown;
        let blue = (white - self.prev_white) * 0.71;
        self.prev_white = white;
        let violet = (blue - self.prev_blue) * 0.40;
        self.prev_blue = blue;
        let red = 0.78 * brown + 0.22 * pink;
        let grey = 0.58 * white + 0.22 * pink + 0.20 * blue;
        let green = 0.38 * white + 0.34 * pink + 0.18 * blue - 0.16 * brown;
        let velvet = soft_limit_sample(0.68 * pink + 0.24 * brown - 0.08 * blue, 1.6);

        let base = mix_color(effective_alpha, white, pink, brown, blue, violet);
        let profiled = self.profile.render(NoiseColorComponents {
            black,
            red,
            brown,
            pink,
            white,
            grey,
            green,
            blue,
            violet,
            velvet,
        });

        let mut sample = blend(base, profiled, self.profile.emphasis());
        sample = self.filter.process(sample);
        sample *= self.movement_envelope(movement_amount);
        self.leveler.process(sample)
    }

    fn movement_envelope(&mut self, movement_amount: f32) -> f32 {
        if movement_amount <= 0.0 {
            return 1.0;
        }

        let leak = 0.9994 - 0.00025 * movement_amount;
        let drive = 0.0022 + 0.0055 * movement_amount;
        self.movement_state = self.movement_state * leak + self.motion_rng.next_bipolar() * drive;

        1.0 + self.movement_state.clamp(-2.5, 2.5) * (0.03 + 0.12 * movement_amount)
    }
}

struct NoiseAutoLeveler {
    energy_estimate: f32,
    energy_alpha: f32,
    gain: f32,
    gain_attack_alpha: f32,
    gain_release_alpha: f32,
}

impl NoiseAutoLeveler {
    fn new(sample_rate: u32) -> Self {
        Self {
            energy_estimate: NOISE_TARGET_RMS * NOISE_TARGET_RMS,
            energy_alpha: smoothing_alpha(sample_rate, NOISE_LEVEL_TRACK_MS),
            gain: 1.0,
            gain_attack_alpha: smoothing_alpha(sample_rate, NOISE_LEVEL_GAIN_ATTACK_MS),
            gain_release_alpha: smoothing_alpha(sample_rate, NOISE_LEVEL_GAIN_RELEASE_MS),
        }
    }

    fn reconfigure(&mut self, sample_rate: u32) {
        self.energy_alpha = smoothing_alpha(sample_rate, NOISE_LEVEL_TRACK_MS);
        self.gain_attack_alpha = smoothing_alpha(sample_rate, NOISE_LEVEL_GAIN_ATTACK_MS);
        self.gain_release_alpha = smoothing_alpha(sample_rate, NOISE_LEVEL_GAIN_RELEASE_MS);
    }

    fn process(&mut self, sample: f32) -> f32 {
        let sample_energy = sample * sample;
        self.energy_estimate += (sample_energy - self.energy_estimate) * self.energy_alpha;

        let rms = self.energy_estimate.max(0.000_001).sqrt();
        let target_gain = (NOISE_TARGET_RMS / rms).clamp(NOISE_MIN_AUTO_GAIN, NOISE_MAX_AUTO_GAIN);
        let alpha = if target_gain < self.gain {
            self.gain_attack_alpha
        } else {
            self.gain_release_alpha
        };
        self.gain += (target_gain - self.gain) * alpha;

        sample * self.gain
    }
}

fn mix_color(
    effective_alpha: f32,
    white: f32,
    pink: f32,
    brown: f32,
    blue: f32,
    violet: f32,
) -> f32 {
    let alpha = effective_alpha.clamp(-2.0, 2.0);

    if alpha >= 1.0 {
        let t = alpha - 1.0;
        (1.0 - t) * pink + t * brown
    } else if alpha >= 0.0 {
        let t = alpha;
        (1.0 - t) * white + t * pink
    } else if alpha >= -1.0 {
        let t = alpha + 1.0;
        (1.0 - t) * blue + t * white
    } else {
        let t = alpha + 2.0;
        (1.0 - t) * violet + t * blue
    }
}

#[derive(Clone, Copy, Debug)]
struct NoiseColorComponents {
    black: f32,
    red: f32,
    brown: f32,
    pink: f32,
    white: f32,
    grey: f32,
    green: f32,
    blue: f32,
    violet: f32,
    velvet: f32,
}

impl NoiseSpectralProfile {
    fn from_settings(settings: &NoiseLayerSettings) -> Self {
        Self::from_preset_id(&settings.preset_id, settings.alpha)
    }

    fn from_preset_id(preset_id: &str, alpha: f32) -> Self {
        match preset_id {
            "black" | "deep_sleep" => Self::Black,
            "red" => Self::Red,
            "brown" => Self::Brown,
            "pink" => Self::Pink,
            "white" => Self::White,
            "grey" | "rain_soft" => Self::Grey,
            "green" => Self::Green,
            "blue" | "focus_bright" => Self::Blue,
            "violet" => Self::Violet,
            "velvet" => Self::Velvet,
            _ if alpha >= 1.85 => Self::Red,
            _ if alpha >= 1.35 => Self::Brown,
            _ if alpha >= 0.55 => Self::Pink,
            _ if alpha >= 0.10 => Self::Velvet,
            _ if alpha >= -0.20 => Self::White,
            _ if alpha >= -0.45 => Self::Grey,
            _ if alpha >= -0.75 => Self::Green,
            _ if alpha >= -1.30 => Self::Blue,
            _ => Self::Violet,
        }
    }

    fn emphasis(self) -> f32 {
        match self {
            Self::Black => 0.80,
            Self::Red => 0.74,
            Self::Brown => 0.64,
            Self::Pink => 0.58,
            Self::White => 0.52,
            Self::Grey => 0.64,
            Self::Green => 0.72,
            Self::Blue => 0.62,
            Self::Violet => 0.62,
            Self::Velvet => 0.72,
        }
    }

    fn render(self, components: NoiseColorComponents) -> f32 {
        match self {
            Self::Black => 0.78 * components.black + 0.22 * components.brown,
            Self::Red => 0.72 * components.red + 0.18 * components.brown + 0.10 * components.black,
            Self::Brown => 0.82 * components.brown + 0.18 * components.red,
            Self::Pink => {
                0.74 * components.pink + 0.16 * components.white + 0.10 * components.brown
            }
            Self::White => 0.88 * components.white + 0.12 * components.pink,
            Self::Grey => 0.78 * components.grey + 0.12 * components.white + 0.10 * components.blue,
            Self::Green => {
                0.72 * components.green + 0.18 * components.white + 0.10 * components.pink
            }
            Self::Blue => 0.82 * components.blue + 0.18 * components.white,
            Self::Violet => 0.82 * components.violet + 0.18 * components.blue,
            Self::Velvet => 0.80 * components.velvet + 0.20 * components.pink,
        }
    }
}

fn blend(base: f32, accent: f32, amount: f32) -> f32 {
    base * (1.0 - amount) + accent * amount
}

fn smoothing_alpha(sample_rate: u32, duration_ms: u32) -> f32 {
    let smoothing_window = smoothing_samples(sample_rate, duration_ms).max(1) as f32;
    1.0 - (-1.0 / smoothing_window).exp()
}

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::{preset_catalog, LayerContent, Session};

    #[test]
    fn noise_render_is_stereo_and_limited() {
        let session = Session::default_studio_session();
        let layer = &session.layers[0];
        let settings = match &layer.content {
            session_schema::LayerContent::Noise(settings) => settings,
            _ => panic!("expected noise layer"),
        };

        let frames = render_noise_layer(layer, settings, session.sample_rate, 512);
        assert_eq!(frames.len(), 512);
        assert!(frames
            .iter()
            .all(|frame| frame[0].abs() <= 1.0 && frame[1].abs() <= 1.0));
        assert!(frames
            .iter()
            .any(|frame| (frame[0] - frame[1]).abs() > 0.0001));
    }

    #[test]
    fn runtime_noise_keeps_moving_between_blocks() {
        let session = Session::default_studio_session();
        let layer = &session.layers[0];
        let settings = match &layer.content {
            session_schema::LayerContent::Noise(settings) => settings,
            _ => panic!("expected noise layer"),
        };
        let mut runtime = NoiseLayerRuntime::new(layer, settings, session.sample_rate);

        let first = runtime.render_block(128);
        let second = runtime.render_block(128);

        assert_ne!(first, second);
    }

    #[test]
    fn noise_render_collapses_to_mono_when_stereo_width_is_zero() {
        let mut session = Session::default_studio_session();

        {
            let layer = &mut session.layers[0];
            if let LayerContent::Noise(settings) = &mut layer.content {
                settings.stereo_width = 0.0;
                settings.wobble.enabled = false;
                settings.brainwave.enabled = false;
            }
        }

        let layer = &session.layers[0];
        let settings = match &layer.content {
            LayerContent::Noise(settings) => settings,
            _ => panic!("expected noise layer"),
        };

        let frames = render_noise_layer(layer, settings, session.sample_rate, 1_024);
        assert!(frames
            .iter()
            .all(|frame| (frame[0] - frame[1]).abs() <= 0.000_001));
    }

    #[test]
    fn runtime_noise_reconfigure_preserves_continuity_when_filter_changes() {
        let mut session = Session::default_studio_session();

        {
            let layer = &mut session.layers[0];
            if let LayerContent::Noise(settings) = &mut layer.content {
                settings.wobble.enabled = false;
                settings.brainwave.enabled = false;
                settings.movement_amount = 0.0;
                settings.low_cut_hz = 0;
                settings.high_cut_hz = 48_000;
            }
        }

        let layer = &session.layers[0];
        let settings = match &layer.content {
            LayerContent::Noise(settings) => settings,
            _ => panic!("expected noise layer"),
        };
        let mut runtime = NoiseLayerRuntime::new(layer, settings, session.sample_rate);

        let mut before = [0.0, 0.0];
        for frame in runtime.render_block(512) {
            before = frame;
        }

        {
            let layer = &mut session.layers[0];
            if let LayerContent::Noise(settings) = &mut layer.content {
                settings.low_cut_hz = 220;
                settings.high_cut_hz = 1_100;
                settings.alpha = 1.8;
                settings.tilt = 0.2;
                settings.stereo_width = 8.0;
                settings.movement_amount = 55.0;
            }
            layer.gain = 28.0;
        }

        let layer = &session.layers[0];
        let settings = match &layer.content {
            LayerContent::Noise(settings) => settings,
            _ => panic!("expected noise layer"),
        };
        runtime.reconfigure(layer, settings, session.sample_rate);

        let after = runtime.render_block(256);
        let first_after = after[0];

        assert!((first_after[0] - before[0]).abs() < 0.2);
        assert!((first_after[1] - before[1]).abs() < 0.2);
        assert!(after
            .iter()
            .any(|frame| frame[0].abs() > 0.001 || frame[1].abs() > 0.001));
    }

    #[test]
    fn spectral_profiles_keep_black_noise_darker_than_violet_noise() {
        let mut session = Session::default_studio_session();

        {
            let layer = &mut session.layers[0];
            if let LayerContent::Noise(settings) = &mut layer.content {
                settings.preset_id = "black".into();
                settings.alpha = 2.0;
                settings.tilt = 0.28;
                settings.low_cut_hz = 0;
                settings.high_cut_hz = 24_000;
                settings.wobble.enabled = false;
                settings.brainwave.enabled = false;
                settings.movement_amount = 0.0;
            }
        }

        let black_layer = &session.layers[0];
        let black_settings = match &black_layer.content {
            LayerContent::Noise(settings) => settings,
            _ => panic!("expected noise layer"),
        };
        let black_frames =
            render_noise_layer(black_layer, black_settings, session.sample_rate, 2_048);

        {
            let layer = &mut session.layers[0];
            if let LayerContent::Noise(settings) = &mut layer.content {
                settings.preset_id = "violet".into();
                settings.alpha = -1.65;
                settings.tilt = -0.18;
            }
        }

        let violet_layer = &session.layers[0];
        let violet_settings = match &violet_layer.content {
            LayerContent::Noise(settings) => settings,
            _ => panic!("expected noise layer"),
        };
        let violet_frames =
            render_noise_layer(violet_layer, violet_settings, session.sample_rate, 2_048);

        let black_crossings = zero_crossings(&black_frames);
        let violet_crossings = zero_crossings(&violet_frames);

        assert!(black_crossings < violet_crossings);
    }

    #[test]
    fn all_catalog_noise_presets_render_finite_and_audible_audio() {
        let catalog = preset_catalog();

        for preset in catalog.noise_presets {
            let mut session = Session::default_studio_session();

            {
                let layer = &mut session.layers[0];
                layer.gain = 64.0;

                if let LayerContent::Noise(settings) = &mut layer.content {
                    *settings = preset.settings.clone();
                }
            }

            let layer = &session.layers[0];
            let settings = match &layer.content {
                LayerContent::Noise(settings) => settings,
                _ => panic!("expected noise layer"),
            };
            let mut runtime = NoiseLayerRuntime::new(layer, settings, session.sample_rate);

            let first = runtime.render_block(1_024);
            let second = runtime.render_block(1_024);

            assert!(
                settings.high_cut_hz > settings.low_cut_hz,
                "noise preset '{}' has an invalid filter range",
                preset.id
            );
            assert!(
                first.iter().chain(second.iter()).all(|frame| {
                    frame[0].is_finite()
                        && frame[1].is_finite()
                        && frame[0].abs() <= 1.0
                        && frame[1].abs() <= 1.0
                }),
                "noise preset '{}' produced invalid sample values",
                preset.id
            );
            assert!(
                first
                    .iter()
                    .chain(second.iter())
                    .any(|frame| frame[0].abs() > 0.001 || frame[1].abs() > 0.001),
                "noise preset '{}' rendered effectively silent audio",
                preset.id
            );
            assert_ne!(
                first, second,
                "noise preset '{}' did not keep moving between successive blocks",
                preset.id
            );
        }
    }

    #[test]
    fn runtime_noise_is_consistent_across_render_block_sizes() {
        let mut session = Session::default_studio_session();

        {
            let layer = &mut session.layers[0];
            if let LayerContent::Noise(settings) = &mut layer.content {
                settings.wobble.enabled = false;
                settings.brainwave.enabled = false;
                settings.movement_amount = 22.0;
                settings.low_cut_hz = 18;
                settings.high_cut_hz = 8_200;
            }
        }

        let layer = &session.layers[0];
        let settings = match &layer.content {
            LayerContent::Noise(settings) => settings,
            _ => panic!("expected noise layer"),
        };

        let mut single_block_runtime = NoiseLayerRuntime::new(layer, settings, session.sample_rate);
        let single_block = single_block_runtime.render_block(2_048);

        let mut chunked_runtime = NoiseLayerRuntime::new(layer, settings, session.sample_rate);
        let mut chunked = Vec::new();
        for _ in 0..16 {
            chunked.extend(chunked_runtime.render_block(128));
        }

        assert_eq!(single_block.len(), chunked.len());
        for (index, (single, segmented)) in single_block.iter().zip(chunked.iter()).enumerate() {
            assert!(
                (single[0] - segmented[0]).abs() <= 0.000_001,
                "left sample diverged at frame {index}: {} vs {}",
                single[0],
                segmented[0]
            );
            assert!(
                (single[1] - segmented[1]).abs() <= 0.000_001,
                "right sample diverged at frame {index}: {} vs {}",
                single[1],
                segmented[1]
            );
        }
    }

    #[test]
    fn movement_amount_changes_noise_stereo_motion_profile() {
        let mut session = Session::default_studio_session();

        {
            let layer = &mut session.layers[0];
            if let LayerContent::Noise(settings) = &mut layer.content {
                settings.wobble.enabled = false;
                settings.brainwave.enabled = false;
                settings.low_cut_hz = 0;
                settings.high_cut_hz = 12_000;
                settings.movement_amount = 0.0;
            }
        }

        let static_frames = {
            let layer = &session.layers[0];
            let settings = match &layer.content {
                LayerContent::Noise(settings) => settings,
                _ => panic!("expected noise layer"),
            };
            render_noise_layer(layer, settings, session.sample_rate, 4_096)
        };

        {
            let layer = &mut session.layers[0];
            if let LayerContent::Noise(settings) = &mut layer.content {
                settings.movement_amount = 100.0;
            }
        }

        let animated_frames = {
            let layer = &session.layers[0];
            let settings = match &layer.content {
                LayerContent::Noise(settings) => settings,
                _ => panic!("expected noise layer"),
            };
            render_noise_layer(layer, settings, session.sample_rate, 4_096)
        };

        let mean_delta = average_frame_delta(&static_frames, &animated_frames);

        assert!(mean_delta > 0.004);
    }

    fn zero_crossings(frames: &[StereoFrame]) -> usize {
        frames
            .windows(2)
            .filter(|pair| (pair[0][0] >= 0.0) != (pair[1][0] >= 0.0))
            .count()
    }

    fn average_frame_delta(left: &[StereoFrame], right: &[StereoFrame]) -> f32 {
        left.iter()
            .zip(right.iter())
            .map(|(left_frame, right_frame)| {
                (left_frame[0] - right_frame[0]).abs() + (left_frame[1] - right_frame[1]).abs()
            })
            .sum::<f32>()
            / (left.len().max(1) as f32 * 2.0)
    }
}
