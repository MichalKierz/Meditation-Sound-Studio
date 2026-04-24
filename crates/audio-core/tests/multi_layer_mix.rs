mod support;

use audio_core::{
    mix_stereo_buffers, render_session, LayerFailurePolicy, RuntimeSessionRenderer,
    SessionRenderContext, SessionRenderOptions,
};
use session_schema::Session;
use support::{
    assert_frames_close, attach_subliminal_fixture, configure_linear_mix_headroom, isolate_layer,
    max_abs_sample, TempStereoWav, BINAURAL_LAYER_ID, NOISE_LAYER_ID, SUBLIMINAL_LAYER_ID,
};

#[test]
fn three_layer_render_matches_sum_of_isolated_layers_when_master_is_linear() {
    let fixture = TempStereoWav::new("audio-core-multi-layer-linear-mix", 48_000, 96_000);
    let mut session = Session::default_studio_session();
    attach_subliminal_fixture(&mut session, &fixture);
    configure_linear_mix_headroom(&mut session);

    let options = SessionRenderOptions {
        frame_count: 512,
        layer_failure_policy: LayerFailurePolicy::Error,
    };
    let full_report = render_session(&session, options).expect("full render should succeed");

    assert_eq!(full_report.audible_layer_count, 3);
    assert_eq!(full_report.rendered_layer_count, 3);
    assert_eq!(full_report.skipped_layer_count, 0);
    assert!(max_abs_sample(&full_report.frames) < 0.8);

    let isolated_buffers = [NOISE_LAYER_ID, BINAURAL_LAYER_ID, SUBLIMINAL_LAYER_ID]
        .into_iter()
        .map(|layer_id| {
            let isolated = isolate_layer(&session, layer_id);
            render_session(&isolated, options)
                .expect("isolated render should succeed")
                .frames
        })
        .collect::<Vec<_>>();

    let expected_mix =
        mix_stereo_buffers(&isolated_buffers, 100.0).expect("isolated buffers should mix");

    assert_frames_close(&full_report.frames, &expected_mix, 0.000_001);
}

#[test]
fn soloed_subliminal_layer_matches_its_isolated_render() {
    let fixture = TempStereoWav::new("audio-core-solo-subliminal", 48_000, 96_000);
    let mut session = Session::default_studio_session();
    attach_subliminal_fixture(&mut session, &fixture);
    configure_linear_mix_headroom(&mut session);

    let subliminal = session
        .layers
        .iter_mut()
        .find(|layer| layer.id == SUBLIMINAL_LAYER_ID)
        .expect("session should have subliminal layer");
    subliminal.solo = true;

    let options = SessionRenderOptions {
        frame_count: 384,
        layer_failure_policy: LayerFailurePolicy::Error,
    };
    let solo_report = render_session(&session, options).expect("solo render should succeed");
    let isolated_report = render_session(&isolate_layer(&session, SUBLIMINAL_LAYER_ID), options)
        .expect("isolated subliminal render should succeed");

    assert_eq!(solo_report.audible_layer_count, 1);
    assert_eq!(solo_report.rendered_layer_count, 1);
    assert_eq!(solo_report.skipped_layer_count, 0);
    assert_frames_close(&solo_report.frames, &isolated_report.frames, 0.000_001);
}

#[test]
fn bypassed_solo_layer_does_not_force_solo_mode_for_other_layers() {
    let fixture = TempStereoWav::new("audio-core-bypassed-solo", 48_000, 96_000);
    let mut session = Session::default_studio_session();
    attach_subliminal_fixture(&mut session, &fixture);
    configure_linear_mix_headroom(&mut session);

    let noise_layer = session
        .layers
        .iter_mut()
        .find(|layer| layer.id == NOISE_LAYER_ID)
        .expect("session should have noise layer");
    noise_layer.solo = true;
    noise_layer.bypass = true;

    let mut baseline = session.clone();
    let baseline_noise = baseline
        .layers
        .iter_mut()
        .find(|layer| layer.id == NOISE_LAYER_ID)
        .expect("baseline should have noise layer");
    baseline_noise.solo = false;

    let options = SessionRenderOptions {
        frame_count: 384,
        layer_failure_policy: LayerFailurePolicy::Error,
    };
    let bypassed_solo = render_session(&session, options).expect("render should succeed");
    let baseline_report = render_session(&baseline, options).expect("baseline should succeed");

    assert_eq!(bypassed_solo.audible_layer_count, 2);
    assert_eq!(bypassed_solo.rendered_layer_count, 2);
    assert_eq!(bypassed_solo.skipped_layer_count, 0);
    assert_frames_close(&bypassed_solo.frames, &baseline_report.frames, 0.000_001);
}

#[test]
fn runtime_reconfigure_matches_fresh_renderer_for_multilayer_topology_change() {
    let fixture = TempStereoWav::new("audio-core-runtime-topology", 48_000, 96_000);
    let mut base_session = Session::default_studio_session();
    attach_subliminal_fixture(&mut base_session, &fixture);
    configure_linear_mix_headroom(&mut base_session);

    let mut reconfigured_session = base_session.clone();
    {
        let noise = reconfigured_session
            .layers
            .iter_mut()
            .find(|layer| layer.id == NOISE_LAYER_ID)
            .expect("session should have noise layer");
        noise.mute = true;
    }
    {
        let binaural = reconfigured_session
            .layers
            .iter_mut()
            .find(|layer| layer.id == BINAURAL_LAYER_ID)
            .expect("session should have binaural layer");
        binaural.bypass = true;
    }
    {
        let subliminal = reconfigured_session
            .layers
            .iter_mut()
            .find(|layer| layer.id == SUBLIMINAL_LAYER_ID)
            .expect("session should have subliminal layer");
        subliminal.solo = true;
    }

    let mut actual_context = SessionRenderContext::default();
    let mut actual_renderer = RuntimeSessionRenderer::from_session(
        &base_session,
        &mut actual_context,
        LayerFailurePolicy::Skip,
    )
    .expect("base runtime should build");

    let mut expected_context = SessionRenderContext::default();
    let mut expected_renderer = RuntimeSessionRenderer::from_session(
        &reconfigured_session,
        &mut expected_context,
        LayerFailurePolicy::Skip,
    )
    .expect("expected runtime should build");

    actual_renderer
        .reconfigure(
            &reconfigured_session,
            &mut actual_context,
            LayerFailurePolicy::Skip,
        )
        .expect("runtime reconfigure should succeed");

    assert_eq!(actual_renderer.summary().active_layer_count, 1);
    assert_eq!(actual_renderer.summary().rendered_layer_count, 1);
    assert_eq!(actual_renderer.summary().skipped_layer_count, 0);

    let mut actual_frames = Vec::new();
    let mut expected_frames = Vec::new();
    actual_renderer
        .render_into(&mut actual_frames, 256)
        .expect("reconfigured runtime should render");
    expected_renderer
        .render_into(&mut expected_frames, 256)
        .expect("fresh runtime should render");

    assert!(max_abs_sample(&actual_frames) > 0.001);
    assert_frames_close(&actual_frames, &expected_frames, 0.000_001);
}
