import type { Session, LastStateSnapshot } from "../types/session";

export interface ProjectWorkflowSummaryCard {
  label: string;
  value: string;
  note: string;
  tone: "neutral" | "good" | "warning" | "accent";
}

export interface ProjectWorkflowDetailRow {
  label: string;
  value: string;
}

export interface ProjectWorkflowCard {
  eyebrow: string;
  title: string;
  tag: string;
  description: string;
  rows: ProjectWorkflowDetailRow[];
  note: string;
}

export interface ProjectWorkflowViewModel {
  headerTag: string;
  statusCopy: string;
  summaryCards: ProjectWorkflowSummaryCard[];
  documentCard: ProjectWorkflowCard;
  lastStateCard: ProjectWorkflowCard;
  snapshotSaveLabel: string;
  canRestoreLastState: boolean;
}

export function buildProjectWorkflowViewModel({
  session,
  lastState,
  nowEpochMs = Date.now(),
}: {
  session: Session;
  lastState: LastStateSnapshot | null;
  nowEpochMs?: number;
}): ProjectWorkflowViewModel {
  const hasLastState = lastState?.last_state_exists ?? false;
  const lastStateUpdatedAt = lastState?.last_state_updated_at_epoch_ms ?? null;
  const { subliminalSlots, linkedSubliminals } = countSubliminalLinks(session);

  return {
    headerTag: resolveHeaderTag(hasLastState),
    statusCopy: buildStatusCopy({
      hasLastState,
      subliminalSlots,
      linkedSubliminals,
    }),
    summaryCards: [
      {
        label: "Last State",
        value: hasLastState ? "Last State Saved" : "Waiting For First Save",
        note: hasLastState
          ? "The app has a local restore point for the latest state."
          : "The current session still needs its first local auto-save snapshot.",
        tone: hasLastState ? "good" : "warning",
      },
      {
        label: "Recovery State",
        value: hasLastState
          ? lastStateUpdatedAt
            ? formatRelativeAge(lastStateUpdatedAt, nowEpochMs)
            : "Ready"
          : "Empty",
        note: hasLastState
          ? "The last state can restore the app after restart or failure."
          : "No restorable saved state exists yet.",
        tone: hasLastState ? "accent" : "warning",
      },
      {
        label: "Imported Loops",
        value:
          subliminalSlots > 0
            ? `${linkedSubliminals}/${subliminalSlots} linked`
            : "No loops",
        note:
          subliminalSlots > 0
            ? linkedSubliminals === subliminalSlots
              ? "Every Audio Loop layer already points to an imported audio file."
              : "Some Audio Loop layers still need their source file."
            : "This session does not use imported Audio Loop layers yet.",
        tone:
          subliminalSlots === 0
            ? "neutral"
            : linkedSubliminals === subliminalSlots
              ? "good"
              : "warning",
      },
      {
        label: "Export Scope",
        value: `${session.layers.length} layers / ${session.export.duration_minutes} min`,
        note: `${session.export.format.toUpperCase()} at ${session.export.bitrate_kbps} kbps from one shared session model.`,
        tone: "neutral",
      },
    ],
    documentCard: {
      eyebrow: "Current Session",
      title: session.name.trim() || "Untitled Session",
      tag: "Live State",
      description:
        "The app keeps one live working state and restores the latest saved state automatically on the next launch.",
      rows: [
        {
          label: "Active Layers",
          value: String(session.layers.length),
        },
        {
          label: "Sample Rate",
          value: `${session.sample_rate.toLocaleString()} Hz`,
        },
        {
          label: "Export Plan",
          value: `${session.export.format.toUpperCase()} / ${session.export.duration_minutes} min`,
        },
      ],
      note:
        "There is no user-facing project-file workflow anymore. The app keeps the latest saved state in local storage.",
    },
    lastStateCard: {
      eyebrow: "Last State",
      title: hasLastState ? "Last State Ready" : "No Saved State Yet",
      tag: hasLastState ? "Auto-save ready" : "Waiting",
      description: hasLastState
        ? "A local restore point already exists and can be used after restart or an interrupted edit."
        : "The first successful auto-save will create a restore point for this app state.",
      rows: [
        {
          label: "Auto-Save",
          value: hasLastState ? "Available" : "Missing",
        },
        {
          label: "Last update",
          value: lastStateUpdatedAt
            ? formatRelativeAge(lastStateUpdatedAt, nowEpochMs)
            : "Not saved yet",
        },
        {
          label: "Restore",
          value: hasLastState ? "Ready" : "Unavailable",
        },
      ],
      note: hasLastState
        ? "Restoring last state brings back the latest saved state without relying on manual files."
        : "Run one local save cycle before relying on restart recovery.",
    },
    snapshotSaveLabel: hasLastState ? "Refresh Last State" : "Save First State",
    canRestoreLastState: hasLastState,
  };
}

function resolveHeaderTag(hasLastState: boolean) {
  return hasLastState ? "Last State Ready" : "Needs First Save";
}

function buildStatusCopy({
  hasLastState,
  subliminalSlots,
  linkedSubliminals,
}: {
  hasLastState: boolean;
  subliminalSlots: number;
  linkedSubliminals: number;
}) {
  if (subliminalSlots > linkedSubliminals) {
    return hasLastState
      ? "The last state is saved, but some Audio Loop lanes still need their imported file before long preview or export."
      : "The session still needs its first saved state, and some Audio Loop lanes are missing their imported file.";
  }

  if (!hasLastState) {
    return "The session is running only as live state right now. Let the app save the current state once so restart recovery is ready.";
  }

  return "The live session, export plan and saved state are aligned for continued work.";
}

function countSubliminalLinks(session: Session) {
  return session.layers.reduce(
    (state, layer) => {
      if (layer.kind !== "subliminal") {
        return state;
      }

      state.subliminalSlots += 1;
      if (layer.source) {
        state.linkedSubliminals += 1;
      }

      return state;
    },
    { subliminalSlots: 0, linkedSubliminals: 0 },
  );
}

function formatRelativeAge(epochMs: number, nowEpochMs: number) {
  const deltaMs = Math.max(0, nowEpochMs - epochMs);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (deltaMs < minute) {
    return "Just now";
  }

  if (deltaMs < hour) {
    return `${Math.max(1, Math.floor(deltaMs / minute))} min ago`;
  }

  if (deltaMs < day) {
    return `${Math.max(1, Math.floor(deltaMs / hour))} h ago`;
  }

  return `${Math.max(1, Math.floor(deltaMs / day))} d ago`;
}
