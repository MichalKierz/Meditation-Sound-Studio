use crate::app_state::AppState;
use audio_preview::PreviewSnapshot;
use tauri::async_runtime;
use tauri::State;

#[tauri::command]
pub fn get_preview_snapshot(state: State<'_, AppState>) -> Result<PreviewSnapshot, String> {
    let mut preview = state
        .preview
        .lock()
        .map_err(|_| String::from("Preview engine lock was poisoned."))?;

    Ok(preview.snapshot())
}

#[tauri::command]
pub async fn start_preview(state: State<'_, AppState>) -> Result<PreviewSnapshot, String> {
    let session_prewarm = state.session_prewarm.clone();
    async_runtime::spawn_blocking(move || session_prewarm.wait_for_latest_generation())
        .await
        .map_err(|error| error.to_string())??;

    let mut preview = state
        .preview
        .lock()
        .map_err(|_| String::from("Preview engine lock was poisoned."))?;

    preview.start().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn pause_preview(state: State<'_, AppState>) -> Result<PreviewSnapshot, String> {
    let mut preview = state
        .preview
        .lock()
        .map_err(|_| String::from("Preview engine lock was poisoned."))?;

    preview.pause().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn stop_preview(state: State<'_, AppState>) -> Result<PreviewSnapshot, String> {
    let mut preview = state
        .preview
        .lock()
        .map_err(|_| String::from("Preview engine lock was poisoned."))?;

    Ok(preview.stop())
}
