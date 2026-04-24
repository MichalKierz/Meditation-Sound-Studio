use crate::{app_paths, last_state_snapshot::LastStateSnapshot};
use session_schema::Session;
use std::{
    fs, io,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::AppHandle;

const LAST_STATE_FILE_NAME: &str = "last-state.json";

const STARTUP_WARNING_APP_STATE_UNAVAILABLE: &str =
    "startup warning: local state directory is unavailable";
const STARTUP_WARNING_LAST_STATE_SKIPPED: &str =
    "startup warning: local last state was skipped";
const STARTUP_WARNING_LAST_STATE_QUARANTINE_FAILED: &str =
    "startup warning: local last state could not be quarantined";

#[derive(Debug, Default)]
pub struct StartupRecoveryReport {
    pub restored_state: Option<Session>,
    pub warnings: Vec<String>,
}

pub fn recover_startup_state(app: &AppHandle) -> StartupRecoveryReport {
    let mut report = StartupRecoveryReport::default();
    report.restored_state = recover_last_state(app, &mut report.warnings);
    report
}

pub fn save_last_state(app: &AppHandle, state: &Session) -> Result<LastStateSnapshot, String> {
    let last_state_path = last_state_path(app)?;
    save_last_state_to_path(&last_state_path, state)
}

pub fn last_state_snapshot(app: &AppHandle) -> Result<LastStateSnapshot, String> {
    let last_state_path = last_state_path(app)?;
    last_state_snapshot_from_path(&last_state_path)
}

fn save_last_state_to_path(
    last_state_path: &Path,
    state: &Session,
) -> Result<LastStateSnapshot, String> {
    state.validate().map_err(format_validation_issues)?;
    let payload = serde_json::to_string_pretty(state)
        .map_err(|_| String::from("failed to serialize application state"))?;

    if let Some(parent) = last_state_path.parent() {
        fs::create_dir_all(parent).map_err(classify_state_storage_directory_error)?;
    }

    fs::write(last_state_path, payload).map_err(classify_last_state_write_error)?;
    last_state_snapshot_from_path(last_state_path)
}

fn load_last_state_from_path(last_state_path: &Path) -> Result<Option<Session>, String> {
    if !file_exists(last_state_path)
        .map_err(|error| classify_state_read_error(last_state_path, &error))?
    {
        return Ok(None);
    }

    load_state_from_path(last_state_path).map(Some)
}

fn last_state_snapshot_from_path(last_state_path: &Path) -> Result<LastStateSnapshot, String> {
    if !file_exists(last_state_path).map_err(classify_last_state_metadata_error)? {
        return Ok(LastStateSnapshot::from_last_state(false, None));
    }

    let metadata = fs::metadata(last_state_path).map_err(classify_last_state_metadata_error)?;
    let updated_at = metadata
        .modified()
        .ok()
        .and_then(|timestamp| timestamp.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64);

    Ok(LastStateSnapshot::from_last_state(true, updated_at))
}

fn last_state_path(app: &AppHandle) -> Result<PathBuf, String> {
    let state_dir = app_paths::resolve_state_root(app)?;

    Ok(last_state_path_from_state_dir(&state_dir))
}

fn last_state_path_from_state_dir(state_dir: &Path) -> PathBuf {
    state_dir.join(LAST_STATE_FILE_NAME)
}


fn load_state_from_path(path: &Path) -> Result<Session, String> {
    let raw = fs::read_to_string(path).map_err(|error| classify_state_read_error(path, &error))?;
    let state: Session =
        serde_json::from_str(&raw).map_err(|_| classify_state_parse_error(path))?;

    state.validate().map_err(format_validation_issues)?;
    Ok(state)
}

fn file_exists(path: &Path) -> Result<bool, io::Error> {
    match fs::metadata(path) {
        Ok(_) => Ok(true),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

fn format_validation_issues(issues: Vec<session_schema::ValidationIssue>) -> String {
    issues
        .into_iter()
        .map(|issue| format!("{}: {}", issue.path, issue.message))
        .collect::<Vec<_>>()
        .join(" | ")
}

fn classify_state_storage_directory_error(error: io::Error) -> String {
    match error.kind() {
        io::ErrorKind::PermissionDenied => String::from("local state directory is not writable"),
        _ => String::from("failed to prepare local state directory"),
    }
}

fn classify_last_state_write_error(error: io::Error) -> String {
    match error.kind() {
        io::ErrorKind::PermissionDenied => {
            String::from("local last state storage is not writable")
        }
        io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => {
            String::from("local last state storage is full")
        }
        _ => String::from("failed to write local last state"),
    }
}

fn classify_last_state_metadata_error(error: io::Error) -> String {
    match error.kind() {
        io::ErrorKind::PermissionDenied => {
            String::from("local last state metadata is not readable")
        }
        _ => String::from("failed to read local last state metadata"),
    }
}

fn classify_state_read_error(path: &Path, error: &io::Error) -> String {
    if path
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.eq_ignore_ascii_case(LAST_STATE_FILE_NAME))
    {
        return classify_last_state_read_error(error);
    }

    match error.kind() {
        io::ErrorKind::NotFound => String::from("legacy session file does not exist"),
        io::ErrorKind::PermissionDenied => String::from("legacy session file access was denied"),
        _ => String::from("failed to read legacy session file"),
    }
}

fn classify_last_state_read_error(error: &io::Error) -> String {
    match error.kind() {
        io::ErrorKind::PermissionDenied => String::from("local last state is not readable"),
        _ => String::from("failed to read local last state"),
    }
}

fn classify_state_parse_error(path: &Path) -> String {
    if path
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.eq_ignore_ascii_case(LAST_STATE_FILE_NAME))
    {
        return String::from("local last state is invalid");
    }

    String::from("legacy session file is invalid")
}

fn recover_last_state(app: &AppHandle, warnings: &mut Vec<String>) -> Option<Session> {
    let last_state_path = match last_state_path(app) {
        Ok(path) => path,
        Err(error) => {
            log::warn!("failed to resolve local last-state path during startup: {error}");
            push_startup_warning(warnings, startup_warning_for_last_state_error(&error));
            return None;
        }
    };

    recover_last_state_from_path(&last_state_path, warnings)
}

fn recover_last_state_from_path(last_state_path: &Path, warnings: &mut Vec<String>) -> Option<Session> {
    match load_last_state_from_path(last_state_path) {
        Ok(state) => state,
        Err(error) => {
            log::warn!("failed to restore local last state during startup: {error}");
            push_startup_warning(warnings, startup_warning_for_last_state_error(&error));

            if should_quarantine_after_startup_error(&error) {
                if let Err(quarantine_error) = quarantine_local_state_file(last_state_path) {
                    log::warn!(
                        "failed to quarantine broken local last state '{}': {quarantine_error}",
                        last_state_path.display()
                    );
                    push_startup_warning(warnings, STARTUP_WARNING_LAST_STATE_QUARANTINE_FAILED);
                }
            }

            None
        }
    }
}


fn startup_warning_for_last_state_error(error: &str) -> &'static str {
    if error == "failed to resolve current executable path" {
        return STARTUP_WARNING_APP_STATE_UNAVAILABLE;
    }

    STARTUP_WARNING_LAST_STATE_SKIPPED
}

fn should_quarantine_after_startup_error(error: &str) -> bool {
    error != "failed to resolve current executable path"
}

fn quarantine_local_state_file(path: &Path) -> Result<(), io::Error> {
    for attempt in 0..8 {
        let quarantine_path = quarantine_target_path(path, attempt);
        match fs::rename(path, &quarantine_path) {
            Ok(()) => return Ok(()),
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error),
        }
    }

    Err(io::Error::new(
        io::ErrorKind::AlreadyExists,
        "failed to allocate a unique quarantine path",
    ))
}

fn quarantine_target_path(path: &Path, attempt: usize) -> PathBuf {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis();
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .filter(|value| !value.trim().is_empty())
        .unwrap_or("recovered-file");
    let attempt_suffix = if attempt == 0 {
        String::new()
    } else {
        format!("-{attempt}")
    };

    let file_name = match path.extension().and_then(|value| value.to_str()) {
        Some(extension) if !extension.trim().is_empty() => {
            format!("{stem}.invalid-{timestamp}{attempt_suffix}.{extension}")
        }
        _ => format!("{stem}.invalid-{timestamp}{attempt_suffix}"),
    };

    path.with_file_name(file_name)
}

fn push_startup_warning(warnings: &mut Vec<String>, warning: impl Into<String>) {
    let warning = warning.into();
    if !warnings.iter().any(|existing| existing == &warning) {
        warnings.push(warning);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{env, fs, path::PathBuf, time::SystemTime};

    #[test]
    fn state_path_uses_config_folder_and_last_state_file_name() {
        let state_path = last_state_path_from_state_dir(Path::new("D:\\portable\\data\\state"));

        assert_eq!(
            state_path,
            PathBuf::from("D:\\portable\\data\\state\\last-state.json")
        );
    }


    #[test]
    fn quarantine_target_path_preserves_file_extension() {
        let candidate = quarantine_target_path(Path::new("last-state.json"), 0);

        let file_name = candidate
            .file_name()
            .and_then(|value| value.to_str())
            .expect("candidate should have a file name");

        assert!(file_name.starts_with("last-state.invalid-"));
        assert!(file_name.ends_with(".json"));
    }

    #[test]
    fn startup_warnings_are_deduplicated() {
        let mut warnings = Vec::new();

        push_startup_warning(&mut warnings, STARTUP_WARNING_LAST_STATE_SKIPPED);
        push_startup_warning(&mut warnings, STARTUP_WARNING_LAST_STATE_SKIPPED);

        assert_eq!(
            warnings,
            vec![String::from(STARTUP_WARNING_LAST_STATE_SKIPPED)]
        );
    }

    #[test]
    fn last_state_roundtrip_restores_state_and_snapshot() {
        let temp_dir = unique_test_dir("storage-roundtrip");
        let last_state_path = last_state_path_from_state_dir(&temp_dir.join("state"));
        let mut state = Session::default_studio_session();
        state.name = String::from("Restored Night Session");
        state.export.duration_minutes = 95;

        let snapshot =
            save_last_state_to_path(&last_state_path, &state).expect("last state should persist to disk");
        let restored = load_last_state_from_path(&last_state_path)
            .expect("last state should load from disk")
            .expect("last state should exist");
        let state_snapshot = last_state_snapshot_from_path(&last_state_path)
            .expect("state snapshot should read metadata");

        assert_eq!(restored, state);
        assert!(snapshot.last_state_exists);
        assert!(snapshot.last_state_updated_at_epoch_ms.is_some());
        assert!(state_snapshot.last_state_exists);
        assert!(state_snapshot.last_state_updated_at_epoch_ms.is_some());

        let _ = fs::remove_dir_all(temp_dir);
    }

    #[test]
    fn broken_last_state_is_quarantined_during_recovery() {
        let temp_dir = unique_test_dir("storage-quarantine");
        let last_state_path = last_state_path_from_state_dir(&temp_dir.join("state"));
        fs::create_dir_all(last_state_path.parent().expect("state dir should exist"))
            .expect("should create state directory");
        fs::write(&last_state_path, "{not-valid-json").expect("should write invalid state");

        let mut warnings = Vec::new();
        let restored = recover_last_state_from_path(&last_state_path, &mut warnings);
        let quarantined_entries =
            fs::read_dir(last_state_path.parent().expect("state dir should exist"))
                .expect("should read state directory")
                .filter_map(Result::ok)
                .map(|entry| entry.file_name().to_string_lossy().to_string())
                .filter(|name| name.contains(".invalid-"))
                .collect::<Vec<_>>();

        assert!(restored.is_none());
        assert!(warnings.contains(&String::from(STARTUP_WARNING_LAST_STATE_SKIPPED)));
        assert!(!last_state_path.exists());
        assert_eq!(quarantined_entries.len(), 1);

        let _ = fs::remove_dir_all(temp_dir);
    }


    fn unique_test_dir(label: &str) -> PathBuf {
        let mut path = env::temp_dir();
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time should move forward")
            .as_nanos();
        path.push(format!(
            "meditation-sound-studio-{label}-{unique}"
        ));
        path
    }
}
