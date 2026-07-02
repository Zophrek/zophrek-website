/**
 * Trust score — pure function over stored identity signals. 0..100. "Are they who they say they
 * are?" (identity confidence), not skill. Recomputed on KYC decision, profile update, new review,
 * and fraud flag. Weights come from lib/config/trust.ts (documented, sum to 100).
 *
 * Deterministic and side-effect-free so it is trivially unit-testable and reproducible. The
 * `components` breakdown is what the admin trust inspector renders.
 */
import {
  TRUST_WEIGHTS,
  TRUST_MAX,
  FACE_MATCH_THRESHOLD,
  DEVICE_RISK_CLEAN_BELOW,
  trustBand,
  type TrustBand,
} from "@/lib/config/trust";

export type KycStatus = "approved" | "declined" | "pending" | "none";

export interface TrustSignals {
  kycStatus: KycStatus;
  livenessPassed: boolean;
  /** 0..1 biometric face-match confidence, or null if not run. */
  faceMatchScore: number | null;
  /** 0..1 device/IP risk, higher = riskier, or null if not captured. */
  deviceRiskScore: number | null;
  /** true when the worker is NOT flagged as sharing a face-dedup group. */
  faceDedupClean: boolean;
  /** 0..1 profile completeness. */
  profileCompleteness: number;
  emailVerified: boolean;
  phoneVerified: boolean;
  reviewCount: number;
  /** 1..5 average rating, or null if no reviews. */
  avgRating: number | null;
  accountAgeDays: number;
}

export interface TrustComponent {
  key: keyof typeof TRUST_WEIGHTS;
  label: string;
  earned: number;
  max: number;
  detail: string;
}

export interface TrustResult {
  score: number;
  band: TrustBand;
  components: TrustComponent[];
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeTrustScore(signals: TrustSignals): TrustResult {
  const W = TRUST_WEIGHTS;
  const components: TrustComponent[] = [];

  // 1. KYC approved (all-or-nothing).
  const kycEarned = signals.kycStatus === "approved" ? W.kycApproved : 0;
  components.push({
    key: "kycApproved",
    label: "KYC verified",
    earned: kycEarned,
    max: W.kycApproved,
    detail: `KYC status: ${signals.kycStatus}`,
  });

  // 2. Liveness + face match (split evenly).
  const half2 = W.livenessFaceMatch / 2;
  const faceOk = (signals.faceMatchScore ?? 0) >= FACE_MATCH_THRESHOLD;
  const lfEarned = (signals.livenessPassed ? half2 : 0) + (faceOk ? half2 : 0);
  components.push({
    key: "livenessFaceMatch",
    label: "Liveness & face match",
    earned: round1(lfEarned),
    max: W.livenessFaceMatch,
    detail: `liveness=${signals.livenessPassed}, faceMatch=${
      signals.faceMatchScore ?? "n/a"
    } (≥${FACE_MATCH_THRESHOLD})`,
  });

  // 3. Profile completeness (proportional).
  const compEarned = round1(W.profileCompleteness * clamp01(signals.profileCompleteness));
  components.push({
    key: "profileCompleteness",
    label: "Profile completeness",
    earned: compEarned,
    max: W.profileCompleteness,
    detail: `${Math.round(clamp01(signals.profileCompleteness) * 100)}% complete`,
  });

  // 4. Device risk low + face de-dup clean (split evenly). Both halves require the underlying
  //    signal to actually exist: you can't be "device-clean" with no device captured, nor
  //    "de-dup clean" with no face on file — otherwise an empty account gets free credit.
  const half4 = W.deviceDedupClean / 2;
  const deviceClean =
    signals.deviceRiskScore != null && signals.deviceRiskScore < DEVICE_RISK_CLEAN_BELOW;
  const faceCaptured = signals.faceMatchScore != null;
  const dedupClean = faceCaptured && signals.faceDedupClean;
  const ddEarned = (deviceClean ? half4 : 0) + (dedupClean ? half4 : 0);
  components.push({
    key: "deviceDedupClean",
    label: "Device & de-dup",
    earned: round1(ddEarned),
    max: W.deviceDedupClean,
    detail: `deviceRisk=${signals.deviceRiskScore ?? "n/a"} (<${DEVICE_RISK_CLEAN_BELOW}), dedupClean=${signals.faceDedupClean}`,
  });

  // 5. Contact verified (email + phone, split evenly).
  const half5 = W.contactVerified / 2;
  const contactEarned =
    (signals.emailVerified ? half5 : 0) + (signals.phoneVerified ? half5 : 0);
  components.push({
    key: "contactVerified",
    label: "Email & phone verified",
    earned: round1(contactEarned),
    max: W.contactVerified,
    detail: `email=${signals.emailVerified}, phone=${signals.phoneVerified}`,
  });

  // 6. Behavioral + reviews over time.
  const reviewVolume = clamp01(signals.reviewCount / 5);
  const reviewQuality = signals.avgRating != null ? clamp01(signals.avgRating / 5) : 0.6;
  const tenure = clamp01(signals.accountAgeDays / 180);
  const behavioralFraction = 0.5 * reviewVolume * reviewQuality + 0.5 * tenure;
  const behavEarned = round1(W.behavioralReviews * behavioralFraction);
  components.push({
    key: "behavioralReviews",
    label: "History & reviews",
    earned: behavEarned,
    max: W.behavioralReviews,
    detail: `${signals.reviewCount} reviews, avg=${signals.avgRating ?? "n/a"}, age=${signals.accountAgeDays}d`,
  });

  const raw = components.reduce((sum, c) => sum + c.earned, 0);
  const score = Math.max(0, Math.min(TRUST_MAX, Math.round(raw)));
  return { score, band: trustBand(score), components };
}

/** Profile-completeness helper (0..1). Shared by scoring + the onboarding progress meter. */
export function profileCompleteness(p: {
  headline?: string | null;
  bio?: string | null;
  city?: string | null;
  photoPath?: string | null;
  rateAmount?: number | null;
  englishLevel?: string | null;
  skillCount: number;
}): number {
  const checks = [
    !!p.headline && p.headline.length >= 8,
    !!p.bio && p.bio.length >= 60,
    !!p.city,
    !!p.photoPath,
    !!p.rateAmount && p.rateAmount > 0,
    !!p.englishLevel,
    p.skillCount >= 3,
  ];
  return checks.filter(Boolean).length / checks.length;
}
