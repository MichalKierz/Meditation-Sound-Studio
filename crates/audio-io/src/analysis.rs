use crate::{
    source_file::{extension_label, open_source_file, read_source_metadata},
    AudioIoError,
};
use session_schema::ImportedAudioFile;
use std::path::Path;
use symphonia::core::{
    codecs::{CodecParameters, DecoderOptions, CODEC_TYPE_NULL},
    errors::Error as SymphoniaError,
    formats::FormatOptions,
    io::MediaSourceStream,
    meta::MetadataOptions,
    probe::Hint,
    units::TimeBase,
};

pub fn inspect_audio_file(path: impl AsRef<Path>) -> Result<ImportedAudioFile, AudioIoError> {
    let path = path.as_ref();
    let metadata = read_source_metadata(path)?;
    if !metadata.is_file() {
        return Err(AudioIoError::NotAFile(path.to_path_buf()));
    }
    if metadata.len() == 0 {
        return Err(AudioIoError::EmptyFile(path.to_path_buf()));
    }

    let file_size_bytes = metadata.len();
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
    let (track_id, codec_params) = {
        let track = format
            .default_track()
            .or_else(|| {
                format
                    .tracks()
                    .iter()
                    .find(|track| track.codec_params.codec != CODEC_TYPE_NULL)
            })
            .ok_or_else(|| AudioIoError::MissingTrack(path.to_path_buf()))?;

        (track.id, track.codec_params.clone())
    };

    let mut sample_rate = codec_params.sample_rate;
    let mut channels = codec_params
        .channels
        .map(|channel_map| channel_map.count() as u16);
    let mut frame_count = codec_params.n_frames;
    let mut resolved_duration_seconds = None;

    if sample_rate.is_none() || channels.is_none() || frame_count.is_none() {
        let fallback = collect_track_fallback(
            track_id,
            &codec_params,
            sample_rate,
            channels,
            frame_count,
            &mut format,
        )?;
        sample_rate = sample_rate.or(fallback.sample_rate);
        channels = channels.or(fallback.channels);
        frame_count = frame_count.or(fallback.frame_count);
        resolved_duration_seconds = fallback.duration_seconds;
    }

    let sample_rate =
        sample_rate.ok_or_else(|| AudioIoError::MissingSampleRate(path.to_path_buf()))?;
    let channels = channels.ok_or_else(|| AudioIoError::MissingChannels(path.to_path_buf()))?;
    let frame_count =
        frame_count.ok_or_else(|| AudioIoError::MissingFrameCount(path.to_path_buf()))?;
    let duration_seconds = resolved_duration_seconds
        .filter(|duration| *duration > 0.0)
        .unwrap_or_else(|| duration_seconds(&codec_params, frame_count, sample_rate));

    Ok(ImportedAudioFile {
        source_path: path.to_string_lossy().to_string(),
        file_name: path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("imported-audio")
            .to_string(),
        file_size_bytes,
        container: container_label(extension.as_deref()),
        codec: codec_label(&codec_params),
        channels,
        sample_rate,
        frame_count,
        duration_seconds,
    })
}

struct FallbackTrackInfo {
    sample_rate: Option<u32>,
    channels: Option<u16>,
    frame_count: Option<u64>,
    duration_seconds: Option<f64>,
}

fn collect_track_fallback(
    track_id: u32,
    codec_params: &CodecParameters,
    initial_sample_rate: Option<u32>,
    initial_channels: Option<u16>,
    initial_frame_count: Option<u64>,
    format: &mut Box<dyn symphonia::core::formats::FormatReader>,
) -> Result<FallbackTrackInfo, AudioIoError> {
    let should_scan_packets = initial_frame_count.is_none();
    let should_decode_first_frame = initial_sample_rate.is_none() || initial_channels.is_none();
    let should_count_decoded_frames =
        initial_frame_count.is_none() && codec_params.time_base.is_none();
    let mut decoder = if should_decode_first_frame || should_count_decoded_frames {
        Some(
            symphonia::default::get_codecs()
                .make(codec_params, &DecoderOptions::default())
                .map_err(|error| AudioIoError::Probe(error.to_string()))?,
        )
    } else {
        None
    };

    let mut sample_rate = initial_sample_rate;
    let mut channels = initial_channels;
    let mut decoded_frames = 0_u64;
    let mut max_packet_end_ts = 0_u64;

    loop {
        let packet = match format.next_packet() {
            Ok(packet) => packet,
            Err(SymphoniaError::IoError(_)) => break,
            Err(SymphoniaError::ResetRequired) => {
                return Err(AudioIoError::Probe(
                    "Decoder reset was required during audio analysis.".into(),
                ))
            }
            Err(error) => return Err(AudioIoError::Probe(error.to_string())),
        };

        if packet.track_id() != track_id {
            continue;
        }

        if should_scan_packets {
            max_packet_end_ts = max_packet_end_ts.max(packet.ts().saturating_add(packet.dur()));
        }

        if should_decode_first_frame || should_count_decoded_frames {
            let Some(decoder) = decoder.as_mut() else {
                continue;
            };

            match decoder.decode(&packet) {
                Ok(decoded) => {
                    sample_rate.get_or_insert(decoded.spec().rate);
                    channels.get_or_insert(decoded.spec().channels.count() as u16);

                    if should_count_decoded_frames {
                        decoded_frames += decoded.frames() as u64;
                    }
                }
                Err(SymphoniaError::IoError(_)) | Err(SymphoniaError::DecodeError(_)) => continue,
                Err(SymphoniaError::ResetRequired) => {
                    return Err(AudioIoError::Probe(
                        "Decoder reset was required during packet decode.".into(),
                    ))
                }
                Err(error) => return Err(AudioIoError::Probe(error.to_string())),
            }
        }
    }

    let duration_seconds = codec_params
        .time_base
        .and_then(|time_base| duration_from_packet_end(time_base, max_packet_end_ts));
    let frame_count = if initial_frame_count.is_some() {
        initial_frame_count
    } else if let (Some(sample_rate), Some(duration_seconds)) = (sample_rate, duration_seconds) {
        estimate_frame_count(sample_rate, duration_seconds)
    } else {
        (decoded_frames > 0).then_some(decoded_frames)
    };

    Ok(FallbackTrackInfo {
        sample_rate,
        channels,
        frame_count,
        duration_seconds,
    })
}

fn duration_seconds(codec_params: &CodecParameters, frame_count: u64, sample_rate: u32) -> f64 {
    codec_params
        .time_base
        .map(|time_base| duration_from_time_base(time_base, frame_count))
        .unwrap_or_else(|| frame_count as f64 / sample_rate as f64)
}

fn duration_from_time_base(time_base: TimeBase, frame_count: u64) -> f64 {
    let time = time_base.calc_time(frame_count);
    time.seconds as f64 + time.frac
}

fn duration_from_packet_end(time_base: TimeBase, packet_end_ts: u64) -> Option<f64> {
    if packet_end_ts == 0 {
        return None;
    }

    Some(duration_from_time_base(time_base, packet_end_ts))
}

fn estimate_frame_count(sample_rate: u32, duration_seconds: f64) -> Option<u64> {
    if sample_rate == 0 || !duration_seconds.is_finite() || duration_seconds <= 0.0 {
        return None;
    }

    let estimated = (duration_seconds * sample_rate as f64).round();
    (estimated > 0.0).then_some(estimated as u64)
}

fn container_label(extension: Option<&str>) -> String {
    extension
        .map(|extension| extension.to_ascii_uppercase())
        .unwrap_or_else(|| "UNKNOWN".into())
}

fn codec_label(codec_params: &CodecParameters) -> String {
    let raw = format!("{:?}", codec_params.codec);
    raw.strip_prefix("CODEC_TYPE_")
        .unwrap_or(&raw)
        .replace('_', " ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        env, fs,
        path::PathBuf,
        time::{SystemTime, UNIX_EPOCH},
    };
    use symphonia::core::units::TimeBase;

    #[test]
    fn inspect_audio_file_reads_basic_wav_metadata() {
        let path = unique_test_path("audio-io-inspect.WAV");
        write_test_wav(&path, 48_000, 2, 48_000);
        let metadata = fs::metadata(&path).expect("metadata should exist");

        let asset = inspect_audio_file(&path).expect("wav metadata should be readable");
        assert_eq!(asset.source_path, path.to_string_lossy());
        assert_eq!(
            asset.file_name,
            path.file_name()
                .and_then(|name| name.to_str())
                .expect("file name should be utf-8")
        );
        assert_eq!(asset.file_size_bytes, metadata.len());
        assert_eq!(asset.container, "WAV");
        assert!(!asset.codec.trim().is_empty());
        assert_eq!(asset.sample_rate, 48_000);
        assert_eq!(asset.channels, 2);
        assert_eq!(asset.frame_count, 48_000);
        assert!(asset.duration_seconds > 0.99 && asset.duration_seconds < 1.01);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn inspect_audio_file_rejects_empty_file() {
        let path = unique_test_path("audio-io-empty.wav");
        fs::write(&path, []).expect("should write empty file");

        let error = inspect_audio_file(&path).expect_err("empty file should fail");
        assert_eq!(error, AudioIoError::EmptyFile(path.clone()));

        let _ = fs::remove_file(path);
    }

    #[test]
    fn duration_from_packet_end_uses_track_time_base() {
        let duration = duration_from_packet_end(TimeBase::new(1, 48_000), 96_000)
            .expect("duration should be available");

        assert!((duration - 2.0).abs() < f64::EPSILON);
    }

    #[test]
    fn estimate_frame_count_scales_duration_into_samples() {
        let frame_count = estimate_frame_count(48_000, 1.5).expect("frame count should exist");

        assert_eq!(frame_count, 72_000);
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

    fn write_test_wav(path: &Path, sample_rate: u32, channels: u16, frames: u32) {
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
        payload.resize((44 + data_size) as usize, 0);

        fs::write(path, payload).expect("should write wav payload");
    }
}
