use session_schema::{LayerContent, Session};
use std::{
    env,
    path::{Path, PathBuf},
};
use tauri::AppHandle;

const PORTABLE_BIN_FOLDER_NAME: &str = "bin";
const CONFIG_FOLDER_NAME: &str = "config";
const EXPORTS_FOLDER_NAME: &str = "exported";
const PRESETS_FOLDER_NAME: &str = "presets";
const WEBVIEW2_FOLDER_NAME: &str = "webview2";

pub fn resolve_portable_root() -> Result<PathBuf, String> {
    let executable_path = env::current_exe()
        .map_err(|_| String::from("failed to resolve current executable path"))?;

    let executable_directory = executable_path
        .parent()
        .ok_or_else(|| String::from("failed to resolve current executable directory"))?;

    Ok(resolve_portable_root_from_executable_dir(
        executable_directory,
    ))
}

pub fn resolve_state_root(_app: &AppHandle) -> Result<PathBuf, String> {
    Ok(resolve_portable_root()?.join(CONFIG_FOLDER_NAME))
}

pub fn resolve_exports_root(_app: &AppHandle) -> Result<PathBuf, String> {
    Ok(resolve_portable_root()?.join(EXPORTS_FOLDER_NAME))
}

pub fn resolve_preset_root(_app: &AppHandle) -> Result<PathBuf, String> {
    Ok(resolve_portable_root()?.join(PRESETS_FOLDER_NAME))
}

pub fn resolve_webview_data_root() -> Result<PathBuf, String> {
    Ok(resolve_portable_root()?
        .join(CONFIG_FOLDER_NAME)
        .join(WEBVIEW2_FOLDER_NAME))
}

pub fn sanitize_session_paths_for_portable(
    app: &AppHandle,
    session: &mut Session,
) -> Result<(), String> {
    if should_ignore_configured_export_directory(app, &session.export.output_directory)? {
        session.export.output_directory.clear();
    }

    for layer in &mut session.layers {
        if let LayerContent::Subliminal(settings) = &mut layer.content {
            settings.loop_settings.enabled = true;
            settings.volume_trim_db = 0.0;
        }
    }

    Ok(())
}

pub fn should_ignore_configured_export_directory(
    app: &AppHandle,
    configured_directory: &str,
) -> Result<bool, String> {
    let configured_directory = configured_directory.trim();

    if configured_directory.is_empty() {
        return Ok(false);
    }

    if is_appdata_path(configured_directory) {
        return Ok(true);
    }

    let default_exports_root = resolve_exports_root(app)?;

    Ok(paths_equal_text(
        configured_directory,
        &default_exports_root.to_string_lossy(),
    ))
}

fn resolve_portable_root_from_executable_dir(executable_directory: &Path) -> PathBuf {
    let is_bin_directory = executable_directory
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.eq_ignore_ascii_case(PORTABLE_BIN_FOLDER_NAME));

    if is_bin_directory {
        return executable_directory
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| executable_directory.to_path_buf());
    }

    executable_directory.to_path_buf()
}

fn is_appdata_path(path: &str) -> bool {
    normalize_path_text(path).contains("\\appdata\\")
}

fn paths_equal_text(left: &str, right: &str) -> bool {
    normalize_path_text(left) == normalize_path_text(right)
}

fn normalize_path_text(path: &str) -> String {
    path.trim()
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn portable_root_stays_at_executable_directory_when_binary_is_already_at_root() {
        assert_eq!(
            resolve_portable_root_from_executable_dir(Path::new("D:\\portable")),
            PathBuf::from("D:\\portable")
        );
    }

    #[test]
    fn portable_root_moves_one_level_up_when_executable_is_inside_bin() {
        assert_eq!(
            resolve_portable_root_from_executable_dir(Path::new("D:\\portable\\bin")),
            PathBuf::from("D:\\portable")
        );
    }

    #[test]
    fn portable_layout_exposes_config_exported_presets_and_webview_folders() {
        let portable_root = Path::new("D:\\portable");

        assert_eq!(
            portable_root.join(CONFIG_FOLDER_NAME),
            PathBuf::from("D:\\portable\\config")
        );
        assert_eq!(
            portable_root.join(EXPORTS_FOLDER_NAME),
            PathBuf::from("D:\\portable\\exported")
        );
        assert_eq!(
            portable_root.join(PRESETS_FOLDER_NAME),
            PathBuf::from("D:\\portable\\presets")
        );
        assert_eq!(
            portable_root.join(CONFIG_FOLDER_NAME).join(WEBVIEW2_FOLDER_NAME),
            PathBuf::from("D:\\portable\\config\\webview2")
        );
    }

    #[test]
    fn appdata_paths_are_rejected() {
        assert!(is_appdata_path(
            "C:\\Users\\micha\\AppData\\Local\\com.meditation.soundstudio\\exported"
        ));
    }

    #[test]
    fn path_text_compare_ignores_slash_style_trailing_slash_and_case() {
        assert!(paths_equal_text(
            "D:/Portable/exported/",
            "d:\\portable\\exported"
        ));
    }
}
