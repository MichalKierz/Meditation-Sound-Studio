use crate::app_paths;
use serde::Serialize;
use session_schema::{
    BinauralPresetDefinition, Layer, LayerContent, NoisePresetDefinition, PresetCatalog,
    SubliminalPresetDefinition,
};
use std::{
    fs, io,
    path::{Path, PathBuf},
};
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, FilePath};

const AUDIO_LOOP_CATEGORY: &str = "audio-loops";
const BINAURAL_CATEGORY: &str = "binaural-beats";
const NOISE_CATEGORY: &str = "noise";

#[derive(Clone, Debug, Serialize)]
pub struct SavedPresetCatalog {
    pub preset_id: String,
    pub catalog: PresetCatalog,
}

pub fn load_preset_catalog(app: &AppHandle) -> Result<PresetCatalog, String> {
    let preset_root = app_paths::resolve_preset_root(app)?;
    let built_in_catalog = session_schema::preset_catalog();

    ensure_builtin_preset_files(&preset_root, &built_in_catalog)?;

    let mut catalog = built_in_catalog;

    let noise_presets = load_custom_noise_presets(&preset_root);
    if !noise_presets.is_empty() {
        catalog.noise_presets = noise_presets;
    }

    let binaural_presets = load_custom_binaural_presets(&preset_root);
    if !binaural_presets.is_empty() {
        catalog.binaural_presets = binaural_presets;
    }

    let subliminal_presets = load_custom_subliminal_presets(&preset_root);
    if !subliminal_presets.is_empty() {
        catalog.subliminal_presets = subliminal_presets;
    }

    catalog.noise_presets.sort_by(|left, right| {
        left.name
            .to_ascii_lowercase()
            .cmp(&right.name.to_ascii_lowercase())
    });
    catalog.binaural_presets.sort_by(|left, right| {
        left.name
            .to_ascii_lowercase()
            .cmp(&right.name.to_ascii_lowercase())
    });
    catalog.subliminal_presets.sort_by(|left, right| {
        left.name
            .to_ascii_lowercase()
            .cmp(&right.name.to_ascii_lowercase())
    });

    Ok(catalog)
}

pub fn save_layer_preset(
    app: &AppHandle,
    layer: &Layer,
    suggested_name: &str,
) -> Result<Option<SavedPresetCatalog>, String> {
    let preset_root = app_paths::resolve_preset_root(app)?;
    let category_directory = preset_root.join(preset_category(layer));
    fs::create_dir_all(&category_directory).map_err(classify_preset_directory_error)?;

    let suggested_file_name = format!("{}.json", slugify(suggested_name));
    let picked = app
        .dialog()
        .file()
        .set_title("Save Preset")
        .set_directory(&category_directory)
        .set_file_name(suggested_file_name)
        .add_filter("Preset JSON", &["json"])
        .blocking_save_file();

    let Some(file_path) = into_path(picked)? else {
        return Ok(None);
    };
    let preset_path = ensure_json_extension(file_path);
    let preset_name = suggested_name.trim();

    if preset_name.is_empty() {
        return Err(String::from("Preset name cannot be empty."));
    }

    save_layer_preset_to_path(app, layer, preset_name, &preset_path).map(Some)
}

pub fn save_layer_preset_to_path(
    app: &AppHandle,
    layer: &Layer,
    preset_name: &str,
    file_path: &Path,
) -> Result<SavedPresetCatalog, String> {
    let trimmed_name = preset_name.trim();
    if trimmed_name.is_empty() {
        return Err(String::from("Preset name cannot be empty."));
    }

    let existing_catalog = load_preset_catalog(app)?;
    let preset_id = build_user_preset_id(layer, trimmed_name);
    let accent_hex = resolve_preset_accent_hex(layer, &existing_catalog);

    if let Some(parent) = file_path.parent() {
        fs::create_dir_all(parent).map_err(classify_preset_directory_error)?;
    }

    let payload = match &layer.content {
        LayerContent::Noise(settings) => serde_json::to_string_pretty(&NoisePresetDefinition {
            id: preset_id.clone(),
            name: trimmed_name.into(),
            description: format!("User preset saved from {}.", layer.name),
            accent_hex,
            settings: session_schema::NoiseLayerSettings {
                preset_id: preset_id.clone(),
                ..settings.clone()
            },
        })
        .map_err(|_| String::from("failed to serialize preset file"))?,
        LayerContent::Binaural(settings) => {
            serde_json::to_string_pretty(&BinauralPresetDefinition {
                id: preset_id.clone(),
                name: trimmed_name.into(),
                description: format!("User preset saved from {}.", layer.name),
                accent_hex,
                settings: session_schema::BinauralLayerSettings {
                    preset_id: preset_id.clone(),
                    ..settings.clone()
                },
            })
            .map_err(|_| String::from("failed to serialize preset file"))?
        }
        LayerContent::Subliminal(settings) => {
            let mut settings = settings.clone();
            settings.volume_trim_db = 0.0;
            settings.loop_settings.enabled = true;

            serde_json::to_string_pretty(&SubliminalPresetDefinition {
                id: preset_id.clone(),
                name: trimmed_name.into(),
                description: format!("User preset saved from {}.", layer.name),
                accent_hex,
                settings: session_schema::SubliminalLayerSettings {
                    preset_id: Some(preset_id.clone()),
                    source: None,
                    ..settings
                },
            })
            .map_err(|_| String::from("failed to serialize preset file"))?
        }
    };

    fs::write(file_path, payload).map_err(classify_preset_write_error)?;

    Ok(SavedPresetCatalog {
        preset_id,
        catalog: load_preset_catalog(app)?,
    })
}

fn ensure_builtin_preset_files(root: &Path, catalog: &PresetCatalog) -> Result<(), String> {
    ensure_preset_category_directories(root)?;

    for preset in &catalog.noise_presets {
        write_builtin_preset_if_missing(&root.join(NOISE_CATEGORY), &preset.id, preset)?;
    }

    for preset in &catalog.binaural_presets {
        write_builtin_preset_if_missing(&root.join(BINAURAL_CATEGORY), &preset.id, preset)?;
    }

    for preset in &catalog.subliminal_presets {
        let preset = normalize_subliminal_preset(preset.clone());
        write_builtin_preset_if_missing(&root.join(AUDIO_LOOP_CATEGORY), &preset.id, &preset)?;
    }

    Ok(())
}

fn ensure_preset_category_directories(root: &Path) -> Result<(), String> {
    fs::create_dir_all(root.join(NOISE_CATEGORY)).map_err(classify_preset_directory_error)?;
    fs::create_dir_all(root.join(BINAURAL_CATEGORY)).map_err(classify_preset_directory_error)?;
    fs::create_dir_all(root.join(AUDIO_LOOP_CATEGORY)).map_err(classify_preset_directory_error)?;
    Ok(())
}

fn write_builtin_preset_if_missing<T>(
    category_directory: &Path,
    preset_id: &str,
    preset: &T,
) -> Result<(), String>
where
    T: Serialize,
{
    fs::create_dir_all(category_directory).map_err(classify_preset_directory_error)?;

    let preset_path = category_directory.join(format!("{}.json", slugify(preset_id)));

    if preset_path.exists() {
        return Ok(());
    }

    let payload = serde_json::to_string_pretty(preset)
        .map_err(|_| String::from("failed to serialize built-in preset file"))?;

    fs::write(preset_path, payload).map_err(classify_preset_write_error)?;

    Ok(())
}

fn load_custom_noise_presets(root: &Path) -> Vec<NoisePresetDefinition> {
    load_custom_preset_collection(&root.join(NOISE_CATEGORY))
}

fn load_custom_binaural_presets(root: &Path) -> Vec<BinauralPresetDefinition> {
    load_custom_preset_collection(&root.join(BINAURAL_CATEGORY))
}

fn load_custom_subliminal_presets(root: &Path) -> Vec<SubliminalPresetDefinition> {
    load_custom_preset_collection::<SubliminalPresetDefinition>(&root.join(AUDIO_LOOP_CATEGORY))
        .into_iter()
        .map(normalize_subliminal_preset)
        .collect()
}

fn normalize_subliminal_preset(
    mut preset: SubliminalPresetDefinition,
) -> SubliminalPresetDefinition {
    preset.settings.volume_trim_db = 0.0;
    preset.settings.loop_settings.enabled = true;
    preset
}

fn load_custom_preset_collection<T>(directory: &Path) -> Vec<T>
where
    T: serde::de::DeserializeOwned,
{
    let entries = match fs::read_dir(directory) {
        Ok(entries) => entries,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Vec::new(),
        Err(error) => {
            log::warn!(
                "failed to read custom preset directory '{}': {error}",
                directory.display()
            );
            return Vec::new();
        }
    };

    entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.extension().and_then(|value| value.to_str()) == Some("json"))
        .filter_map(load_custom_preset_file)
        .collect()
}

fn load_custom_preset_file<T>(path: PathBuf) -> Option<T>
where
    T: serde::de::DeserializeOwned,
{
    let raw = match fs::read_to_string(&path) {
        Ok(raw) => raw,
        Err(error) => {
            log::warn!("failed to read custom preset '{}': {error}", path.display());
            return None;
        }
    };

    match serde_json::from_str(&raw) {
        Ok(preset) => Some(preset),
        Err(error) => {
            log::warn!("failed to parse custom preset '{}': {error}", path.display());
            None
        }
    }
}

#[cfg(test)]
fn custom_preset_file_path(root: &Path, layer: &Layer, preset_name: &str) -> PathBuf {
    root.join(preset_category(layer))
        .join(format!("{}.json", slugify(preset_name)))
}

fn ensure_json_extension(path: PathBuf) -> PathBuf {
    if path
        .extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("json"))
    {
        return path;
    }

    path.with_extension("json")
}


fn into_path(path: Option<FilePath>) -> Result<Option<PathBuf>, String> {
    path.map(|selected| selected.into_path().map_err(|error| error.to_string()))
        .transpose()
}

fn build_user_preset_id(layer: &Layer, preset_name: &str) -> String {
    format!("user-{}-{}", preset_category(layer), slugify(preset_name))
}

fn preset_category(layer: &Layer) -> &'static str {
    match &layer.content {
        LayerContent::Noise(_) => NOISE_CATEGORY,
        LayerContent::Binaural(_) => BINAURAL_CATEGORY,
        LayerContent::Subliminal(_) => AUDIO_LOOP_CATEGORY,
    }
}

fn resolve_preset_accent_hex(layer: &Layer, catalog: &PresetCatalog) -> String {
    match &layer.content {
        LayerContent::Noise(settings) => catalog
            .noise_presets
            .iter()
            .find(|preset| preset.id == settings.preset_id)
            .map(|preset| preset.accent_hex.clone())
            .unwrap_or_else(|| String::from("#7b776f")),
        LayerContent::Binaural(settings) => catalog
            .binaural_presets
            .iter()
            .find(|preset| preset.id == settings.preset_id)
            .map(|preset| preset.accent_hex.clone())
            .unwrap_or_else(|| String::from("#6d28d9")),
        LayerContent::Subliminal(settings) => settings
            .preset_id
            .as_ref()
            .and_then(|preset_id| {
                catalog
                    .subliminal_presets
                    .iter()
                    .find(|preset| preset.id == *preset_id)
            })
            .map(|preset| preset.accent_hex.clone())
            .unwrap_or_else(|| String::from("#7b776f")),
    }
}

fn slugify(value: &str) -> String {
    let slug = value
        .trim()
        .to_ascii_lowercase()
        .chars()
        .map(|character| {
            if character.is_ascii_alphanumeric() {
                character
            } else {
                '-'
            }
        })
        .collect::<String>()
        .split('-')
        .filter(|segment| !segment.is_empty())
        .collect::<Vec<_>>()
        .join("-");

    if slug.is_empty() {
        String::from("preset")
    } else {
        slug
    }
}

fn classify_preset_directory_error(error: io::Error) -> String {
    match error.kind() {
        io::ErrorKind::PermissionDenied => String::from("preset directory is not writable"),
        _ => String::from("failed to prepare preset directory"),
    }
}

fn classify_preset_write_error(error: io::Error) -> String {
    match error.kind() {
        io::ErrorKind::PermissionDenied => String::from("preset file is not writable"),
        io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => {
            String::from("preset storage is full")
        }
        _ => String::from("failed to write preset file"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use session_schema::Session;

    #[test]
    fn custom_noise_preset_path_uses_presets_folder_and_kind_subfolder() {
        let session = Session::default_studio_session();
        let path = custom_preset_file_path(
            Path::new("D:\\portable\\preset"),
            &session.layers[0],
            "Deep Focus",
        );

        assert_eq!(
            path,
            PathBuf::from("D:\\portable\\preset\\noise\\deep-focus.json")
        );
    }

    #[test]
    fn custom_audio_loop_preset_path_uses_audio_loop_subfolder() {
        let session = Session::default_studio_session();
        let path = custom_preset_file_path(
            Path::new("D:\\portable\\preset"),
            &session.layers[2],
            "Slow Whisper",
        );

        assert_eq!(
            path,
            PathBuf::from("D:\\portable\\preset\\audio-loops\\slow-whisper.json")
        );
    }

    #[test]
    fn user_preset_id_is_namespaced_by_kind() {
        let session = Session::default_studio_session();

        assert_eq!(
            build_user_preset_id(&session.layers[1], "Theta Flow"),
            "user-binaural-beats-theta-flow"
        );
    }

    #[test]
    fn ensure_json_extension_preserves_existing_json_suffix() {
        assert_eq!(
            ensure_json_extension(PathBuf::from("D:\\preset\\noise\\focus.json")),
            PathBuf::from("D:\\preset\\noise\\focus.json")
        );
    }

    #[test]
    fn ensure_json_extension_adds_suffix_when_user_omits_it() {
        assert_eq!(
            ensure_json_extension(PathBuf::from("D:\\preset\\noise\\focus")),
            PathBuf::from("D:\\preset\\noise\\focus.json")
        );
    }

}
