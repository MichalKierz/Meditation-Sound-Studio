import {
  formatExportMinutes,
  getExportContainerLabel,
  getExportSizeLabel,
} from "./exportPresentation";
import type {
  ExportSnapshot,
  Layer,
  PreviewSnapshot,
  Session,
  LastStateSnapshot,
} from "../types/session";
import { getLayerKindLabel } from "../types/session";

export type SessionCockpitStatusTone =
  | "ready"
  | "preview"
  | "export"
  | "attention";

export type SessionCockpitCardTone = "neutral" | "good" | "warning" | "accent";

export interface SessionCockpitBadge {
  label: string;
  tone: SessionCockpitCardTone;
}

export interface SessionCockpitSummaryCard {
  label: string;
  value: string;
  note: string;
  tone: SessionCockpitCardTone;
}

export interface SessionCockpitViewModel {
  appEyebrow: string;
  title: string;
  statusLabel: string;
  statusTone: SessionCockpitStatusTone;
  lead: string;
  statusCopy: string;
  badges: SessionCockpitBadge[];
  summaryCards: SessionCockpitSummaryCard[];
}

interface SessionCockpitCardDescriptor {
  value?: string;
  note: string;
  tone: SessionCockpitCardTone;
}

export function buildSessionCockpitViewModel({
  session,
  preview,
  exportSnapshot,
  lastState,
  selectedLayer,
}: {
  session: Session;
  preview: PreviewSnapshot | null;
  exportSnapshot: ExportSnapshot | null;
  lastState: LastStateSnapshot | null;
  selectedLayer: Layer | null;
}): SessionCockpitViewModel {
  const previewStatus = preview?.status ?? "stopped";
  const exportStatus = exportSnapshot?.status ?? "idle";
  const kindCounts = countLayersByKind(session.layers);
  const audibleLayerCount = countAudibleLayers(session.layers);
  const readySubliminalSources = session.layers.filter(
    (layer) => layer.kind === "subliminal" && layer.source,
  ).length;
  const lastStateStatus = describeLastStateState(lastState);
  const previewState = describePreviewState(session, preview);
  const exportState = describeExportState(session, exportSnapshot);
  const mixState = describeMixState(session, audibleLayerCount);
  const focusState = describeFocusState(selectedLayer);

  return {
    appEyebrow: "Ultimate Meditation Noise Generator",
    title: session.name,
    statusLabel: describeStatusLabel(previewStatus, exportStatus, lastStateStatus.value),
    statusTone: describeStatusTone(previewStatus, exportStatus, lastStateStatus.value),
    lead: `One session combines ${kindCounts.noise} Noise layer(s), ${kindCounts.binaural} Binaural layer(s) and ${kindCounts.subliminal} Audio Loop slot(s) on the same master bus.`,
    statusCopy: describeStatusCopy({
      audibleLayerCount,
      exportStatus,
      previewStatus,
      memoryStateValue: lastStateStatus.value,
      selectedLayer,
      session,
    }),
    badges: [
      {
        label: `${kindCounts.noise} Noise`,
        tone: kindCounts.noise > 0 ? "accent" : "neutral",
      },
      {
        label: `${kindCounts.binaural} Binaural`,
        tone: kindCounts.binaural > 0 ? "accent" : "neutral",
      },
      {
        label: `${kindCounts.subliminal} Audio Loops`,
        tone:
          kindCounts.subliminal === 0
            ? "neutral"
            : readySubliminalSources === kindCounts.subliminal
              ? "good"
              : "warning",
      },
      {
        label: formatSampleRate(session.sample_rate),
        tone: "neutral",
      },
      {
        label:
          session.export.format === "mp3"
            ? `MP3 ${session.export.bitrate_kbps} kbps`
            : getExportContainerLabel(session),
        tone: exportStatus === "running" || exportStatus === "cancelling" ? "accent" : "neutral",
      },
      {
        label: formatExportMinutes(session.export.duration_minutes),
        tone: "neutral",
      },
      {
        label: selectedLayer
          ? `Focus: ${getLayerKindLabel(selectedLayer.kind)}`
          : "Focus: none",
        tone: selectedLayer ? "good" : "neutral",
      },
      {
        label:
          session.preview.auto_refresh_on_change ? "Live update active" : "Live update manual",
        tone: session.preview.auto_refresh_on_change ? "good" : "warning",
      },
    ],
    summaryCards: [
      {
        label: "Mix Topology",
        value: `${session.layers.length} layers / ${audibleLayerCount} audible`,
        note: mixState.note,
        tone: mixState.tone,
      },
      {
        label: "Focused Layer",
        value: focusState.value,
        note: focusState.note,
        tone: focusState.tone,
      },
      {
        label: "Preview State",
        value: previewState.value,
        note: previewState.note,
        tone: previewState.tone,
      },
      {
        label: "Export Plan",
        value: exportState.value,
        note: exportState.note,
        tone: exportState.tone,
      },
      {
        label: "Last State",
        value: lastStateStatus.value,
        note: lastStateStatus.note,
        tone: lastStateStatus.tone,
      },
    ],
  };
}

function describeMixState(
  session: Session,
  audibleLayerCount: number,
): SessionCockpitCardDescriptor {
  const soloLayerCount = session.layers.filter((layer) => layer.solo).length;
  const readySubliminalSources = session.layers.filter(
    (layer) => layer.kind === "subliminal" && layer.source,
  ).length;
  const subliminalSlots = session.layers.filter(
    (layer) => layer.kind === "subliminal",
  ).length;

  if (audibleLayerCount === 0) {
    return {
      note: "The current routing does not expose any audible layer, so preview will stay effectively silent.",
      tone: "warning" as const,
    };
  }

  if (soloLayerCount > 0) {
    return {
      note: `Solo narrows preview to ${soloLayerCount} selected layer(s) without removing the rest of the stack.`,
      tone: "good" as const,
    };
  }

  if (subliminalSlots > 0 && readySubliminalSources < subliminalSlots) {
    return {
      note: `${readySubliminalSources}/${subliminalSlots} Audio Loop slot(s) already have an imported source file.`,
      tone: "warning" as const,
    };
  }

  return {
    note: "The stack is ready for layered mixing with one shared preview and export path.",
    tone: "good" as const,
  };
}

function describeFocusState(
  selectedLayer: Layer | null,
): Required<SessionCockpitCardDescriptor> {
  if (!selectedLayer) {
    return {
      value: "No focused layer",
      note: "Select a layer to inspect its active role in the session.",
      tone: "neutral" as const,
    };
  }

  switch (selectedLayer.kind) {
    case "noise":
      return {
        value: selectedLayer.name,
        note: `Noise / ${selectedLayer.preset_id} / wobble ${Math.round(selectedLayer.wobble.depth)}% / movement ${Math.round(selectedLayer.movement_amount)}%.`,
        tone: "accent" as const,
      };
    case "binaural":
      return {
        value: selectedLayer.name,
        note: `Binaural / beat ${selectedLayer.beat_frequency_hz.toFixed(1)} Hz / carrier ${Math.round(selectedLayer.carrier_frequency_hz)} Hz.`,
        tone: "accent" as const,
      };
    case "subliminal":
      return {
        value: selectedLayer.name,
        note: selectedLayer.source
          ? `Audio Loop / ${selectedLayer.source.file_name} / trim ${selectedLayer.volume_trim_db.toFixed(1)} dB / loop ${Math.round(selectedLayer.loop_settings.crossfade_ms)} ms.`
          : "Audio Loop / this lane is still waiting for an imported source file.",
        tone: selectedLayer.source ? "accent" : "warning",
      };
  }
}

function describePreviewState(
  session: Session,
  preview: PreviewSnapshot | null,
): Required<SessionCockpitCardDescriptor> {
  const previewStatus = preview?.status ?? "stopped";
  const previewWarningCount = preview?.warnings.length ?? 0;

  if (previewStatus === "running") {
    return {
      value: "Running",
      note: session.preview.auto_refresh_on_change
        ? "Continuous preview is active and can react to session edits without restart."
        : "Continuous preview is active, but live update is currently manual.",
      tone: previewWarningCount > 0 ? "warning" as const : "good" as const,
    };
  }

  if (previewStatus === "paused") {
    return {
      value: "Paused",
      note: "Preview is paused without dropping the session context and can resume the same stream.",
      tone: "warning" as const,
    };
  }

  return {
    value: "Stopped",
    note: session.preview.auto_refresh_on_change
      ? "Preview is ready to start again as an uninterrupted stream."
      : "Preview is waiting to start, and live update remains manual.",
    tone: "neutral" as const,
  };
}

function describeExportState(
  session: Session,
  exportSnapshot: ExportSnapshot | null,
): Required<SessionCockpitCardDescriptor> {
  const exportStatus = exportSnapshot?.status ?? "idle";

  if (exportStatus === "running" || exportStatus === "cancelling") {
    return {
      value: `${Math.round(exportSnapshot?.progress_percent ?? 0)}% completed`,
      note: `Export is running in the background to ${session.export.format.toUpperCase()} without interrupting the editing flow.`,
      tone: "accent" as const,
    };
  }

  if (exportStatus === "completed") {
    return {
      value: "Last export completed",
      note: exportSnapshot?.output_path
        ? "The latest render was written successfully and the session remains ready for more editing."
        : "The latest render completed successfully without losing session state.",
      tone: "good" as const,
    };
  }

  if (exportStatus === "failed" || exportStatus === "cancelled") {
    return {
      value: exportStatus === "failed" ? "Export failed" : "Export cancelled",
      note: "The export path needs attention, but preview and the current session state are still intact.",
      tone: "warning" as const,
    };
  }

  const formatLabel =
    session.export.format === "mp3"
      ? `MP3 ${session.export.bitrate_kbps} kbps`
      : getExportContainerLabel(session);

  return {
    value: `${formatLabel} / ${formatExportMinutes(session.export.duration_minutes)}`,
    note: `The planned render is about ${getExportSizeLabel(session)} and uses the same session model as preview.`,
    tone: "neutral" as const,
  };
}

function describeLastStateState(
  lastState: LastStateSnapshot | null,
): Required<SessionCockpitCardDescriptor> {
  if (!lastState?.last_state_exists) {
    return {
      value: "No saved state",
      note: "The app does not have a restorable last state yet, so restart recovery would not restore this setup.",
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

function describeStatusLabel(
  previewStatus: PreviewSnapshot["status"] | "stopped",
  exportStatus: ExportSnapshot["status"] | "idle",
  memoryStateValue: string,
) {
  if (exportStatus === "running" || exportStatus === "cancelling") {
    return "Export running";
  }

  if (previewStatus === "running") {
    return "Preview running";
  }

  if (exportStatus === "failed" || memoryStateValue === "No saved state") {
    return "Needs attention";
  }

  return "Session ready";
}

function describeStatusTone(
  previewStatus: PreviewSnapshot["status"] | "stopped",
  exportStatus: ExportSnapshot["status"] | "idle",
  memoryStateValue: string,
): SessionCockpitStatusTone {
  if (exportStatus === "running" || exportStatus === "cancelling") {
    return "export";
  }

  if (previewStatus === "running") {
    return "preview";
  }

  if (exportStatus === "failed" || memoryStateValue === "No saved state") {
    return "attention";
  }

  return "ready";
}

function describeStatusCopy({
  audibleLayerCount,
  exportStatus,
  previewStatus,
  memoryStateValue,
  selectedLayer,
  session,
}: {
  audibleLayerCount: number;
  exportStatus: ExportSnapshot["status"] | "idle";
  previewStatus: PreviewSnapshot["status"] | "stopped";
  memoryStateValue: string;
  selectedLayer: Layer | null;
  session: Session;
}) {
  if (exportStatus === "running" || exportStatus === "cancelling") {
    return "Export is running, but the session stays editable as one shared workspace for preview, layers and export.";
  }

  if (previewStatus === "running") {
    return `Preview is active for ${audibleLayerCount} audible layer(s) and should remain continuous until you stop it.`;
  }

  if (memoryStateValue === "No saved state") {
    return "The session is ready to keep editing, but local recovery still needs its first saved state.";
  }

  if (selectedLayer) {
    return `${getLayerKindLabel(selectedLayer.kind)} layer ${selectedLayer.name} is the current focus for deeper editing context.`;
  }

  return session.preview.auto_refresh_on_change
    ? "The session is ready for continuous preview, layered mixing and final export from one shared state model."
    : "The session is ready to keep working, but preview live update remains manual.";
}

function countLayersByKind(layers: Layer[]) {
  return layers.reduce(
    (counts, layer) => {
      counts[layer.kind] += 1;
      return counts;
    },
    { noise: 0, binaural: 0, subliminal: 0 } satisfies Record<Layer["kind"], number>,
  );
}

function countAudibleLayers(layers: Layer[]) {
  const soloLayers = layers.filter((layer) => layer.solo);
  const candidates = soloLayers.length > 0 ? soloLayers : layers;

  return candidates.filter((layer) => {
    if (!layer.enabled || layer.mute || layer.bypass) {
      return false;
    }

    if (layer.kind === "subliminal") {
      return Boolean(layer.source);
    }

    return true;
  }).length;
}

function formatSampleRate(sampleRate: number) {
  const khz = sampleRate / 1000;
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`;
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
