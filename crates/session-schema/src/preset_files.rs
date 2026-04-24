use crate::{
    BinauralPresetDefinition, NoisePresetDefinition, PresetCatalog, SubliminalPresetDefinition,
};
use serde::de::DeserializeOwned;
use std::sync::OnceLock;

static NOISE_PRESETS: OnceLock<Vec<NoisePresetDefinition>> = OnceLock::new();
static BINAURAL_PRESETS: OnceLock<Vec<BinauralPresetDefinition>> = OnceLock::new();
static SUBLIMINAL_PRESETS: OnceLock<Vec<SubliminalPresetDefinition>> = OnceLock::new();

pub fn builtin_preset_catalog() -> PresetCatalog {
    PresetCatalog {
        noise_presets: noise_presets(),
        binaural_presets: binaural_presets(),
        subliminal_presets: subliminal_presets(),
        session_templates: Vec::new(),
    }
}

pub(crate) fn noise_presets() -> Vec<NoisePresetDefinition> {
    NOISE_PRESETS
        .get_or_init(|| {
            load_builtin_preset_collection(include_str!("../preset/noise.json"), "noise")
        })
        .clone()
}

pub(crate) fn binaural_presets() -> Vec<BinauralPresetDefinition> {
    BINAURAL_PRESETS
        .get_or_init(|| {
            load_builtin_preset_collection(
                include_str!("../preset/binaural-beats.json"),
                "binaural beats",
            )
        })
        .clone()
}

pub(crate) fn subliminal_presets() -> Vec<SubliminalPresetDefinition> {
    SUBLIMINAL_PRESETS
        .get_or_init(|| {
            load_builtin_preset_collection(
                include_str!("../preset/audio-loops.json"),
                "audio loops",
            )
        })
        .clone()
}

fn load_builtin_preset_collection<T>(raw: &str, collection_name: &str) -> Vec<T>
where
    T: DeserializeOwned,
{
    serde_json::from_str(raw).unwrap_or_else(|error| {
        panic!("failed to parse built-in {collection_name} presets: {error}")
    })
}
