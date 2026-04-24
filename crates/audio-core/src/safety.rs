use crate::{mix::normalized_gain, StereoFrame};
use session_schema::MasterBus;

pub fn apply_master_bus(buffer: &mut [StereoFrame], master: &MasterBus) {
    let gain = normalized_gain(master.gain);

    for frame in buffer {
        frame[0] = (frame[0] * gain).clamp(-1.0, 1.0);
        frame[1] = (frame[1] * gain).clamp(-1.0, 1.0);
    }
}

pub fn soft_limit_sample(sample: f32, drive: f32) -> f32 {
    let safe_drive = drive.max(1.0);
    (sample * safe_drive).tanh()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn soft_limiter_is_bounded_and_symmetric() {
        let positive = soft_limit_sample(4.0, 2.8);
        let negative = soft_limit_sample(-4.0, 2.8);

        assert!(positive > 0.0 && positive <= 1.0);
        assert!((positive + negative).abs() <= 0.000_001);
    }

    #[test]
    fn master_bus_without_limiter_scales_then_clamps() {
        let mut buffer = vec![[2.0, -2.0], [0.25, -0.25]];
        let master = MasterBus {
            gain: 50.0,
            limiter_enabled: false,
            soft_clip_drive: 0.0,
        };

        apply_master_bus(&mut buffer, &master);

        assert_eq!(buffer[0], [1.0, -1.0]);
        assert_eq!(buffer[1], [0.125, -0.125]);
    }

    #[test]
    fn master_bus_clamps_peaks_even_if_legacy_limiter_flags_are_enabled() {
        let mut buffer = vec![[4.0, -4.0], [0.5, -0.5]];
        let master = MasterBus {
            gain: 100.0,
            limiter_enabled: true,
            soft_clip_drive: 36.0,
        };

        apply_master_bus(&mut buffer, &master);

        assert!(buffer
            .iter()
            .all(|frame| frame[0].abs() <= 1.0 && frame[1].abs() <= 1.0));
        assert_eq!(buffer[0], [1.0, -1.0]);
    }
}
