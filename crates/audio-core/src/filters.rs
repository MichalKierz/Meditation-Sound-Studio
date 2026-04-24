use crate::smoothing::{smoothing_samples, SmoothedValue};
use std::f32::consts::TAU;

const FILTER_RECONFIGURE_SMOOTH_MS: u32 = 18;

#[derive(Clone, Debug)]
pub struct OnePoleLowPass {
    alpha: f32,
    state: f32,
}

#[derive(Clone, Debug)]
pub struct OnePoleHighPass {
    alpha: f32,
    prev_input: f32,
    prev_output: f32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct FilterConfig {
    sample_rate: u32,
    low_cut_hz: u32,
    high_cut_hz: u32,
}

#[derive(Clone, Debug, Default)]
struct FilterStages {
    high_a: Option<OnePoleHighPass>,
    high_b: Option<OnePoleHighPass>,
    low_a: Option<OnePoleLowPass>,
    low_b: Option<OnePoleLowPass>,
}

#[derive(Clone, Debug)]
struct FilterTransition {
    pending: FilterStages,
    blend: SmoothedValue,
}

#[derive(Clone, Debug)]
pub struct DualStageFilter {
    config: FilterConfig,
    active: FilterStages,
    transition: Option<FilterTransition>,
}

impl OnePoleLowPass {
    pub fn new(sample_rate: u32, cutoff_hz: f32) -> Option<Self> {
        if !Self::supports(sample_rate, cutoff_hz) {
            return None;
        }

        Some(Self {
            alpha: low_pass_alpha(sample_rate, cutoff_hz),
            state: 0.0,
        })
    }

    pub fn supports(sample_rate: u32, cutoff_hz: f32) -> bool {
        cutoff_hz > 0.0 && cutoff_hz < nyquist(sample_rate)
    }

    pub fn reconfigure(&mut self, sample_rate: u32, cutoff_hz: f32) {
        self.alpha = low_pass_alpha(sample_rate, cutoff_hz);
    }

    pub fn process(&mut self, input: f32) -> f32 {
        self.state += self.alpha * (input - self.state);
        self.state
    }
}

impl OnePoleHighPass {
    pub fn new(sample_rate: u32, cutoff_hz: f32) -> Option<Self> {
        if !Self::supports(sample_rate, cutoff_hz) {
            return None;
        }

        Some(Self {
            alpha: high_pass_alpha(sample_rate, cutoff_hz),
            prev_input: 0.0,
            prev_output: 0.0,
        })
    }

    pub fn supports(sample_rate: u32, cutoff_hz: f32) -> bool {
        cutoff_hz > 0.0 && cutoff_hz < nyquist(sample_rate)
    }

    pub fn reconfigure(&mut self, sample_rate: u32, cutoff_hz: f32) {
        self.alpha = high_pass_alpha(sample_rate, cutoff_hz);
    }

    pub fn process(&mut self, input: f32) -> f32 {
        let output = self.alpha * (self.prev_output + input - self.prev_input);
        self.prev_input = input;
        self.prev_output = output;
        output
    }
}

impl FilterStages {
    fn new(sample_rate: u32, low_cut_hz: u32, high_cut_hz: u32) -> Self {
        let low_cut = low_cut_hz as f32;
        let high_cut = high_cut_hz as f32;

        Self {
            high_a: OnePoleHighPass::new(sample_rate, low_cut),
            high_b: OnePoleHighPass::new(sample_rate, low_cut),
            low_a: OnePoleLowPass::new(sample_rate, high_cut),
            low_b: OnePoleLowPass::new(sample_rate, high_cut),
        }
    }

    fn reconfigure(&mut self, sample_rate: u32, low_cut_hz: u32, high_cut_hz: u32) {
        let low_cut = low_cut_hz as f32;
        let high_cut = high_cut_hz as f32;

        update_high_pass_stage(&mut self.high_a, sample_rate, low_cut);
        update_high_pass_stage(&mut self.high_b, sample_rate, low_cut);
        update_low_pass_stage(&mut self.low_a, sample_rate, high_cut);
        update_low_pass_stage(&mut self.low_b, sample_rate, high_cut);
    }

    fn process(&mut self, mut sample: f32) -> f32 {
        if let Some(filter) = self.high_a.as_mut() {
            sample = filter.process(sample);
        }
        if let Some(filter) = self.high_b.as_mut() {
            sample = filter.process(sample);
        }
        if let Some(filter) = self.low_a.as_mut() {
            sample = filter.process(sample);
        }
        if let Some(filter) = self.low_b.as_mut() {
            sample = filter.process(sample);
        }

        sample
    }
}

impl FilterTransition {
    fn new(pending: FilterStages, start_blend: f32, sample_rate: u32) -> Self {
        let mut blend = SmoothedValue::new(start_blend.clamp(0.0, 1.0));
        let transition_len = smoothing_samples(sample_rate, FILTER_RECONFIGURE_SMOOTH_MS);
        let remaining = ((1.0 - blend.current()).max(0.0) * transition_len as f32).ceil() as usize;
        blend.set_target(1.0, remaining.max(1));

        Self { pending, blend }
    }
}

impl DualStageFilter {
    pub fn new(sample_rate: u32, low_cut_hz: u32, high_cut_hz: u32) -> Self {
        let config = FilterConfig {
            sample_rate,
            low_cut_hz,
            high_cut_hz,
        };

        Self {
            active: FilterStages::new(sample_rate, low_cut_hz, high_cut_hz),
            config,
            transition: None,
        }
    }

    pub fn reconfigure(&mut self, sample_rate: u32, low_cut_hz: u32, high_cut_hz: u32) {
        let next_config = FilterConfig {
            sample_rate,
            low_cut_hz,
            high_cut_hz,
        };
        if self.config == next_config {
            return;
        }

        let mut pending = self
            .transition
            .as_ref()
            .map(|transition| transition.pending.clone())
            .unwrap_or_else(|| self.active.clone());
        pending.reconfigure(sample_rate, low_cut_hz, high_cut_hz);

        let start_blend = self
            .transition
            .as_ref()
            .map(|transition| transition.blend.current())
            .unwrap_or(0.0);

        self.transition = Some(FilterTransition::new(pending, start_blend, sample_rate));
        self.config = next_config;
    }

    pub fn process(&mut self, sample: f32) -> f32 {
        let active_output = self.active.process(sample);
        let mut promote_pending = false;

        let output = if let Some(transition) = self.transition.as_mut() {
            let pending_output = transition.pending.process(sample);
            let blend = transition.blend.next_value();
            promote_pending = transition.blend.is_settled();
            lerp(active_output, pending_output, blend)
        } else {
            active_output
        };

        if promote_pending {
            if let Some(transition) = self.transition.take() {
                self.active = transition.pending;
            }
        }

        output
    }
}

fn update_high_pass_stage(stage: &mut Option<OnePoleHighPass>, sample_rate: u32, cutoff_hz: f32) {
    if OnePoleHighPass::supports(sample_rate, cutoff_hz) {
        if let Some(filter) = stage.as_mut() {
            filter.reconfigure(sample_rate, cutoff_hz);
        } else {
            *stage = OnePoleHighPass::new(sample_rate, cutoff_hz);
        }
    } else {
        *stage = None;
    }
}

fn update_low_pass_stage(stage: &mut Option<OnePoleLowPass>, sample_rate: u32, cutoff_hz: f32) {
    if OnePoleLowPass::supports(sample_rate, cutoff_hz) {
        if let Some(filter) = stage.as_mut() {
            filter.reconfigure(sample_rate, cutoff_hz);
        } else {
            *stage = OnePoleLowPass::new(sample_rate, cutoff_hz);
        }
    } else {
        *stage = None;
    }
}

fn low_pass_alpha(sample_rate: u32, cutoff_hz: f32) -> f32 {
    let dt = 1.0 / sample_rate.max(1) as f32;
    let rc = 1.0 / (TAU * cutoff_hz.max(0.1));
    dt / (rc + dt)
}

fn high_pass_alpha(sample_rate: u32, cutoff_hz: f32) -> f32 {
    let dt = 1.0 / sample_rate.max(1) as f32;
    let rc = 1.0 / (TAU * cutoff_hz.max(0.1));
    rc / (rc + dt)
}

fn lerp(start: f32, end: f32, blend: f32) -> f32 {
    start + (end - start) * blend
}

fn nyquist(sample_rate: u32) -> f32 {
    sample_rate as f32 * 0.5
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_pole_filters_reject_invalid_cutoffs() {
        assert!(OnePoleLowPass::new(48_000, 0.0).is_none());
        assert!(OnePoleLowPass::new(48_000, 24_000.0).is_none());
        assert!(OnePoleHighPass::new(48_000, 0.0).is_none());
        assert!(OnePoleHighPass::new(48_000, 24_000.0).is_none());
    }

    #[test]
    fn low_pass_converges_towards_step_input() {
        let mut filter = OnePoleLowPass::new(48_000, 500.0).expect("cutoff should be valid");

        let first = filter.process(1.0);
        let mut tail = first;
        for _ in 0..2_048 {
            tail = filter.process(1.0);
        }

        assert!(first > 0.0 && first < 0.2);
        assert!(tail > 0.99);
    }

    #[test]
    fn high_pass_rejects_dc_after_settling() {
        let mut filter = OnePoleHighPass::new(48_000, 80.0).expect("cutoff should be valid");
        let mut tail = 0.0;

        for _ in 0..4_096 {
            tail = filter.process(1.0);
        }

        assert!(tail.abs() < 0.001);
    }

    #[test]
    fn dual_stage_filter_passes_through_when_cutoffs_are_disabled() {
        let mut filter = DualStageFilter::new(48_000, 0, 48_000);
        let input = [0.2, -0.4, 0.8];
        let output = input.map(|sample| filter.process(sample));

        assert_eq!(output, input);
    }

    #[test]
    fn dual_stage_filter_reconfigure_changes_response() {
        let mut filter = DualStageFilter::new(48_000, 0, 48_000);
        assert_eq!(filter.process(1.0), 1.0);

        filter.reconfigure(48_000, 100, 1_200);

        let mut filtered = 1.0;
        for _ in 0..2_048 {
            filtered = filter.process(1.0);
        }

        assert!(filtered < 1.0);
    }

    #[test]
    fn dual_stage_filter_smooth_reconfigure_preserves_first_sample_continuity() {
        let mut filter = DualStageFilter::new(48_000, 0, 48_000);
        let mut before = 0.0;
        for _ in 0..256 {
            before = filter.process(1.0);
        }

        filter.reconfigure(48_000, 160, 900);
        let first_after = filter.process(1.0);

        assert!((first_after - before).abs() <= 0.000_001);
    }

    #[test]
    fn dual_stage_filter_retarget_keeps_transition_continuous() {
        let mut filter = DualStageFilter::new(48_000, 0, 48_000);
        for _ in 0..256 {
            let _ = filter.process(1.0);
        }

        filter.reconfigure(48_000, 120, 1_200);
        for _ in 0..96 {
            let _ = filter.process(1.0);
        }

        let before = filter.process(1.0);
        filter.reconfigure(48_000, 260, 700);
        let after = filter.process(1.0);

        assert!((after - before).abs() < 0.2);
    }
}
