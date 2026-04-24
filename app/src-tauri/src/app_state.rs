use crate::session_prewarm::SessionPrewarmRuntime;
use audio_io::PreparedAudioCache;
use audio_preview::PreviewController;
use exporter::ExportController;
use session_schema::{Session, ValidationIssue};
use std::sync::{Arc, Mutex};

pub struct AppState {
    pub session: Mutex<Session>,
    pub preview: Arc<Mutex<PreviewController>>,
    pub export: Mutex<ExportController>,
    pub bootstrap_warnings: Mutex<Vec<String>>,
    pub prepared_audio_cache: PreparedAudioCache,
    pub session_prewarm: SessionPrewarmRuntime,
}

impl AppState {
    pub fn new(session: Session) -> Self {
        let prepared_audio_cache = PreparedAudioCache::default();
        let session_prewarm = SessionPrewarmRuntime::default();
        let mut preview =
            PreviewController::with_prepared_audio_cache(prepared_audio_cache.clone());
        preview
            .replace_session(session.clone())
            .expect("state session must stay valid");
        session_prewarm.schedule_session(&session, prepared_audio_cache.clone());

        Self {
            session: Mutex::new(session),
            preview: Arc::new(Mutex::new(preview)),
            export: Mutex::new(ExportController::default()),
            bootstrap_warnings: Mutex::new(Vec::new()),
            prepared_audio_cache,
            session_prewarm,
        }
    }

    pub fn current_session(&self) -> Result<Session, String> {
        let session = self
            .session
            .lock()
            .map_err(|_| String::from("Session lock was poisoned."))?;

        Ok(session.clone())
    }

    pub fn set_bootstrap_warnings(&self, warnings: Vec<String>) -> Result<(), String> {
        let mut stored = self
            .bootstrap_warnings
            .lock()
            .map_err(|_| String::from("Bootstrap warning lock was poisoned."))?;
        *stored = warnings;
        Ok(())
    }

    pub fn bootstrap_warnings(&self) -> Result<Vec<String>, String> {
        let stored = self
            .bootstrap_warnings
            .lock()
            .map_err(|_| String::from("Bootstrap warning lock was poisoned."))?;
        Ok(stored.clone())
    }

    pub fn replace_session(&self, session: Session) -> Result<(), Vec<ValidationIssue>> {
        session.validate()?;
        let prewarm_generation = self
            .session_prewarm
            .schedule_session(&session, self.prepared_audio_cache.clone());

        let preview_refresh_is_deferred = {
            let mut preview = self.preview.lock().map_err(|_| {
                vec![ValidationIssue {
                    path: "preview.lock".into(),
                    message: "Preview engine lock was poisoned.".into(),
                }]
            })?;
            let should_defer =
                preview.is_live() && !self.session_prewarm.is_generation_complete(prewarm_generation);

            if should_defer {
                preview.stage_session_refresh(session.clone())?;
            } else {
                preview.replace_session(session.clone())?;
            }

            should_defer
        };

        let mut stored = self.session.lock().map_err(|_| {
            vec![ValidationIssue {
                path: "session.lock".into(),
                message: "Session lock was poisoned.".into(),
            }]
        })?;
        *stored = session;

        if preview_refresh_is_deferred {
            let preview = Arc::clone(&self.preview);
            let session_prewarm = self.session_prewarm.clone();

            std::thread::spawn(move || match session_prewarm.wait_for_generation(prewarm_generation) {
                Ok(true) => {
                    if let Ok(mut preview) = preview.lock() {
                        if let Err(error) = preview.apply_staged_session_refresh() {
                            preview.push_runtime_warning(error.to_string());
                        }
                    }
                }
                Ok(false) => {}
                Err(error) => {
                    if let Ok(mut preview) = preview.lock() {
                        preview.push_runtime_warning(error);
                    }
                }
            });
        }

        Ok(())
    }

    pub fn shutdown_runtime(&self) {
        if let Ok(mut preview) = self.preview.lock() {
            preview.stop();
        }

        if let Ok(mut export) = self.export.lock() {
            export.cancel();
        }
    }
}

impl Default for AppState {
    fn default() -> Self {
        Self::new(Session::blank_creator_session())
    }
}
