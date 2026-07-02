/**
 * Trust-score configuration. The score answers "are they who they say they are?" — identity
 * confidence, NOT skill. Weights sum to 100 and are the documented source of truth (change here
 * only). The scoring function lives in lib/trust/score.ts and is pure + unit-tested.
 */

export interface TrustWeights {
  /** KYC decision = approved. */
  kycApproved: number;
  /** Passive liveness passed AND face-match score above threshold. */
  livenessFaceMatch: number;
  /** Profile completeness + honesty signals. */
  profileCompleteness: number;
  /** Device/IP risk low AND face 1:N de-dup clean (not sharing a face group). */
  deviceDedupClean: number;
  /** Phone + email verified. */
  contactVerified: number;
  /** Behavioral history + reviews accrued over time. */
  behavioralReviews: number;
}

export const TRUST_WEIGHTS: TrustWeights = {
  kycApproved: 35,
  livenessFaceMatch: 20,
  profileCompleteness: 15,
  deviceDedupClean: 15,
  contactVerified: 5,
  behavioralReviews: 10,
};

export const TRUST_MAX = Object.values(TRUST_WEIGHTS).reduce((a, b) => a + b, 0); // 100

/** Face-match score (0..1) at/above which we count the face-match sub-signal as satisfied. */
export const FACE_MATCH_THRESHOLD = 0.7;
/** Device risk score (0..1) below which device signal is "clean". */
export const DEVICE_RISK_CLEAN_BELOW = 0.5;

export const TRUST_BANDS = {
  /** >= verified: show a "Verified" badge. */
  verified: 70,
  /** >= trusted but < verified: normal. < caution: show a caution note to employers. */
  caution: 40,
} as const;

export type TrustBand = "verified" | "established" | "caution";

export function trustBand(score: number): TrustBand {
  if (score >= TRUST_BANDS.verified) return "verified";
  if (score >= TRUST_BANDS.caution) return "established";
  return "caution";
}

/** Employers may raise this to filter/surface only workers at/above a minimum score. */
export const DEFAULT_MIN_TRUST_FILTER = 0;
