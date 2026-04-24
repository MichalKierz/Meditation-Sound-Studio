use crate::{
    engine::{run_export, ExportControl, ExportProgressUpdate},
    estimate_render, ExportError, ExportReport, ExportRequest, ExportSnapshot, ExportStatus,
};
use audio_core::{audible_layer_count, MeterSnapshot};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread::{self, JoinHandle},
};

pub struct ExportController {
    snapshot: Arc<Mutex<ExportSnapshot>>,
    cancel_requested: Arc<AtomicBool>,
    worker: Option<JoinHandle<()>>,
}

impl ExportController {
    pub fn start(&mut self, request: ExportRequest) -> Result<ExportSnapshot, ExportError> {
        request.validate()?;
        self.reap_finished_worker();

        if self
            .worker
            .as_ref()
            .is_some_and(|worker| !worker.is_finished())
        {
            return Err(ExportError::AlreadyRunning);
        }

        let estimate = estimate_render(&request)?;
        let initial_snapshot = ExportSnapshot {
            status: ExportStatus::Running,
            output_path: Some(request.output_path.clone()),
            format: Some(request.session.export.format.clone()),
            progress_percent: 0.0,
            processed_frames: 0,
            total_frames: estimate.total_frames,
            meter: MeterSnapshot::default(),
            active_layer_count: audible_layer_count(&request.session),
            rendered_layer_count: 0,
            skipped_layer_count: 0,
            warnings: Vec::new(),
            error_message: None,
        };
        self.replace_snapshot(initial_snapshot.clone());
        self.cancel_requested.store(false, Ordering::SeqCst);

        let snapshot = Arc::clone(&self.snapshot);
        let cancel_requested = Arc::clone(&self.cancel_requested);
        self.worker = Some(thread::spawn(move || {
            let result = run_export(&request, |progress| {
                publish_progress(&snapshot, &request, &cancel_requested, progress)
            });
            finalize_snapshot(snapshot, cancel_requested, request, result);
        }));

        Ok(initial_snapshot)
    }

    pub fn cancel(&mut self) -> ExportSnapshot {
        self.reap_finished_worker();

        if self
            .worker
            .as_ref()
            .is_some_and(|worker| !worker.is_finished())
        {
            self.cancel_requested.store(true, Ordering::SeqCst);
            self.update_snapshot(|snapshot| {
                if matches!(snapshot.status, ExportStatus::Running) {
                    snapshot.status = ExportStatus::Cancelling;
                }
            });
        }

        self.snapshot()
    }

    pub fn snapshot(&mut self) -> ExportSnapshot {
        self.reap_finished_worker();

        self.snapshot
            .lock()
            .map(|snapshot| snapshot.clone())
            .unwrap_or_else(|_| poisoned_snapshot())
    }

    fn replace_snapshot(&self, snapshot: ExportSnapshot) {
        if let Ok(mut current) = self.snapshot.lock() {
            *current = snapshot;
        }
    }

    fn update_snapshot(&self, update: impl FnOnce(&mut ExportSnapshot)) {
        if let Ok(mut snapshot) = self.snapshot.lock() {
            update(&mut snapshot);
        }
    }

    fn reap_finished_worker(&mut self) {
        let should_join = self
            .worker
            .as_ref()
            .is_some_and(|worker| worker.is_finished());
        if !should_join {
            return;
        }

        if let Some(worker) = self.worker.take() {
            if worker.join().is_err() {
                self.update_snapshot(|snapshot| {
                    snapshot.status = ExportStatus::Failed;
                    snapshot.error_message = Some(ExportError::WorkerPanicked.to_string());
                });
            }
        }
    }
}

impl Default for ExportController {
    fn default() -> Self {
        Self {
            snapshot: Arc::new(Mutex::new(ExportSnapshot::default())),
            cancel_requested: Arc::new(AtomicBool::new(false)),
            worker: None,
        }
    }
}

fn publish_progress(
    snapshot: &Arc<Mutex<ExportSnapshot>>,
    request: &ExportRequest,
    cancel_requested: &Arc<AtomicBool>,
    progress: ExportProgressUpdate,
) -> ExportControl {
    let cancel_now = cancel_requested.load(Ordering::SeqCst);
    if let Ok(mut current) = snapshot.lock() {
        current.status = if cancel_now {
            ExportStatus::Cancelling
        } else {
            ExportStatus::Running
        };
        current.output_path = Some(request.output_path.clone());
        current.format = Some(request.session.export.format.clone());
        current.progress_percent = progress.progress_percent();
        current.processed_frames = progress.processed_frames;
        current.total_frames = progress.total_frames;
        current.meter = progress.meter;
        current.active_layer_count = progress.summary.active_layer_count;
        current.rendered_layer_count = progress.summary.rendered_layer_count;
        current.skipped_layer_count = progress.summary.skipped_layer_count;
        current.warnings = progress
            .summary
            .warnings
            .iter()
            .map(|warning| warning.message.clone())
            .collect();
        current.error_message = None;
    }

    if cancel_now {
        ExportControl::Cancel
    } else {
        ExportControl::Continue
    }
}

fn finalize_snapshot(
    snapshot: Arc<Mutex<ExportSnapshot>>,
    _cancel_requested: Arc<AtomicBool>,
    request: ExportRequest,
    result: Result<ExportReport, ExportError>,
) {
    if let Ok(mut current) = snapshot.lock() {
        match result {
            Ok(report) => {
                current.status = ExportStatus::Completed;
                current.output_path = Some(report.output_path);
                current.format = Some(report.format);
                current.progress_percent = 100.0;
                current.processed_frames = report.total_frames;
                current.total_frames = report.total_frames;
                current.meter = report.meter;
                current.active_layer_count = report.active_layer_count;
                current.rendered_layer_count = report.rendered_layer_count;
                current.skipped_layer_count = report.skipped_layer_count;
                current.warnings = report.warnings;
                current.error_message = None;
            }
            Err(ExportError::Cancelled) => {
                current.status = ExportStatus::Cancelled;
                current.output_path = Some(request.output_path);
                current.format = Some(request.session.export.format);
                current.error_message = None;
            }
            Err(error) => {
                current.status = ExportStatus::Failed;
                current.output_path = Some(request.output_path);
                current.format = Some(request.session.export.format);
                current.error_message = Some(error.to_string());
            }
        }
    }
}

fn poisoned_snapshot() -> ExportSnapshot {
    ExportSnapshot {
        status: ExportStatus::Failed,
        error_message: Some(String::from("Export snapshot lock was poisoned.")),
        ..ExportSnapshot::default()
    }
}
