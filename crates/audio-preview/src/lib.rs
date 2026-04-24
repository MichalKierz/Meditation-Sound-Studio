mod native;
mod resampler;
mod session_delta;

use audio_core::{
    audible_layer_count, meter_snapshot, LayerFailurePolicy, MeterSnapshot, PreparedAudioCache,
    RuntimeSessionRenderer, RuntimeSessionSummary, SessionRenderContext, StereoFrame,
};
use native::NativePreviewBackend;
use serde::{Deserialize, Serialize};
use session_delta::PreviewRenderState;
use session_schema::{Session, ValidationIssue};
use thiserror::Error;

const HEADLESS_LIVE_FRAME_COUNT: usize = 1_024;
pub(crate) const STREAM_RENDER_CHUNK_FRAMES: usize = 512;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PreviewStatus {
    Stopped,
    Running,
    Paused,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct PreviewSnapshot {
    pub status: PreviewStatus,
    pub continuous: bool,
    pub active_layer_count: usize,
    pub rendered_layer_count: usize,
    pub meter: MeterSnapshot,
    pub warnings: Vec<String>,
    pub session_id: Option<String>,
    pub refresh_pending: bool,
}

pub struct PreviewController {
    current_session: Option<Session>,
    status: PreviewStatus,
    probe_context: SessionRenderContext,
    backend: PreviewBackend,
    backend_refresh_pending: bool,
    last_applied_render_state: Option<PreviewRenderState>,
}

#[derive(Debug, Error)]
pub enum PreviewError {
    #[error("cannot control preview without a loaded session")]
    MissingSession,
    #[error("preview validation failed")]
    InvalidSession(Vec<ValidationIssue>),
    #[error("continuous preview must stay enabled")]
    NonContinuousPreviewDisabled,
    #[error("no default output device was available")]
    OutputDeviceUnavailable,
    #[error("failed to inspect output device configuration: {0}")]
    OutputConfig(String),
    #[error("failed to build preview audio stream: {0}")]
    StreamBuild(String),
    #[error("failed to start preview audio stream: {0}")]
    StreamPlay(String),
    #[error("unsupported output sample format: {0}")]
    UnsupportedSampleFormat(String),
    #[error("preview engine lock was poisoned")]
    EngineLockPoisoned,
    #[error("preview runtime failed: {0}")]
    Runtime(String),
}

impl PreviewController {
    pub fn with_prepared_audio_cache(prepared_audio_cache: PreparedAudioCache) -> Self {
        Self {
            current_session: None,
            status: PreviewStatus::Stopped,
            probe_context: SessionRenderContext::with_prepared_audio_cache(
                prepared_audio_cache.clone(),
            ),
            backend: PreviewBackend::Native(NativePreviewBackend::with_prepared_audio_cache(
                prepared_audio_cache,
            )),
            backend_refresh_pending: false,
            last_applied_render_state: None,
        }
    }

    pub fn replace_session(&mut self, session: Session) -> Result<(), Vec<ValidationIssue>> {
        self.replace_session_with_strategy(session, LiveRefreshStrategy::Immediate)
    }

    pub fn stage_session_refresh(&mut self, session: Session) -> Result<(), Vec<ValidationIssue>> {
        self.replace_session_with_strategy(session, LiveRefreshStrategy::Deferred)
    }

    pub fn apply_staged_session_refresh(&mut self) -> Result<(), PreviewError> {
        let session = self
            .current_session
            .as_ref()
            .cloned()
            .ok_or(PreviewError::MissingSession)?;
        let next_render_state = PreviewRenderState::from_session(&session);

        if !self.backend.is_initialized() {
            self.backend_refresh_pending = false;
            self.last_applied_render_state = Some(next_render_state);
            return Ok(());
        }

        self.backend.replace_session(&session)?;
        self.backend_refresh_pending = false;
        self.last_applied_render_state = Some(next_render_state);
        Ok(())
    }

    pub fn is_live(&self) -> bool {
        !matches!(self.status, PreviewStatus::Stopped)
    }

    pub fn push_runtime_warning(&mut self, message: String) {
        self.backend.push_runtime_warning(message);
    }

    fn replace_session_with_strategy(
        &mut self,
        session: Session,
        strategy: LiveRefreshStrategy,
    ) -> Result<(), Vec<ValidationIssue>> {
        session.validate()?;
        self.probe_context.sync_session(&session);
        let next_render_state = PreviewRenderState::from_session(&session);
        let render_differs_from_applied =
            self.last_applied_render_state.as_ref() != Some(&next_render_state);

        if !matches!(self.status, PreviewStatus::Stopped)
            && session.preview.auto_refresh_on_change
            && render_differs_from_applied
        {
            match strategy {
                LiveRefreshStrategy::Immediate => {
                    if let Err(error) = self.backend.replace_session(&session) {
                        self.backend.push_runtime_warning(error.to_string());
                        self.backend_refresh_pending = true;
                    } else {
                        self.backend_refresh_pending = false;
                        self.last_applied_render_state = Some(next_render_state);
                    }
                }
                LiveRefreshStrategy::Deferred => {
                    self.backend_refresh_pending = true;
                }
            }
        } else if !matches!(self.status, PreviewStatus::Stopped) {
            self.backend_refresh_pending = render_differs_from_applied;
        } else if matches!(self.status, PreviewStatus::Stopped) {
            self.backend_refresh_pending = false;
        }

        self.current_session = Some(session);
        Ok(())
    }

    pub fn start(&mut self) -> Result<PreviewSnapshot, PreviewError> {
        let session = self
            .current_session
            .as_ref()
            .cloned()
            .ok_or(PreviewError::MissingSession)?;
        session.validate().map_err(PreviewError::InvalidSession)?;

        if !session.preview.continuous {
            return Err(PreviewError::NonContinuousPreviewDisabled);
        }

        let next_render_state = PreviewRenderState::from_session(&session);

        if self.backend.is_initialized() {
            if self.backend_refresh_pending
                || self.last_applied_render_state.as_ref() != Some(&next_render_state)
            {
                self.backend.replace_session(&session)?;
                self.last_applied_render_state = Some(next_render_state);
            }

            self.backend.resume()?;
        } else {
            self.backend.start(&session)?;
            self.last_applied_render_state = Some(next_render_state);
        }

        self.backend_refresh_pending = false;
        self.status = PreviewStatus::Running;
        Ok(self.snapshot())
    }

    pub fn pause(&mut self) -> Result<PreviewSnapshot, PreviewError> {
        if self.current_session.is_none() {
            return Err(PreviewError::MissingSession);
        }

        self.backend.pause()?;
        self.status = PreviewStatus::Paused;
        Ok(self.snapshot())
    }

    pub fn stop(&mut self) -> PreviewSnapshot {
        self.backend.stop();
        self.status = PreviewStatus::Stopped;
        self.backend_refresh_pending = false;
        self.last_applied_render_state = None;
        self.snapshot()
    }

    pub fn snapshot(&mut self) -> PreviewSnapshot {
        match self.status {
            PreviewStatus::Running | PreviewStatus::Paused => self
                .backend
                .live_data()
                .map(|live_data| self.snapshot_from_live(live_data))
                .unwrap_or_else(|| {
                    self.snapshot_from_warning("Preview backend did not expose live data.")
                }),
            PreviewStatus::Stopped => self.snapshot_from_probe(),
        }
    }

    #[cfg(test)]
    fn headless() -> Self {
        Self {
            current_session: None,
            status: PreviewStatus::Stopped,
            probe_context: SessionRenderContext::default(),
            backend: PreviewBackend::Headless(HeadlessPreviewBackend::default()),
            backend_refresh_pending: false,
            last_applied_render_state: None,
        }
    }

    #[cfg(test)]
    fn backend_refresh_pending(&self) -> bool {
        self.backend_refresh_pending
    }

    fn snapshot_from_live(&self, live_data: LivePreviewData) -> PreviewSnapshot {
        PreviewSnapshot {
            status: self.status.clone(),
            continuous: self
                .current_session
                .as_ref()
                .map(|session| session.preview.continuous)
                .unwrap_or(true),
            active_layer_count: live_data.active_layer_count,
            rendered_layer_count: live_data.rendered_layer_count,
            meter: live_data.meter,
            warnings: live_data.warnings,
            session_id: self
                .current_session
                .as_ref()
                .map(|session| session.id.clone()),
            refresh_pending: self.backend_refresh_pending,
        }
    }

    fn snapshot_from_probe(&mut self) -> PreviewSnapshot {
        let Some(session) = self.current_session.clone() else {
            return PreviewSnapshot {
                status: self.status.clone(),
                continuous: true,
                active_layer_count: 0,
                rendered_layer_count: 0,
                meter: MeterSnapshot::default(),
                warnings: Vec::new(),
                session_id: None,
                refresh_pending: false,
            };
        };

        PreviewSnapshot {
            status: self.status.clone(),
            continuous: session.preview.continuous,
            active_layer_count: audible_layer_count(&session),
            rendered_layer_count: 0,
            meter: MeterSnapshot::default(),
            warnings: Vec::new(),
            session_id: Some(session.id.clone()),
            refresh_pending: self.backend_refresh_pending,
        }
    }

    fn snapshot_from_warning(&self, warning: impl Into<String>) -> PreviewSnapshot {
        PreviewSnapshot {
            status: self.status.clone(),
            continuous: self
                .current_session
                .as_ref()
                .map(|session| session.preview.continuous)
                .unwrap_or(true),
            active_layer_count: self
                .current_session
                .as_ref()
                .map(audible_layer_count)
                .unwrap_or(0),
            rendered_layer_count: 0,
            meter: MeterSnapshot::default(),
            warnings: vec![warning.into()],
            session_id: self
                .current_session
                .as_ref()
                .map(|session| session.id.clone()),
            refresh_pending: self.backend_refresh_pending,
        }
    }
}

enum LiveRefreshStrategy {
    Immediate,
    Deferred,
}

impl Default for PreviewController {
    fn default() -> Self {
        Self::with_prepared_audio_cache(PreparedAudioCache::default())
    }
}

impl Default for PreviewStatus {
    fn default() -> Self {
        Self::Stopped
    }
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct LivePreviewData {
    meter: MeterSnapshot,
    active_layer_count: usize,
    rendered_layer_count: usize,
    warnings: Vec<String>,
}

#[cfg_attr(not(test), allow(dead_code))]
enum PreviewBackend {
    Native(NativePreviewBackend),
    Headless(HeadlessPreviewBackend),
}

impl PreviewBackend {
    fn start(&mut self, session: &Session) -> Result<(), PreviewError> {
        match self {
            PreviewBackend::Native(backend) => backend.start(session),
            PreviewBackend::Headless(backend) => backend.start(session),
        }
    }

    fn replace_session(&mut self, session: &Session) -> Result<(), PreviewError> {
        match self {
            PreviewBackend::Native(backend) => backend.replace_session(session),
            PreviewBackend::Headless(backend) => backend.replace_session(session),
        }
    }

    fn resume(&mut self) -> Result<(), PreviewError> {
        match self {
            PreviewBackend::Native(backend) => backend.resume(),
            PreviewBackend::Headless(backend) => backend.resume(),
        }
    }

    fn pause(&mut self) -> Result<(), PreviewError> {
        match self {
            PreviewBackend::Native(backend) => backend.pause(),
            PreviewBackend::Headless(backend) => backend.pause(),
        }
    }

    fn is_initialized(&self) -> bool {
        match self {
            PreviewBackend::Native(backend) => backend.is_initialized(),
            PreviewBackend::Headless(backend) => backend.is_initialized(),
        }
    }

    fn stop(&mut self) {
        match self {
            PreviewBackend::Native(backend) => backend.stop(),
            PreviewBackend::Headless(backend) => backend.stop(),
        }
    }

    fn live_data(&mut self) -> Option<LivePreviewData> {
        match self {
            PreviewBackend::Native(backend) => backend.live_data(),
            PreviewBackend::Headless(backend) => backend.live_data(),
        }
    }

    fn push_runtime_warning(&mut self, message: String) {
        match self {
            PreviewBackend::Native(backend) => backend.push_runtime_warning(message),
            PreviewBackend::Headless(backend) => backend.push_runtime_warning(message),
        }
    }
}

#[derive(Default)]
struct HeadlessPreviewBackend {
    runtime: RuntimePreviewCore,
}

impl HeadlessPreviewBackend {
    fn start(&mut self, session: &Session) -> Result<(), PreviewError> {
        self.runtime.configure_session(session)
    }

    fn replace_session(&mut self, session: &Session) -> Result<(), PreviewError> {
        self.runtime.configure_session(session)
    }

    fn resume(&mut self) -> Result<(), PreviewError> {
        Ok(())
    }

    fn pause(&mut self) -> Result<(), PreviewError> {
        Ok(())
    }

    fn is_initialized(&self) -> bool {
        self.runtime.is_configured()
    }

    fn stop(&mut self) {
        self.runtime.clear();
    }

    fn live_data(&mut self) -> Option<LivePreviewData> {
        if let Err(error) = self.runtime.render_source_chunk(HEADLESS_LIVE_FRAME_COUNT) {
            self.runtime.set_runtime_warning(error.to_string());
        }

        Some(self.runtime.live_data())
    }

    fn push_runtime_warning(&mut self, message: String) {
        self.runtime.set_runtime_warning(message);
    }
}

#[derive(Default)]
pub(crate) struct RuntimePreviewCore {
    context: SessionRenderContext,
    renderer: Option<RuntimeSessionRenderer>,
    source_frames: Vec<StereoFrame>,
    meter: MeterSnapshot,
    summary: RuntimeSessionSummary,
    runtime_warning: Option<String>,
}

impl RuntimePreviewCore {
    fn with_context(context: SessionRenderContext) -> Self {
        Self {
            context,
            renderer: None,
            source_frames: Vec::new(),
            meter: MeterSnapshot::default(),
            summary: RuntimeSessionSummary::default(),
            runtime_warning: None,
        }
    }

    fn configure_session(&mut self, session: &Session) -> Result<(), PreviewError> {
        match self.renderer.as_mut() {
            Some(renderer) => renderer
                .reconfigure(session, &mut self.context, LayerFailurePolicy::Skip)
                .map_err(render_error_to_preview)?,
            None => {
                self.renderer = Some(
                    RuntimeSessionRenderer::from_session(
                        session,
                        &mut self.context,
                        LayerFailurePolicy::Skip,
                    )
                    .map_err(render_error_to_preview)?,
                );
            }
        }

        if let Some(renderer) = self.renderer.as_ref() {
            self.summary = renderer.summary();
        }
        self.runtime_warning = None;
        Ok(())
    }

    fn render_source_chunk(&mut self, frame_count: usize) -> Result<&[StereoFrame], PreviewError> {
        let renderer = self.renderer.as_mut().ok_or(PreviewError::MissingSession)?;
        renderer
            .render_into(&mut self.source_frames, frame_count)
            .map_err(render_error_to_preview)?;
        apply_gain(
            self.source_frames.as_mut_slice(),
            renderer.effective_preview_gain(),
        );
        self.meter = meter_snapshot(&self.source_frames);
        self.summary = renderer.summary();
        Ok(self.source_frames.as_slice())
    }

    fn session_sample_rate(&self) -> Option<u32> {
        self.renderer
            .as_ref()
            .map(RuntimeSessionRenderer::sample_rate)
    }

    fn set_runtime_warning(&mut self, message: String) {
        self.runtime_warning = Some(message);
    }

    fn clear(&mut self) {
        self.renderer = None;
        self.source_frames.clear();
        self.meter = MeterSnapshot::default();
        self.summary = RuntimeSessionSummary::default();
        self.runtime_warning = None;
    }

    fn is_configured(&self) -> bool {
        self.renderer.is_some()
    }

    fn live_data(&self) -> LivePreviewData {
        let mut warnings = self
            .summary
            .warnings
            .iter()
            .map(|warning| warning.message.clone())
            .collect::<Vec<_>>();
        if let Some(runtime_warning) = &self.runtime_warning {
            if !warnings.iter().any(|warning| warning == runtime_warning) {
                warnings.push(runtime_warning.clone());
            }
        }

        LivePreviewData {
            meter: self.meter,
            active_layer_count: self.summary.active_layer_count,
            rendered_layer_count: self.summary.rendered_layer_count,
            warnings,
        }
    }
}

fn apply_gain(frames: &mut [StereoFrame], gain: f32) {
    if (gain - 1.0).abs() <= f32::EPSILON {
        return;
    }

    for frame in frames {
        frame[0] *= gain;
        frame[1] *= gain;
    }
}

fn render_error_to_preview(error: audio_core::SessionRenderError) -> PreviewError {
    PreviewError::Runtime(error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::Session;

    #[test]
    fn start_requires_a_session() {
        let mut controller = PreviewController::headless();
        assert!(matches!(
            controller.start(),
            Err(PreviewError::MissingSession)
        ));
    }

    #[test]
    fn start_returns_running_snapshot() {
        let mut controller = PreviewController::headless();
        controller
            .replace_session(Session::default_studio_session())
            .expect("default session should be valid");

        let snapshot = controller.start().expect("preview should start");
        assert_eq!(snapshot.status, PreviewStatus::Running);
        assert!(snapshot.continuous);
        assert_eq!(snapshot.active_layer_count, 2);
        assert_eq!(snapshot.rendered_layer_count, 2);
        assert!(snapshot.meter.peak_left > 0.0);
        assert!(snapshot.warnings.is_empty());
    }

    #[test]
    fn invalid_session_is_rejected() {
        let mut session = Session::default_studio_session();
        session.preview.continuous = false;

        let mut controller = PreviewController::headless();
        let issues = controller
            .replace_session(session)
            .expect_err("invalid session should be rejected");

        assert!(issues
            .iter()
            .any(|issue| issue.path == "session.preview.continuous"));
    }

    #[test]
    fn stopped_snapshot_does_not_decode_broken_subliminal_layer() {
        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            layer.enabled = true;

            if let session_schema::LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(session_schema::ImportedAudioFile {
                    source_path: "voice.wav".into(),
                    file_name: "voice.wav".into(),
                    file_size_bytes: 2_048,
                    container: "WAV".into(),
                    codec: "PCM".into(),
                    channels: 2,
                    sample_rate,
                    frame_count: sample_rate as u64,
                    duration_seconds: 1.0,
                });
            }
        }

        let mut controller = PreviewController::headless();
        controller
            .replace_session(session)
            .expect("session should stay valid");

        let snapshot = controller.snapshot();
        assert_eq!(snapshot.status, PreviewStatus::Stopped);
        assert_eq!(snapshot.active_layer_count, 3);
        assert_eq!(snapshot.rendered_layer_count, 0);
        assert!(snapshot.warnings.is_empty());
    }

    #[test]
    fn running_snapshot_uses_live_runtime_path() {
        let mut controller = PreviewController::headless();
        controller
            .replace_session(Session::default_studio_session())
            .expect("default session should be valid");
        controller.start().expect("preview should start");

        let first = controller.snapshot();
        let second = controller.snapshot();

        assert_eq!(first.status, PreviewStatus::Running);
        assert_eq!(second.status, PreviewStatus::Running);
        assert!(first.meter.peak_left > 0.0);
        assert!(second.meter.peak_left > 0.0);
    }

    #[test]
    fn replace_session_reconfigures_running_preview_when_auto_refresh_is_enabled() {
        let mut controller = PreviewController::headless();
        let base = Session::default_studio_session();

        controller
            .replace_session(base)
            .expect("default session should be valid");
        controller.start().expect("preview should start");

        let mut updated = Session::default_studio_session();
        updated.layers[1].enabled = false;
        updated.preview.auto_refresh_on_change = true;

        controller
            .replace_session(updated)
            .expect("updated session should stay valid");

        let snapshot = controller.snapshot();
        assert_eq!(snapshot.status, PreviewStatus::Running);
        assert_eq!(snapshot.active_layer_count, 1);
        assert_eq!(snapshot.rendered_layer_count, 1);
    }

    #[test]
    fn replace_session_keeps_live_preview_unchanged_until_restart_when_auto_refresh_is_disabled() {
        let mut controller = PreviewController::headless();
        let base = Session::default_studio_session();

        controller
            .replace_session(base)
            .expect("default session should be valid");
        controller.start().expect("preview should start");

        let mut updated = Session::default_studio_session();
        updated.layers[1].enabled = false;
        updated.preview.auto_refresh_on_change = false;

        controller
            .replace_session(updated)
            .expect("updated session should stay valid");

        let running_snapshot = controller.snapshot();
        assert_eq!(running_snapshot.status, PreviewStatus::Running);
        assert_eq!(running_snapshot.active_layer_count, 2);
        assert_eq!(running_snapshot.rendered_layer_count, 2);

        let stopped_snapshot = controller.stop();
        assert_eq!(stopped_snapshot.status, PreviewStatus::Stopped);
        assert_eq!(stopped_snapshot.active_layer_count, 1);
        assert_eq!(stopped_snapshot.rendered_layer_count, 0);
    }

    #[test]
    fn paused_preview_marks_backend_dirty_only_for_render_relevant_changes() {
        let mut controller = PreviewController::headless();
        let base = Session::default_studio_session();

        controller
            .replace_session(base.clone())
            .expect("default session should be valid");
        controller.start().expect("preview should start");
        controller.pause().expect("preview should pause");

        let mut cosmetic = base.clone();
        cosmetic.name = String::from("Wind Down");
        cosmetic.export.file_stem = String::from("wind-down");
        controller
            .replace_session(cosmetic)
            .expect("cosmetic change should be valid");
        assert!(!controller.backend_refresh_pending());

        let mut render_change = base;
        render_change.preview.auto_refresh_on_change = false;
        render_change.layers[1].enabled = false;
        controller
            .replace_session(render_change)
            .expect("render change should be valid");
        assert!(controller.backend_refresh_pending());

        let mut reverted = Session::default_studio_session();
        reverted.preview.auto_refresh_on_change = false;
        controller
            .replace_session(reverted)
            .expect("reverted session should be valid");
        assert!(!controller.backend_refresh_pending());
    }

    #[test]
    fn paused_preview_resumes_latest_manual_refresh_session() {
        let mut controller = PreviewController::headless();
        let base = Session::default_studio_session();

        controller
            .replace_session(base.clone())
            .expect("default session should be valid");
        controller.start().expect("preview should start");
        controller.pause().expect("preview should pause");

        let mut updated = base;
        updated.preview.auto_refresh_on_change = false;
        updated.layers[1].enabled = false;
        updated.name = String::from("Night Session Revised");
        updated.export.file_stem = String::from("night-session-revised");

        controller
            .replace_session(updated)
            .expect("updated session should be valid");
        assert!(controller.backend_refresh_pending());

        let resumed = controller.start().expect("preview should resume");
        assert_eq!(resumed.status, PreviewStatus::Running);
        assert_eq!(resumed.active_layer_count, 1);
        assert_eq!(resumed.rendered_layer_count, 1);
        assert!(!controller.backend_refresh_pending());
    }

    #[test]
    fn staged_session_refresh_defers_live_backend_reconfigure_until_apply_call() {
        let mut controller = PreviewController::headless();
        let base = Session::default_studio_session();

        controller
            .replace_session(base.clone())
            .expect("default session should be valid");
        controller.start().expect("preview should start");

        let mut updated = base;
        updated.layers[1].enabled = false;

        controller
            .stage_session_refresh(updated)
            .expect("staged session should be valid");

        let staged_snapshot = controller.snapshot();
        assert_eq!(staged_snapshot.status, PreviewStatus::Running);
        assert_eq!(staged_snapshot.active_layer_count, 2);
        assert_eq!(staged_snapshot.rendered_layer_count, 2);
        assert!(controller.backend_refresh_pending());

        controller
            .apply_staged_session_refresh()
            .expect("staged refresh should apply");

        let refreshed_snapshot = controller.snapshot();
        assert_eq!(refreshed_snapshot.active_layer_count, 1);
        assert_eq!(refreshed_snapshot.rendered_layer_count, 1);
        assert!(!controller.backend_refresh_pending());
    }

    #[test]
    fn headless_preview_runtime_matches_core_runtime_at_unity_gain() {
        let mut session = Session::default_studio_session();
        session.preview_gain = 100.0;
        session.preview.safe_gain = 100.0;

        let mut preview = RuntimePreviewCore::default();
        preview
            .configure_session(&session)
            .expect("preview runtime should configure");
        preview
            .render_source_chunk(HEADLESS_LIVE_FRAME_COUNT)
            .expect("preview runtime should render");

        let mut context = SessionRenderContext::default();
        let mut renderer =
            RuntimeSessionRenderer::from_session(&session, &mut context, LayerFailurePolicy::Skip)
                .expect("core runtime should configure");
        let mut expected_frames = Vec::new();
        renderer
            .render_into(&mut expected_frames, HEADLESS_LIVE_FRAME_COUNT)
            .expect("core runtime should render");

        assert_eq!(preview.source_frames, expected_frames);
        assert_eq!(preview.summary, renderer.summary());
        assert_eq!(preview.meter, meter_snapshot(&preview.source_frames));
    }

    #[test]
    fn stop_resets_transport_to_probe_snapshot() {
        let mut controller = PreviewController::headless();
        controller
            .replace_session(Session::default_studio_session())
            .expect("default session should be valid");
        controller.start().expect("preview should start");

        let stopped = controller.stop();

        assert_eq!(stopped.status, PreviewStatus::Stopped);
        assert_eq!(stopped.active_layer_count, 2);
        assert_eq!(stopped.rendered_layer_count, 0);
    }
}
