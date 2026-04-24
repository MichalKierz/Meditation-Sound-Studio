mod binaural;
mod context;
mod filters;
mod meter;
mod mix;
mod modulation;
mod noise;
mod render;
mod rng;
mod runtime;
mod safety;
mod seed;
mod smoothing;
mod subliminal;

pub use audio_io::PreparedAudioCache;
pub use context::SessionRenderContext;
pub use meter::{meter_snapshot, MeterSnapshot};
pub use mix::{
    audible_layer_count, layer_is_audible, mix_stereo_buffers, normalized_gain, session_has_solo,
    MixError,
};
pub use render::{
    probe_session_render, probe_session_render_with_context, render_session,
    render_session_with_context, LayerFailurePolicy, SessionRenderError, SessionRenderOptions,
    SessionRenderReport, SessionRenderWarning,
};
pub use runtime::{RuntimeSessionRenderer, RuntimeSessionSummary};

pub type StereoFrame = [f32; 2];
