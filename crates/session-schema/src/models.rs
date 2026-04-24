use serde::{Deserialize, Serialize};

pub const DEFAULT_SAMPLE_RATE: u32 = 48_000;
pub const DEFAULT_PROJECT_NAME: &str = "Night Session";

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ExportFormat {
    Mp3,
    Wav,
    Aiff,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Session {
    pub id: String,
    pub name: String,
    pub sample_rate: u32,
    pub preview_gain: f32,
    pub preview: PreviewSettings,
    pub master: MasterBus,
    pub export: ExportSettings,
    pub layers: Vec<Layer>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct PreviewSettings {
    pub safe_gain: f32,
    pub continuous: bool,
    pub auto_refresh_on_change: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct MasterBus {
    pub gain: f32,
    pub limiter_enabled: bool,
    pub soft_clip_drive: f32,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ExportSettings {
    pub format: ExportFormat,
    pub bitrate_kbps: u32,
    pub duration_minutes: u32,
    pub file_stem: String,
    pub output_directory: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Layer {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    pub mute: bool,
    pub solo: bool,
    pub bypass: bool,
    pub gain: f32,
    #[serde(flatten)]
    pub content: LayerContent,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum LayerContent {
    Noise(NoiseLayerSettings),
    Binaural(BinauralLayerSettings),
    Subliminal(SubliminalLayerSettings),
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct NoiseLayerSettings {
    pub preset_id: String,
    pub alpha: f32,
    pub tilt: f32,
    pub low_cut_hz: u32,
    pub high_cut_hz: u32,
    pub stereo_width: f32,
    pub movement_amount: f32,
    pub wobble: WobbleSettings,
    pub brainwave: BrainwaveModulation,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct BinauralLayerSettings {
    pub preset_id: String,
    pub carrier_frequency_hz: f32,
    pub beat_frequency_hz: f32,
    pub isochronic_depth: f32,
    pub harmonics_amount: f32,
    #[serde(default = "default_binaural_stereo_spread")]
    pub stereo_spread: f32,
    #[serde(default = "default_binaural_phase_offset")]
    pub phase_offset_degrees: f32,
    #[serde(default = "default_binaural_drift_rate")]
    pub drift_rate_hz: f32,
    #[serde(default = "default_binaural_drift_depth")]
    pub drift_depth: f32,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct SubliminalLayerSettings {
    pub preset_id: Option<String>,
    pub source: Option<ImportedAudioFile>,
    pub loop_settings: LoopSettings,
    pub playback_rate: f32,
    pub volume_trim_db: f32,
    pub stereo_width: f32,
    pub pan: f32,
    pub wobble: WobbleSettings,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ImportedAudioFile {
    pub source_path: String,
    pub file_name: String,
    pub file_size_bytes: u64,
    pub container: String,
    pub codec: String,
    pub channels: u16,
    pub sample_rate: u32,
    pub frame_count: u64,
    pub duration_seconds: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct LoopSettings {
    pub enabled: bool,
    pub crossfade_ms: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct WobbleSettings {
    pub enabled: bool,
    pub rate_hz: f32,
    pub depth: f32,
    pub phase_offset_degrees: f32,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct BrainwaveModulation {
    pub enabled: bool,
    pub rate_hz: f32,
    pub depth: f32,
    pub phase_offset_degrees: f32,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct ValidationIssue {
    pub path: String,
    pub message: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct NoisePresetDefinition {
    pub id: String,
    pub name: String,
    pub description: String,
    pub accent_hex: String,
    pub settings: NoiseLayerSettings,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct BinauralPresetDefinition {
    pub id: String,
    pub name: String,
    pub description: String,
    pub accent_hex: String,
    pub settings: BinauralLayerSettings,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct SubliminalPresetDefinition {
    pub id: String,
    pub name: String,
    pub description: String,
    pub accent_hex: String,
    pub settings: SubliminalLayerSettings,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct SessionTemplateSummary {
    pub id: String,
    pub name: String,
    pub description: String,
    pub accent_hex: String,
    pub recommended_duration_minutes: u32,
    pub tags: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct PresetCatalog {
    pub noise_presets: Vec<NoisePresetDefinition>,
    pub binaural_presets: Vec<BinauralPresetDefinition>,
    pub subliminal_presets: Vec<SubliminalPresetDefinition>,
    pub session_templates: Vec<SessionTemplateSummary>,
}

fn default_binaural_stereo_spread() -> f32 {
    100.0
}

fn default_binaural_phase_offset() -> f32 {
    0.0
}

fn default_binaural_drift_rate() -> f32 {
    0.4
}

fn default_binaural_drift_depth() -> f32 {
    0.0
}
