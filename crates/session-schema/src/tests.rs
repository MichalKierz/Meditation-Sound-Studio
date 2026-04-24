use crate::{preset_catalog, session_from_template, Session};

#[test]
fn default_session_is_valid() {
    let session = Session::default_studio_session();
    assert!(session.validate().is_ok());
}

#[test]
fn blank_creator_session_is_valid_and_uses_first_launch_defaults() {
    let session = Session::blank_creator_session();

    assert!(session.validate().is_ok());
    assert!(session.layers.is_empty());
    assert_eq!(session.preview_gain, 30.0);
    assert_eq!(session.preview.safe_gain, 30.0);
    assert_eq!(session.master.gain, 30.0);
    assert_eq!(session.export.file_stem, "track");
}

#[test]
fn enabled_subliminal_without_file_is_allowed() {
    let mut session = Session::default_studio_session();
    let layer = session.layers.last_mut().expect("missing subliminal layer");
    layer.enabled = true;

    assert!(session.validate().is_ok());
}

#[test]
fn empty_session_is_allowed() {
    let mut session = Session::default_studio_session();
    session.layers.clear();

    assert!(session.validate().is_ok());
}

#[test]
fn duplicate_layer_ids_are_rejected() {
    let mut session = Session::default_studio_session();
    session.layers[1].id = session.layers[0].id.clone();

    let issues = session.validate().expect_err("duplicate ids should fail");
    assert!(issues.iter().any(|issue| issue.message.contains("unique")));
}

#[test]
fn every_session_template_is_valid() {
    for template_id in ["theta-immersive", "deep-sleep-stack", "focus-lattice"] {
        let session = session_from_template(template_id).expect("template should exist");
        assert!(
            session.validate().is_ok(),
            "template {template_id} should validate"
        );
    }
}

#[test]
fn preset_catalog_contains_noise_binaural_and_subliminal_entries() {
    let catalog = preset_catalog();
    assert!(catalog.noise_presets.len() >= 10);
    for preset_id in [
        "black", "red", "brown", "pink", "white", "grey", "green", "blue", "violet", "velvet",
    ] {
        assert!(
            catalog
                .noise_presets
                .iter()
                .any(|preset| preset.id == preset_id),
            "missing canonical noise preset: {preset_id}"
        );
    }
    assert!(catalog.binaural_presets.len() >= 5);
    assert!(catalog.subliminal_presets.len() >= 4);
    assert!(catalog.session_templates.len() >= 3);
}
