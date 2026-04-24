use crate::StereoFrame;
use session_schema::{Layer, LayerContent, Session};
use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum MixError {
    #[error("buffer {index} has {actual} frames, expected {expected}")]
    MismatchedBufferLengths {
        index: usize,
        expected: usize,
        actual: usize,
    },
}

pub fn normalized_gain(percent: f32) -> f32 {
    percent.clamp(0.0, 100.0) / 100.0
}

pub fn session_has_solo(session: &Session) -> bool {
    session
        .layers
        .iter()
        .any(|layer| layer.enabled && layer.solo && !layer.bypass)
}

pub fn layer_is_audible(layer: &Layer, session_has_solo: bool) -> bool {
    if !layer.enabled || layer.mute || layer.bypass {
        return false;
    }

    if matches!(&layer.content, LayerContent::Subliminal(settings) if settings.source.is_none()) {
        return false;
    }

    if session_has_solo {
        layer.solo
    } else {
        true
    }
}

pub fn audible_layer_count(session: &Session) -> usize {
    let has_solo = session_has_solo(session);
    session
        .layers
        .iter()
        .filter(|layer| layer_is_audible(layer, has_solo))
        .count()
}

pub fn mix_stereo_buffers(
    buffers: &[Vec<StereoFrame>],
    output_gain_percent: f32,
) -> Result<Vec<StereoFrame>, MixError> {
    if buffers.is_empty() {
        return Ok(Vec::new());
    }

    let frame_count = buffers[0].len();
    for (index, buffer) in buffers.iter().enumerate().skip(1) {
        if buffer.len() != frame_count {
            return Err(MixError::MismatchedBufferLengths {
                index,
                expected: frame_count,
                actual: buffer.len(),
            });
        }
    }

    let gain = normalized_gain(output_gain_percent);
    let mut mixed = vec![[0.0, 0.0]; frame_count];

    for buffer in buffers {
        for (frame, sample) in mixed.iter_mut().zip(buffer.iter()) {
            frame[0] += sample[0];
            frame[1] += sample[1];
        }
    }

    if gain < 1.0 {
        for frame in &mut mixed {
            frame[0] *= gain;
            frame[1] *= gain;
        }
    }

    Ok(mixed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::Session;

    #[test]
    fn audible_layer_count_respects_solo() {
        let mut session = Session::default_studio_session();
        session.layers[1].solo = true;

        assert_eq!(audible_layer_count(&session), 1);
    }

    #[test]
    fn mix_rejects_mismatched_lengths() {
        let buffers = vec![vec![[0.0, 0.0]; 32], vec![[0.0, 0.0]; 16]];
        let error = mix_stereo_buffers(&buffers, 100.0).expect_err("expected mismatch");
        assert_eq!(
            error,
            MixError::MismatchedBufferLengths {
                index: 1,
                expected: 32,
                actual: 16,
            }
        );
    }

    #[test]
    fn mix_applies_output_gain() {
        let buffers = vec![vec![[1.0, 0.5]; 4]];
        let mixed = mix_stereo_buffers(&buffers, 50.0).expect("mix should succeed");

        assert_eq!(mixed, vec![[0.5, 0.25]; 4]);
    }

    #[test]
    fn empty_subliminal_slot_is_not_counted_as_audible_layer() {
        let mut session = Session::default_studio_session();
        session.layers[0].enabled = false;
        session.layers[1].enabled = false;
        session.layers[2].enabled = true;

        assert_eq!(audible_layer_count(&session), 0);
    }
}
