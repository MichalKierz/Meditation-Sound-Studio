use crate::{
    BinauralLayerSettings, ExportFormat, ExportSettings, Layer, LayerContent, MasterBus,
    NoiseLayerSettings, PresetCatalog, PreviewSettings, Session, SessionTemplateSummary,
    SubliminalLayerSettings, DEFAULT_PROJECT_NAME, DEFAULT_SAMPLE_RATE,
};

const DEFAULT_EXPORT_FILE_STEM: &str = "track";
const DEFAULT_INITIAL_PREVIEW_GAIN: f32 = 30.0;
const DEFAULT_INITIAL_MASTER_GAIN: f32 = 30.0;

impl Session {
    pub fn default_studio_session() -> Self {
        session_from_template("theta-immersive").expect("default session template must exist")
    }

    pub fn blank_creator_session() -> Self {
        Session {
            id: "last-state-blank".into(),
            name: DEFAULT_PROJECT_NAME.into(),
            sample_rate: DEFAULT_SAMPLE_RATE,
            preview_gain: DEFAULT_INITIAL_PREVIEW_GAIN,
            preview: PreviewSettings {
                safe_gain: DEFAULT_INITIAL_PREVIEW_GAIN,
                continuous: true,
                auto_refresh_on_change: true,
            },
            master: MasterBus {
                gain: DEFAULT_INITIAL_MASTER_GAIN,
                limiter_enabled: true,
                soft_clip_drive: 14.0,
            },
            export: ExportSettings {
                format: ExportFormat::Mp3,
                bitrate_kbps: 320,
                duration_minutes: 60,
                file_stem: DEFAULT_EXPORT_FILE_STEM.into(),
                output_directory: String::new(),
            },
            layers: Vec::new(),
        }
    }
}

pub fn preset_catalog() -> PresetCatalog {
    let mut catalog = crate::preset_files::builtin_preset_catalog();
    catalog.session_templates = session_templates();
    catalog
}

pub fn session_from_template(template_id: &str) -> Option<Session> {
    match template_id {
        "theta-immersive" => Some(theta_immersive_session()),
        "deep-sleep-stack" => Some(deep_sleep_stack_session()),
        "focus-lattice" => Some(focus_lattice_session()),
        _ => None,
    }
}

fn session_templates() -> Vec<SessionTemplateSummary> {
    vec![
        SessionTemplateSummary {
            id: "theta-immersive".into(),
            name: "Theta Immersive".into(),
            description: "Medytacyjny blend brown noise + theta binaural + przygotowana warstwa subliminal loop.".into(),
            accent_hex: "#6d28d9".into(),
            recommended_duration_minutes: 45,
            tags: vec!["meditation".into(), "theta".into(), "gateway".into()],
        },
        SessionTemplateSummary {
            id: "deep-sleep-stack".into(),
            name: "Deep Sleep Stack".into(),
            description: "Ciemny, spokojny stack pod dluzszy sen z wolniejszym binaural i gotowym slotem na subliminal.".into(),
            accent_hex: "#1e293b".into(),
            recommended_duration_minutes: 90,
            tags: vec!["sleep".into(), "delta".into(), "night".into()],
        },
        SessionTemplateSummary {
            id: "focus-lattice".into(),
            name: "Focus Lattice".into(),
            description: "Jasniejsza, bardziej uporzadkowana sesja do pracy i koncentracji.".into(),
            accent_hex: "#2563eb".into(),
            recommended_duration_minutes: 30,
            tags: vec!["focus".into(), "alpha".into(), "day".into()],
        },
    ]
}

fn theta_immersive_session() -> Session {
    Session {
        id: "session-theta-immersive".into(),
        name: DEFAULT_PROJECT_NAME.into(),
        sample_rate: DEFAULT_SAMPLE_RATE,
        preview_gain: 5.0,
        preview: PreviewSettings {
            safe_gain: 5.0,
            continuous: true,
            auto_refresh_on_change: true,
        },
        master: MasterBus {
            gain: 72.0,
            limiter_enabled: true,
            soft_clip_drive: 14.0,
        },
        export: ExportSettings {
            format: ExportFormat::Mp3,
            bitrate_kbps: 320,
            duration_minutes: 60,
            file_stem: DEFAULT_EXPORT_FILE_STEM.into(),
            output_directory: String::new(),
        },
        layers: vec![
            noise_layer(
                "layer-noise-main",
                "Brown Noise Bed",
                68.0,
                crate::preset_files::noise_presets()
                    .into_iter()
                    .find(|preset| preset.id == "brown")
                    .expect("brown preset")
                    .settings,
            ),
            binaural_layer(
                "layer-binaural-main",
                "Theta Carrier",
                42.0,
                crate::preset_files::binaural_presets()
                    .into_iter()
                    .find(|preset| preset.id == "theta_hypno")
                    .expect("theta preset")
                    .settings,
            ),
            subliminal_layer(
                "layer-subliminal-main",
                "Subliminal Loop",
                26.0,
                false,
                crate::preset_files::subliminal_presets()
                    .into_iter()
                    .find(|preset| preset.id == "masked-wide")
                    .expect("masked-wide preset")
                    .settings,
            ),
        ],
    }
}

fn deep_sleep_stack_session() -> Session {
    Session {
        id: "session-deep-sleep".into(),
        name: "Deep Sleep Stack".into(),
        sample_rate: DEFAULT_SAMPLE_RATE,
        preview_gain: 5.0,
        preview: PreviewSettings {
            safe_gain: 5.0,
            continuous: true,
            auto_refresh_on_change: true,
        },
        master: MasterBus {
            gain: 66.0,
            limiter_enabled: true,
            soft_clip_drive: 18.0,
        },
        export: ExportSettings {
            format: ExportFormat::Mp3,
            bitrate_kbps: 320,
            duration_minutes: 120,
            file_stem: DEFAULT_EXPORT_FILE_STEM.into(),
            output_directory: String::new(),
        },
        layers: vec![
            noise_layer(
                "layer-noise-main",
                "Sleep Blanket",
                74.0,
                crate::preset_files::noise_presets()
                    .into_iter()
                    .find(|preset| preset.id == "black")
                    .expect("black preset")
                    .settings,
            ),
            binaural_layer(
                "layer-binaural-main",
                "Delta Floor",
                32.0,
                crate::preset_files::binaural_presets()
                    .into_iter()
                    .find(|preset| preset.id == "delta_sws")
                    .expect("delta preset")
                    .settings,
            ),
            subliminal_layer(
                "layer-subliminal-main",
                "Sleep Subliminal",
                18.0,
                false,
                crate::preset_files::subliminal_presets()
                    .into_iter()
                    .find(|preset| preset.id == "hidden-anchor")
                    .expect("hidden-anchor preset")
                    .settings,
            ),
        ],
    }
}

fn focus_lattice_session() -> Session {
    Session {
        id: "session-focus-lattice".into(),
        name: "Focus Lattice".into(),
        sample_rate: DEFAULT_SAMPLE_RATE,
        preview_gain: 5.0,
        preview: PreviewSettings {
            safe_gain: 5.0,
            continuous: true,
            auto_refresh_on_change: true,
        },
        master: MasterBus {
            gain: 76.0,
            limiter_enabled: true,
            soft_clip_drive: 12.0,
        },
        export: ExportSettings {
            format: ExportFormat::Mp3,
            bitrate_kbps: 320,
            duration_minutes: 45,
            file_stem: DEFAULT_EXPORT_FILE_STEM.into(),
            output_directory: String::new(),
        },
        layers: vec![
            noise_layer(
                "layer-noise-main",
                "Focus Texture",
                58.0,
                crate::preset_files::noise_presets()
                    .into_iter()
                    .find(|preset| preset.id == "green")
                    .expect("green preset")
                    .settings,
            ),
            binaural_layer(
                "layer-binaural-main",
                "Alpha Reset",
                34.0,
                crate::preset_files::binaural_presets()
                    .into_iter()
                    .find(|preset| preset.id == "alpha_apf")
                    .expect("alpha preset")
                    .settings,
            ),
            subliminal_layer(
                "layer-subliminal-main",
                "Prompt Loop",
                22.0,
                false,
                crate::preset_files::subliminal_presets()
                    .into_iter()
                    .find(|preset| preset.id == "whisper-center")
                    .expect("whisper-center preset")
                    .settings,
            ),
        ],
    }
}

fn noise_layer(id: &str, name: &str, gain: f32, settings: NoiseLayerSettings) -> Layer {
    Layer {
        id: id.into(),
        name: name.into(),
        enabled: true,
        mute: false,
        solo: false,
        bypass: false,
        gain,
        content: LayerContent::Noise(settings),
    }
}

fn binaural_layer(id: &str, name: &str, gain: f32, settings: BinauralLayerSettings) -> Layer {
    Layer {
        id: id.into(),
        name: name.into(),
        enabled: true,
        mute: false,
        solo: false,
        bypass: false,
        gain,
        content: LayerContent::Binaural(settings),
    }
}

fn subliminal_layer(
    id: &str,
    name: &str,
    gain: f32,
    enabled: bool,
    settings: SubliminalLayerSettings,
) -> Layer {
    Layer {
        id: id.into(),
        name: name.into(),
        enabled,
        mute: false,
        solo: false,
        bypass: false,
        gain,
        content: LayerContent::Subliminal(settings),
    }
}
