use audio_core::StereoFrame;
use std::collections::VecDeque;

const MIN_OUTPUT_PREFILL_FRAMES: usize = 2_048;
const OUTPUT_PREFILL_MULTIPLIER: usize = 4;

#[derive(Default)]
pub(crate) struct StreamResampler {
    input_sample_rate: u32,
    output_sample_rate: u32,
    source_frames: VecDeque<StereoFrame>,
    position: f64,
}

impl StreamResampler {
    pub fn new(input_sample_rate: u32, output_sample_rate: u32) -> Self {
        Self {
            input_sample_rate: input_sample_rate.max(1),
            output_sample_rate: output_sample_rate.max(1),
            source_frames: VecDeque::new(),
            position: 0.0,
        }
    }

    pub fn reset(&mut self, input_sample_rate: u32, output_sample_rate: u32) {
        self.input_sample_rate = input_sample_rate.max(1);
        self.output_sample_rate = output_sample_rate.max(1);
        self.source_frames.clear();
        self.position = 0.0;
    }

    pub fn queued_frame_count(&self) -> usize {
        self.source_frames.len()
    }

    pub fn target_queue_len(&self, output_frame_count: usize) -> usize {
        let target_output_frames = output_frame_count
            .saturating_mul(OUTPUT_PREFILL_MULTIPLIER)
            .max(MIN_OUTPUT_PREFILL_FRAMES)
            .max(output_frame_count.saturating_add(1));

        (((target_output_frames as f64 + 1.0) * self.input_sample_rate as f64)
            / self.output_sample_rate as f64)
            .ceil()
            .max(2.0) as usize
    }

    pub fn push_frames(&mut self, frames: &[StereoFrame]) {
        self.source_frames.reserve(frames.len());
        self.source_frames.extend(frames.iter().copied());
    }

    pub fn render_into(&mut self, output: &mut [StereoFrame]) {
        for frame in output {
            *frame = self.next_frame();
        }
    }

    fn next_frame(&mut self) -> StereoFrame {
        match self.source_frames.len() {
            0 => [0.0, 0.0],
            1 => self.source_frames.front().copied().unwrap_or([0.0, 0.0]),
            _ => {
                let lower_index = self.position.floor() as usize;
                let upper_index = (lower_index + 1).min(self.source_frames.len() - 1);
                let fraction = (self.position - lower_index as f64) as f32;
                let lower = self
                    .source_frames
                    .get(lower_index)
                    .copied()
                    .unwrap_or([0.0, 0.0]);
                let upper = self
                    .source_frames
                    .get(upper_index)
                    .copied()
                    .unwrap_or(lower);
                let frame = [
                    lerp(lower[0], upper[0], fraction),
                    lerp(lower[1], upper[1], fraction),
                ];

                self.position += self.input_sample_rate as f64 / self.output_sample_rate as f64;
                while self.position >= 1.0 && self.source_frames.len() > 2 {
                    self.source_frames.pop_front();
                    self.position -= 1.0;
                }

                frame
            }
        }
    }
}

fn lerp(start: f32, end: f32, fraction: f32) -> f32 {
    start + (end - start) * fraction
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resampler_passes_through_identity_rate() {
        let mut resampler = StreamResampler::new(48_000, 48_000);
        let source = vec![[0.0, 0.0], [1.0, -1.0], [0.5, -0.5], [0.0, 0.0]];
        resampler.push_frames(&source);

        let mut output = vec![[0.0, 0.0]; 4];
        resampler.render_into(&mut output);

        assert_eq!(output, source);
    }

    #[test]
    fn resampler_interpolates_when_output_rate_is_higher() {
        let mut resampler = StreamResampler::new(24_000, 48_000);
        resampler.push_frames(&[[0.0, 0.0], [1.0, -1.0], [0.0, 0.0]]);

        let mut output = vec![[0.0, 0.0]; 4];
        resampler.render_into(&mut output);

        assert_eq!(output[0], [0.0, 0.0]);
        assert!(output[1][0] > 0.0 && output[1][0] < 1.0);
        assert!(output[1][1] < 0.0 && output[1][1] > -1.0);
    }

    #[test]
    fn target_queue_len_prefills_multiple_callbacks_to_reduce_underruns() {
        let resampler = StreamResampler::new(48_000, 48_000);

        assert_eq!(resampler.target_queue_len(256), 2_049);
        assert_eq!(resampler.target_queue_len(1_024), 4_097);
    }

    #[test]
    fn target_queue_len_scales_with_input_sample_rate() {
        let resampler = StreamResampler::new(96_000, 48_000);

        assert_eq!(resampler.target_queue_len(512), 4_098);
    }
}
