use audio_io::{PreparedAudioCache, PreparedAudioScope};
use session_schema::{LayerContent, Session};
use std::{
    collections::{HashMap, HashSet},
    sync::{Arc, Condvar, Mutex, MutexGuard},
};

const PREWARM_HISTORY_LIMIT: u64 = 12;

#[derive(Clone, Default)]
pub struct SessionPrewarmRuntime {
    shared: Arc<SharedSessionPrewarmState>,
}

impl SessionPrewarmRuntime {
    pub fn schedule_session(&self, session: &Session, cache: PreparedAudioCache) -> u64 {
        self.schedule_plan(SessionPrewarmPlan::from_session(session), cache)
    }

    pub fn is_generation_complete(&self, generation: u64) -> bool {
        if generation == 0 {
            return true;
        }

        self.shared
            .lock()
            .completed_generations
            .contains(&generation)
    }

    pub fn wait_for_latest_generation(&self) -> Result<(), String> {
        let generation = self.shared.lock().latest_generation;
        if generation == 0 {
            return Ok(());
        }

        self.wait_for_generation(generation).map(|_| ())
    }

    fn schedule_plan(&self, plan: SessionPrewarmPlan, cache: PreparedAudioCache) -> u64 {
        let mut state = self.shared.lock();
        if state.latest_plan.as_ref() == Some(&plan) {
            return state.latest_generation;
        }

        state.latest_generation += 1;
        let generation = state.latest_generation;
        state.latest_plan = Some(plan.clone());
        state.prune_history(generation);

        if plan.targets.is_empty() {
            state.completed_generations.insert(generation);
            self.shared.wake.notify_all();
            return generation;
        }

        drop(state);

        let shared = Arc::clone(&self.shared);
        std::thread::spawn(move || {
            let result = plan.prepare_into(&cache);
            let mut state = shared.lock();
            state.completed_generations.insert(generation);
            match result {
                Ok(()) => {
                    state.generation_errors.remove(&generation);
                }
                Err(error) => {
                    state.generation_errors.insert(generation, error);
                }
            }
            state.prune_history(generation);
            shared.wake.notify_all();
        });

        generation
    }

    pub fn wait_for_generation(&self, generation: u64) -> Result<bool, String> {
        let mut state = self.shared.lock();
        while !state.completed_generations.contains(&generation) {
            state = match self.shared.wake.wait(state) {
                Ok(guard) => guard,
                Err(poisoned) => poisoned.into_inner(),
            };
        }

        if let Some(error) = state.generation_errors.get(&generation) {
            return Err(error.clone());
        }

        Ok(state.latest_generation == generation)
    }
}

struct SharedSessionPrewarmState {
    inner: Mutex<SessionPrewarmState>,
    wake: Condvar,
}

impl SharedSessionPrewarmState {
    fn lock(&self) -> MutexGuard<'_, SessionPrewarmState> {
        match self.inner.lock() {
            Ok(state) => state,
            Err(poisoned) => poisoned.into_inner(),
        }
    }
}

impl Default for SharedSessionPrewarmState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(SessionPrewarmState::default()),
            wake: Condvar::new(),
        }
    }
}

#[derive(Default)]
struct SessionPrewarmState {
    latest_generation: u64,
    latest_plan: Option<SessionPrewarmPlan>,
    completed_generations: HashSet<u64>,
    generation_errors: HashMap<u64, String>,
}

impl SessionPrewarmState {
    fn prune_history(&mut self, latest_generation: u64) {
        let floor = latest_generation.saturating_sub(PREWARM_HISTORY_LIMIT);
        self.completed_generations
            .retain(|generation| *generation >= floor);
        self.generation_errors
            .retain(|generation, _| *generation >= floor);
    }
}

#[derive(Clone, Debug, PartialEq)]
struct SessionPrewarmPlan {
    targets: Vec<SessionPrewarmTarget>,
}

impl SessionPrewarmPlan {
    fn from_session(session: &Session) -> Self {
        let mut targets = session
            .layers
            .iter()
            .filter_map(|layer| match &layer.content {
                LayerContent::Subliminal(settings) => settings.source.as_ref().map(|source| {
                    SessionPrewarmTarget {
                        session_id: session.id.clone(),
                        layer_id: layer.id.clone(),
                        source: source.clone(),
                        loop_settings: settings.loop_settings.clone(),
                        sample_rate: session.sample_rate,
                    }
                }),
                _ => None,
            })
            .collect::<Vec<_>>();

        targets.sort_by(|left, right| left.layer_id.cmp(&right.layer_id));
        Self { targets }
    }

    fn prepare_into(&self, cache: &PreparedAudioCache) -> Result<(), String> {
        for target in &self.targets {
            cache.prepare(
                PreparedAudioScope::new(&target.session_id, &target.layer_id),
                &target.source,
                &target.loop_settings,
                target.sample_rate,
            )
            .map_err(|error| error.to_string())?;
        }

        Ok(())
    }
}

#[derive(Clone, Debug, PartialEq)]
struct SessionPrewarmTarget {
    session_id: String,
    layer_id: String,
    source: session_schema::ImportedAudioFile,
    loop_settings: session_schema::LoopSettings,
    sample_rate: u32,
}

#[cfg(test)]
mod tests {
    use super::*;
    use audio_io::PreparedAudioCacheStats;
    use session_schema::{ImportedAudioFile, LoopSettings, Session};
    use std::{
        env, fs,
        path::{Path, PathBuf},
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn session_prewarm_plan_tracks_subliminal_loop_settings_and_sample_rate() {
        let path = unique_test_path("session-prewarm-plan.wav");
        write_test_wav_stereo(&path, 48_000, 24_000);

        let mut session = Session::default_studio_session();
        let source = imported_audio_file(&path, session.sample_rate, 24_000);

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(source);
                settings.loop_settings = LoopSettings {
                    enabled: true,
                    crossfade_ms: 48,
                };
            }
        }

        let base_plan = SessionPrewarmPlan::from_session(&session);
        assert_eq!(base_plan.targets.len(), 1);

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.loop_settings.crossfade_ms = 96;
            }
        }

        let changed_loop_plan = SessionPrewarmPlan::from_session(&session);
        assert_ne!(base_plan, changed_loop_plan);

        session.sample_rate = 96_000;
        let changed_sample_rate_plan = SessionPrewarmPlan::from_session(&session);
        assert_ne!(changed_loop_plan, changed_sample_rate_plan);

        let _ = fs::remove_file(path);
    }

    #[test]
    fn session_prewarm_runtime_reuses_generation_for_identical_plan() {
        let runtime = SessionPrewarmRuntime::default();
        let cache = PreparedAudioCache::default();
        let path = unique_test_path("session-prewarm-reuse.wav");
        write_test_wav_stereo(&path, 48_000, 24_000);

        let mut session = Session::default_studio_session();
        let source = imported_audio_file(&path, session.sample_rate, 24_000);

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(source);
            }
        }

        let first_generation = runtime.schedule_session(&session, cache.clone());
        let second_generation = runtime.schedule_session(&session, cache.clone());

        assert_eq!(first_generation, second_generation);
        runtime
            .wait_for_latest_generation()
            .expect("scheduled prewarm should complete");
        assert_eq!(
            cache.stats(),
            PreparedAudioCacheStats {
                hits: 0,
                misses: 1,
                evictions: 0,
                entries: 1,
            }
        );

        let _ = fs::remove_file(path);
    }

    #[test]
    fn session_prewarm_runtime_prepares_updated_loop_shape_as_new_generation() {
        let runtime = SessionPrewarmRuntime::default();
        let cache = PreparedAudioCache::default();
        let path = unique_test_path("session-prewarm-updated-loop.wav");
        write_test_wav_stereo(&path, 48_000, 24_000);

        let mut session = Session::default_studio_session();
        let source = imported_audio_file(&path, session.sample_rate, 24_000);

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.source = Some(source);
                settings.loop_settings = LoopSettings {
                    enabled: true,
                    crossfade_ms: 40,
                };
            }
        }

        let first_generation = runtime.schedule_session(&session, cache.clone());
        runtime
            .wait_for_latest_generation()
            .expect("initial prewarm should complete");

        {
            let layer = &mut session.layers[2];
            if let LayerContent::Subliminal(settings) = &mut layer.content {
                settings.loop_settings = LoopSettings {
                    enabled: false,
                    crossfade_ms: 40,
                };
            }
        }

        let second_generation = runtime.schedule_session(&session, cache.clone());
        assert!(second_generation > first_generation);

        runtime
            .wait_for_latest_generation()
            .expect("updated prewarm should complete");
        assert_eq!(
            cache.stats(),
            PreparedAudioCacheStats {
                hits: 0,
                misses: 2,
                evictions: 0,
                entries: 2,
            }
        );

        let _ = fs::remove_file(path);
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
            let phase = index as f32 / sample_rate as f32 * std::f32::consts::TAU * 220.0;
            let left = (phase.sin() * 0.65 * i16::MAX as f32) as i16;
            let right = ((phase * 1.17).sin() * 0.45 * i16::MAX as f32) as i16;
            payload.extend_from_slice(&left.to_le_bytes());
            payload.extend_from_slice(&right.to_le_bytes());
        }

        fs::write(path, payload).expect("should write wav payload");
    }
}
