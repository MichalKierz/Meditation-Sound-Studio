use crate::{app_state::AppState, last_state_snapshot::LastStateSnapshot, storage_repository};
use audio_io::{inspect_audio_file, supported_audio_extensions, PreparedAudioScope};
use session_schema::{ImportedAudioFile, LoopSettings};
use std::path::PathBuf;
use tauri::async_runtime;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::{DialogExt, FilePath};

#[tauri::command]
pub fn get_last_state_snapshot(app: AppHandle) -> Result<LastStateSnapshot, String> {
    storage_repository::last_state_snapshot(&app)
}

#[tauri::command]
pub fn get_bootstrap_warnings(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    state.bootstrap_warnings()
}

#[tauri::command]
pub async fn pick_subliminal_audio_file(
    app: AppHandle,
) -> Result<Option<ImportedAudioFile>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Import Audio Loop")
        .add_filter("Audio Files", supported_audio_extensions())
        .blocking_pick_file();

    let Some(path) = into_path(picked)? else {
        return Ok(None);
    };

    async_runtime::spawn_blocking(move || inspect_audio_file(&path))
        .await
        .map_err(|error| error.to_string())?
        .map(Some)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub async fn prewarm_subliminal_audio_source(
    state: State<'_, AppState>,
    source: ImportedAudioFile,
    mut loop_settings: LoopSettings,
    sample_rate: u32,
    session_id: String,
    layer_id: String,
) -> Result<(), String> {
    loop_settings.enabled = true;

    let cache = state.prepared_audio_cache.clone();

    async_runtime::spawn_blocking(move || {
        cache.prepare(
            PreparedAudioScope::new(session_id, layer_id),
            &source,
            &loop_settings,
            sample_rate,
        )
    })
    .await
    .map_err(|error| error.to_string())?
    .map(|_| ())
    .map_err(|error| error.to_string())
}

fn into_path(path: Option<FilePath>) -> Result<Option<PathBuf>, String> {
    path.map(|selected| selected.into_path().map_err(|error| error.to_string()))
        .transpose()
}
