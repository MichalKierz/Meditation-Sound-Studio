use crate::AudioIoError;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct LoopPlan {
    pub enabled: bool,
    pub start_frame: usize,
    pub end_frame: usize,
    pub crossfade_frames: usize,
    pub crossfade_ms: u32,
}

pub fn gapless_loop_plan(
    frame_count: usize,
    sample_rate: u32,
    enabled: bool,
    crossfade_ms: u32,
) -> Result<LoopPlan, AudioIoError> {
    validate_loop_inputs(frame_count, sample_rate)?;

    let crossfade_frames = if enabled {
        (sample_rate as usize * crossfade_ms as usize) / 1000
    } else {
        0
    };

    if enabled && crossfade_frames >= frame_count {
        return Err(AudioIoError::CrossfadeTooLong);
    }

    Ok(LoopPlan {
        enabled,
        start_frame: 0,
        end_frame: frame_count,
        crossfade_frames,
        crossfade_ms,
    })
}

fn validate_loop_inputs(frame_count: usize, sample_rate: u32) -> Result<(), AudioIoError> {
    if frame_count == 0 {
        return Err(AudioIoError::EmptyPreparedBuffer);
    }

    if sample_rate == 0 {
        return Err(AudioIoError::InvalidTargetSampleRate);
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loop_plan_rejects_too_long_crossfade() {
        let error =
            gapless_loop_plan(100, 48_000, true, 10_000).expect_err("crossfade should fail");
        assert_eq!(error, AudioIoError::CrossfadeTooLong);
    }

    #[test]
    fn loop_plan_accepts_valid_asset() {
        let plan = gapless_loop_plan(96_000, 48_000, true, 25).expect("loop plan should be valid");
        assert_eq!(plan.start_frame, 0);
        assert_eq!(plan.end_frame, 96_000);
        assert_eq!(plan.crossfade_frames, 1_200);
    }

    #[test]
    fn disabled_loop_zeroes_crossfade_frames() {
        let plan = gapless_loop_plan(96_000, 48_000, false, 25).expect("loop plan should be valid");
        assert!(!plan.enabled);
        assert_eq!(plan.crossfade_frames, 0);
    }
}
