export type PreviewStatus = "stopped" | "running" | "paused";

export interface PreviewSnapshot {
  status: PreviewStatus;
  continuous: boolean;
  active_layer_count: number;
  rendered_layer_count: number;
  meter: MeterSnapshot;
  warnings: string[];
  session_id: string | null;
  refresh_pending: boolean;
}

export interface MeterSnapshot {
  peak_left: number;
  peak_right: number;
  rms_left: number;
  rms_right: number;
}

export type ExportStatus =
  | "idle"
  | "running"
  | "cancelling"
  | "completed"
  | "failed"
  | "cancelled";

export interface ExportSnapshot {
  status: ExportStatus;
  output_path: string | null;
  format: ExportSettings["format"] | null;
  progress_percent: number;
  processed_frames: number;
  total_frames: number;
  meter: MeterSnapshot;
  active_layer_count: number;
  rendered_layer_count: number;
  skipped_layer_count: number;
  warnings: string[];
  error_message: string | null;
}

export interface Session {
  id: string;
  name: string;
  sample_rate: number;
  preview_gain: number;
  preview: PreviewSettings;
  master: MasterBus;
  export: ExportSettings;
  layers: Layer[];
}

export interface PreviewSettings {
  safe_gain: number;
  continuous: boolean;
  auto_refresh_on_change: boolean;
}

export interface MasterBus {
  gain: number;
  limiter_enabled: boolean;
  soft_clip_drive: number;
}

export interface ExportSettings {
  format: "mp3" | "wav" | "aiff";
  bitrate_kbps: number;
  duration_minutes: number;
  file_stem: string;
  output_directory: string;
}

export interface NoiseLayerSettings {
  preset_id: string;
  alpha: number;
  tilt: number;
  low_cut_hz: number;
  high_cut_hz: number;
  stereo_width: number;
  movement_amount: number;
  wobble: WobbleSettings;
  brainwave: BrainwaveModulation;
}

export interface BinauralLayerSettings {
  preset_id: string;
  carrier_frequency_hz: number;
  beat_frequency_hz: number;
  isochronic_depth: number;
  harmonics_amount: number;
  stereo_spread: number;
  phase_offset_degrees: number;
  drift_rate_hz: number;
  drift_depth: number;
}

export interface SubliminalLayerSettings {
  preset_id: string | null;
  source: ImportedAudioFile | null;
  loop_settings: LoopSettings;
  playback_rate: number;
  volume_trim_db: number;
  stereo_width: number;
  pan: number;
  wobble: WobbleSettings;
}

export interface ImportedAudioFile {
  source_path: string;
  file_name: string;
  file_size_bytes: number;
  container: string;
  codec: string;
  channels: number;
  sample_rate: number;
  frame_count: number;
  duration_seconds: number;
}

export interface LoopSettings {
  enabled: boolean;
  crossfade_ms: number;
}

interface LayerBase {
  id: string;
  name: string;
  enabled: boolean;
  mute: boolean;
  solo: boolean;
  bypass: boolean;
  gain: number;
}

export interface NoiseLayer extends LayerBase, NoiseLayerSettings {
  kind: "noise";
}

export interface BinauralLayer extends LayerBase, BinauralLayerSettings {
  kind: "binaural";
}

export interface SubliminalLayer extends LayerBase, SubliminalLayerSettings {
  kind: "subliminal";
}

export interface WobbleSettings {
  enabled: boolean;
  rate_hz: number;
  depth: number;
  phase_offset_degrees: number;
}

export interface BrainwaveModulation {
  enabled: boolean;
  rate_hz: number;
  depth: number;
  phase_offset_degrees: number;
}

export interface NoisePresetDefinition {
  id: string;
  name: string;
  description: string;
  accent_hex: string;
  settings: NoiseLayerSettings;
}

export interface BinauralPresetDefinition {
  id: string;
  name: string;
  description: string;
  accent_hex: string;
  settings: BinauralLayerSettings;
}

export interface SubliminalPresetDefinition {
  id: string;
  name: string;
  description: string;
  accent_hex: string;
  settings: SubliminalLayerSettings;
}

export interface SessionTemplateSummary {
  id: string;
  name: string;
  description: string;
  accent_hex: string;
  recommended_duration_minutes: number;
  tags: string[];
}

export interface PresetCatalog {
  noise_presets: NoisePresetDefinition[];
  binaural_presets: BinauralPresetDefinition[];
  subliminal_presets: SubliminalPresetDefinition[];
  session_templates: SessionTemplateSummary[];
}

export interface LastStateSnapshot {
  last_state_exists: boolean;
  last_state_updated_at_epoch_ms: number | null;
}

export type ProjectStorageSnapshot = LastStateSnapshot;

export type Layer = NoiseLayer | BinauralLayer | SubliminalLayer;
export type LayerFlag = "enabled" | "mute" | "solo" | "bypass";
export type LayerPresetDefinition =
  | NoisePresetDefinition
  | BinauralPresetDefinition
  | SubliminalPresetDefinition;

export function getLayerKindLabel(kind: Layer["kind"]): string {
  switch (kind) {
    case "noise":
      return "Noise";
    case "binaural":
      return "Binaural";
    case "subliminal":
      return "Subliminal";
  }
}
