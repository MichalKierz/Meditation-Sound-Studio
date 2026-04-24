import {
  detectMatchingMasterProfile,
  listMasterProfiles,
  type MasterProfileId,
} from "./masterProfiles";
import type { PreviewSnapshot, Session } from "../types/session";

export interface MasterAdvisorSummaryCard {
  label: string;
  value: string;
  note: string;
  tone: "neutral" | "good" | "warning" | "accent";
}

export interface MasterAdvisorProfileCard {
  id: MasterProfileId;
  title: string;
  tag: string;
  description: string;
  isCurrent: boolean;
  engineLabel: string;
  previewLabel: string;
  masterLabel: string;
  note: string;
}

export interface MasterStatusRow {
  label: string;
  value: string;
}

export interface MasterStageViewModel {
  headerTag: string;
  currentProfileId: MasterProfileId | null;
  statusCopy: string;
  summaryCards: MasterAdvisorSummaryCard[];
  profileCards: MasterAdvisorProfileCard[];
  previewStatusRows: MasterStatusRow[];
  masterStatusRows: MasterStatusRow[];
  manualModeNotice: string | null;
}

export function buildMasterStageViewModel(
  session: Session,
  preview: PreviewSnapshot | null,
): MasterStageViewModel {
  const profiles = listMasterProfiles();
  const currentProfileId = detectMatchingMasterProfile(session);
  const currentProfile = profiles.find((profile) => profile.id === currentProfileId);
  const effectivePreviewGain = Math.round(
    Math.min(session.preview_gain, session.preview.safe_gain),
  );
  const readySubliminalSources = countReadySubliminalSources(session);
  const subliminalSlots = countSubliminalSlots(session);
  const previewStatus = preview?.status ?? "stopped";
  const previewWarningCount = preview?.warnings.length ?? 0;
  const renderedLayers = preview
    ? `${preview.rendered_layer_count}/${preview.active_layer_count}`
    : `${countEnabledLayers(session)} live`;

  return {
    headerTag: formatPreviewStatus(previewStatus),
    currentProfileId,
    statusCopy: formatStatusCopy({
      currentProfileTitle: currentProfile?.title ?? null,
      effectivePreviewGain,
      previewStatus,
      session,
    }),
    summaryCards: [
      {
        label: "Current Profile",
        value: currentProfile?.title ?? "Custom routing",
        note: currentProfile?.description ??
          "This routing was configured manually outside the prepared preview and master-bus profiles.",
        tone: currentProfile ? "accent" : "neutral",
      },
      {
        label: "Effective Preview",
        value: `${effectivePreviewGain}%`,
        note:
          session.preview_gain > session.preview.safe_gain
            ? "Preview is intentionally capped by the safety ceiling to avoid overdriving listening level."
            : "Preview gain and the safety ceiling are aligned without extra attenuation.",
        tone:
          session.preview_gain > session.preview.safe_gain ? "warning" : "good",
      },
      {
        label: "Render Parity",
        value: `${formatSampleRate(session.sample_rate)} / ${
          session.master.limiter_enabled ? "Limiter on" : "Limiter off"
        }`,
        note:
          "The same sample rate and master chain drive both preview and the final offline export.",
        tone: session.master.limiter_enabled ? "good" : "warning",
      },
      {
        label: "Imported Loops",
        value:
          subliminalSlots > 0
            ? `${readySubliminalSources}/${subliminalSlots} ready`
            : "No subliminals",
        note:
          subliminalSlots > 0
            ? readySubliminalSources === subliminalSlots
              ? "Every Audio Loop slot already has a source file for preview and export."
              : "Some Audio Loop slots are still waiting for an imported file."
            : "This session does not contain an Audio Loop layer yet, so imported-loop routing is empty.",
        tone:
          subliminalSlots === 0
            ? "neutral"
            : readySubliminalSources === subliminalSlots
              ? "good"
              : "warning",
      },
      {
        label: "Live Update",
        value: session.preview.auto_refresh_on_change ? "Active" : "Manual apply",
        note: session.preview.auto_refresh_on_change
          ? "Session edits can flow into active preview without restarting transport."
          : "Session edits wait for the next preview start, which gives more predictable critical listening.",
        tone: session.preview.auto_refresh_on_change ? "good" : "warning",
      },
    ],
    profileCards: profiles.map((profile) => ({
      id: profile.id,
      title: profile.title,
      tag: profile.tag,
      description: profile.description,
      isCurrent: profile.id === currentProfileId,
      engineLabel: `${formatSampleRate(profile.sampleRate)} / ${
        profile.autoRefreshOnChange ? "Live sync" : "Manual apply"
      }`,
      previewLabel: `${profile.previewGain}% capped at ${profile.previewSafeGain}%`,
      masterLabel: `${profile.masterGain}% / ${
        profile.limiterEnabled ? "Limiter" : "Open"
      } / drive ${profile.softClipDrive.toFixed(1)}`,
      note: describeProfileUsage(profile.id),
    })),
    previewStatusRows: [
      { label: "Transport", value: formatPreviewStatus(previewStatus) },
      {
        label: "Continuous",
        value: session.preview.continuous ? "Locked on" : "Off",
      },
      { label: "Warnings", value: String(previewWarningCount) },
      { label: "Sample rate", value: formatSampleRate(session.sample_rate) },
      { label: "Effective gain", value: `${effectivePreviewGain}%` },
      {
        label: "Live update",
        value: session.preview.auto_refresh_on_change ? "Active" : "Manual",
      },
    ],
    masterStatusRows: [
      { label: "Rendered layers", value: renderedLayers },
      { label: "Master gain", value: `${session.master.gain}%` },
      {
        label: "Limiter",
        value: session.master.limiter_enabled ? "Protected" : "Open dynamics",
      },
      {
        label: "Soft clip",
        value: session.master.soft_clip_drive.toFixed(1),
      },
      {
        label: "Export target",
        value: session.export.format.toUpperCase(),
      },
      {
        label: "Timeline",
        value: `${session.export.duration_minutes} min`,
      },
    ],
    manualModeNotice:
      previewStatus !== "stopped" && !session.preview.auto_refresh_on_change
        ? "Live update is currently disabled. Session edits are still saved, but you will hear them after Stop and a new Start Preview."
        : null,
  };
}

function formatStatusCopy({
  currentProfileTitle,
  effectivePreviewGain,
  previewStatus,
  session,
}: {
  currentProfileTitle: string | null;
  effectivePreviewGain: number;
  previewStatus: PreviewSnapshot["status"] | "stopped";
  session: Session;
}) {
  if (previewStatus === "running") {
    return `Preview is active with effective gain at ${effectivePreviewGain}%. The same global path is shared with the final export.`;
  }

  if (previewStatus === "paused") {
    return "Preview is paused, but the global routing remains ready for continued listening.";
  }

  if (currentProfileTitle) {
    return `The current routing matches ${currentProfileTitle}. You can keep it or refine the parameters manually.`;
  }

  return session.preview.auto_refresh_on_change
    ? "This is a custom routing setup with live update enabled. Preview and export still share the same global path."
    : "This is a custom routing setup in manual-apply mode. It gives more control over critical listening without automatic preview restarts.";
}

function formatPreviewStatus(status: PreviewSnapshot["status"] | "stopped") {
  switch (status) {
    case "running":
      return "Running";
    case "paused":
      return "Paused";
    case "stopped":
      return "Stopped";
  }
}

function formatSampleRate(sampleRate: number) {
  const khz = sampleRate / 1000;
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`;
}

function countSubliminalSlots(session: Session) {
  return session.layers.filter((layer) => layer.kind === "subliminal").length;
}

function countReadySubliminalSources(session: Session) {
  return session.layers.filter(
    (layer) => layer.kind === "subliminal" && layer.source,
  ).length;
}

function countEnabledLayers(session: Session) {
  return session.layers.filter(
    (layer) => layer.enabled && !layer.bypass && !layer.mute,
  ).length;
}

function describeProfileUsage(profileId: MasterProfileId) {
  switch (profileId) {
    case "quiet_focus":
      return "A good profile for long layer editing when you want a calmer level and steady live sync.";
    case "balanced_flow":
      return "The most universal profile for everyday session building and master-bus control.";
    case "high_detail_review":
      return "A profile for critical review with a higher sample rate and manual apply for more predictable listening.";
  }
}
