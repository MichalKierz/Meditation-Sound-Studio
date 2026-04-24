use crate::{app_paths, app_state::AppState, preset_repository, storage_repository};
use session_schema::{session_from_template, Layer, PresetCatalog, Session, ValidationIssue};
use tauri::{AppHandle, State};

#[tauri::command]
pub fn get_default_session() -> Session {
    Session::blank_creator_session()
}

#[tauri::command]
pub fn load_current_session(state: State<'_, AppState>) -> Result<Session, String> {
    state.current_session()
}

#[tauri::command]
pub fn get_preset_catalog(app: AppHandle) -> Result<PresetCatalog, String> {
    preset_repository::load_preset_catalog(&app)
}

#[tauri::command]
pub fn save_layer_preset(
    layer: Layer,
    preset_name: String,
    app: AppHandle,
) -> Result<Option<preset_repository::SavedPresetCatalog>, String> {
    preset_repository::save_layer_preset(&app, &layer, &preset_name)
}

#[tauri::command]
pub fn apply_session_template(
    template_id: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Session, String> {
    let mut session = session_from_template(&template_id)
        .ok_or_else(|| format!("Unknown session template '{template_id}'."))?;

    app_paths::sanitize_session_paths_for_portable(&app, &mut session)?;

    state
        .replace_session(session.clone())
        .map_err(format_validation_issues)?;
    storage_repository::save_last_state(&app, &session)?;

    Ok(session)
}

#[tauri::command]
pub fn replace_session(
    mut session: Session,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Session, String> {
    app_paths::sanitize_session_paths_for_portable(&app, &mut session)?;

    state
        .replace_session(session.clone())
        .map_err(format_validation_issues)?;
    storage_repository::save_last_state(&app, &session)?;
    Ok(session)
}

fn format_validation_issues(issues: Vec<ValidationIssue>) -> String {
    issues
        .into_iter()
        .map(|issue| format!("{}: {}", issue.path, issue.message))
        .collect::<Vec<_>>()
        .join(" | ")
}
