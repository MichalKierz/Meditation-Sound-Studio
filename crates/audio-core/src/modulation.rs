use session_schema::{BrainwaveModulation, WobbleSettings};
use std::f32::consts::TAU;

#[derive(Clone, Debug)]
pub struct StereoEnvelopeModulator {
    enabled: bool,
    depth: f32,
    phase: f32,
    phase_step: f32,
    phase_offset: f32,
}

#[derive(Clone, Debug)]
pub struct MonoEnvelopeModulator {
    enabled: bool,
    depth: f32,
    phase: f32,
    phase_step: f32,
}

impl StereoEnvelopeModulator {
    pub fn from_wobble(settings: &WobbleSettings, sample_rate: u32) -> Self {
        Self::new(
            settings.enabled,
            settings.rate_hz,
            settings.depth,
            settings.phase_offset_degrees,
            sample_rate,
        )
    }

    pub fn reconfigure_from_wobble(&mut self, settings: &WobbleSettings, sample_rate: u32) {
        self.reconfigure(
            settings.enabled,
            settings.rate_hz,
            settings.depth,
            settings.phase_offset_degrees,
            sample_rate,
        );
    }

    pub fn reconfigure_from_brainwave(&mut self, settings: &BrainwaveModulation, sample_rate: u32) {
        self.reconfigure(
            settings.enabled,
            settings.rate_hz,
            settings.depth,
            settings.phase_offset_degrees,
            sample_rate,
        );
    }

    pub fn from_brainwave(settings: &BrainwaveModulation, sample_rate: u32) -> Self {
        Self::new(
            settings.enabled,
            settings.rate_hz,
            settings.depth,
            settings.phase_offset_degrees,
            sample_rate,
        )
    }

    pub fn next_values(&mut self) -> [f32; 2] {
        if !self.enabled || self.depth <= 0.0 {
            return [1.0, 1.0];
        }

        let left = envelope(self.phase, self.depth);
        let right = envelope(self.phase + self.phase_offset, self.depth);
        self.phase = wrap_phase(self.phase + self.phase_step);

        [left, right]
    }

    pub fn seek_to_frame(&mut self, frame_index: u64) {
        self.phase = wrap_phase(self.phase_step * frame_index as f32);
    }

    fn new(
        enabled: bool,
        rate_hz: f32,
        depth_percent: f32,
        phase_offset_degrees: f32,
        sample_rate: u32,
    ) -> Self {
        Self {
            enabled,
            depth: (depth_percent / 100.0).clamp(0.0, 1.0),
            phase: 0.0,
            phase_step: TAU * rate_hz.max(0.0) / sample_rate.max(1) as f32,
            phase_offset: TAU * (phase_offset_degrees / 360.0),
        }
    }

    fn reconfigure(
        &mut self,
        enabled: bool,
        rate_hz: f32,
        depth_percent: f32,
        phase_offset_degrees: f32,
        sample_rate: u32,
    ) {
        self.enabled = enabled;
        self.depth = (depth_percent / 100.0).clamp(0.0, 1.0);
        self.phase_step = TAU * rate_hz.max(0.0) / sample_rate.max(1) as f32;
        self.phase_offset = TAU * (phase_offset_degrees / 360.0);
    }
}

impl MonoEnvelopeModulator {
    pub fn new(enabled: bool, rate_hz: f32, depth_percent: f32, sample_rate: u32) -> Self {
        Self {
            enabled,
            depth: (depth_percent / 100.0).clamp(0.0, 1.0),
            phase: 0.0,
            phase_step: TAU * rate_hz.max(0.0) / sample_rate.max(1) as f32,
        }
    }

    pub fn reconfigure(
        &mut self,
        enabled: bool,
        rate_hz: f32,
        depth_percent: f32,
        sample_rate: u32,
    ) {
        self.enabled = enabled;
        self.depth = (depth_percent / 100.0).clamp(0.0, 1.0);
        self.phase_step = TAU * rate_hz.max(0.0) / sample_rate.max(1) as f32;
    }

    pub fn next_value(&mut self) -> f32 {
        if !self.enabled || self.depth <= 0.0 {
            return 1.0;
        }

        let value = envelope_cos(self.phase, self.depth);
        self.phase = wrap_phase(self.phase + self.phase_step);
        value
    }
}

fn envelope(phase: f32, depth: f32) -> f32 {
    (1.0 - depth) + depth * (0.5 + 0.5 * phase.sin())
}

fn envelope_cos(phase: f32, depth: f32) -> f32 {
    (1.0 - depth) + depth * (0.5 + 0.5 * phase.cos())
}

fn wrap_phase(phase: f32) -> f32 {
    phase.rem_euclid(TAU)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stereo_modulator_applies_phase_offset_per_channel() {
        let settings = WobbleSettings {
            enabled: true,
            rate_hz: 1.0,
            depth: 100.0,
            phase_offset_degrees: 90.0,
        };
        let mut modulator = StereoEnvelopeModulator::from_wobble(&settings, 4);

        let first = modulator.next_values();
        let second = modulator.next_values();

        assert_close(first[0], 0.5);
        assert_close(first[1], 1.0);
        assert_close(second[0], 1.0);
        assert_close(second[1], 0.5);
    }

    #[test]
    fn stereo_reconfigure_preserves_phase_progress() {
        let initial = WobbleSettings {
            enabled: true,
            rate_hz: 1.0,
            depth: 100.0,
            phase_offset_degrees: 0.0,
        };
        let updated = WobbleSettings {
            enabled: true,
            rate_hz: 1.0,
            depth: 50.0,
            phase_offset_degrees: 0.0,
        };
        let mut modulator = StereoEnvelopeModulator::from_wobble(&initial, 4);

        let _ = modulator.next_values();
        modulator.reconfigure_from_wobble(&updated, 4);
        let values = modulator.next_values();

        assert_close(values[0], 1.0);
        assert_close(values[1], 1.0);
    }

    #[test]
    fn stereo_seek_aligns_phase_to_absolute_frame() {
        let settings = WobbleSettings {
            enabled: true,
            rate_hz: 1.0,
            depth: 100.0,
            phase_offset_degrees: 0.0,
        };
        let mut modulator = StereoEnvelopeModulator::from_wobble(&settings, 4);

        modulator.seek_to_frame(1);
        let values = modulator.next_values();

        assert_close(values[0], 1.0);
        assert_close(values[1], 1.0);
    }

    #[test]
    fn mono_reconfigure_preserves_phase_progress() {
        let mut modulator = MonoEnvelopeModulator::new(true, 1.0, 100.0, 4);

        assert_close(modulator.next_value(), 1.0);
        modulator.reconfigure(true, 1.0, 100.0, 4);

        assert_close(modulator.next_value(), 0.5);
    }

    fn assert_close(actual: f32, expected: f32) {
        assert!(
            (actual - expected).abs() <= 0.000_1,
            "expected {expected}, received {actual}"
        );
    }
}
