#[derive(Clone, Debug)]
pub struct SmoothedValue {
    current: f32,
    target: f32,
    step: f32,
    remaining_samples: usize,
}

impl SmoothedValue {
    pub fn new(value: f32) -> Self {
        Self {
            current: value,
            target: value,
            step: 0.0,
            remaining_samples: 0,
        }
    }

    pub fn current(&self) -> f32 {
        self.current
    }

    pub fn is_settled(&self) -> bool {
        self.remaining_samples == 0
    }

    pub fn set_target(&mut self, target: f32, duration_samples: usize) {
        self.target = target;

        if duration_samples == 0 || (self.current - target).abs() <= f32::EPSILON {
            self.current = target;
            self.step = 0.0;
            self.remaining_samples = 0;
            return;
        }

        self.step = (target - self.current) / duration_samples as f32;
        self.remaining_samples = duration_samples;
    }

    pub fn next_value(&mut self) -> f32 {
        let value = self.current;
        self.advance();
        value
    }

    pub fn advance(&mut self) {
        if self.remaining_samples == 0 {
            return;
        }

        self.remaining_samples -= 1;
        if self.remaining_samples == 0 {
            self.current = self.target;
            self.step = 0.0;
            return;
        }

        self.current += self.step;
    }
}

pub fn smoothing_samples(sample_rate: u32, duration_ms: u32) -> usize {
    ((u64::from(sample_rate.max(1)) * u64::from(duration_ms)) / 1_000).max(1) as usize
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn smoothed_value_ramps_from_current_to_target() {
        let mut value = SmoothedValue::new(0.0);
        value.set_target(1.0, 4);

        let samples = [
            value.next_value(),
            value.next_value(),
            value.next_value(),
            value.next_value(),
            value.next_value(),
        ];

        assert_close(samples[0], 0.0);
        assert_close(samples[1], 0.25);
        assert_close(samples[2], 0.5);
        assert_close(samples[3], 0.75);
        assert_close(samples[4], 1.0);
        assert!(value.is_settled());
    }

    #[test]
    fn smoothed_value_retargets_from_mid_transition_without_resetting() {
        let mut value = SmoothedValue::new(0.0);
        value.set_target(1.0, 4);

        assert_close(value.next_value(), 0.0);
        assert_close(value.next_value(), 0.25);

        value.set_target(0.75, 2);
        let samples = [value.next_value(), value.next_value(), value.next_value()];

        assert_close(samples[0], 0.5);
        assert_close(samples[1], 0.625);
        assert_close(samples[2], 0.75);
        assert!(value.is_settled());
    }

    #[test]
    fn smoothing_samples_never_returns_zero() {
        assert_eq!(smoothing_samples(48_000, 0), 1);
        assert_eq!(smoothing_samples(48_000, 10), 480);
    }

    fn assert_close(actual: f32, expected: f32) {
        assert!(
            (actual - expected).abs() <= 0.000_1,
            "expected {expected}, received {actual}"
        );
    }
}
