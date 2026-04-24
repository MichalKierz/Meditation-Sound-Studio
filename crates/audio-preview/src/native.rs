use crate::{
    resampler::StreamResampler, LivePreviewData, PreviewError, RuntimePreviewCore,
    STREAM_RENDER_CHUNK_FRAMES,
};
use audio_core::{PreparedAudioCache, SessionRenderContext, StereoFrame};
use cpal::{
    traits::{DeviceTrait, HostTrait, StreamTrait},
    Device, SampleFormat, Stream, StreamConfig,
};
use session_schema::Session;
use std::sync::{Arc, Mutex};

pub(crate) struct NativePreviewBackend {
    shared: Option<Arc<Mutex<NativePreviewSharedState>>>,
    stream: Option<Stream>,
    prepared_audio_cache: PreparedAudioCache,
}

// CPAL marks Stream as not Send across all platforms, but this desktop shell
// targets Windows and serializes backend access behind a mutex in AppState.
// The stream handle is only controlled through that serialized backend API.
#[cfg(target_os = "windows")]
unsafe impl Send for NativePreviewBackend {}

impl NativePreviewBackend {
    pub fn with_prepared_audio_cache(prepared_audio_cache: PreparedAudioCache) -> Self {
        Self {
            shared: None,
            stream: None,
            prepared_audio_cache,
        }
    }

    pub fn start(&mut self, session: &Session) -> Result<(), PreviewError> {
        if self.stream.is_none() {
            let output = default_output_stream_spec()?;
            let shared = Arc::new(Mutex::new(NativePreviewSharedState::new(
                output.config.sample_rate.0,
                output.config.channels as usize,
                RuntimePreviewCore::with_context(SessionRenderContext::with_prepared_audio_cache(
                    self.prepared_audio_cache.clone(),
                )),
            )));

            {
                let mut state = shared
                    .lock()
                    .map_err(|_| PreviewError::EngineLockPoisoned)?;
                state.transport_running = true;
                state.runtime.configure_session(session)?;
                if let Some(input_sample_rate) = state.runtime.session_sample_rate() {
                    let output_sample_rate = state.output_sample_rate;
                    state.resampler.reset(input_sample_rate, output_sample_rate);
                }
            }

            let stream = build_output_stream(&output, Arc::clone(&shared))?;
            stream
                .play()
                .map_err(|error| PreviewError::StreamPlay(error.to_string()))?;

            self.shared = Some(shared);
            self.stream = Some(stream);
            return Ok(());
        }

        self.replace_session(session)?;
        if let Some(shared) = &self.shared {
            let mut state = shared
                .lock()
                .map_err(|_| PreviewError::EngineLockPoisoned)?;
            state.transport_running = true;
        }

        Ok(())
    }

    pub fn replace_session(&mut self, session: &Session) -> Result<(), PreviewError> {
        if let Some(shared) = &self.shared {
            let mut state = shared
                .lock()
                .map_err(|_| PreviewError::EngineLockPoisoned)?;
            state.runtime.configure_session(session)?;
            if let Some(input_sample_rate) = state.runtime.session_sample_rate() {
                let output_sample_rate = state.output_sample_rate;
                state.resampler.reset(input_sample_rate, output_sample_rate);
            }
        }

        Ok(())
    }

    pub fn resume(&mut self) -> Result<(), PreviewError> {
        if let Some(shared) = &self.shared {
            let mut state = shared
                .lock()
                .map_err(|_| PreviewError::EngineLockPoisoned)?;
            state.transport_running = true;
        }

        Ok(())
    }

    pub fn pause(&mut self) -> Result<(), PreviewError> {
        if let Some(shared) = &self.shared {
            let mut state = shared
                .lock()
                .map_err(|_| PreviewError::EngineLockPoisoned)?;
            state.transport_running = false;
        }

        Ok(())
    }

    pub fn stop(&mut self) {
        self.stream = None;
        self.shared = None;
    }

    pub fn is_initialized(&self) -> bool {
        self.stream.is_some() && self.shared.is_some()
    }

    pub fn live_data(&self) -> Option<LivePreviewData> {
        self.shared
            .as_ref()
            .and_then(|shared| shared.lock().ok().map(|state| state.runtime.live_data()))
    }

    pub fn push_runtime_warning(&mut self, message: String) {
        if let Some(shared) = &self.shared {
            if let Ok(mut state) = shared.lock() {
                state.runtime.set_runtime_warning(message);
            }
        }
    }
}

struct NativePreviewSharedState {
    transport_running: bool,
    output_sample_rate: u32,
    runtime: RuntimePreviewCore,
    resampler: StreamResampler,
    device_frames: Vec<StereoFrame>,
}

impl NativePreviewSharedState {
    fn new(output_sample_rate: u32, _output_channels: usize, runtime: RuntimePreviewCore) -> Self {
        Self {
            transport_running: false,
            output_sample_rate,
            runtime,
            resampler: StreamResampler::new(output_sample_rate, output_sample_rate),
            device_frames: Vec::new(),
        }
    }

    fn prepare_device_frames(&mut self, frame_count: usize) {
        self.device_frames.clear();
        self.device_frames.resize(frame_count, [0.0, 0.0]);

        if frame_count == 0 || !self.transport_running {
            return;
        }

        if self.runtime.session_sample_rate().is_none() {
            return;
        }

        let target_queue_len = self.resampler.target_queue_len(frame_count);
        while self.resampler.queued_frame_count() < target_queue_len {
            match self.runtime.render_source_chunk(STREAM_RENDER_CHUNK_FRAMES) {
                Ok(frames) => self.resampler.push_frames(frames),
                Err(error) => {
                    self.runtime.set_runtime_warning(error.to_string());
                    break;
                }
            }
        }

        self.resampler.render_into(&mut self.device_frames);
    }
}

struct OutputStreamSpec {
    device: Device,
    config: StreamConfig,
    sample_format: SampleFormat,
}

fn default_output_stream_spec() -> Result<OutputStreamSpec, PreviewError> {
    let host = cpal::default_host();
    let device = host
        .default_output_device()
        .ok_or(PreviewError::OutputDeviceUnavailable)?;
    let supported = device
        .default_output_config()
        .map_err(|error| PreviewError::OutputConfig(error.to_string()))?;

    Ok(OutputStreamSpec {
        device,
        config: supported.config(),
        sample_format: supported.sample_format(),
    })
}

fn build_output_stream(
    output: &OutputStreamSpec,
    shared: Arc<Mutex<NativePreviewSharedState>>,
) -> Result<Stream, PreviewError> {
    match output.sample_format {
        SampleFormat::F32 => build_f32_stream(&output.device, &output.config, shared),
        SampleFormat::I16 => build_i16_stream(&output.device, &output.config, shared),
        SampleFormat::U16 => build_u16_stream(&output.device, &output.config, shared),
        other => Err(PreviewError::UnsupportedSampleFormat(format!("{other:?}"))),
    }
}

fn build_f32_stream(
    device: &Device,
    config: &StreamConfig,
    shared: Arc<Mutex<NativePreviewSharedState>>,
) -> Result<Stream, PreviewError> {
    let channels = config.channels as usize;
    let data_shared = Arc::clone(&shared);
    let error_shared = Arc::clone(&shared);
    device
        .build_output_stream(
            config,
            move |data: &mut [f32], _| write_output_data_f32(data, channels, &data_shared),
            move |error| handle_stream_error(error, &error_shared),
            None,
        )
        .map_err(|error| PreviewError::StreamBuild(error.to_string()))
}

fn build_i16_stream(
    device: &Device,
    config: &StreamConfig,
    shared: Arc<Mutex<NativePreviewSharedState>>,
) -> Result<Stream, PreviewError> {
    let channels = config.channels as usize;
    let data_shared = Arc::clone(&shared);
    let error_shared = Arc::clone(&shared);
    device
        .build_output_stream(
            config,
            move |data: &mut [i16], _| write_output_data_i16(data, channels, &data_shared),
            move |error| handle_stream_error(error, &error_shared),
            None,
        )
        .map_err(|error| PreviewError::StreamBuild(error.to_string()))
}

fn build_u16_stream(
    device: &Device,
    config: &StreamConfig,
    shared: Arc<Mutex<NativePreviewSharedState>>,
) -> Result<Stream, PreviewError> {
    let channels = config.channels as usize;
    let data_shared = Arc::clone(&shared);
    let error_shared = Arc::clone(&shared);
    device
        .build_output_stream(
            config,
            move |data: &mut [u16], _| write_output_data_u16(data, channels, &data_shared),
            move |error| handle_stream_error(error, &error_shared),
            None,
        )
        .map_err(|error| PreviewError::StreamBuild(error.to_string()))
}

fn write_output_data_f32(
    data: &mut [f32],
    channels: usize,
    shared: &Arc<Mutex<NativePreviewSharedState>>,
) {
    if channels == 0 {
        data.fill(0.0);
        return;
    }

    let frame_count = data.len() / channels;
    let Ok(mut state) = shared.lock() else {
        data.fill(0.0);
        return;
    };
    state.prepare_device_frames(frame_count);

    for (frame_index, samples) in data.chunks_mut(channels).enumerate() {
        let frame = state
            .device_frames
            .get(frame_index)
            .copied()
            .unwrap_or([0.0, 0.0]);
        write_frame_f32(samples, frame);
    }
}

fn write_output_data_i16(
    data: &mut [i16],
    channels: usize,
    shared: &Arc<Mutex<NativePreviewSharedState>>,
) {
    if channels == 0 {
        data.fill(0);
        return;
    }

    let frame_count = data.len() / channels;
    let Ok(mut state) = shared.lock() else {
        data.fill(0);
        return;
    };
    state.prepare_device_frames(frame_count);

    for (frame_index, samples) in data.chunks_mut(channels).enumerate() {
        let frame = state
            .device_frames
            .get(frame_index)
            .copied()
            .unwrap_or([0.0, 0.0]);
        write_frame_i16(samples, frame);
    }
}

fn write_output_data_u16(
    data: &mut [u16],
    channels: usize,
    shared: &Arc<Mutex<NativePreviewSharedState>>,
) {
    if channels == 0 {
        data.fill(u16::MIN);
        return;
    }

    let frame_count = data.len() / channels;
    let Ok(mut state) = shared.lock() else {
        data.fill(u16::MIN);
        return;
    };
    state.prepare_device_frames(frame_count);

    for (frame_index, samples) in data.chunks_mut(channels).enumerate() {
        let frame = state
            .device_frames
            .get(frame_index)
            .copied()
            .unwrap_or([0.0, 0.0]);
        write_frame_u16(samples, frame);
    }
}

fn write_frame_f32(samples: &mut [f32], frame: StereoFrame) {
    let channel_count = samples.len();
    for (channel_index, sample) in samples.iter_mut().enumerate() {
        *sample = channel_value(frame, channel_index, channel_count);
    }
}

fn write_frame_i16(samples: &mut [i16], frame: StereoFrame) {
    let channel_count = samples.len();
    for (channel_index, sample) in samples.iter_mut().enumerate() {
        let value = channel_value(frame, channel_index, channel_count).clamp(-1.0, 1.0);
        *sample = (value * i16::MAX as f32) as i16;
    }
}

fn write_frame_u16(samples: &mut [u16], frame: StereoFrame) {
    let channel_count = samples.len();
    for (channel_index, sample) in samples.iter_mut().enumerate() {
        let value = channel_value(frame, channel_index, channel_count).clamp(-1.0, 1.0);
        *sample = (((value * 0.5) + 0.5) * u16::MAX as f32) as u16;
    }
}

fn channel_value(frame: StereoFrame, channel_index: usize, channel_count: usize) -> f32 {
    let mono = (frame[0] + frame[1]) * 0.5;

    match channel_count {
        0 => 0.0,
        1 => mono,
        _ => match channel_index {
            0 => frame[0],
            1 => frame[1],
            _ => mono,
        },
    }
}

fn handle_stream_error(error: cpal::StreamError, shared: &Arc<Mutex<NativePreviewSharedState>>) {
    if let Ok(mut state) = shared.lock() {
        state
            .runtime
            .set_runtime_warning(format!("Preview audio stream error: {error}"));
    }
}

impl Default for NativePreviewBackend {
    fn default() -> Self {
        Self::with_prepared_audio_cache(PreparedAudioCache::default())
    }
}
