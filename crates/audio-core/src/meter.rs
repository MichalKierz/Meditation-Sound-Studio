use crate::StereoFrame;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct MeterSnapshot {
    pub peak_left: f32,
    pub peak_right: f32,
    pub rms_left: f32,
    pub rms_right: f32,
}

pub fn meter_snapshot(buffer: &[StereoFrame]) -> MeterSnapshot {
    if buffer.is_empty() {
        return MeterSnapshot::default();
    }

    let mut peak_left: f32 = 0.0;
    let mut peak_right: f32 = 0.0;
    let mut sum_left = 0.0;
    let mut sum_right = 0.0;

    for frame in buffer {
        let left = frame[0].abs();
        let right = frame[1].abs();
        peak_left = peak_left.max(left);
        peak_right = peak_right.max(right);
        sum_left += frame[0] * frame[0];
        sum_right += frame[1] * frame[1];
    }

    let len = buffer.len() as f32;
    MeterSnapshot {
        peak_left,
        peak_right,
        rms_left: (sum_left / len).sqrt(),
        rms_right: (sum_right / len).sqrt(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_buffer_returns_zero_meters() {
        assert_eq!(meter_snapshot(&[]), MeterSnapshot::default());
    }

    #[test]
    fn meter_snapshot_tracks_peak_and_rms() {
        let buffer = vec![[0.25, -0.5], [0.5, 0.25], [-0.25, 0.0]];
        let meter = meter_snapshot(&buffer);

        assert_eq!(meter.peak_left, 0.5);
        assert_eq!(meter.peak_right, 0.5);
        assert!((meter.rms_left - 0.353_553).abs() < 0.001);
        assert!((meter.rms_right - 0.322_749).abs() < 0.001);
    }
}
