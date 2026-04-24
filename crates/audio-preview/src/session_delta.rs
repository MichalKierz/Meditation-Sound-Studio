use session_schema::{Layer, MasterBus, Session};

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct PreviewRenderState {
    session_id: String,
    sample_rate: u32,
    preview_gain: f32,
    preview_safe_gain: f32,
    master: MasterBus,
    layers: Vec<Layer>,
}

impl PreviewRenderState {
    pub fn from_session(session: &Session) -> Self {
        Self {
            session_id: session.id.clone(),
            sample_rate: session.sample_rate,
            preview_gain: session.preview_gain,
            preview_safe_gain: session.preview.safe_gain,
            master: session.master.clone(),
            layers: session.layers.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::Session;

    #[test]
    fn preview_render_state_ignores_name_and_export_changes() {
        let base = Session::default_studio_session();
        let mut renamed = base.clone();
        renamed.name = String::from("Deep Focus Session");
        renamed.export.file_stem = String::from("deep-focus-session");
        renamed.export.duration_minutes = 180;
        renamed.export.bitrate_kbps = 192;

        assert_eq!(
            PreviewRenderState::from_session(&base),
            PreviewRenderState::from_session(&renamed)
        );
    }

    #[test]
    fn preview_render_state_tracks_audio_relevant_changes() {
        let base = Session::default_studio_session();

        let mut changed_master = base.clone();
        changed_master.master.gain = 44.0;

        let mut changed_layer = base.clone();
        changed_layer.layers[0].gain = 72.0;

        let mut changed_preview = base.clone();
        changed_preview.preview.safe_gain = 12.0;

        assert_ne!(
            PreviewRenderState::from_session(&base),
            PreviewRenderState::from_session(&changed_master)
        );
        assert_ne!(
            PreviewRenderState::from_session(&base),
            PreviewRenderState::from_session(&changed_layer)
        );
        assert_ne!(
            PreviewRenderState::from_session(&base),
            PreviewRenderState::from_session(&changed_preview)
        );
    }
}
