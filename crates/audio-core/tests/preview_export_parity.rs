mod support;

use audio_core::{
    render_session_with_context, LayerFailurePolicy, RuntimeSessionRenderer, SessionRenderContext,
    SessionRenderOptions,
};
use session_schema::{ImportedAudioFile, LayerContent, Session};
use support::{
    assert_frames_close, attach_subliminal_fixture, configure_linear_mix_headroom, TempStereoWav,
};

#[test]
fn runtime_first_block_matches_offline_render_for_same_session() {
    let fixture = TempStereoWav::new("audio-core-preview-export-parity", 48_000, 96_000);
    let mut session = Session::default_studio_session();
    attach_subliminal_fixture(&mut session, &fixture);
    configure_linear_mix_headroom(&mut session);

    let frame_count = 512;
    let options = SessionRenderOptions {
        frame_count,
        layer_failure_policy: LayerFailurePolicy::Skip,
    };

    let mut offline_context = SessionRenderContext::default();
    let offline = render_session_with_context(&session, options, &mut offline_context)
        .expect("offline render should succeed");

    let mut runtime_context = SessionRenderContext::default();
    let mut runtime = RuntimeSessionRenderer::from_session(
        &session,
        &mut runtime_context,
        LayerFailurePolicy::Skip,
    )
    .expect("runtime renderer should build");
    let mut runtime_frames = Vec::new();
    runtime
        .render_into(&mut runtime_frames, frame_count)
        .expect("runtime renderer should render");

    assert_frames_close(&runtime_frames, &offline.frames, 0.000_001);

    let summary = runtime.summary();
    assert_eq!(summary.active_layer_count, offline.audible_layer_count);
    assert_eq!(summary.rendered_layer_count, offline.rendered_layer_count);
    assert_eq!(summary.skipped_layer_count, offline.skipped_layer_count);
    assert_eq!(summary.warnings, offline.warnings);
}

#[test]
fn runtime_skip_path_matches_offline_render_when_subliminal_source_is_missing() {
    let mut session = Session::default_studio_session();
    configure_linear_mix_headroom(&mut session);
    let sample_rate = session.sample_rate;

    {
        let layer = &mut session.layers[2];
        layer.enabled = true;

        if let LayerContent::Subliminal(settings) = &mut layer.content {
            settings.source = Some(ImportedAudioFile {
                source_path: "missing-subliminal.wav".into(),
                file_name: "missing-subliminal.wav".into(),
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

    let frame_count = 384;
    let options = SessionRenderOptions {
        frame_count,
        layer_failure_policy: LayerFailurePolicy::Skip,
    };

    let mut offline_context = SessionRenderContext::default();
    let offline = render_session_with_context(&session, options, &mut offline_context)
        .expect("offline render should skip the broken subliminal layer");

    let mut runtime_context = SessionRenderContext::default();
    let mut runtime = RuntimeSessionRenderer::from_session(
        &session,
        &mut runtime_context,
        LayerFailurePolicy::Skip,
    )
    .expect("runtime renderer should skip the broken subliminal layer");
    let mut runtime_frames = Vec::new();
    runtime
        .render_into(&mut runtime_frames, frame_count)
        .expect("runtime renderer should render fallback mix");

    assert_frames_close(&runtime_frames, &offline.frames, 0.000_001);

    let summary = runtime.summary();
    assert_eq!(summary.active_layer_count, offline.audible_layer_count);
    assert_eq!(summary.rendered_layer_count, offline.rendered_layer_count);
    assert_eq!(summary.skipped_layer_count, offline.skipped_layer_count);
    assert_eq!(summary.warnings, offline.warnings);
    assert_eq!(summary.skipped_layer_count, 1);
}
