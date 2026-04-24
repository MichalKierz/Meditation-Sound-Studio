use serde::Serialize;

#[derive(Clone, Debug, Serialize)]
pub struct LastStateSnapshot {
    pub last_state_exists: bool,
    pub last_state_updated_at_epoch_ms: Option<u64>,
}

impl LastStateSnapshot {
    pub fn from_last_state(
        last_state_exists: bool,
        last_state_updated_at_epoch_ms: Option<u64>,
    ) -> Self {
        Self {
            last_state_exists,
            last_state_updated_at_epoch_ms,
        }
    }
}
