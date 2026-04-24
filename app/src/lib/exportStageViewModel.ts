import { estimateWavOutput, formatEstimatedWavContainer } from "./exportEstimate";
import {
  formatApproximateMp3Size,
  formatExportFileSize,
  formatExportMinutes,
  getExportContainerLabel,
  getExportSizeLabel,
} from "./exportPresentation";
import {
  detectMatchingExportProfile,
  listExportProfiles,
  type ExportProfileId,
} from "./exportProfiles";
import type { ExportSnapshot, Session } from "../types/session";

export interface ExportAdvisorSummaryCard {
  label: string;
  value: string;
  note: string;
}

export interface ExportAdvisorProfileCard {
  id: ExportProfileId;
  title: string;
  description: string;
  tag: string;
  isCurrent: boolean;
  deliveryLabel: string;
  timelineLabel: string;
  sizeLabel: string;
  compatibilityNote: string;
}

export interface ExportDurationPreset {
  minutes: number;
  label: string;
  isActive: boolean;
}

export interface ExportStageViewModel {
  currentProfileId: ExportProfileId | null;
  summaryCards: ExportAdvisorSummaryCard[];
  profileCards: ExportAdvisorProfileCard[];
  durationPresets: ExportDurationPreset[];
  statusCopy: string;
}

const EXPORT_DURATION_PRESETS = [15, 30, 45, 60, 90, 120, 180, 240] as const;

export function buildExportStageViewModel(
  session: Session,
  exportSnapshot: ExportSnapshot | null,
): ExportStageViewModel {
  const profiles = listExportProfiles();
  const currentProfileId = detectMatchingExportProfile(session);
  const currentProfile = profiles.find((profile) => profile.id === currentProfileId);
  const currentContainer = getExportContainerLabel(session);
  const currentSizeLabel = getExportSizeLabel(session);
  const compatibilityNote = describeCompatibility(
    session.export.format,
    session.export.format === "wav" ? estimateWavOutput(session).container : null,
  );

  return {
    currentProfileId,
    summaryCards: [
      {
        label: "Current Profile",
        value: currentProfile?.title ?? "Custom Export",
        note:
          currentProfile?.description ??
          "This render was configured manually outside the prepared export profiles.",
      },
      {
        label: "Delivery Format",
        value:
          session.export.format === "mp3"
            ? `MP3 ${session.export.bitrate_kbps} kbps`
            : currentContainer,
        note:
          session.export.format === "mp3"
            ? "Smaller file size and broad compatibility for everyday listening."
            : "A lossless render that preserves the exact session master.",
      },
      {
        label: "Playback Compatibility",
        value: compatibilityNote.title,
        note: compatibilityNote.note,
      },
      {
        label: "Render Weight",
        value: `${currentSizeLabel} / ${formatExportMinutes(session.export.duration_minutes)}`,
        note: describeRenderWeight(currentSizeLabel, session.export.format),
      },
    ],
    profileCards: profiles.map((profile) => {
      const estimate =
        profile.format === "wav"
          ? estimateWavOutput({
              sample_rate: session.sample_rate,
              export: {
                ...session.export,
                format: profile.format,
                bitrate_kbps: profile.bitrateKbps,
                duration_minutes: profile.durationMinutes,
              },
            })
          : null;

      return {
        id: profile.id,
        title: profile.title,
        description: profile.description,
        tag: profile.tag,
        isCurrent: profile.id === currentProfileId,
        deliveryLabel:
          profile.format === "mp3"
            ? `MP3 ${profile.bitrateKbps} kbps`
            : formatEstimatedWavContainer(estimate?.container ?? "riff"),
        timelineLabel: formatExportMinutes(profile.durationMinutes),
        sizeLabel:
          profile.format === "wav"
            ? formatExportFileSize(estimate?.fileBytes ?? 0)
            : formatApproximateMp3Size({
                ...session,
                export: {
                  ...session.export,
                  format: profile.format,
                  bitrate_kbps: profile.bitrateKbps,
                  duration_minutes: profile.durationMinutes,
                },
              }),
        compatibilityNote: describeCompatibility(
          profile.format,
          estimate?.container ?? null,
        ).note,
      } satisfies ExportAdvisorProfileCard;
    }),
    durationPresets: EXPORT_DURATION_PRESETS.map((minutes) => ({
      minutes,
      label: formatExportMinutes(minutes),
      isActive: session.export.duration_minutes === minutes,
    })),
    statusCopy: formatExportAdvisorStatusCopy(
      currentProfileId,
      session,
      exportSnapshot,
      currentContainer,
      currentSizeLabel,
    ),
  };
}

function formatExportAdvisorStatusCopy(
  currentProfileId: ExportProfileId | null,
  session: Session,
  exportSnapshot: ExportSnapshot | null,
  currentContainer: string,
  currentSizeLabel: string,
) {
  if (exportSnapshot?.status === "running") {
    return `Export is currently running. Active render plan: ${currentContainer}, ${currentSizeLabel}, ${formatExportMinutes(session.export.duration_minutes)}.`;
  }

  if (currentProfileId) {
    const currentProfile = listExportProfiles().find((profile) => profile.id === currentProfileId);
    return `The current setup matches ${currentProfile?.title ?? "the export profile"}. The render will be written as ${currentContainer} and should take about ${currentSizeLabel}.`;
  }

  return `This is a custom render: ${currentContainer}, ${currentSizeLabel}, ${formatExportMinutes(session.export.duration_minutes)}. You can keep the manual settings or return to one of the prepared profiles.`;
}

function describeCompatibility(
  format: Session["export"]["format"],
  wavContainer: "riff" | "rf64" | null,
) {
  if (format === "mp3") {
    return {
      title: "Broad support",
      note: "MP3 is the easiest format to play and share without worrying about player support.",
    };
  }

  if (wavContainer === "rf64") {
    return {
      title: "Modern players",
      note: "RF64 works well for long renders, but older players may expect classic RIFF WAV.",
    };
  }

  return {
    title: "Standard WAV",
    note: "RIFF WAV is lossless and widely supported by modern players and audio editors.",
  };
}

function describeRenderWeight(
  sizeLabel: string,
  format: Session["export"]["format"],
) {
  if (format === "mp3") {
    return "A lighter file for everyday listening, review and sharing.";
  }

  return `A heavier lossless render. Estimated size: ${sizeLabel}.`;
}
