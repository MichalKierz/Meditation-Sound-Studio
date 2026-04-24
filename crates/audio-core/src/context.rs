use audio_io::{
    AudioIoError, PreparedAudioBuffer, PreparedAudioCache, PreparedAudioCacheStats,
    PreparedAudioScope,
};
use session_schema::{ImportedAudioFile, LoopSettings, Session};
use std::sync::Arc;

pub struct SessionRenderContext {
    prepared_audio_cache: PreparedAudioCache,
}

impl SessionRenderContext {
    pub fn with_prepared_audio_cache(prepared_audio_cache: PreparedAudioCache) -> Self {
        Self {
            prepared_audio_cache,
        }
    }

    pub fn sync_session(&mut self, session: &Session) {
        self.prepared_audio_cache.retain_session_layers(session);
    }

    pub fn prepare_imported_audio(
        &mut self,
        session_id: &str,
        layer_id: &str,
        source: &ImportedAudioFile,
        loop_settings: &LoopSettings,
        target_sample_rate: u32,
    ) -> Result<Arc<PreparedAudioBuffer>, AudioIoError> {
        self.prepared_audio_cache.prepare(
            PreparedAudioScope::new(session_id, layer_id),
            source,
            loop_settings,
            target_sample_rate,
        )
    }

    pub fn prepared_audio_cache_stats(&self) -> PreparedAudioCacheStats {
        self.prepared_audio_cache.stats()
    }

    pub fn clear(&mut self) {
        self.prepared_audio_cache.clear();
    }
}

impl Default for SessionRenderContext {
    fn default() -> Self {
        Self::with_prepared_audio_cache(PreparedAudioCache::default())
    }
}
