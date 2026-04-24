mod controller;
mod engine;
mod model;
mod writer;

pub use controller::ExportController;
pub use model::{
    estimate_render, ExportError, ExportReport, ExportRequest, ExportSnapshot, ExportStatus,
    RenderEstimate,
};

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::{ExportFormat, Session};
    use std::{
        env, fs,
        path::{Path, PathBuf},
        sync::atomic::{AtomicUsize, Ordering},
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn export_request_needs_path() {
        let request = ExportRequest {
            output_path: String::new(),
            overwrite: false,
            session: Session::default_studio_session(),
        };

        assert!(matches!(
            request.validate(),
            Err(ExportError::MissingOutputPath)
        ));
    }

    #[test]
    fn estimate_uses_session_metadata() {
        let request = ExportRequest {
            output_path: "session.mp3".into(),
            overwrite: true,
            session: Session::default_studio_session(),
        };

        let estimate = estimate_render(&request).expect("estimate should succeed");
        assert_eq!(estimate.duration_minutes, 60);
        assert_eq!(estimate.duration_seconds, 3_600);
        assert_eq!(estimate.layer_count, 3);
        assert_eq!(estimate.total_frames, 172_800_000);
    }

    #[test]
    fn wav_export_writes_header_and_reports_progress() {
        let output_path = unique_test_path("exported-session.wav");
        let progress_events = AtomicUsize::new(0);
        let request = wav_request(&output_path);

        let report = engine::run_export(&request, |_| {
            progress_events.fetch_add(1, Ordering::SeqCst);
            engine::ExportControl::Continue
        })
        .expect("wav export should succeed");

        let bytes = fs::read(&output_path).expect("wav output should exist");
        assert!(bytes.starts_with(b"RIFF"));
        assert_eq!(&bytes[8..12], b"WAVE");
        assert_eq!(report.format, ExportFormat::Wav);
        assert_eq!(report.output_path, output_path.to_string_lossy());
        assert!(report.bytes_written > 44);
        assert!(progress_events.load(Ordering::SeqCst) > 1);

        let _ = fs::remove_file(output_path);
    }

    #[test]
    fn mp3_export_creates_non_empty_file() {
        let output_path = unique_test_path("exported-session.mp3");
        let request = mp3_request(&output_path);

        let report = engine::run_export(&request, |_| engine::ExportControl::Continue)
            .expect("mp3 export should succeed");
        let metadata = fs::metadata(&output_path).expect("mp3 output should exist");

        assert_eq!(report.format, ExportFormat::Mp3);
        assert!(metadata.len() > 0);

        let _ = fs::remove_file(output_path);
    }

    #[test]
    fn aiff_export_creates_non_empty_file() {
        let output_path = unique_test_path("exported-session.aiff");
        let request = aiff_request(&output_path);

        let report = engine::run_export(&request, |_| engine::ExportControl::Continue)
            .expect("aiff export should succeed");
        let bytes = fs::read(&output_path).expect("aiff output should exist");

        assert_eq!(report.format, ExportFormat::Aiff);
        assert!(bytes.starts_with(b"FORM"));
        assert_eq!(&bytes[8..12], b"AIFF");

        let _ = fs::remove_file(output_path);
    }

    #[test]
    fn cancelled_export_removes_partial_file() {
        let output_path = unique_test_path("cancelled-session.wav");
        let request = wav_request(&output_path);

        let error = engine::run_export(&request, |_| engine::ExportControl::Cancel)
            .expect_err("export should be cancelled");

        assert!(matches!(error, ExportError::Cancelled));
        assert!(!output_path.exists());
        assert!(!partial_path(&output_path).exists());
    }

    fn wav_request(output_path: &Path) -> ExportRequest {
        let session = fast_export_session(ExportFormat::Wav);

        ExportRequest {
            output_path: output_path.to_string_lossy().to_string(),
            overwrite: true,
            session,
        }
    }

    fn mp3_request(output_path: &Path) -> ExportRequest {
        let session = fast_export_session(ExportFormat::Mp3);

        ExportRequest {
            output_path: output_path.to_string_lossy().to_string(),
            overwrite: true,
            session,
        }
    }

    fn aiff_request(output_path: &Path) -> ExportRequest {
        let session = fast_export_session(ExportFormat::Aiff);

        ExportRequest {
            output_path: output_path.to_string_lossy().to_string(),
            overwrite: true,
            session,
        }
    }

    fn fast_export_session(format: ExportFormat) -> Session {
        let mut session = Session::default_studio_session();
        session.sample_rate = 44_100;
        session.export.format = format;
        session.export.duration_minutes = 1;

        session
    }

    fn partial_path(output_path: &Path) -> PathBuf {
        let file_name = output_path
            .file_name()
            .map(|name| {
                let mut partial = name.to_os_string();
                partial.push(".partial");
                partial
            })
            .expect("output file should have a name");
        output_path.with_file_name(file_name)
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
