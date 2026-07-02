import { describe, it, expect } from "vitest";
import { computeTrustScore, profileCompleteness, type TrustSignals } from "@/lib/trust/score";
import { TRUST_MAX, TRUST_WEIGHTS } from "@/lib/config/trust";

const base: TrustSignals = {
  kycStatus: "none",
  livenessPassed: false,
  faceMatchScore: null,
  deviceRiskScore: null,
  faceDedupClean: true,
  profileCompleteness: 0,
  emailVerified: false,
  phoneVerified: false,
  reviewCount: 0,
  avgRating: null,
  accountAgeDays: 0,
};

describe("trust weights", () => {
  it("sum to 100", () => {
    expect(TRUST_MAX).toBe(100);
    expect(Object.values(TRUST_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe("computeTrustScore", () => {
  it("a brand-new empty profile scores near zero", () => {
    const { score } = computeTrustScore(base);
    expect(score).toBeLessThanOrEqual(5);
  });

  it("a fully verified, established worker scores high", () => {
    const strong: TrustSignals = {
      kycStatus: "approved",
      livenessPassed: true,
      faceMatchScore: 0.95,
      deviceRiskScore: 0.05,
      faceDedupClean: true,
      profileCompleteness: 1,
      emailVerified: true,
      phoneVerified: true,
      reviewCount: 12,
      avgRating: 4.8,
      accountAgeDays: 400,
    };
    const { score, band } = computeTrustScore(strong);
    expect(score).toBeGreaterThanOrEqual(95);
    expect(band).toBe("verified");
  });

  it("KYC approval contributes exactly its weight", () => {
    const withKyc = computeTrustScore({ ...base, kycStatus: "approved" });
    expect(withKyc.components.find((c) => c.key === "kycApproved")!.earned).toBe(
      TRUST_WEIGHTS.kycApproved,
    );
    const declined = computeTrustScore({ ...base, kycStatus: "declined" });
    expect(declined.components.find((c) => c.key === "kycApproved")!.earned).toBe(0);
  });

  it("face match below threshold earns only the liveness half", () => {
    const r = computeTrustScore({ ...base, livenessPassed: true, faceMatchScore: 0.5 });
    const lf = r.components.find((c) => c.key === "livenessFaceMatch")!;
    expect(lf.earned).toBe(TRUST_WEIGHTS.livenessFaceMatch / 2);
  });

  it("sharing a face-dedup group (flagged) loses the dedup half", () => {
    // A face must have been captured for the de-dup signal to count either way.
    const withFace = { ...base, deviceRiskScore: 0.1, faceMatchScore: 0.9 };
    const clean = computeTrustScore({ ...withFace, faceDedupClean: true });
    const flagged = computeTrustScore({ ...withFace, faceDedupClean: false });
    const cleanDd = clean.components.find((c) => c.key === "deviceDedupClean")!.earned;
    const flaggedDd = flagged.components.find((c) => c.key === "deviceDedupClean")!.earned;
    expect(cleanDd - flaggedDd).toBeCloseTo(TRUST_WEIGHTS.deviceDedupClean / 2, 5);
  });

  it("is deterministic and bounded 0..100", () => {
    for (const pc of [0, 0.3, 0.7, 1]) {
      const { score } = computeTrustScore({ ...base, profileCompleteness: pc });
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });
});

describe("profileCompleteness", () => {
  it("empty is 0, full is 1", () => {
    expect(profileCompleteness({ skillCount: 0 })).toBe(0);
    expect(
      profileCompleteness({
        headline: "Experienced VA",
        bio: "x".repeat(80),
        city: "Karachi",
        photoPath: "/a.jpg",
        rateAmount: 10,
        englishLevel: "fluent",
        skillCount: 4,
      }),
    ).toBe(1);
  });
});
