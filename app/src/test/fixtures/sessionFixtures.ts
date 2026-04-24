import type {
  BinauralLayer,
  ExportSnapshot,
  ImportedAudioFile,
  NoiseLayer,
  NoiseLayerSettings,
  PresetCatalog,
  PreviewSnapshot,
  Session,
  LastStateSnapshot,
  SubliminalLayer,
} from "../../types/session";

type SessionOverrides = Omit<Partial<Session>, "export" | "master" | "preview"> & {
  export?: Partial<Session["export"]>;
  master?: Partial<Session["master"]>;
  preview?: Partial<Session["preview"]>;
};

export function createNoiseLayer(overrides: Partial<NoiseLayer> = {}): NoiseLayer {
  return {
    id: "layer-noise-main",
    kind: "noise",
    name: "Brown Noise Bed",
    enabled: true,
    mute: false,
    solo: false,
    bypass: false,
    gain: 68,
    preset_id: "brown",
    alpha: 1.55,
    tilt: 0.08,
    low_cut_hz: 10,
    high_cut_hz: 2500,
    stereo_width: 48,
    movement_amount: 14,
    wobble: {
      enabled: false,
      rate_hz: 3.4,
      depth: 12,
      phase_offset_degrees: 180,
    },
    brainwave: {
      enabled: false,
      rate_hz: 4,
      depth: 0,
      phase_offset_degrees: 180,
    },
    ...overrides,
  };
}

export function createBinauralLayer(overrides: Partial<BinauralLayer> = {}): BinauralLayer {
  return {
    id: "layer-binaural-main",
    kind: "binaural",
    name: "Theta Carrier",
    enabled: true,
    mute: false,
    solo: false,
    bypass: false,
    gain: 42,
    preset_id: "theta_hypno",
    carrier_frequency_hz: 200,
    beat_frequency_hz: 4,
    isochronic_depth: 25,
    harmonics_amount: 20,
    stereo_spread: 100,
    phase_offset_degrees: 36,
    drift_rate_hz: 0.35,
    drift_depth: 16,
    ...overrides,
  };
}

export function createSubliminalLayer(
  overrides: Partial<SubliminalLayer> = {},
): SubliminalLayer {
  return {
    id: "layer-subliminal-main",
    kind: "subliminal",
    name: "Subliminal Loop",
    enabled: false,
    mute: false,
    solo: false,
    bypass: false,
    gain: 24,
    preset_id: "whisper-center",
    source: null,
    loop_settings: {
      enabled: true,
      crossfade_ms: 80,
    },
    playback_rate: 1,
    volume_trim_db: -16,
    stereo_width: 10,
    pan: 0,
    wobble: {
      enabled: false,
      rate_hz: 6,
      depth: 18,
      phase_offset_degrees: 180,
    },
    ...overrides,
  };
}

export function createImportedAudioFile(
  overrides: Partial<ImportedAudioFile> = {},
): ImportedAudioFile {
  return {
    source_path: "C:/audio/affirmation.wav",
    file_name: "affirmation.wav",
    file_size_bytes: 2_048_000,
    container: "wav",
    codec: "pcm_s16le",
    channels: 2,
    sample_rate: 48_000,
    frame_count: 144_000,
    duration_seconds: 3,
    ...overrides,
  };
}

export function createSession(overrides: SessionOverrides = {}): Session {
  const {
    export: exportOverrides,
    master: masterOverrides,
    preview: previewOverrides,
    ...sessionOverrides
  } = overrides;

  return {
    id: "session-theta-immersive",
    name: "Ultimate Meditation Session",
    sample_rate: 48_000,
    preview_gain: 5,
    preview: {
      safe_gain: 5,
      continuous: true,
      auto_refresh_on_change: true,
      ...previewOverrides,
    },
    master: {
      gain: 72,
      limiter_enabled: true,
      soft_clip_drive: 14,
      ...masterOverrides,
    },
    export: {
      format: "mp3",
      bitrate_kbps: 320,
      duration_minutes: 60,
      file_stem: "track",
      output_directory: "",
      ...exportOverrides,
    },
    layers: [
      createNoiseLayer(),
      createBinauralLayer(),
      createSubliminalLayer(),
    ],
    ...sessionOverrides,
  };
}

export function createPresetCatalog(): PresetCatalog {
  return {
    noise_presets: createNoisePresets(),
    binaural_presets: createBinauralPresets(),
    subliminal_presets: [
      {
        id: "whisper-center",
        name: "Whisper Center",
        description: "Centered subliminal loop slot.",
        accent_hex: "#6b7280",
        settings: {
          preset_id: "whisper-center",
          source: null,
          loop_settings: {
            enabled: true,
            crossfade_ms: 80,
          },
          playback_rate: 1,
          volume_trim_db: -16,
          stereo_width: 10,
          pan: 0,
          wobble: {
            enabled: false,
            rate_hz: 6,
            depth: 18,
            phase_offset_degrees: 180,
          },
        },
      },
    ],
    session_templates: [
      {
        id: "theta-immersive",
        name: "Theta Immersive",
        description: "Theta session template.",
        accent_hex: "#6d28d9",
        recommended_duration_minutes: 45,
        tags: ["meditation", "theta"],
      },
      {
        id: "focus-lattice",
        name: "Focus Lattice",
        description: "Focus session template.",
        accent_hex: "#2563eb",
        recommended_duration_minutes: 30,
        tags: ["focus", "day"],
      },
    ],
  };
}

function createNoisePresets(): PresetCatalog["noise_presets"] {
  return [
    createNoisePreset("black", "Black Noise", "Ultra-dark sub-heavy sleep texture.", "#111827", {
      alpha: 2.0,
      tilt: 0.28,
      low_cut_hz: 0,
      high_cut_hz: 180,
      stereo_width: 16,
      movement_amount: 4,
      wobble: noiseWobble(false, 1.2, 10),
      brainwave: noiseBrainwave(false, 1.2, 0),
    }),
    createNoisePreset("red", "Red Noise", "Very dark low-leaning room tone.", "#7f1d1d", {
      alpha: 1.85,
      tilt: 0.18,
      low_cut_hz: 0,
      high_cut_hz: 720,
      stereo_width: 28,
      movement_amount: 8,
      wobble: noiseWobble(false, 2.4, 10),
      brainwave: noiseBrainwave(false, 2.4, 0),
    }),
    createNoisePreset("brown", "Brown Noise", "Deep balanced low-end bed for sleep and meditation.", "#8b5e3c", {
      alpha: 1.55,
      tilt: 0.08,
      low_cut_hz: 10,
      high_cut_hz: 2500,
      stereo_width: 48,
      movement_amount: 14,
      wobble: noiseWobble(false, 3.4, 12),
      brainwave: noiseBrainwave(false, 4.0, 0),
    }),
    createNoisePreset("pink", "Pink Noise", "Balanced full-spectrum bed for long listening sessions.", "#d56f9d", {
      alpha: 0.85,
      tilt: 0.02,
      low_cut_hz: 16,
      high_cut_hz: 9500,
      stereo_width: 70,
      movement_amount: 10,
      wobble: noiseWobble(false, 5.0, 14),
      brainwave: noiseBrainwave(false, 5.0, 0),
    }),
    createNoisePreset("white", "White Noise", "Flat bright masking noise.", "#d6d3d1", {
      alpha: 0.0,
      tilt: 0.0,
      low_cut_hz: 0,
      high_cut_hz: 22050,
      stereo_width: 78,
      movement_amount: 6,
      wobble: noiseWobble(false, 6.0, 12),
      brainwave: noiseBrainwave(false, 6.0, 0),
    }),
    createNoisePreset("grey", "Grey Noise", "Softened white profile with gentler top end.", "#6b7280", {
      alpha: -0.15,
      tilt: -0.02,
      low_cut_hz: 120,
      high_cut_hz: 9000,
      stereo_width: 68,
      movement_amount: 8,
      wobble: noiseWobble(false, 4.4, 12),
      brainwave: noiseBrainwave(false, 4.4, 0),
    }),
    createNoisePreset("green", "Green Noise", "Mid-focused masking profile for work and study.", "#166534", {
      alpha: -0.35,
      tilt: -0.06,
      low_cut_hz: 320,
      high_cut_hz: 5200,
      stereo_width: 62,
      movement_amount: 12,
      wobble: noiseWobble(false, 5.2, 10),
      brainwave: noiseBrainwave(false, 5.2, 0),
    }),
    createNoisePreset("blue", "Blue Noise", "Sharper high-energy texture for bright masking.", "#2563eb", {
      alpha: -0.9,
      tilt: -0.12,
      low_cut_hz: 900,
      high_cut_hz: 17000,
      stereo_width: 84,
      movement_amount: 5,
      wobble: noiseWobble(false, 8.0, 10),
      brainwave: noiseBrainwave(false, 8.0, 0),
    }),
    createNoisePreset("violet", "Violet Noise", "Highest-energy hiss profile with very airy top end.", "#6d28d9", {
      alpha: -1.65,
      tilt: -0.18,
      low_cut_hz: 1800,
      high_cut_hz: 22050,
      stereo_width: 92,
      movement_amount: 3,
      wobble: noiseWobble(false, 10.0, 8),
      brainwave: noiseBrainwave(false, 10.0, 0),
    }),
    createNoisePreset("velvet", "Velvet Noise", "Soft textured layer that sits between pink and brown.", "#8b1e5a", {
      alpha: 0.45,
      tilt: 0.16,
      low_cut_hz: 28,
      high_cut_hz: 4200,
      stereo_width: 54,
      movement_amount: 16,
      wobble: noiseWobble(false, 4.8, 12),
      brainwave: noiseBrainwave(false, 4.8, 0),
    }),
  ];
}

function createBinauralPresets(): PresetCatalog["binaural_presets"] {
  return [
    createBinauralPreset(
      "delta_sws",
      "Delta SWS",
      "Deep delta sleep support.",
      "#334155",
      {
        carrier_frequency_hz: 100,
        beat_frequency_hz: 2,
        isochronic_depth: 10,
        harmonics_amount: 40,
        stereo_spread: 92,
        phase_offset_degrees: 18,
        drift_rate_hz: 0.2,
        drift_depth: 18,
      },
    ),
    createBinauralPreset(
      "theta_hypno",
      "Theta Hypnagogia",
      "Classic theta binaural preset.",
      "#6d28d9",
      {
        carrier_frequency_hz: 200,
        beat_frequency_hz: 4,
        isochronic_depth: 25,
        harmonics_amount: 20,
        stereo_spread: 100,
        phase_offset_degrees: 36,
        drift_rate_hz: 0.35,
        drift_depth: 16,
      },
    ),
    createBinauralPreset(
      "schumann",
      "Schumann 7.83",
      "Balanced resonance-style relaxation preset.",
      "#b45309",
      {
        carrier_frequency_hz: 144,
        beat_frequency_hz: 7.83,
        isochronic_depth: 20,
        harmonics_amount: 30,
        stereo_spread: 88,
        phase_offset_degrees: 28,
        drift_rate_hz: 0.45,
        drift_depth: 12,
      },
    ),
    createBinauralPreset(
      "alpha_apf",
      "Alpha Reset",
      "Gentle alpha workflow preset.",
      "#2563eb",
      {
        carrier_frequency_hz: 250,
        beat_frequency_hz: 10,
        isochronic_depth: 40,
        harmonics_amount: 15,
        stereo_spread: 82,
        phase_offset_degrees: 22,
        drift_rate_hz: 0.6,
        drift_depth: 10,
      },
    ),
    createBinauralPreset(
      "gamma_bind",
      "Gamma Edge",
      "Sharper focus and cognition preset.",
      "#ea580c",
      {
        carrier_frequency_hz: 440,
        beat_frequency_hz: 40,
        isochronic_depth: 80,
        harmonics_amount: 0,
        stereo_spread: 64,
        phase_offset_degrees: 8,
        drift_rate_hz: 1.2,
        drift_depth: 6,
      },
    ),
    createBinauralPreset(
      "delta_drift",
      "Delta Drift",
      "Ultra-slow night preset for long sleep sessions.",
      "#1f2937",
      {
        carrier_frequency_hz: 90,
        beat_frequency_hz: 1.2,
        isochronic_depth: 6,
        harmonics_amount: 34,
        stereo_spread: 96,
        phase_offset_degrees: 24,
        drift_rate_hz: 0.15,
        drift_depth: 20,
      },
    ),
    createBinauralPreset(
      "theta_gateway",
      "Theta Gateway",
      "Lower-theta preset for meditative entry and hypnagogia.",
      "#7c3aed",
      {
        carrier_frequency_hz: 180,
        beat_frequency_hz: 5.5,
        isochronic_depth: 28,
        harmonics_amount: 26,
        stereo_spread: 100,
        phase_offset_degrees: 42,
        drift_rate_hz: 0.4,
        drift_depth: 14,
      },
    ),
    createBinauralPreset(
      "alpha_bloom",
      "Alpha Bloom",
      "Lighter alpha preset for relaxed daytime focus.",
      "#0891b2",
      {
        carrier_frequency_hz: 220,
        beat_frequency_hz: 8.5,
        isochronic_depth: 32,
        harmonics_amount: 18,
        stereo_spread: 76,
        phase_offset_degrees: 14,
        drift_rate_hz: 0.75,
        drift_depth: 8,
      },
    ),
    createBinauralPreset(
      "beta_clarity",
      "Beta Clarity",
      "Mid-beta preset for structured work blocks.",
      "#2563eb",
      {
        carrier_frequency_hz: 320,
        beat_frequency_hz: 18,
        isochronic_depth: 36,
        harmonics_amount: 12,
        stereo_spread: 72,
        phase_offset_degrees: 10,
        drift_rate_hz: 0.9,
        drift_depth: 7,
      },
    ),
    createBinauralPreset(
      "gamma_spark",
      "Gamma Spark",
      "Brighter gamma preset for short intense review sessions.",
      "#f97316",
      {
        carrier_frequency_hz: 520,
        beat_frequency_hz: 32,
        isochronic_depth: 70,
        harmonics_amount: 8,
        stereo_spread: 60,
        phase_offset_degrees: 6,
        drift_rate_hz: 1.1,
        drift_depth: 5,
      },
    ),
  ];
}

function createNoisePreset(
  id: string,
  name: string,
  description: string,
  accent_hex: string,
  settings: Omit<NoiseLayerSettings, "preset_id">,
) {
  return {
    id,
    name,
    description,
    accent_hex,
    settings: {
      preset_id: id,
      ...settings,
    },
  };
}

function createBinauralPreset(
  id: string,
  name: string,
  description: string,
  accent_hex: string,
  settings: {
    carrier_frequency_hz: number;
    beat_frequency_hz: number;
    isochronic_depth: number;
    harmonics_amount: number;
    stereo_spread: number;
    phase_offset_degrees: number;
    drift_rate_hz: number;
    drift_depth: number;
  },
) {
  return {
    id,
    name,
    description,
    accent_hex,
    settings: {
      preset_id: id,
      carrier_frequency_hz: settings.carrier_frequency_hz,
      beat_frequency_hz: settings.beat_frequency_hz,
      isochronic_depth: settings.isochronic_depth,
      harmonics_amount: settings.harmonics_amount,
      stereo_spread: settings.stereo_spread,
      phase_offset_degrees: settings.phase_offset_degrees,
      drift_rate_hz: settings.drift_rate_hz,
      drift_depth: settings.drift_depth,
    },
  };
}

function noiseWobble(enabled: boolean, rate_hz: number, depth: number) {
  return {
    enabled,
    rate_hz,
    depth,
    phase_offset_degrees: 180,
  };
}

function noiseBrainwave(enabled: boolean, rate_hz: number, depth: number) {
  return {
    enabled,
    rate_hz,
    depth,
    phase_offset_degrees: 180,
  };
}

export function createLastStateSnapshot(
  overrides: Partial<LastStateSnapshot> = {},
): LastStateSnapshot {
  return {
    last_state_exists: true,
    last_state_updated_at_epoch_ms: 1_700_000_000_000,
    ...overrides,
  };
}

export const createProjectStorageSnapshot = createLastStateSnapshot;

export function createPreviewSnapshot(
  overrides: Partial<PreviewSnapshot> = {},
): PreviewSnapshot {
  return {
    status: "stopped",
    continuous: true,
    active_layer_count: 3,
    rendered_layer_count: 3,
    meter: {
      peak_left: 0.32,
      peak_right: 0.29,
      rms_left: 0.12,
      rms_right: 0.11,
    },
    warnings: [],
    session_id: "session-theta-immersive",
    refresh_pending: false,
    ...overrides,
  };
}

export function createExportSnapshot(
  overrides: Partial<ExportSnapshot> = {},
): ExportSnapshot {
  return {
    status: "idle",
    output_path: null,
    format: "mp3",
    progress_percent: 0,
    processed_frames: 0,
    total_frames: 0,
    meter: {
      peak_left: 0.18,
      peak_right: 0.16,
      rms_left: 0.06,
      rms_right: 0.05,
    },
    active_layer_count: 3,
    rendered_layer_count: 3,
    skipped_layer_count: 0,
    warnings: [],
    error_message: null,
    ...overrides,
  };
}
