import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeTrustScore, profileCompleteness, type TrustSignals } from "@/lib/trust/score";

/**
 * Recompute a worker's trust score from stored signals and persist it (score + breakdown + flag).
 * Runs with the admin client (service_role) so it can write the protected trust columns. Called on
 * KYC decision, profile update, new review, and fraud flag — the single write path for trust.
 */
export async function recomputeTrust(workerId: string) {
  const admin = createAdminClient();

  const { data: w } = await admin.from("workers").select("*").eq("id", workerId).single();
  if (!w) return null;

  const { count: skillCount } = await admin
    .from("worker_skills")
    .select("*", { count: "exact", head: true })
    .eq("worker_id", workerId);

  const { data: reviews } = await admin
    .from("reviews")
    .select("rating")
    .eq("worker_id", workerId)
    .eq("is_hidden", false);
  const reviewCount = reviews?.length ?? 0;
  const avgRating = reviewCount
    ? reviews!.reduce((a, r) => a + (r.rating as number), 0) / reviewCount
    : null;

  const { data: openFlags } = await admin
    .from("fraud_signals")
    .select("id")
    .eq("worker_id", workerId)
    .eq("status", "open")
    .limit(1);
  const faceDedupClean = !(openFlags && openFlags.length > 0);

  const completeness = profileCompleteness({
    headline: w.headline,
    bio: w.bio,
    city: w.city,
    photoPath: w.photo_path,
    rateAmount: w.rate_amount,
    englishLevel: w.english_level,
    skillCount: skillCount ?? 0,
  });

  const signals: TrustSignals = {
    kycStatus: w.kyc_status,
    livenessPassed: w.liveness_passed,
    faceMatchScore: w.face_match_score,
    deviceRiskScore: w.device_risk_score,
    faceDedupClean,
    profileCompleteness: completeness,
    emailVerified: w.email_verified,
    phoneVerified: w.phone_verified,
    reviewCount,
    avgRating,
    accountAgeDays: Math.max(
      0,
      Math.floor((Date.now() - new Date(w.created_at).getTime()) / 86_400_000),
    ),
  };

  const result = computeTrustScore(signals);
  await admin
    .from("workers")
    .update({
      trust_score: result.score,
      trust_breakdown: result.components,
      is_flagged: !faceDedupClean,
    })
    .eq("id", workerId);

  return result;
}
