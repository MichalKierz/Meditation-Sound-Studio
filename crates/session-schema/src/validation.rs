use crate::{
    BrainwaveModulation, ImportedAudioFile, LayerContent, LoopSettings, Session, ValidationIssue,
    WobbleSettings,
};
use std::collections::HashSet;

impl Session {
    pub fn validate(&self) -> Result<(), Vec<ValidationIssue>> {
        let mut issues = Vec::new();

        if self.name.trim().is_empty() {
            issues.push(issue("session.name", "Session name cannot be empty."));
        }

        if !matches!(self.sample_rate, 44_100 | 48_000 | 96_000) {
            issues.push(issue(
                "session.sample_rate",
                "Sample rate must be one of 44100, 48000 or 96000 Hz.",
            ));
        }

        validate_percent("session.preview_gain", self.preview_gain, &mut issues);
        validate_percent(
            "session.preview.safe_gain",
            self.preview.safe_gain,
            &mut issues,
        );
        validate_percent("session.master.gain", self.master.gain, &mut issues);

        if !self.preview.continuous {
            issues.push(issue(
                "session.preview.continuous",
                "Preview must remain continuous for the desktop player.",
            ));
        }

        if !(0.0..=36.0).contains(&self.master.soft_clip_drive) {
            issues.push(issue(
                "session.master.soft_clip_drive",
                "Soft clip drive must be between 0 and 36 percent.",
            ));
        }

        if matches!(self.export.format, crate::ExportFormat::Mp3)
            && !matches!(self.export.bitrate_kbps, 128 | 192 | 256 | 320)
        {
            issues.push(issue(
                "session.export.bitrate_kbps",
                "Export bitrate must be one of 128, 192, 256 or 320 kbps.",
            ));
        }

        if !(1..=720).contains(&self.export.duration_minutes) {
            issues.push(issue(
                "session.export.duration_minutes",
                "Export duration must be between 1 and 720 minutes.",
            ));
        }

        if self.export.file_stem.trim().is_empty() {
            issues.push(issue(
                "session.export.file_stem",
                "Export file stem cannot be empty.",
            ));
        }

        let mut seen_ids = HashSet::new();
        for (index, layer) in self.layers.iter().enumerate() {
            let layer_path = format!("session.layers[{index}]");
            if !seen_ids.insert(layer.id.clone()) {
                issues.push(issue(
                    format!("{layer_path}.id"),
                    "Layer id must be unique within the session.",
                ));
            }

            if layer.name.trim().is_empty() {
                issues.push(issue(
                    format!("{layer_path}.name"),
                    "Layer name cannot be empty.",
                ));
            }

            validate_percent(format!("{layer_path}.gain"), layer.gain, &mut issues);
            layer
                .content
                .validate(&layer_path, layer.enabled, &mut issues);
        }

        if issues.is_empty() {
            Ok(())
        } else {
            Err(issues)
        }
    }
}

impl LayerContent {
    pub fn kind_label(&self) -> &'static str {
        match self {
            Self::Noise(_) => "Noise",
            Self::Binaural(_) => "Binaural",
            Self::Subliminal(_) => "Subliminal",
        }
    }

    fn validate(&self, path: &str, _enabled: bool, issues: &mut Vec<ValidationIssue>) {
        match self {
            Self::Noise(settings) => {
                validate_range(format!("{path}.alpha"), settings.alpha, -2.0, 2.6, issues);
                validate_range(format!("{path}.tilt"), settings.tilt, -1.5, 1.5, issues);

                if settings.low_cut_hz >= settings.high_cut_hz {
                    issues.push(issue(
                        format!("{path}.high_cut_hz"),
                        "High cut must stay above low cut.",
                    ));
                }

                validate_range(
                    format!("{path}.stereo_width"),
                    settings.stereo_width,
                    0.0,
                    100.0,
                    issues,
                );
                validate_range(
                    format!("{path}.movement_amount"),
                    settings.movement_amount,
                    0.0,
                    100.0,
                    issues,
                );
                validate_wobble(format!("{path}.wobble"), &settings.wobble, issues);
                validate_brainwave(format!("{path}.brainwave"), &settings.brainwave, issues);
            }
            Self::Binaural(settings) => {
                validate_positive(
                    format!("{path}.carrier_frequency_hz"),
                    settings.carrier_frequency_hz,
                    issues,
                );
                validate_range(
                    format!("{path}.beat_frequency_hz"),
                    settings.beat_frequency_hz,
                    0.1,
                    60.0,
                    issues,
                );
                validate_range(
                    format!("{path}.isochronic_depth"),
                    settings.isochronic_depth,
                    0.0,
                    100.0,
                    issues,
                );
                validate_range(
                    format!("{path}.harmonics_amount"),
                    settings.harmonics_amount,
                    0.0,
                    100.0,
                    issues,
                );
                validate_range(
                    format!("{path}.stereo_spread"),
                    settings.stereo_spread,
                    0.0,
                    100.0,
                    issues,
                );
                validate_range(
                    format!("{path}.phase_offset_degrees"),
                    settings.phase_offset_degrees,
                    0.0,
                    360.0,
                    issues,
                );
                validate_range(
                    format!("{path}.drift_rate_hz"),
                    settings.drift_rate_hz,
                    0.1,
                    20.0,
                    issues,
                );
                validate_range(
                    format!("{path}.drift_depth"),
                    settings.drift_depth,
                    0.0,
                    100.0,
                    issues,
                );
            }
            Self::Subliminal(settings) => {
                if let Some(source) = &settings.source {
                    validate_imported_audio_file(format!("{path}.source"), source, issues);
                }

                validate_loop_settings(
                    format!("{path}.loop_settings"),
                    &settings.loop_settings,
                    issues,
                );
                validate_range(
                    format!("{path}.playback_rate"),
                    settings.playback_rate,
                    0.25,
                    4.0,
                    issues,
                );
                validate_range(
                    format!("{path}.volume_trim_db"),
                    settings.volume_trim_db,
                    -48.0,
                    12.0,
                    issues,
                );
                validate_range(
                    format!("{path}.stereo_width"),
                    settings.stereo_width,
                    0.0,
                    100.0,
                    issues,
                );
                validate_range(format!("{path}.pan"), settings.pan, -100.0, 100.0, issues);
                validate_wobble(format!("{path}.wobble"), &settings.wobble, issues);
            }
        }
    }
}

fn validate_imported_audio_file(
    path: String,
    source: &ImportedAudioFile,
    issues: &mut Vec<ValidationIssue>,
) {
    if source.source_path.trim().is_empty() {
        issues.push(issue(
            format!("{path}.source_path"),
            "Imported audio path cannot be empty.",
        ));
    }

    if source.file_name.trim().is_empty() {
        issues.push(issue(
            format!("{path}.file_name"),
            "Imported audio file name cannot be empty.",
        ));
    }

    if source.file_size_bytes == 0 {
        issues.push(issue(
            format!("{path}.file_size_bytes"),
            "Imported audio file size must be greater than zero.",
        ));
    }

    if source.container.trim().is_empty() {
        issues.push(issue(
            format!("{path}.container"),
            "Imported audio container label cannot be empty.",
        ));
    }

    if source.codec.trim().is_empty() {
        issues.push(issue(
            format!("{path}.codec"),
            "Imported audio codec label cannot be empty.",
        ));
    }

    if source.channels == 0 {
        issues.push(issue(
            format!("{path}.channels"),
            "Imported audio must have at least one channel.",
        ));
    }

    if source.sample_rate == 0 {
        issues.push(issue(
            format!("{path}.sample_rate"),
            "Imported audio sample rate must be greater than zero.",
        ));
    }

    if source.frame_count == 0 {
        issues.push(issue(
            format!("{path}.frame_count"),
            "Imported audio must contain at least one frame.",
        ));
    }

    if source.duration_seconds <= 0.0 {
        issues.push(issue(
            format!("{path}.duration_seconds"),
            "Imported audio duration must be greater than zero.",
        ));
    }
}

fn validate_loop_settings(
    path: String,
    loop_settings: &LoopSettings,
    issues: &mut Vec<ValidationIssue>,
) {
    if loop_settings.crossfade_ms > 10_000 {
        issues.push(issue(
            format!("{path}.crossfade_ms"),
            "Loop crossfade must stay between 0 and 10000 ms.",
        ));
    }
}

fn validate_wobble(path: String, wobble: &WobbleSettings, issues: &mut Vec<ValidationIssue>) {
    validate_range(format!("{path}.rate_hz"), wobble.rate_hz, 0.1, 40.0, issues);
    validate_range(format!("{path}.depth"), wobble.depth, 0.0, 100.0, issues);
    validate_range(
        format!("{path}.phase_offset_degrees"),
        wobble.phase_offset_degrees,
        0.0,
        360.0,
        issues,
    );
}

fn validate_brainwave(
    path: String,
    brainwave: &BrainwaveModulation,
    issues: &mut Vec<ValidationIssue>,
) {
    validate_range(
        format!("{path}.rate_hz"),
        brainwave.rate_hz,
        0.1,
        40.0,
        issues,
    );
    validate_range(format!("{path}.depth"), brainwave.depth, 0.0, 100.0, issues);
    validate_range(
        format!("{path}.phase_offset_degrees"),
        brainwave.phase_offset_degrees,
        0.0,
        360.0,
        issues,
    );
}

fn validate_percent(path: impl Into<String>, value: f32, issues: &mut Vec<ValidationIssue>) {
    validate_range(path, value, 0.0, 100.0, issues);
}

fn validate_positive(path: impl Into<String>, value: f32, issues: &mut Vec<ValidationIssue>) {
    if value <= 0.0 {
        issues.push(issue(path, "Value must be greater than zero."));
    }
}

fn validate_range(
    path: impl Into<String>,
    value: f32,
    min: f32,
    max: f32,
    issues: &mut Vec<ValidationIssue>,
) {
    if !(min..=max).contains(&value) {
        issues.push(issue(
            path,
            format!("Value must stay between {min} and {max}."),
        ));
    }
}

fn issue(path: impl Into<String>, message: impl Into<String>) -> ValidationIssue {
    ValidationIssue {
        path: path.into(),
        message: message.into(),
    }
}
