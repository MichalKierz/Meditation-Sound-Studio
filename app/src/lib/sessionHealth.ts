import type {
  ExportSnapshot,
  PreviewSnapshot,
  LastStateSnapshot,
  Session,
} from "../types/session";
import { estimateWavOutput } from "./exportEstimate";
import { toUserFacingErrorMessage } from "./userFacingErrors";

export type SessionHealthSeverity = "critical" | "warning" | "info";
export type SessionHealthSource = "preview" | "export" | "session" | "memory";
export type SessionHealthStatus = "clear" | "attention" | "critical";

export interface SessionHealthItem {
  id: string;
  severity: SessionHealthSeverity;
  source: SessionHealthSource;
  title: string;
  message: string;
  layerId?: string;
  layerName?: string;
}

export interface SessionHealthSnapshot {
  status: SessionHealthStatus;
  items: SessionHealthItem[];
  counts: Record<SessionHealthSeverity, number>;
}

interface CollectSessionHealthInput {
  session: Session;
  preview: PreviewSnapshot | null;
  exportSnapshot: ExportSnapshot | null;
  lastState: LastStateSnapshot | null;
}

export function collectSessionHealth({
  session,
  preview,
  exportSnapshot,
  lastState,
}: CollectSessionHealthInput): SessionHealthSnapshot {
  const items = dedupeHealthItems([
    ...collectPreviewHealth(preview),
    ...collectExportHealth(session, exportSnapshot),
    ...collectSessionConfigurationHealth(session),
    ...collectLastStateHealth(lastState),
  ]).sort(compareHealthItems);

  const counts = items.reduce(
    (summary, item) => {
      summary[item.severity] += 1;
      return summary;
    },
    {
      critical: 0,
      warning: 0,
      info: 0,
    } satisfies Record<SessionHealthSeverity, number>,
  );

  const status: SessionHealthStatus =
    counts.critical > 0 ? "critical" : items.length > 0 ? "attention" : "clear";

  return {
    status,
    items,
    counts,
  };
}

function collectPreviewHealth(preview: PreviewSnapshot | null) {
  if (!preview) {
    return [];
  }

  return preview.warnings.map((warning, index) => ({
    id: `preview-warning-${index}`,
    severity: "warning",
    source: "preview",
    title: "Preview Warning",
    message: toUserFacingErrorMessage(warning),
  } satisfies SessionHealthItem));
}

function collectExportHealth(session: Session, exportSnapshot: ExportSnapshot | null) {
  const items: SessionHealthItem[] = [];

  if (session.export.format === "wav" && estimateWavOutput(session).container === "rf64") {
    items.push({
      id: "export-rf64-compatibility",
      severity: "warning",
      source: "export",
      title: "RF64 Compatibility",
      message:
        "The current WAV export will use an RF64 container. Some older players may not support it, so switch to MP3 or shorten the export if compatibility matters.",
    });
  }

  if (!exportSnapshot) {
    return items;
  }

  if (exportSnapshot.error_message) {
    items.push({
      id: "export-error",
      severity: "critical",
      source: "export",
      title: "Export Failed",
      message: toUserFacingErrorMessage(exportSnapshot.error_message),
    });
  }

  if (exportSnapshot.skipped_layer_count > 0) {
    items.push({
      id: "export-skipped-layers",
      severity: "warning",
      source: "export",
      title: "Skipped Export Layers",
      message: `The export skipped ${exportSnapshot.skipped_layer_count} layer(s). Review Session Health and imported audio before the final render.`,
    });
  }

  exportSnapshot.warnings.forEach((warning, index) => {
    items.push({
      id: `export-warning-${index}`,
      severity: "warning",
      source: "export",
      title: "Export Warning",
      message: toUserFacingErrorMessage(warning),
    });
  });

  return items;
}

function collectSessionConfigurationHealth(session: Session) {
  const items: SessionHealthItem[] = [];
  const audibleLayerCount = countAudibleLayers(session);

  if (audibleLayerCount === 0) {
    items.push({
      id: "session-silent-mixer",
      severity: "warning",
      source: "session",
      title: "Silent Mixer",
      message:
        "The current mix configuration does not pass any audible layer to preview. Check Enabled, Mute, Solo and Bypass.",
    });
  }

  session.layers.forEach((layer) => {
    if (layer.kind === "noise" && layer.high_cut_hz <= layer.low_cut_hz) {
      items.push({
        id: `session-noise-filter-${layer.id}`,
        severity: "critical",
        source: "session",
        title: "Noise Filter Range",
        message: `Layer "${layer.name}" has High Cut set below or equal to Low Cut. Fix the filter range before preview or export.`,
        layerId: layer.id,
        layerName: layer.name,
      });
    }

    if (layer.kind === "subliminal") {
      if (layer.enabled && !layer.source) {
        items.push({
          id: `session-subliminal-source-${layer.id}`,
          severity: "critical",
          source: "session",
          title: "Missing Subliminal Source",
          message: `Layer "${layer.name}" is active, but it does not have an imported audio file yet.`,
          layerId: layer.id,
          layerName: layer.name,
        });
      }

      if (
        layer.source &&
        layer.loop_settings.enabled &&
        layer.loop_settings.crossfade_ms > layer.source.duration_seconds * 1000
      ) {
        items.push({
          id: `session-subliminal-crossfade-${layer.id}`,
          severity: "critical",
          source: "session",
          title: "Loop Crossfade Too Long",
          message: `Layer "${layer.name}" has a crossfade longer than the audio file itself. Shorten the crossfade or use a longer file.`,
          layerId: layer.id,
          layerName: layer.name,
        });
      }
    }
  });

  return items;
}

function collectLastStateHealth(lastState: LastStateSnapshot | null) {
  if (!lastState) {
    return [];
  }

  const items: SessionHealthItem[] = [];

  if (!lastState.last_state_exists) {
    items.push({
      id: "memory-missing",
      severity: "info",
      source: "memory",
      title: "No Saved State Yet",
      message:
        "The app is still running only on live state. Let it capture the current state once so last-state recovery is available.",
    });
  }

  if (
    lastState.last_state_exists &&
    lastState.last_state_updated_at_epoch_ms == null
  ) {
    items.push({
      id: "memory-metadata-missing",
      severity: "info",
      source: "memory",
      title: "Saved State Timestamp Missing",
      message:
        "A saved state exists, but its last-state timestamp is unavailable.",
    });
  }

  return items;
}

function countAudibleLayers(session: Session) {
  const soloActive = session.layers.some(
    (layer) => layer.solo && layer.enabled && !layer.mute && !layer.bypass,
  );

  return session.layers.filter((layer) => {
    if (!layer.enabled || layer.mute || layer.bypass) {
      return false;
    }

    return soloActive ? layer.solo : true;
  }).length;
}

function dedupeHealthItems(items: SessionHealthItem[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = [
      item.severity,
      item.source,
      item.title,
      item.message,
      item.layerId ?? "",
    ].join("|");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function compareHealthItems(left: SessionHealthItem, right: SessionHealthItem) {
  const severityOrder: Record<SessionHealthSeverity, number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };

  const severityDiff = severityOrder[left.severity] - severityOrder[right.severity];
  if (severityDiff !== 0) {
    return severityDiff;
  }

  return left.title.localeCompare(right.title);
}
