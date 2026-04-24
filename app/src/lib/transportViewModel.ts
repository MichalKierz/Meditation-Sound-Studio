import type {
  Layer,
  PreviewSnapshot,
  LastStateSnapshot,
  Session,
} from "../types/session";

export type TransportStatusTone = "idle" | "running" | "paused";
export type TransportSummaryTone = "neutral" | "good" | "warning";

export interface TransportSummaryCard {
  label: string;
  value: string;
  note: string;
  tone: TransportSummaryTone;
}

export interface TransportMetric {
  label: string;
  value: string;
}

export interface TransportMetricGroup {
  id: string;
  title: string;
  tag: string;
  note: string;
  metrics: TransportMetric[];
}

export interface TransportViewModel {
  statusLabel: string;
  statusTone: TransportStatusTone;
  statusCopy: string;
  actionHint: string;
  warningSummary: string | null;
  summaryCards: TransportSummaryCard[];
  metricGroups: TransportMetricGroup[];
  canStart: boolean;
  canPause: boolean;
  canStop: boolean;
}

export function buildTransportViewModel(
  session: Session | null,
  preview: PreviewSnapshot | null,
  lastState: LastStateSnapshot | null,
): TransportViewModel {
  const previewStatus = preview?.status ?? "stopped";
  const statusTone = mapStatusTone(previewStatus);

  if (!session) {
    return {
      statusLabel: "Waiting for transport",
      statusTone,
      statusCopy:
        "The preview command center appears once the session model and preview state are loaded.",
      actionHint:
        "Transport becomes available after the shell restores the session and preview backend.",
      warningSummary: null,
      summaryCards: [
        {
          label: "Playback Engine",
          value: "Bootstrapping",
          note: "The shell is preparing continuous preview, not a short fixed-length snippet.",
          tone: "neutral",
        },
        {
          label: "Mix Readiness",
          value: "Waiting for session",
          note: "Layer readiness and imported audio availability will appear here once the session is loaded.",
          tone: "neutral",
        },
        {
          label: "Last State",
          value: "Waiting",
          note: "The saved-state summary appears after the local last-state snapshot is loaded.",
          tone: "neutral",
        },
        {
          label: "Safety Chain",
          value: "--",
          note: "Preview safety and master protection appear after the session is loaded.",
          tone: "neutral",
        },
      ],
      metricGroups: [
        {
          id: "bootstrap",
          title: "Transport Bootstrap",
          tag: "Preparing",
          note: "This panel tracks continuous preview, mix readiness and last-state recovery.",
          metrics: [
            { label: "Preview", value: "Waiting" },
            { label: "Session", value: "Loading" },
            { label: "Last State", value: "Loading" },
            { label: "Recovery", value: "Loading" },
          ],
        },
      ],
      canStart: false,
      canPause: false,
      canStop: false,
    };
  }

  const effectivePreviewGain = Math.round(
    Math.min(session.preview_gain, session.preview.safe_gain),
  );
  const audibleLayerCount = countAudibleLayers(session.layers);
  const soloLayerCount = session.layers.filter((layer) => layer.solo).length;
  const totalLayerCount = session.layers.length;
  const enabledLayerCount = session.layers.filter(
    (layer) => layer.enabled && !layer.bypass,
  ).length;
  const subliminalSlots = session.layers.filter(
    (layer) => layer.kind === "subliminal",
  );
  const readySubliminalSlots = subliminalSlots.filter((layer) => layer.source).length;
  const armedSubliminalSlots = subliminalSlots.filter(
    (layer) => layer.enabled && !layer.bypass && !layer.mute,
  );
  const missingAudibleSubliminalSources = armedSubliminalSlots.filter(
    (layer) => !layer.source,
  ).length;
  const previewWarningCount = preview?.warnings.length ?? 0;
  const renderedLayerLabel = preview
    ? `${preview.rendered_layer_count}/${preview.active_layer_count}`
    : `${audibleLayerCount} planned`;
  const mixReadiness = describeMixReadiness({
    audibleLayerCount,
    missingAudibleSubliminalSources,
    previewWarningCount,
    soloLayerCount,
    totalLayerCount,
  });
  const memoryState = describeLastState(lastState);
  const warningSummary =
    previewWarningCount > 0
      ? `Preview reported ${formatCount(previewWarningCount, "warning")}. Check Session Health for details.`
      : null;

  return {
    statusLabel: formatStatus(previewStatus),
    statusTone,
    statusCopy: describeStatusCopy({
      audibleLayerCount,
      mixReadinessValue: mixReadiness.value,
      previewStatus,
      session,
    }),
    actionHint: describeActionHint({
      mixReadinessValue: mixReadiness.value,
      previewStatus,
      lastState,
      session,
    }),
    warningSummary,
    summaryCards: [
      {
        label: "Playback Engine",
        value: formatStatus(previewStatus),
        note:
          previewStatus === "running"
            ? session.preview.auto_refresh_on_change
              ? "Continuous preview is active and reacts to session edits without restarting transport."
              : "Continuous preview is active, but live update is disabled for a steadier editing flow."
            : previewStatus === "paused"
              ? "Preview is paused, but transport remains prepared for the same continuous stream."
              : "Preview is waiting to start as a continuous stream with no short preview timeout.",
        tone:
          previewStatus === "running"
            ? "good"
            : previewStatus === "paused"
              ? "warning"
              : "neutral",
      },
      {
        label: "Mix Readiness",
        value: mixReadiness.value,
        note: mixReadiness.note,
        tone: mixReadiness.tone,
      },
      {
        label: "Last State",
        value: memoryState.value,
        note: memoryState.note,
        tone: memoryState.tone,
      },
      {
        label: "Safety Chain",
        value: `${effectivePreviewGain}% effective`,
        note: session.master.limiter_enabled
          ? "The limiter catches peaks while the preview safety ceiling keeps listening volume controlled."
          : "The limiter is off, so preview safety depends mostly on the ceiling and master gain.",
        tone: session.master.limiter_enabled ? "good" : "warning",
      },
    ],
    metricGroups: [
      {
        id: "signal",
        title: "Signal Snapshot",
        tag: formatSampleRate(session.sample_rate),
        note: "These are the shared preview and master settings for the whole session.",
        metrics: [
          { label: "Preview Gain", value: `${Math.round(session.preview_gain)}%` },
          { label: "Safe Ceiling", value: `${Math.round(session.preview.safe_gain)}%` },
          { label: "Effective Preview", value: `${effectivePreviewGain}%` },
          { label: "Master Gain", value: `${Math.round(session.master.gain)}%` },
          { label: "Limiter", value: session.master.limiter_enabled ? "On" : "Off" },
          {
            label: "Live Update",
            value: session.preview.auto_refresh_on_change ? "Active" : "Manual",
          },
        ],
      },
      {
        id: "layers",
        title: "Layer Snapshot",
        tag: `${totalLayerCount} session lanes`,
        note:
          missingAudibleSubliminalSources > 0
            ? `The active mix still contains ${formatCount(
                missingAudibleSubliminalSources,
                "Audio Loop lane without a source",
                "Audio Loop lanes without a source",
              )}.`
            : soloLayerCount > 0
              ? "Solo narrows the current preview to selected layers without changing the rest of the session."
              : "This snapshot shows how many layers can actually enter continuous preview.",
        metrics: [
          { label: "Enabled Layers", value: String(enabledLayerCount) },
          { label: "Audible Layers", value: String(audibleLayerCount) },
          { label: "Solo Layers", value: String(soloLayerCount) },
          {
            label: "Subliminal Sources",
            value: `${readySubliminalSlots}/${subliminalSlots.length}`,
          },
          { label: "Rendered Layers", value: renderedLayerLabel },
          { label: "Warnings", value: String(previewWarningCount) },
        ],
      },
      {
        id: "memory",
        title: "Last State",
        tag: memoryState.value,
        note: "Transport also shows whether the last state is safe to recover after restart.",
        metrics: [
          {
            label: "Saved State",
            value: lastState?.last_state_exists ? "Available" : "Missing",
          },
          {
            label: "Last Update",
            value:
              lastState?.last_state_updated_at_epoch_ms != null
                ? formatRelativeAge(lastState.last_state_updated_at_epoch_ms)
                : "Not saved yet",
          },
          {
            label: "Recovery",
            value: lastState?.last_state_exists ? "Ready" : "Unavailable",
          },
          {
            label: "Continuous",
            value: (preview?.continuous ?? session.preview.continuous) ? "Yes" : "No",
          },
        ],
      },
    ],
    canStart: previewStatus !== "running",
    canPause: previewStatus === "running",
    canStop: previewStatus !== "stopped",
  };
}

function describeMixReadiness({
  audibleLayerCount,
  missingAudibleSubliminalSources,
  previewWarningCount,
  soloLayerCount,
  totalLayerCount,
}: {
  audibleLayerCount: number;
  missingAudibleSubliminalSources: number;
  previewWarningCount: number;
  soloLayerCount: number;
  totalLayerCount: number;
}) {
  if (totalLayerCount === 0 || audibleLayerCount === 0) {
    return {
      value: "Silent mix",
      note: "Preview can start, but nothing meaningful will be heard until at least one audible layer is available.",
      tone: "warning" as const,
    };
  }

  if (missingAudibleSubliminalSources > 0) {
    return {
      value: "Source gaps",
      note: `The active mix still needs ${formatCount(
        missingAudibleSubliminalSources,
        "imported audio source",
      )} for Audio Loop lanes.`,
      tone: "warning" as const,
    };
  }

  if (previewWarningCount > 0) {
    return {
      value: "Needs review",
      note: "Preview is running, but the backend reported warnings worth checking in Session Health.",
      tone: "warning" as const,
    };
  }

  if (soloLayerCount > 0) {
    return {
      value: "Solo focus",
      note: "Solo is active, so preview is intentionally narrowed to selected layers.",
      tone: "good" as const,
    };
  }

  return {
    value: "Ready to stream",
    note: "The current layer stack is ready for uninterrupted preview and has no visible source gaps.",
    tone: "good" as const,
  };
}

function describeLastState(lastState: LastStateSnapshot | null) {
  if (!lastState?.last_state_exists) {
    return {
      value: "No saved state",
      note: "The app has not captured a restorable last state yet, so restart recovery is not ready.",
      tone: "warning" as const,
    };
  }

  return {
    value: "Last state ready",
    note: lastState.last_state_updated_at_epoch_ms
      ? `The latest last-state snapshot was captured ${formatRelativeAge(lastState.last_state_updated_at_epoch_ms)}.`
      : "The latest last-state snapshot is available for recovery.",
    tone: "good" as const,
  };
}

function describeStatusCopy({
  audibleLayerCount,
  mixReadinessValue,
  previewStatus,
  session,
}: {
  audibleLayerCount: number;
  mixReadinessValue: string;
  previewStatus: PreviewSnapshot["status"] | "stopped";
  session: Session;
}) {
  if (previewStatus === "running") {
    return `Continuous preview is running for ${formatCount(
      audibleLayerCount,
      "audible layer",
    )}. It keeps streaming until you press Pause or Stop.`;
  }

  if (previewStatus === "paused") {
    return "Preview is paused, but transport stays ready to continue the same session.";
  }

  if (mixReadinessValue === "Silent mix") {
    return "Preview is stopped, and the current routing does not expose any audible layer yet.";
  }

  return session.preview.auto_refresh_on_change
    ? "Preview is ready for continuous listening and can react to session edits without restart."
    : "Preview is ready for continuous listening, but live update is off and changes apply on the next start.";
}

function describeActionHint({
  mixReadinessValue,
  previewStatus,
  lastState,
  session,
}: {
  mixReadinessValue: string;
  previewStatus: PreviewSnapshot["status"] | "stopped";
  lastState: LastStateSnapshot | null;
  session: Session;
}) {
  if (previewStatus === "running" && !session.preview.auto_refresh_on_change) {
    return "Live Update is manual right now, so restart preview after major layer edits.";
  }

  if (previewStatus === "paused") {
    return "Start Preview resumes playback, while Stop fully closes the active stream.";
  }

  if (mixReadinessValue === "Silent mix") {
    return "Enable or add an audible layer first, otherwise preview will remain effectively silent.";
  }

  if (!lastState?.last_state_exists) {
    return "Run one save cycle soon so the current state can be restored after restart.";
  }

  return "Start Preview begins an uninterrupted session stream, Pause holds it in place, and Stop closes it.";
}

function countAudibleLayers(layers: Layer[]) {
  const soloLayers = layers.filter((layer) => layer.solo);
  const candidateLayers = soloLayers.length > 0 ? soloLayers : layers;

  return candidateLayers.filter(
    (layer) => layer.enabled && !layer.mute && !layer.bypass && layerIsRenderable(layer),
  ).length;
}

function layerIsRenderable(layer: Layer) {
  if (layer.kind !== "subliminal") {
    return true;
  }

  return Boolean(layer.source);
}

function formatStatus(status: PreviewSnapshot["status"] | "stopped") {
  switch (status) {
    case "running":
      return "Running";
    case "paused":
      return "Paused";
    case "stopped":
      return "Stopped";
  }
}

function mapStatusTone(status: PreviewSnapshot["status"] | "stopped"): TransportStatusTone {
  switch (status) {
    case "running":
      return "running";
    case "paused":
      return "paused";
    case "stopped":
      return "idle";
  }
}

function formatSampleRate(sampleRate: number) {
  const khz = sampleRate / 1000;
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`;
}

function formatCount(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatRelativeAge(epochMs: number) {
  const deltaMs = Math.max(0, Date.now() - epochMs);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (deltaMs < minute) {
    return "just now";
  }

  if (deltaMs < hour) {
    return `${Math.max(1, Math.floor(deltaMs / minute))} min ago`;
  }

  if (deltaMs < day) {
    return `${Math.max(1, Math.floor(deltaMs / hour))} h ago`;
  }

  return `${Math.max(1, Math.floor(deltaMs / day))} d ago`;
}
