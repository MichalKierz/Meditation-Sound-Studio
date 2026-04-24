import type { Session } from "../types/session";

export type MasterProfileId =
  | "quiet_focus"
  | "balanced_flow"
  | "high_detail_review";

export interface MasterProfileDefinition {
  id: MasterProfileId;
  title: string;
  tag: string;
  description: string;
  sampleRate: number;
  previewGain: number;
  previewSafeGain: number;
  autoRefreshOnChange: boolean;
  masterGain: number;
  limiterEnabled: boolean;
  softClipDrive: number;
}

const MASTER_PROFILES: MasterProfileDefinition[] = [
  {
    id: "quiet_focus",
    title: "Quiet Focus",
    tag: "Low-distraction edit",
    description:
      "A calmer profile for long editing sessions without pushing preview volume too hard.",
    sampleRate: 44_100,
    previewGain: 10,
    previewSafeGain: 12,
    autoRefreshOnChange: true,
    masterGain: 68,
    limiterEnabled: true,
    softClipDrive: 8,
  },
  {
    id: "balanced_flow",
    title: "Balanced Flow",
    tag: "Everyday default",
    description:
      "A balanced profile for everyday work with a solid tradeoff between protection, detail and comfort.",
    sampleRate: 48_000,
    previewGain: 14,
    previewSafeGain: 16,
    autoRefreshOnChange: true,
    masterGain: 72,
    limiterEnabled: true,
    softClipDrive: 14,
  },
  {
    id: "high_detail_review",
    title: "High Detail Review",
    tag: "Critical listening",
    description:
      "A profile for more critical listening and final routing or master-chain decisions.",
    sampleRate: 96_000,
    previewGain: 18,
    previewSafeGain: 20,
    autoRefreshOnChange: false,
    masterGain: 74,
    limiterEnabled: true,
    softClipDrive: 10,
  },
];

export function listMasterProfiles() {
  return MASTER_PROFILES;
}

export function applyMasterProfile(
  session: Session,
  profileId: MasterProfileId,
): Session {
  const profile = MASTER_PROFILES.find((candidate) => candidate.id === profileId);
  if (!profile) {
    return session;
  }

  return {
    ...session,
    sample_rate: profile.sampleRate,
    preview_gain: profile.previewGain,
    preview: {
      ...session.preview,
      safe_gain: profile.previewSafeGain,
      auto_refresh_on_change: profile.autoRefreshOnChange,
    },
    master: {
      ...session.master,
      gain: profile.masterGain,
      limiter_enabled: profile.limiterEnabled,
      soft_clip_drive: profile.softClipDrive,
    },
  };
}

export function detectMatchingMasterProfile(session: Session): MasterProfileId | null {
  return (
    MASTER_PROFILES.find((profile) => profileMatchesSession(profile, session))?.id ??
    null
  );
}

function profileMatchesSession(
  profile: MasterProfileDefinition,
  session: Session,
) {
  return (
    profile.sampleRate === session.sample_rate &&
    profile.previewGain === session.preview_gain &&
    profile.previewSafeGain === session.preview.safe_gain &&
    profile.autoRefreshOnChange === session.preview.auto_refresh_on_change &&
    profile.masterGain === session.master.gain &&
    profile.limiterEnabled === session.master.limiter_enabled &&
    profile.softClipDrive === session.master.soft_clip_drive
  );
}
