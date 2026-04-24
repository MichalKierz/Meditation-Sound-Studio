use crate::{
    prepare_imported_audio,
    source_file::{read_source_metadata, validate_source_file},
    AudioIoError, PreparedAudioBuffer,
};
use session_schema::{ImportedAudioFile, LayerContent, LoopSettings, Session};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard},
    time::UNIX_EPOCH,
};

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub struct PreparedAudioScope {
    pub session_id: String,
    pub layer_id: String,
}

impl PreparedAudioScope {
    pub fn new(session_id: impl Into<String>, layer_id: impl Into<String>) -> PreparedAudioScope {
        PreparedAudioScope {
            session_id: session_id.into(),
            layer_id: layer_id.into(),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct PreparedAudioCacheStats {
    pub hits: usize,
    pub misses: usize,
    pub evictions: usize,
    pub entries: usize,
}

#[derive(Clone, Default)]
pub struct PreparedAudioCache {
    state: Arc<Mutex<PreparedAudioCacheState>>,
}

#[derive(Default)]
struct PreparedAudioCacheState {
    entries: HashMap<PreparedAudioCacheKey, Arc<PreparedAudioBuffer>>,
    hits: usize,
    misses: usize,
    evictions: usize,
}

impl PreparedAudioCache {
    pub fn prepare(
        &self,
        scope: PreparedAudioScope,
        source: &ImportedAudioFile,
        loop_settings: &LoopSettings,
        target_sample_rate: u32,
    ) -> Result<Arc<PreparedAudioBuffer>, AudioIoError> {
        if target_sample_rate == 0 {
            return Err(AudioIoError::InvalidTargetSampleRate);
        }

        let key = PreparedAudioCacheKey::from_live_source(
            scope,
            source,
            loop_settings,
            target_sample_rate,
        )?;

        {
            let mut state = self.lock_state();
            if let Some(prepared) = state.entries.get(&key).cloned() {
                state.hits += 1;
                return Ok(prepared);
            }
        }

        let prepared = Arc::new(prepare_imported_audio(
            source,
            loop_settings,
            target_sample_rate,
        )?);

        let mut state = self.lock_state();
        if let Some(existing) = state.entries.get(&key).cloned() {
            state.hits += 1;
            return Ok(existing);
        }

        state.entries.insert(key, Arc::clone(&prepared));
        state.misses += 1;

        Ok(prepared)
    }

    pub fn retain_session_layers(&self, session: &Session) {
        let valid_keys = session
            .layers
            .iter()
            .filter_map(|layer| match &layer.content {
                LayerContent::Subliminal(settings) => settings.source.as_ref().map(|source| {
                    PreparedAudioCacheKey::from_snapshot(
                        PreparedAudioScope::new(&session.id, &layer.id),
                        source,
                        &settings.loop_settings,
                        session.sample_rate,
                    )
                }),
                _ => None,
            })
            .collect::<HashSet<_>>();

        let mut state = self.lock_state();
        let before = state.entries.len();
        state.entries.retain(|key, _| valid_keys.contains(key));
        state.evictions += before.saturating_sub(state.entries.len());
    }

    pub fn clear(&self) {
        let mut state = self.lock_state();
        state.evictions += state.entries.len();
        state.entries.clear();
    }

    pub fn stats(&self) -> PreparedAudioCacheStats {
        let state = self.lock_state();
        PreparedAudioCacheStats {
            hits: state.hits,
            misses: state.misses,
            evictions: state.evictions,
            entries: state.entries.len(),
        }
    }

    fn lock_state(&self) -> MutexGuard<'_, PreparedAudioCacheState> {
        match self.state.lock() {
            Ok(state) => state,
            Err(poisoned) => poisoned.into_inner(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
struct PreparedAudioCacheKey {
    scope: PreparedAudioScope,
    source_path: String,
    target_sample_rate: u32,
    loop_enabled: bool,
    crossfade_ms: u32,
    source_revision: SourceRevision,
}

impl PreparedAudioCacheKey {
    fn from_live_source(
        scope: PreparedAudioScope,
        source: &ImportedAudioFile,
        loop_settings: &LoopSettings,
        target_sample_rate: u32,
    ) -> Result<Self, AudioIoError> {
        let source_path = PathBuf::from(&source.source_path);
        let revision = current_source_revision(&source_path)?;

        Ok(Self::new(
            scope,
            normalize_source_path(&source_path, &source.source_path),
            loop_settings,
            target_sample_rate,
            revision,
        ))
    }

    fn from_snapshot(
        scope: PreparedAudioScope,
        source: &ImportedAudioFile,
        loop_settings: &LoopSettings,
        target_sample_rate: u32,
    ) -> Self {
        let source_path = PathBuf::from(&source.source_path);
        let revision = snapshot_source_revision(&source_path, source.file_size_bytes);

        Self::new(
            scope,
            normalize_source_path(&source_path, &source.source_path),
            loop_settings,
            target_sample_rate,
            revision,
        )
    }

    fn new(
        scope: PreparedAudioScope,
        source_path: String,
        loop_settings: &LoopSettings,
        target_sample_rate: u32,
        source_revision: SourceRevision,
    ) -> Self {
        Self {
            scope,
            source_path,
            target_sample_rate,
            loop_enabled: loop_settings.enabled,
            crossfade_ms: loop_settings.crossfade_ms,
            source_revision,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
struct SourceRevision {
    file_size_bytes: u64,
    modified_unix_ms: Option<u128>,
}

fn current_source_revision(path: &Path) -> Result<SourceRevision, AudioIoError> {
    validate_source_file(path)?;

    let metadata = read_source_metadata(path)?;
    Ok(SourceRevision {
        file_size_bytes: metadata.len(),
        modified_unix_ms: metadata
            .modified()
            .ok()
            .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
            .map(|duration| duration.as_millis()),
    })
}

fn snapshot_source_revision(path: &Path, fallback_file_size_bytes: u64) -> SourceRevision {
    match fs::metadata(path) {
        Ok(metadata) if metadata.is_file() && metadata.len() > 0 => SourceRevision {
            file_size_bytes: metadata.len(),
            modified_unix_ms: metadata
                .modified()
                .ok()
                .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                .map(|duration| duration.as_millis()),
        },
        _ => SourceRevision {
            file_size_bytes: fallback_file_size_bytes,
            modified_unix_ms: None,
        },
    }
}

fn normalize_source_path(path: &Path, fallback: &str) -> String {
    if fallback.trim().is_empty() {
        return String::new();
    }

    fs::canonicalize(path)
        .unwrap_or_else(|_| path.to_path_buf())
        .to_str()
        .map(str::to_owned)
        .unwrap_or_else(|| fallback.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        env,
        path::{Path, PathBuf},
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn prepare_reuses_cached_buffer_for_same_scope_and_source() {
        let path = unique_test_path("audio-io-cache-hit.wav");
        write_test_wav_stereo(&path, 48_000, 24_000);
        let source = imported_audio_file(&path, 48_000, 24_000);
        let cache = PreparedAudioCache::default();

        let first = cache
            .prepare(
                PreparedAudioScope::new("session-a", "layer-s"),
                &source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 30,
                },
                48_000,
            )
            .expect("first prepare should work");
        let second = cache
            .prepare(
                PreparedAudioScope::new("session-a", "layer-s"),
                &source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 30,
                },
                48_000,
            )
            .expect("second prepare should reuse cache");

        assert!(Arc::ptr_eq(&first, &second));
        assert_eq!(
            cache.stats(),
            PreparedAudioCacheStats {
                hits: 1,
                misses: 1,
                evictions: 0,
                entries: 1,
            }
        );

        let _ = fs::remove_file(path);
    }

    #[test]
    fn prepare_creates_distinct_cache_entries_for_different_loop_settings() {
        let path = unique_test_path("audio-io-cache-loop-shape.wav");
        write_test_wav_stereo(&path, 48_000, 24_000);
        let source = imported_audio_file(&path, 48_000, 24_000);
        let scope = PreparedAudioScope::new("session-a", "layer-s");
        let cache = PreparedAudioCache::default();

        let looped = cache
            .prepare(
                scope.clone(),
                &source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 30,
                },
                48_000,
            )
            .expect("looped prepare should work");
        let loop_disabled = cache
            .prepare(
                scope.clone(),
                &source,
                &LoopSettings {
                    enabled: false,
                    crossfade_ms: 30,
                },
                48_000,
            )
            .expect("loop-disabled prepare should work");
        let shorter_crossfade = cache
            .prepare(
                scope,
                &source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 10,
                },
                48_000,
            )
            .expect("alternate crossfade prepare should work");

        assert!(!Arc::ptr_eq(&looped, &loop_disabled));
        assert!(!Arc::ptr_eq(&looped, &shorter_crossfade));
        assert_eq!(
            cache.stats(),
            PreparedAudioCacheStats {
                hits: 0,
                misses: 3,
                evictions: 0,
                entries: 3,
            }
        );

        let _ = fs::remove_file(path);
    }

    #[test]
    fn retain_session_layers_evicts_stale_layer_entries() {
        let first_path = unique_test_path("audio-io-cache-retain-a.wav");
        let second_path = unique_test_path("audio-io-cache-retain-b.wav");
        write_test_wav_stereo(&first_path, 48_000, 24_000);
        write_test_wav_stereo(&second_path, 48_000, 36_000);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(imported_audio_file(&first_path, sample_rate, 24_000));
            }
        }

        let scope = PreparedAudioScope::new(&session.id, &session.layers[2].id);
        let source = session.layers[2]
            .content
            .subliminal_settings()
            .and_then(|settings| settings.source.as_ref())
            .cloned()
            .expect("source should exist");

        let cache = PreparedAudioCache::default();
        cache
            .prepare(
                scope.clone(),
                &source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 20,
                },
                sample_rate,
            )
            .expect("initial prepare should succeed");
        assert_eq!(cache.stats().entries, 1);

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(imported_audio_file(&second_path, sample_rate, 36_000));
            }
        }

        cache.retain_session_layers(&session);
        assert_eq!(
            cache.stats(),
            PreparedAudioCacheStats {
                hits: 0,
                misses: 1,
                evictions: 1,
                entries: 0,
            }
        );

        let next_source = session.layers[2]
            .content
            .subliminal_settings()
            .and_then(|settings| settings.source.as_ref())
            .cloned()
            .expect("updated source should exist");
        cache
            .prepare(
                scope,
                &next_source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 20,
                },
                sample_rate,
            )
            .expect("updated prepare should succeed");

        assert_eq!(
            cache.stats(),
            PreparedAudioCacheStats {
                hits: 0,
                misses: 2,
                evictions: 1,
                entries: 1,
            }
        );

        let _ = fs::remove_file(first_path);
        let _ = fs::remove_file(second_path);
    }

    #[test]
    fn retain_session_layers_evicts_entries_when_loop_settings_change() {
        let path = unique_test_path("audio-io-cache-retain-loop.wav");
        write_test_wav_stereo(&path, 48_000, 24_000);

        let mut session = Session::default_studio_session();
        let sample_rate = session.sample_rate;
        let source = imported_audio_file(&path, sample_rate, 24_000);

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(source.clone());
                settings.loop_settings = LoopSettings {
                    enabled: true,
                    crossfade_ms: 30,
                };
            }
        }

        let scope = PreparedAudioScope::new(&session.id, &session.layers[2].id);
        let cache = PreparedAudioCache::default();
        cache
            .prepare(
                scope,
                &source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 30,
                },
                sample_rate,
            )
            .expect("initial looped prepare should succeed");
        assert_eq!(cache.stats().entries, 1);

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.loop_settings = LoopSettings {
                    enabled: false,
                    crossfade_ms: 30,
                };
            }
        }

        cache.retain_session_layers(&session);
        assert_eq!(
            cache.stats(),
            PreparedAudioCacheStats {
                hits: 0,
                misses: 1,
                evictions: 1,
                entries: 0,
            }
        );

        let _ = fs::remove_file(path);
    }

    #[test]
    fn prepared_audio_cache_shares_entries_across_clones() {
        let path = unique_test_path("audio-io-cache-shared-clone.wav");
        write_test_wav_stereo(&path, 48_000, 24_000);
        let source = imported_audio_file(&path, 48_000, 24_000);
        let cache = PreparedAudioCache::default();
        let cloned_cache = cache.clone();
        let scope = PreparedAudioScope::new("session-a", "layer-s");

        let first = cache
            .prepare(
                scope.clone(),
                &source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 24,
                },
                48_000,
            )
            .expect("first prepare should succeed");
        let second = cloned_cache
            .prepare(
                scope,
                &source,
                &LoopSettings {
                    enabled: true,
                    crossfade_ms: 24,
                },
                48_000,
            )
            .expect("shared clone should hit the same entry");

        assert!(Arc::ptr_eq(&first, &second));
        assert_eq!(
            cache.stats(),
            PreparedAudioCacheStats {
                hits: 1,
                misses: 1,
                evictions: 0,
                entries: 1,
            }
        );

        let _ = fs::remove_file(path);
    }

    trait SubliminalSettingsExt {
        fn subliminal_settings(&self) -> Option<&session_schema::SubliminalLayerSettings>;
    }

    impl SubliminalSettingsExt for LayerContent {
        fn subliminal_settings(&self) -> Option<&session_schema::SubliminalLayerSettings> {
            match self {
                LayerContent::Subliminal(settings) => Some(settings),
                _ => None,
            }
        }
    }

    fn imported_audio_file(path: &Path, sample_rate: u32, frame_count: u64) -> ImportedAudioFile {
        ImportedAudioFile {
            source_path: path.to_string_lossy().to_string(),
            file_name: path
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("import.wav")
                .to_string(),
            file_size_bytes: fs::metadata(path).expect("metadata should exist").len(),
            container: "WAV".into(),
            codec: "PCM".into(),
            channels: 2,
            sample_rate,
            frame_count,
            duration_seconds: frame_count as f64 / sample_rate as f64,
        }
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

    fn write_test_wav_stereo(path: &Path, sample_rate: u32, frames: u32) {
        let channels = 2_u16;
        let bits_per_sample = 16_u16;
        let bytes_per_sample = u32::from(bits_per_sample / 8);
        let byte_rate = sample_rate * u32::from(channels) * bytes_per_sample;
        let block_align = channels * (bits_per_sample / 8);
        let data_size = frames * u32::from(channels) * bytes_per_sample;
        let riff_size = 36 + data_size;

        let mut payload = Vec::with_capacity((44 + data_size) as usize);
        payload.extend_from_slice(b"RIFF");
        payload.extend_from_slice(&riff_size.to_le_bytes());
        payload.extend_from_slice(b"WAVE");
        payload.extend_from_slice(b"fmt ");
        payload.extend_from_slice(&16_u32.to_le_bytes());
        payload.extend_from_slice(&1_u16.to_le_bytes());
        payload.extend_from_slice(&channels.to_le_bytes());
        payload.extend_from_slice(&sample_rate.to_le_bytes());
        payload.extend_from_slice(&byte_rate.to_le_bytes());
        payload.extend_from_slice(&block_align.to_le_bytes());
        payload.extend_from_slice(&bits_per_sample.to_le_bytes());
        payload.extend_from_slice(b"data");
        payload.extend_from_slice(&data_size.to_le_bytes());

        for index in 0..frames {
            let phase = index as f32 / sample_rate as f32 * std::f32::consts::TAU * 180.0;
            let left = (phase.sin() * 0.6 * i16::MAX as f32) as i16;
            let right = ((phase * 1.15).sin() * 0.4 * i16::MAX as f32) as i16;
            payload.extend_from_slice(&left.to_le_bytes());
            payload.extend_from_slice(&right.to_le_bytes());
        }

        fs::write(path, payload).expect("should write wav payload");
    }
}
