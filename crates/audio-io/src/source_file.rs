use crate::AudioIoError;
use std::{
    fs::{self, File, Metadata},
    io,
    path::Path,
};

const SUPPORTED_AUDIO_EXTENSIONS: &[&str] = &[
    "aac", "aif", "aiff", "alac", "caf", "flac", "m4a", "mka", "mkv", "mp1", "mp2", "mp3", "mp4",
    "oga", "ogg", "wav", "webm",
];

pub fn supported_audio_extensions() -> &'static [&'static str] {
    SUPPORTED_AUDIO_EXTENSIONS
}

pub(crate) fn validate_source_file(path: &Path) -> Result<(), AudioIoError> {
    let metadata = read_source_metadata(path)?;

    if !metadata.is_file() {
        return Err(AudioIoError::NotAFile(path.to_path_buf()));
    }

    if metadata.len() == 0 {
        return Err(AudioIoError::EmptyFile(path.to_path_buf()));
    }

    Ok(())
}

pub(crate) fn read_source_metadata(path: &Path) -> Result<Metadata, AudioIoError> {
    validate_source_path(path)?;
    ensure_supported_extension(path)?;

    fs::metadata(path).map_err(|error| classify_metadata_error(path, error))
}

pub(crate) fn open_source_file(path: &Path) -> Result<File, AudioIoError> {
    validate_source_file(path)?;
    File::open(path).map_err(|error| classify_open_error(path, error))
}

pub(crate) fn extension_label(path: &Path) -> Option<String> {
    path.extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.trim().to_ascii_lowercase())
        .filter(|extension| !extension.is_empty())
}

fn validate_source_path(path: &Path) -> Result<(), AudioIoError> {
    if path.as_os_str().is_empty() {
        return Err(AudioIoError::MissingPath);
    }

    Ok(())
}

fn ensure_supported_extension(path: &Path) -> Result<(), AudioIoError> {
    let Some(extension) = extension_label(path) else {
        return Ok(());
    };

    if SUPPORTED_AUDIO_EXTENSIONS.contains(&extension.as_str()) {
        return Ok(());
    }

    Err(AudioIoError::UnsupportedExtension(extension))
}

fn classify_metadata_error(path: &Path, error: io::Error) -> AudioIoError {
    match error.kind() {
        io::ErrorKind::NotFound => AudioIoError::MissingFile(path.to_path_buf()),
        io::ErrorKind::PermissionDenied => AudioIoError::AccessDenied {
            path: path.to_path_buf(),
            operation: "inspect file metadata",
        },
        _ => AudioIoError::Metadata {
            path: path.to_path_buf(),
            message: error.to_string(),
        },
    }
}

fn classify_open_error(path: &Path, error: io::Error) -> AudioIoError {
    match error.kind() {
        io::ErrorKind::NotFound => AudioIoError::MissingFile(path.to_path_buf()),
        io::ErrorKind::PermissionDenied => AudioIoError::AccessDenied {
            path: path.to_path_buf(),
            operation: "open the audio file",
        },
        _ => AudioIoError::OpenFile {
            path: path.to_path_buf(),
            message: error.to_string(),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        env, fs,
        path::PathBuf,
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn validate_source_file_rejects_unsupported_extension_before_decode() {
        let path = unique_test_path("audio-io-unsupported.txt");
        fs::write(&path, b"not-audio").expect("should write test file");

        let error = validate_source_file(&path).expect_err("unsupported extension should fail");
        assert_eq!(
            error,
            AudioIoError::UnsupportedExtension(String::from("txt"))
        );

        let _ = fs::remove_file(path);
    }

    fn unique_test_path(file_name: &str) -> PathBuf {
        let mut path = env::temp_dir();
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("time should move forward")
            .as_nanos();
        path.push(format!("{unique}-{file_name}"));
        path
    }
}
