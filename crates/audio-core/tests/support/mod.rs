use session_schema::{ImportedAudioFile, LayerContent, Session};
use std::{
    env, fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

pub const NOISE_LAYER_ID: &str = "layer-noise-main";
pub const BINAURAL_LAYER_ID: &str = "layer-binaural-main";
pub const SUBLIMINAL_LAYER_ID: &str = "layer-subliminal-main";

pub struct TempStereoWav {
    path: PathBuf,
    sample_rate: u32,
    frames: u32,
}

impl TempStereoWav {
    pub fn new(prefix: &str, sample_rate: u32, frames: u32) -> Self {
        let path = unique_test_path(prefix);
        write_test_wav_stereo(&path, sample_rate, frames);

        Self {
            path,
            sample_rate,
            frames,
        }
    }

    pub fn imported_audio_file(&self) -> ImportedAudioFile {
        ImportedAudioFile {
            source_path: self.path.to_string_lossy().to_string(),
            file_name: self
                .path
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("fixture.wav")
                .to_string(),
            file_size_bytes: fs::metadata(&self.path)
                .expect("fixture metadata should exist")
                .len(),
            container: "WAV".into(),
            codec: "PCM".into(),
            channels: 2,
            sample_rate: self.sample_rate,
            frame_count: self.frames as u64,
            duration_seconds: self.frames as f64 / self.sample_rate as f64,
        }
    }
}

impl Drop for TempStereoWav {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

pub fn attach_subliminal_fixture(session: &mut Session, fixture: &TempStereoWav) {
    let layer = session
        .layers
        .iter_mut()
        .find(|layer| layer.id == SUBLIMINAL_LAYER_ID)
        .expect("default session should contain a subliminal layer");
    layer.enabled = true;

    if let LayerContent::Subliminal(settings) = &mut layer.content {
        settings.source = Some(fixture.imported_audio_file());
        settings.loop_settings.enabled = true;
        settings.loop_settings.crossfade_ms = 40;
        settings.playback_rate = 1.0;
        settings.volume_trim_db = -18.0;
        settings.stereo_width = 36.0;
        settings.pan = 0.0;
        settings.wobble.enabled = false;
    } else {
        panic!("expected subliminal layer content");
    }
}

pub fn configure_linear_mix_headroom(session: &mut Session) {
    session.master.gain = 100.0;
    session.master.limiter_enabled = false;
    session.master.soft_clip_drive = 0.0;

    for layer in &mut session.layers {
        match layer.id.as_str() {
            NOISE_LAYER_ID => {
                layer.gain = 10.0;
                if let LayerContent::Noise(settings) = &mut layer.content {
                    settings.wobble.enabled = false;
                    settings.brainwave.enabled = false;
                    settings.movement_amount = 8.0;
                }
            }
            BINAURAL_LAYER_ID => {
                layer.gain = 8.0;
                if let LayerContent::Binaural(settings) = &mut layer.content {
                    settings.isochronic_depth = 0.0;
                    settings.harmonics_amount = 0.0;
                }
            }
            SUBLIMINAL_LAYER_ID => {
                layer.gain = 6.0;
            }
            _ => {}
        }
    }
}

#[allow(dead_code)]
pub fn isolate_layer(session: &Session, layer_id: &str) -> Session {
    let mut isolated = session.clone();
    for layer in &mut isolated.layers {
        let is_target = layer.id == layer_id;
        layer.enabled = is_target;
        layer.mute = false;
        layer.solo = false;
        layer.bypass = false;
    }

    isolated
}

#[allow(dead_code)]
pub fn max_abs_sample(frames: &[[f32; 2]]) -> f32 {
    frames
        .iter()
        .flat_map(|frame| [frame[0].abs(), frame[1].abs()])
        .fold(0.0, f32::max)
}

pub fn assert_frames_close(actual: &[[f32; 2]], expected: &[[f32; 2]], tolerance: f32) {
    assert_eq!(
        actual.len(),
        expected.len(),
        "frame lengths differ: {} vs {}",
        actual.len(),
        expected.len()
    );

    for (index, (actual_frame, expected_frame)) in actual.iter().zip(expected.iter()).enumerate() {
        let left_delta = (actual_frame[0] - expected_frame[0]).abs();
        let right_delta = (actual_frame[1] - expected_frame[1]).abs();
        assert!(
            left_delta <= tolerance && right_delta <= tolerance,
            "frame {index} differs: actual {:?}, expected {:?}, tolerance {}",
            actual_frame,
            expected_frame,
            tolerance
        );
    }
}

fn unique_test_path(prefix: &str) -> PathBuf {
    let mut path = env::temp_dir();
    let unique = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("time should move forward")
        .as_nanos();
    path.push(format!("{unique}-{prefix}.wav"));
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
        let phase = index as f32 / sample_rate as f32 * std::f32::consts::TAU * 150.0;
        let left = (phase.sin() * 0.45 * i16::MAX as f32) as i16;
        let right = ((phase * 1.17).sin() * 0.35 * i16::MAX as f32) as i16;
        payload.extend_from_slice(&left.to_le_bytes());
        payload.extend_from_slice(&right.to_le_bytes());
    }

    fs::write(path, payload).expect("should write fixture wav payload");
}
