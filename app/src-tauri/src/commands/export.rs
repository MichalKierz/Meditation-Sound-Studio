use crate::{app_paths, app_state::AppState};
use exporter::{ExportRequest, ExportSnapshot};
use session_schema::{ExportFormat, Session};
use std::path::PathBuf;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub fn get_export_snapshot(state: State<'_, AppState>) -> Result<ExportSnapshot, String> {
    let mut export = state
        .export
        .lock()
        .map_err(|_| String::from("Export controller lock was poisoned."))?;

    Ok(export.snapshot())
}

#[tauri::command]
pub fn get_default_export_directory(app: AppHandle) -> Result<String, String> {
    Ok(resolve_default_export_directory(&app)?.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn pick_export_directory(
    app: AppHandle,
    current_directory: Option<String>,
) -> Result<Option<String>, String> {
    let mut dialog = app.dialog().file().set_title("Choose Export Folder");
    let current_directory = current_directory
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());

    if let Some(directory) = current_directory {
        if app_paths::should_ignore_configured_export_directory(&app, directory)? {
            dialog = dialog.set_directory(resolve_default_export_directory(&app)?);
        } else {
            dialog = dialog.set_directory(directory);
        }
    } else {
        dialog = dialog.set_directory(resolve_default_export_directory(&app)?);
    }

    dialog
        .blocking_pick_folder()
        .map(|selected| {
            selected
                .into_path()
                .map(|path| path.to_string_lossy().to_string())
                .map_err(|error| error.to_string())
        })
        .transpose()
}

#[tauri::command]
pub async fn start_export_render(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ExportSnapshot, String> {
    let session = state.current_session()?;
    let output_path = resolve_export_output_path(&app, &session)?;

    let mut export = state
        .export
        .lock()
        .map_err(|_| String::from("Export controller lock was poisoned."))?;
    export
        .start(ExportRequest {
            output_path: output_path.to_string_lossy().to_string(),
            overwrite: true,
            session,
        })
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn cancel_export_render(state: State<'_, AppState>) -> Result<ExportSnapshot, String> {
    let mut export = state
        .export
        .lock()
        .map_err(|_| String::from("Export controller lock was poisoned."))?;

    Ok(export.cancel())
}

fn resolve_export_output_path(app: &AppHandle, session: &Session) -> Result<PathBuf, String> {
    let directory = resolve_effective_export_directory(app, &session.export.output_directory)?;
    Ok(directory.join(suggested_export_file_name(session)))
}

fn resolve_effective_export_directory(
    app: &AppHandle,
    configured_directory: &str,
) -> Result<PathBuf, String> {
    if !configured_directory.trim().is_empty()
        && !app_paths::should_ignore_configured_export_directory(app, configured_directory)?
    {
        return Ok(PathBuf::from(configured_directory));
    }

    resolve_default_export_directory(app)
}

fn resolve_default_export_directory(app: &AppHandle) -> Result<PathBuf, String> {
    app_paths::resolve_exports_root(app)
}

fn suggested_export_file_name(session: &Session) -> String {
    let base = sanitize_file_stem(&session.export.file_stem, &session.name);
    format!("{base}.{}", export_extension(&session.export.format))
}

fn export_extension(format: &ExportFormat) -> &'static str {
    match format {
        ExportFormat::Mp3 => "mp3",
        ExportFormat::Wav => "wav",
        ExportFormat::Aiff => "aiff",
    }
}

fn sanitize_file_stem(file_stem: &str, session_name: &str) -> String {
    let raw = if file_stem.trim().is_empty() {
        if session_name.trim().is_empty() {
            "track"
        } else {
            session_name.trim()
        }
    } else {
        file_stem.trim()
    };

    let sanitized = raw
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() || matches!(character, '-' | '_') {
                character
            } else {
                '-'
            }
        })
        .collect::<String>()
        .trim_matches('-')
        .to_owned();

    if sanitized.is_empty() {
        String::from("track")
    } else {
        sanitized
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn export_extension_matches_all_supported_formats() {
        assert_eq!(export_extension(&ExportFormat::Mp3), "mp3");
        assert_eq!(export_extension(&ExportFormat::Wav), "wav");
        assert_eq!(export_extension(&ExportFormat::Aiff), "aiff");
    }

    #[test]
    fn sanitize_file_stem_normalizes_spaces_and_symbols() {
        assert_eq!(
            sanitize_file_stem(" Deep Sleep / Night ", "Ignored"),
            "Deep-Sleep---Night"
        );
    }

    #[test]
    fn configured_directory_overrides_default() {
        let resolved = resolve_effective_export_directory_path(
            Path::new("D:\\portable"),
            "D:\\custom-exports",
        );

        assert_eq!(resolved, PathBuf::from("D:\\custom-exports"));
    }

    #[test]
    fn empty_configured_directory_uses_default_exports_folder() {
        let resolved = resolve_effective_export_directory_path(Path::new("D:\\portable"), "");

        assert_eq!(resolved, PathBuf::from("D:\\portable\\exported"));
    }

    #[test]
    fn appdata_configured_directory_uses_default_exports_folder() {
        let resolved = resolve_effective_export_directory_path(
            Path::new("D:\\portable"),
            "C:\\Users\\micha\\AppData\\Local\\com.meditation.soundstudio\\exported",
        );

        assert_eq!(resolved, PathBuf::from("D:\\portable\\exported"));
    }

    #[test]
    fn sanitize_file_stem_uses_track_for_empty_values() {
        assert_eq!(sanitize_file_stem("", ""), "track");
    }

    fn resolve_effective_export_directory_path(
        executable_directory: &Path,
        configured_directory: &str,
    ) -> PathBuf {
        let configured_directory = configured_directory.trim();
        if !configured_directory.is_empty()
            && !configured_directory
                .replace('/', "\\")
                .to_ascii_lowercase()
                .contains("\\appdata\\")
        {
            return PathBuf::from(configured_directory);
        }

        executable_directory.join("exported")
    }
}
