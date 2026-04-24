import { invoke } from "@tauri-apps/api/core";
import type {
  ExportSnapshot,
  ImportedAudioFile,
  LoopSettings,
  Layer,
  PresetCatalog,
  PreviewSnapshot,
  LastStateSnapshot,
  Session,
} from "../types/session";

export function fetchDefaultSession() {
  return invoke<Session>("get_default_session");
}

export function fetchCurrentSession() {
  return invoke<Session>("load_current_session");
}

export function fetchPresetCatalog() {
  return invoke<PresetCatalog>("get_preset_catalog");
}

export interface SavedPresetCatalog {
  preset_id: string;
  catalog: PresetCatalog;
}

export function saveLayerPreset(layer: Layer, presetName: string) {
  return invoke<SavedPresetCatalog | null>("save_layer_preset", {
    layer,
    presetName,
  });
}

export function applySessionTemplate(templateId: string) {
  return invoke<Session>("apply_session_template", { templateId });
}

export function persistSession(session: Session) {
  return invoke<Session>("replace_session", { session });
}

export function fetchPreviewSnapshot() {
  return invoke<PreviewSnapshot>("get_preview_snapshot");
}

export function requestPreviewStart() {
  return invoke<PreviewSnapshot>("start_preview");
}

export function requestPreviewPause() {
  return invoke<PreviewSnapshot>("pause_preview");
}

export function requestPreviewStop() {
  return invoke<PreviewSnapshot>("stop_preview");
}

export function fetchExportSnapshot() {
  return invoke<ExportSnapshot>("get_export_snapshot");
}

export function fetchDefaultExportDirectory() {
  return invoke<string>("get_default_export_directory");
}

export function pickExportDirectory(currentDirectory?: string) {
  return invoke<string | null>("pick_export_directory", {
    currentDirectory: currentDirectory ?? null,
  });
}

export function requestExportStart() {
  return invoke<ExportSnapshot>("start_export_render");
}

export function requestExportCancel() {
  return invoke<ExportSnapshot>("cancel_export_render");
}

export function fetchLastStateSnapshot() {
  return invoke<LastStateSnapshot>("get_last_state_snapshot");
}

export function fetchBootstrapWarnings() {
  return invoke<string[]>("get_bootstrap_warnings");
}

export function pickSubliminalAudioFile() {
  return invoke<ImportedAudioFile | null>("pick_subliminal_audio_file");
}

export function prewarmSubliminalAudioSource(args: {
  source: ImportedAudioFile;
  loopSettings: LoopSettings;
  sampleRate: number;
  sessionId: string;
  layerId: string;
}) {
  return invoke<void>("prewarm_subliminal_audio_source", {
    source: args.source,
    loopSettings: args.loopSettings,
    sampleRate: args.sampleRate,
    sessionId: args.sessionId,
    layerId: args.layerId,
  });
}
