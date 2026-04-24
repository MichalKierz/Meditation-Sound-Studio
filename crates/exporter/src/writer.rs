use crate::ExportError;
use audio_core::StereoFrame;
use mp3lame_encoder::{
    max_required_buffer_size, Bitrate, Builder, DualPcm, FlushGap, Quality,
};
use session_schema::ExportFormat;
use std::{
    fs::File,
    io::{BufWriter, Seek, SeekFrom, Write},
    path::Path,
};

const PCM_CHANNELS: u16 = 2;
const PCM_BITS_PER_SAMPLE: u16 = 16;
const PCM16_SCALE: f32 = i16::MAX as f32;
const PCM_BYTES_PER_FRAME: u64 = 4;

const RIFF_WAV_HEADER_BYTES: usize = 44;
const RF64_WAV_HEADER_BYTES: usize = 80;
const WAV_FMT_CHUNK_BYTES: u32 = 16;
const RF64_DS64_CHUNK_BYTES: u32 = 28;
const RIFF_WAV_MAX_DATA_BYTES: u64 = u32::MAX as u64 - 36;

const AIFF_HEADER_BYTES: usize = 54;
const AIFF_FORM_OVERHEAD_BYTES: u64 = 46;
const AIFF_MAX_DATA_BYTES: u64 = u32::MAX as u64 - AIFF_FORM_OVERHEAD_BYTES;

pub(crate) enum OutputWriter {
    Wav(WavFileWriter),
    Aiff(AiffFileWriter),
    Mp3(Mp3FileWriter),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum WavContainer {
    Riff,
    Rf64,
}

impl WavContainer {
    fn header_bytes(self) -> usize {
        match self {
            Self::Riff => RIFF_WAV_HEADER_BYTES,
            Self::Rf64 => RF64_WAV_HEADER_BYTES,
        }
    }
}

impl OutputWriter {
    pub fn create(
        format: &ExportFormat,
        path: &Path,
        sample_rate: u32,
        bitrate_kbps: u32,
        total_frames: u64,
    ) -> Result<Self, ExportError> {
        match format {
            ExportFormat::Wav => Ok(Self::Wav(WavFileWriter::new(
                path,
                sample_rate,
                total_frames,
            )?)),
            ExportFormat::Aiff => Ok(Self::Aiff(AiffFileWriter::new(
                path,
                sample_rate,
                total_frames,
            )?)),
            ExportFormat::Mp3 => Ok(Self::Mp3(Mp3FileWriter::new(
                path,
                sample_rate,
                bitrate_kbps,
            )?)),
        }
    }

    pub fn write_frames(&mut self, frames: &[StereoFrame]) -> Result<(), ExportError> {
        match self {
            OutputWriter::Wav(writer) => writer.write_frames(frames),
            OutputWriter::Aiff(writer) => writer.write_frames(frames),
            OutputWriter::Mp3(writer) => writer.write_frames(frames),
        }
    }

    pub fn finalize(self) -> Result<u64, ExportError> {
        match self {
            OutputWriter::Wav(writer) => writer.finalize(),
            OutputWriter::Aiff(writer) => writer.finalize(),
            OutputWriter::Mp3(writer) => writer.finalize(),
        }
    }
}

pub(crate) struct WavFileWriter {
    path: String,
    file: File,
    scratch: Vec<u8>,
    sample_rate: u32,
    container: WavContainer,
    pcm_bytes_written: u64,
}

impl WavFileWriter {
    fn new(path: &Path, sample_rate: u32, total_frames: u64) -> Result<Self, ExportError> {
        let total_pcm_bytes = total_frames
            .checked_mul(PCM_BYTES_PER_FRAME)
            .ok_or(ExportError::WavSizeOverflow)?;
        let container = select_wav_container(total_pcm_bytes)?;

        let path_display = path.to_string_lossy().to_string();
        let mut file = create_output_file(path, &path_display)?;
        write_header_placeholder(&mut file, container.header_bytes(), &path_display)?;

        Ok(Self {
            path: path_display,
            file,
            scratch: Vec::new(),
            sample_rate,
            container,
            pcm_bytes_written: 0,
        })
    }

    fn write_frames(&mut self, frames: &[StereoFrame]) -> Result<(), ExportError> {
        self.scratch.clear();
        self.scratch
            .reserve(frames.len() * PCM_BYTES_PER_FRAME as usize);
        for frame in frames {
            let left = f32_to_pcm16(frame[0]);
            let right = f32_to_pcm16(frame[1]);
            self.scratch.extend_from_slice(&left.to_le_bytes());
            self.scratch.extend_from_slice(&right.to_le_bytes());
        }

        write_pcm_bytes(
            &mut self.file,
            &self.path,
            self.scratch.as_slice(),
            &mut self.pcm_bytes_written,
        )
    }

    fn finalize(mut self) -> Result<u64, ExportError> {
        self.file
            .seek(SeekFrom::Start(0))
            .map_err(|error| ExportError::FinalizeOutput {
                path: self.path.clone(),
                message: error.to_string(),
            })?;

        let header = build_wav_header(self.container, self.sample_rate, self.pcm_bytes_written)?;
        self.file
            .write_all(&header)
            .and_then(|_| self.file.flush())
            .map_err(|error| ExportError::FinalizeOutput {
                path: self.path.clone(),
                message: error.to_string(),
            })?;

        Ok(self.pcm_bytes_written + self.container.header_bytes() as u64)
    }
}

pub(crate) struct AiffFileWriter {
    path: String,
    file: File,
    scratch: Vec<u8>,
    sample_rate: u32,
    pcm_bytes_written: u64,
}

impl AiffFileWriter {
    fn new(path: &Path, sample_rate: u32, total_frames: u64) -> Result<Self, ExportError> {
        let total_pcm_bytes = total_frames
            .checked_mul(PCM_BYTES_PER_FRAME)
            .ok_or(ExportError::AiffSizeOverflow)?;
        if total_pcm_bytes > AIFF_MAX_DATA_BYTES {
            return Err(ExportError::AiffSizeOverflow);
        }

        let path_display = path.to_string_lossy().to_string();
        let mut file = create_output_file(path, &path_display)?;
        write_header_placeholder(&mut file, AIFF_HEADER_BYTES, &path_display)?;

        Ok(Self {
            path: path_display,
            file,
            scratch: Vec::new(),
            sample_rate,
            pcm_bytes_written: 0,
        })
    }

    fn write_frames(&mut self, frames: &[StereoFrame]) -> Result<(), ExportError> {
        self.scratch.clear();
        self.scratch
            .reserve(frames.len() * PCM_BYTES_PER_FRAME as usize);
        for frame in frames {
            let left = f32_to_pcm16(frame[0]);
            let right = f32_to_pcm16(frame[1]);
            self.scratch.extend_from_slice(&left.to_be_bytes());
            self.scratch.extend_from_slice(&right.to_be_bytes());
        }

        write_pcm_bytes(
            &mut self.file,
            &self.path,
            self.scratch.as_slice(),
            &mut self.pcm_bytes_written,
        )
    }

    fn finalize(mut self) -> Result<u64, ExportError> {
        self.file
            .seek(SeekFrom::Start(0))
            .map_err(|error| ExportError::FinalizeOutput {
                path: self.path.clone(),
                message: error.to_string(),
            })?;

        let header = build_aiff_header(self.sample_rate, self.pcm_bytes_written)?;
        self.file
            .write_all(&header)
            .and_then(|_| self.file.flush())
            .map_err(|error| ExportError::FinalizeOutput {
                path: self.path.clone(),
                message: error.to_string(),
            })?;

        Ok(self.pcm_bytes_written + AIFF_HEADER_BYTES as u64)
    }
}

pub(crate) struct Mp3FileWriter {
    path: String,
    file: BufWriter<File>,
    encoder: mp3lame_encoder::Encoder,
    left_pcm: Vec<i16>,
    right_pcm: Vec<i16>,
    encoded_output: Vec<u8>,
    bytes_written: u64,
}

impl Mp3FileWriter {
    fn new(path: &Path, sample_rate: u32, bitrate_kbps: u32) -> Result<Self, ExportError> {
        let path_display = path.to_string_lossy().to_string();
        let file = create_output_file(path, &path_display)?;
        let bitrate =
            map_bitrate(bitrate_kbps).ok_or(ExportError::UnsupportedBitrate(bitrate_kbps))?;
        let encoder = Builder::new()
            .ok_or_else(|| ExportError::CreateOutput {
                path: path_display.clone(),
                message: String::from("Failed to allocate LAME builder."),
            })?
            .with_num_channels(2)
            .map_err(|error| ExportError::CreateOutput {
                path: path_display.clone(),
                message: error.to_string(),
            })?
            .with_sample_rate(sample_rate)
            .map_err(|error| ExportError::CreateOutput {
                path: path_display.clone(),
                message: error.to_string(),
            })?
            .with_brate(bitrate)
            .map_err(|error| ExportError::CreateOutput {
                path: path_display.clone(),
                message: error.to_string(),
            })?
            .with_to_write_vbr_tag(false)
            .map_err(|error| ExportError::CreateOutput {
                path: path_display.clone(),
                message: error.to_string(),
            })?
            .with_quality(Quality::Best)
            .map_err(|error| ExportError::CreateOutput {
                path: path_display.clone(),
                message: error.to_string(),
            })?
            .build()
            .map_err(|error| ExportError::CreateOutput {
                path: path_display.clone(),
                message: error.to_string(),
            })?;

        Ok(Self {
            path: path_display,
            file: BufWriter::new(file),
            encoder,
            left_pcm: Vec::new(),
            right_pcm: Vec::new(),
            encoded_output: Vec::new(),
            bytes_written: 0,
        })
    }

    fn write_frames(&mut self, frames: &[StereoFrame]) -> Result<(), ExportError> {
        self.left_pcm.clear();
        self.right_pcm.clear();
        self.left_pcm.reserve(frames.len());
        self.right_pcm.reserve(frames.len());

        for frame in frames {
            self.left_pcm.push(f32_to_pcm16(frame[0]));
            self.right_pcm.push(f32_to_pcm16(frame[1]));
        }

        self.encoded_output.clear();
        self.encoded_output
            .reserve(max_required_buffer_size(frames.len()));
        self.encoder
            .encode_to_vec(
                DualPcm {
                    left: &self.left_pcm,
                    right: &self.right_pcm,
                },
                &mut self.encoded_output,
            )
            .map_err(|error| ExportError::WriteOutput {
                path: self.path.clone(),
                message: error.to_string(),
            })?;
        self.file
            .write_all(&self.encoded_output)
            .map_err(|error| ExportError::WriteOutput {
                path: self.path.clone(),
                message: error.to_string(),
            })?;
        self.bytes_written += self.encoded_output.len() as u64;
        Ok(())
    }

    fn finalize(mut self) -> Result<u64, ExportError> {
        self.encoded_output.clear();
        self.encoded_output
            .reserve(max_required_buffer_size(0));
        self.encoder
            .flush_to_vec::<FlushGap>(&mut self.encoded_output)
            .map_err(|error| ExportError::FinalizeOutput {
                path: self.path.clone(),
                message: error.to_string(),
            })?;
        self.file
            .write_all(&self.encoded_output)
            .and_then(|_| self.file.flush())
            .map_err(|error| ExportError::FinalizeOutput {
                path: self.path.clone(),
                message: error.to_string(),
            })?;
        self.bytes_written += self.encoded_output.len() as u64;
        Ok(self.bytes_written)
    }
}

fn create_output_file(path: &Path, path_display: &str) -> Result<File, ExportError> {
    File::create(path).map_err(|error| ExportError::CreateOutput {
        path: path_display.to_string(),
        message: error.to_string(),
    })
}

fn write_header_placeholder(
    file: &mut File,
    header_bytes: usize,
    path_display: &str,
) -> Result<(), ExportError> {
    file.write_all(&vec![0_u8; header_bytes])
        .map_err(|error| ExportError::CreateOutput {
            path: path_display.to_string(),
            message: error.to_string(),
        })
}

fn write_pcm_bytes(
    file: &mut File,
    path: &str,
    scratch: &[u8],
    pcm_bytes_written: &mut u64,
) -> Result<(), ExportError> {
    file.write_all(scratch).map_err(|error| ExportError::WriteOutput {
        path: path.to_string(),
        message: error.to_string(),
    })?;
    *pcm_bytes_written += scratch.len() as u64;
    Ok(())
}

fn select_wav_container(total_pcm_bytes: u64) -> Result<WavContainer, ExportError> {
    if total_pcm_bytes <= RIFF_WAV_MAX_DATA_BYTES {
        Ok(WavContainer::Riff)
    } else {
        Ok(WavContainer::Rf64)
    }
}

fn build_wav_header(
    container: WavContainer,
    sample_rate: u32,
    pcm_bytes_written: u64,
) -> Result<Vec<u8>, ExportError> {
    let byte_rate = sample_rate * u32::from(PCM_CHANNELS) * u32::from(PCM_BITS_PER_SAMPLE / 8);
    let block_align = PCM_CHANNELS * (PCM_BITS_PER_SAMPLE / 8);

    match container {
        WavContainer::Riff => build_riff_header(
            sample_rate,
            byte_rate,
            block_align,
            PCM_BITS_PER_SAMPLE,
            pcm_bytes_written,
        ),
        WavContainer::Rf64 => build_rf64_header(
            sample_rate,
            byte_rate,
            block_align,
            PCM_BITS_PER_SAMPLE,
            pcm_bytes_written,
        ),
    }
}

fn build_riff_header(
    sample_rate: u32,
    byte_rate: u32,
    block_align: u16,
    bits_per_sample: u16,
    pcm_bytes_written: u64,
) -> Result<Vec<u8>, ExportError> {
    let riff_size = u32::try_from(
        pcm_bytes_written
            .checked_add(36)
            .ok_or(ExportError::WavSizeOverflow)?,
    )
    .map_err(|_| ExportError::WavSizeOverflow)?;
    let data_size = u32::try_from(pcm_bytes_written).map_err(|_| ExportError::WavSizeOverflow)?;

    let mut header = Vec::with_capacity(RIFF_WAV_HEADER_BYTES);
    header.extend_from_slice(b"RIFF");
    header.extend_from_slice(&riff_size.to_le_bytes());
    header.extend_from_slice(b"WAVE");
    header.extend_from_slice(b"fmt ");
    header.extend_from_slice(&WAV_FMT_CHUNK_BYTES.to_le_bytes());
    header.extend_from_slice(&1_u16.to_le_bytes());
    header.extend_from_slice(&PCM_CHANNELS.to_le_bytes());
    header.extend_from_slice(&sample_rate.to_le_bytes());
    header.extend_from_slice(&byte_rate.to_le_bytes());
    header.extend_from_slice(&block_align.to_le_bytes());
    header.extend_from_slice(&bits_per_sample.to_le_bytes());
    header.extend_from_slice(b"data");
    header.extend_from_slice(&data_size.to_le_bytes());

    Ok(header)
}

fn build_rf64_header(
    sample_rate: u32,
    byte_rate: u32,
    block_align: u16,
    bits_per_sample: u16,
    pcm_bytes_written: u64,
) -> Result<Vec<u8>, ExportError> {
    let riff_size = pcm_bytes_written
        .checked_add((RF64_WAV_HEADER_BYTES - 8) as u64)
        .ok_or(ExportError::WavSizeOverflow)?;
    let sample_frames = pcm_bytes_written / u64::from(block_align.max(1));

    let mut header = Vec::with_capacity(RF64_WAV_HEADER_BYTES);
    header.extend_from_slice(b"RF64");
    header.extend_from_slice(&u32::MAX.to_le_bytes());
    header.extend_from_slice(b"WAVE");
    header.extend_from_slice(b"ds64");
    header.extend_from_slice(&RF64_DS64_CHUNK_BYTES.to_le_bytes());
    header.extend_from_slice(&riff_size.to_le_bytes());
    header.extend_from_slice(&pcm_bytes_written.to_le_bytes());
    header.extend_from_slice(&sample_frames.to_le_bytes());
    header.extend_from_slice(&0_u32.to_le_bytes());
    header.extend_from_slice(b"fmt ");
    header.extend_from_slice(&WAV_FMT_CHUNK_BYTES.to_le_bytes());
    header.extend_from_slice(&1_u16.to_le_bytes());
    header.extend_from_slice(&PCM_CHANNELS.to_le_bytes());
    header.extend_from_slice(&sample_rate.to_le_bytes());
    header.extend_from_slice(&byte_rate.to_le_bytes());
    header.extend_from_slice(&block_align.to_le_bytes());
    header.extend_from_slice(&bits_per_sample.to_le_bytes());
    header.extend_from_slice(b"data");
    header.extend_from_slice(&u32::MAX.to_le_bytes());

    Ok(header)
}

fn build_aiff_header(sample_rate: u32, pcm_bytes_written: u64) -> Result<Vec<u8>, ExportError> {
    if pcm_bytes_written > AIFF_MAX_DATA_BYTES {
        return Err(ExportError::AiffSizeOverflow);
    }

    let form_size = u32::try_from(
        pcm_bytes_written
            .checked_add(AIFF_FORM_OVERHEAD_BYTES)
            .ok_or(ExportError::AiffSizeOverflow)?,
    )
    .map_err(|_| ExportError::AiffSizeOverflow)?;
    let sample_frames =
        u32::try_from(pcm_bytes_written / PCM_BYTES_PER_FRAME).map_err(|_| ExportError::AiffSizeOverflow)?;
    let ssnd_chunk_size = u32::try_from(
        pcm_bytes_written
            .checked_add(8)
            .ok_or(ExportError::AiffSizeOverflow)?,
    )
    .map_err(|_| ExportError::AiffSizeOverflow)?;

    let mut header = Vec::with_capacity(AIFF_HEADER_BYTES);
    header.extend_from_slice(b"FORM");
    header.extend_from_slice(&form_size.to_be_bytes());
    header.extend_from_slice(b"AIFF");
    header.extend_from_slice(b"COMM");
    header.extend_from_slice(&18_u32.to_be_bytes());
    header.extend_from_slice(&PCM_CHANNELS.to_be_bytes());
    header.extend_from_slice(&sample_frames.to_be_bytes());
    header.extend_from_slice(&PCM_BITS_PER_SAMPLE.to_be_bytes());
    header.extend_from_slice(&sample_rate_to_aiff_extended(sample_rate));
    header.extend_from_slice(b"SSND");
    header.extend_from_slice(&ssnd_chunk_size.to_be_bytes());
    header.extend_from_slice(&0_u32.to_be_bytes());
    header.extend_from_slice(&0_u32.to_be_bytes());

    Ok(header)
}

fn sample_rate_to_aiff_extended(sample_rate: u32) -> [u8; 10] {
    match sample_rate {
        44_100 => [0x40, 0x0E, 0xAC, 0x44, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
        48_000 => [0x40, 0x0E, 0xBB, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
        96_000 => [0x40, 0x0F, 0xBB, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
        _ => [0x40, 0x0E, 0xBB, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
    }
}

fn map_bitrate(bitrate_kbps: u32) -> Option<Bitrate> {
    match bitrate_kbps {
        128 => Some(Bitrate::Kbps128),
        192 => Some(Bitrate::Kbps192),
        256 => Some(Bitrate::Kbps256),
        320 => Some(Bitrate::Kbps320),
        _ => None,
    }
}

fn f32_to_pcm16(sample: f32) -> i16 {
    let clamped = sample.clamp(-1.0, 1.0);
    (clamped * PCM16_SCALE).round() as i16
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        env, fs,
        path::PathBuf,
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn wav_writer_uses_riff_header_below_four_gigabytes() {
        let path = unique_test_path("riff-writer.wav");
        let mut writer = WavFileWriter::new(&path, 48_000, 48_000).expect("writer should build");

        writer
            .write_frames(&[[0.25, -0.25]; 32])
            .expect("writer should accept frames");
        let bytes_written = writer.finalize().expect("writer should finalize");
        let bytes = fs::read(&path).expect("wav should exist");

        assert_eq!(&bytes[..4], b"RIFF");
        assert_eq!(&bytes[8..12], b"WAVE");
        assert_eq!(bytes_written, bytes.len() as u64);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn aiff_writer_uses_form_header() {
        let path = unique_test_path("aiff-writer.aiff");
        let mut writer = AiffFileWriter::new(&path, 48_000, 48_000).expect("writer should build");

        writer
            .write_frames(&[[0.25, -0.25]; 32])
            .expect("writer should accept frames");
        let bytes_written = writer.finalize().expect("writer should finalize");
        let bytes = fs::read(&path).expect("aiff should exist");

        assert_eq!(&bytes[..4], b"FORM");
        assert_eq!(&bytes[8..12], b"AIFF");
        assert_eq!(&bytes[12..16], b"COMM");
        assert_eq!(&bytes[38..42], b"SSND");
        assert_eq!(bytes_written, bytes.len() as u64);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn mp3_writer_creates_non_empty_file() {
        let path = unique_test_path("mp3-writer.mp3");
        let mut writer = Mp3FileWriter::new(&path, 44_100, 320).expect("writer should build");

        writer
            .write_frames(&[[0.25, -0.25]; 2_048])
            .expect("writer should accept frames");
        let bytes_written = writer.finalize().expect("writer should finalize");
        let metadata = fs::metadata(&path).expect("mp3 should exist");

        assert!(bytes_written > 0);
        assert!(metadata.len() > 0);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn wav_writer_switches_to_rf64_above_riff_limit() {
        let path = unique_test_path("rf64-writer.wav");
        let mut writer = WavFileWriter::new(&path, 48_000, riff_frame_limit() + 1)
            .expect("rf64 writer should build");

        writer
            .write_frames(&[[0.25, -0.25]; 32])
            .expect("writer should accept frames");
        let bytes_written = writer.finalize().expect("writer should finalize");
        let bytes = fs::read(&path).expect("wav should exist");

        assert_eq!(&bytes[..4], b"RF64");
        assert_eq!(&bytes[8..12], b"WAVE");
        assert_eq!(&bytes[12..16], b"ds64");
        assert_eq!(&bytes[48..52], b"fmt ");
        assert_eq!(&bytes[72..76], b"data");
        assert_eq!(&bytes[4..8], &u32::MAX.to_le_bytes());
        assert_eq!(&bytes[76..80], &u32::MAX.to_le_bytes());
        assert_eq!(bytes_written, bytes.len() as u64);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn wav_container_selection_switches_at_riff_boundary() {
        let max_riff_frames = riff_frame_limit();
        let max_riff_bytes = max_riff_frames * PCM_BYTES_PER_FRAME;
        let rf64_bytes = (max_riff_frames + 1) * PCM_BYTES_PER_FRAME;

        assert_eq!(
            select_wav_container(max_riff_bytes).expect("limit should fit"),
            WavContainer::Riff
        );
        assert_eq!(
            select_wav_container(rf64_bytes).expect("overflow should use rf64"),
            WavContainer::Rf64
        );
    }

    fn riff_frame_limit() -> u64 {
        RIFF_WAV_MAX_DATA_BYTES / PCM_BYTES_PER_FRAME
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
}
