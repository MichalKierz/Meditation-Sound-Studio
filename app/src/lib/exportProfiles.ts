import type { Session } from "../types/session";

export type ExportProfileId =
  | "focus_review_mp3"
  | "night_session_mp3"
  | "studio_master_wav"
  | "long_form_archive_wav";

export interface ExportProfileDefinition {
  id: ExportProfileId;
  title: string;
  description: string;
  tag: string;
  format: Session["export"]["format"];
  bitrateKbps: number;
  durationMinutes: number;
}

const EXPORT_PROFILES: ExportProfileDefinition[] = [
  {
    id: "focus_review_mp3",
    title: "Focus Review MP3",
    description:
      "A lighter render for quick mix review, sharing or daytime focus sessions.",
    tag: "Fast handoff",
    format: "mp3",
    bitrateKbps: 192,
    durationMinutes: 30,
  },
  {
    id: "night_session_mp3",
    title: "Night Session MP3",
    description:
      "A fuller MP3 for longer listening without massive files during night sessions.",
    tag: "Daily listening",
    format: "mp3",
    bitrateKbps: 320,
    durationMinutes: 90,
  },
  {
    id: "studio_master_wav",
    title: "Studio Master WAV",
    description:
      "A lossless render for archiving, analysis or comparing export revisions.",
    tag: "Lossless master",
    format: "wav",
    bitrateKbps: 320,
    durationMinutes: 60,
  },
  {
    id: "long_form_archive_wav",
    title: "Long-Form Archive WAV",
    description:
      "A long-form lossless master for multi-hour sleep sessions and archival exports.",
    tag: "Long-form archive",
    format: "wav",
    bitrateKbps: 320,
    durationMinutes: 240,
  },
];

export function listExportProfiles() {
  return EXPORT_PROFILES;
}

export function applyExportProfile(
  session: Session,
  profileId: ExportProfileId,
): Session {
  const profile = EXPORT_PROFILES.find((candidate) => candidate.id === profileId);
  if (!profile) {
    return session;
  }

  return {
    ...session,
    export: {
      ...session.export,
      format: profile.format,
      bitrate_kbps: profile.bitrateKbps,
      duration_minutes: profile.durationMinutes,
    },
  };
}

export function detectMatchingExportProfile(
  session: Pick<Session, "export">,
): ExportProfileId | null {
  return (
    EXPORT_PROFILES.find((profile) =>
      profileMatchesExportSettings(profile, session.export),
    )?.id ?? null
  );
}

function profileMatchesExportSettings(
  profile: ExportProfileDefinition,
  exportSettings: Session["export"],
) {
  if (profile.format !== exportSettings.format) {
    return false;
  }

  if (profile.durationMinutes !== exportSettings.duration_minutes) {
    return false;
  }

  if (profile.format === "wav") {
    return true;
  }

  return profile.bitrateKbps === exportSettings.bitrate_kbps;
}
