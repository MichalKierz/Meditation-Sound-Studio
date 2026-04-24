use crate::{
    gapless_loop_plan,
    source_file::{extension_label, open_source_file},
    AudioIoError, LoopPlan,
};
use session_schema::{ImportedAudioFile, LoopSettings};
use std::path::Path;
use symphonia::core::{
    audio::SampleBuffer,
    codecs::{DecoderOptions, CODEC_TYPE_NULL},
    errors::Error as SymphoniaError,
    formats::FormatOptions,
    io::MediaSourceStream,
    meta::MetadataOptions,
    probe::Hint,
};

pub type StereoFrame = [f32; 2];

#[derive(Clone, Debug, PartialEq)]
pub struct PreparedAudioBuffer {
    pub source_path: String,
    pub sample_rate: u32,
    pub frame_count: usize,
    pub loop_plan: LoopPlan,
    pub frames: Vec<StereoFrame>,
}

pub fn prepare_imported_audio(
    source: &ImportedAudioFile,
    loop_settings: &LoopSettings,
    target_sample_rate: u32,
) -> Result<PreparedAudioBuffer, AudioIoError> {
    if target_sample_rate == 0 {
        return Err(AudioIoError::InvalidTargetSampleRate);
    }

    let decoded = decode_audio_file_to_stereo(Path::new(&source.source_path))?;
    let frames = if decoded.sample_rate == target_sample_rate {
        decoded.frames
    } else {
        resample_stereo_frames(&decoded.frames, decoded.sample_rate, target_sample_rate)
    };

    let loop_plan = gapless_loop_plan(
        frames.len(),
        target_sample_rate,
        loop_settings.enabled,
        loop_settings.crossfade_ms,
    )?;

    Ok(PreparedAudioBuffer {
        source_path: source.source_path.clone(),
        sample_rate: target_sample_rate,
        frame_count: frames.len(),
        loop_plan,
        frames,
    })
}

struct DecodedStereoBuffer {
    sample_rate: u32,
    frames: Vec<StereoFrame>,
}

fn decode_audio_file_to_stereo(path: &Path) -> Result<DecodedStereoBuffer, AudioIoError> {
    let file = open_source_file(path)?;
    let extension = extension_label(path);

    let mut hint = Hint::new();
    if let Some(extension) = extension.as_deref() {
        hint.with_extension(extension);
    }

    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let format_options = FormatOptions {
        enable_gapless: true,
        ..Default::default()
    };
    let metadata_options = MetadataOptions::default();

    let probed = symphonia::default::get_probe()
        .format(&hint, mss, &format_options, &metadata_options)
        .map_err(|error| AudioIoError::Probe(error.to_string()))?;

    let mut format = probed.format;
    let track = format
        .default_track()
        .or_else(|| {
            format
                .tracks()
                .iter()
                .find(|track| track.codec_params.codec != CODEC_TYPE_NULL)
        })
        .ok_or_else(|| AudioIoError::MissingTrack(path.to_path_buf()))?;

    let track_id = track.id;
    let codec_params = track.codec_params.clone();
    let mut sample_rate = codec_params.sample_rate;

    let mut decoder = symphonia::default::get_codecs()
        .make(&codec_params, &DecoderOptions::default())
        .map_err(|error| AudioIoError::Decode(error.to_string()))?;

    let mut frames = Vec::new();

    loop {
        let packet = match format.next_packet() {
            Ok(packet) => packet,
            Err(SymphoniaError::IoError(_)) => break,
            Err(SymphoniaError::ResetRequired) => {
                return Err(AudioIoError::Decode(
                    "Decoder reset was required during audio decode.".into(),
                ))
            }
            Err(error) => return Err(AudioIoError::Decode(error.to_string())),
        };

        if packet.track_id() != track_id {
            continue;
        }

        match decoder.decode(&packet) {
            Ok(decoded) => {
                sample_rate.get_or_insert(decoded.spec().rate);

                let spec = *decoded.spec();
                let channel_count = spec.channels.count();
                if channel_count == 0 {
                    return Err(AudioIoError::MissingChannels(path.to_path_buf()));
                }

                let mut sample_buffer = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
                sample_buffer.copy_interleaved_ref(decoded);

                for frame in sample_buffer.samples().chunks(channel_count) {
                    frames.push(stereo_from_channels(frame));
                }
            }
            Err(SymphoniaError::DecodeError(_)) | Err(SymphoniaError::IoError(_)) => continue,
            Err(SymphoniaError::ResetRequired) => {
                return Err(AudioIoError::Decode(
                    "Decoder reset was required during packet decode.".into(),
                ))
            }
            Err(error) => return Err(AudioIoError::Decode(error.to_string())),
        }
    }

    let sample_rate =
        sample_rate.ok_or_else(|| AudioIoError::MissingSampleRate(path.to_path_buf()))?;
    if frames.is_empty() {
        return Err(AudioIoError::EmptyDecodedStream(path.to_path_buf()));
    }

    Ok(DecodedStereoBuffer {
        sample_rate,
        frames,
    })
}

fn stereo_from_channels(frame: &[f32]) -> StereoFrame {
    match frame {
        [] => [0.0, 0.0],
        [mono] => [*mono, *mono],
        [left, right] => [*left, *right],
        [left, right, rest @ ..] => {
            let surround = rest.iter().copied().sum::<f32>();
            let surround_gain = 0.5 / rest.len() as f32;
            [
                *left + surround * surround_gain,
                *right + surround * surround_gain,
            ]
        }
    }
}

fn resample_stereo_frames(
    input: &[StereoFrame],
    input_sample_rate: u32,
    output_sample_rate: u32,
) -> Vec<StereoFrame> {
    if input.is_empty() || input_sample_rate == output_sample_rate {
        return input.to_vec();
    }

    if input.len() == 1 {
        return vec![input[0]];
    }

    let output_len = ((input.len() as f64 * output_sample_rate as f64) / input_sample_rate as f64)
        .round()
        .max(1.0) as usize;
    let ratio = input_sample_rate as f64 / output_sample_rate as f64;
    let last_index = input.len() - 1;
    let mut output = Vec::with_capacity(output_len);

    for output_index in 0..output_len {
        let source_position = output_index as f64 * ratio;
        let lower_index = source_position.floor() as usize;
        let upper_index = lower_index.min(last_index.saturating_sub(1)) + 1;
        let lower_index = lower_index.min(last_index);

        if lower_index >= last_index {
            output.push(input[last_index]);
            continue;
        }

        let fraction = (source_position - lower_index as f64) as f32;
        output.push([
            lerp(input[lower_index][0], input[upper_index][0], fraction),
            lerp(input[lower_index][1], input[upper_index][1], fraction),
        ]);
    }

    output
}

fn lerp(start: f32, end: f32, fraction: f32) -> f32 {
    start + (end - start) * fraction
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        env, fs,
        path::{Path, PathBuf},
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn prepare_imported_audio_resamples_and_builds_loop_plan() {
        let path = unique_test_path("audio-io-prepare.wav");
        write_test_wav_stereo(&path, 24_000, 24_000);

        let source = ImportedAudioFile {
            source_path: path.to_string_lossy().to_string(),
            file_name: "audio-io-prepare.wav".into(),
            file_size_bytes: fs::metadata(&path).expect("metadata should exist").len(),
            container: "WAV".into(),
            codec: "PCM".into(),
            channels: 2,
            sample_rate: 24_000,
            frame_count: 24_000,
            duration_seconds: 1.0,
        };

        let prepared = prepare_imported_audio(
            &source,
            &LoopSettings {
                enabled: true,
                crossfade_ms: 40,
            },
            48_000,
        )
        .expect("audio should prepare");

        assert_eq!(prepared.sample_rate, 48_000);
        assert!(prepared.frame_count >= 47_900 && prepared.frame_count <= 48_100);
        assert_eq!(prepared.loop_plan.crossfade_frames, 1_920);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn prepare_imported_audio_zeroes_crossfade_when_loop_is_disabled() {
        let path = unique_test_path("audio-io-prepare-loop-disabled.wav");
        write_test_wav_stereo(&path, 48_000, 12_000);

        let source = ImportedAudioFile {
            source_path: path.to_string_lossy().to_string(),
            file_name: "audio-io-prepare-loop-disabled.wav".into(),
            file_size_bytes: fs::metadata(&path).expect("metadata should exist").len(),
            container: "WAV".into(),
            codec: "PCM".into(),
            channels: 2,
            sample_rate: 48_000,
            frame_count: 12_000,
            duration_seconds: 0.25,
        };

        let looped = prepare_imported_audio(
            &source,
            &LoopSettings {
                enabled: true,
                crossfade_ms: 25,
            },
            48_000,
        )
        .expect("looped audio should prepare");
        let one_shot = prepare_imported_audio(
            &source,
            &LoopSettings {
                enabled: false,
                crossfade_ms: 25,
            },
            48_000,
        )
        .expect("one-shot audio should prepare");

        assert_eq!(looped.sample_rate, one_shot.sample_rate);
        assert_eq!(looped.frame_count, one_shot.frame_count);
        assert_eq!(looped.frames, one_shot.frames);
        assert!(looped.loop_plan.enabled);
        assert_eq!(looped.loop_plan.crossfade_frames, 1_200);
        assert!(!one_shot.loop_plan.enabled);
        assert_eq!(one_shot.loop_plan.crossfade_frames, 0);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn prepare_imported_audio_rejects_missing_source_file() {
        let source = ImportedAudioFile {
            source_path: String::from("missing-file.wav"),
            file_name: "missing-file.wav".into(),
            file_size_bytes: 1,
            container: "WAV".into(),
            codec: "PCM".into(),
            channels: 2,
            sample_rate: 48_000,
            frame_count: 48_000,
            duration_seconds: 1.0,
        };

        let error = prepare_imported_audio(
            &source,
            &LoopSettings {
                enabled: true,
                crossfade_ms: 20,
            },
            48_000,
        )
        .expect_err("missing file should fail");

        assert!(matches!(error, AudioIoError::MissingFile(_)));
    }

    fn unique_test_path(file_name: &str) -> PathBuf {
        let mut path = env::temp_dir();
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time should move forward")
            .as_nanos();
        path.push(format!("{unique}-{file_name}"));
        path
    }

    fn write_test_wav_stereo(path: &Path, sample_rate: u32, frames: u32) {
        let channels = 2_u16;
        let bits_per_sample = 16_u16;
        let bytes_per_sample = u32::from(bits_per_sample / 8);
        let byte_rate = sample_rate * u32::from(channels) * bytes_per_sample;
        let block_align = channels * (bits_per_sample / 8);
        let data_size = frames * u32::from(channels) * bytes_per_sample;
        let riff_size = 36 + data_size;

        let mut payload = Vec::with_capacity((44 + data_size) as usize);
        payload.extend_from_slice(b"RIFF");
        payload.extend_from_slice(&riff_size.to_le_bytes());
        payload.extend_from_slice(b"WAVE");
        payload.extend_from_slice(b"fmt ");
        payload.extend_from_slice(&16_u32.to_le_bytes());
        payload.extend_from_slice(&1_u16.to_le_bytes());
        payload.extend_from_slice(&channels.to_le_bytes());
        payload.extend_from_slice(&sample_rate.to_le_bytes());
        payload.extend_from_slice(&byte_rate.to_le_bytes());
        payload.extend_from_slice(&block_align.to_le_bytes());
        payload.extend_from_slice(&bits_per_sample.to_le_bytes());
        payload.extend_from_slice(b"data");
        payload.extend_from_slice(&data_size.to_le_bytes());

        for index in 0..frames {
            let phase = index as f32 / sample_rate as f32 * std::f32::consts::TAU * 220.0;
            let left = (phase.sin() * 0.5 * i16::MAX as f32) as i16;
            let right = ((phase * 0.5).sin() * 0.4 * i16::MAX as f32) as i16;
            payload.extend_from_slice(&left.to_le_bytes());
            payload.extend_from_slice(&right.to_le_bytes());
        }

        fs::write(path, payload).expect("should write wav payload");
    }
}
