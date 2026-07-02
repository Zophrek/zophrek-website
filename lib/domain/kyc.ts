import "server-only";
import { getKycProvider } from "@/lib/adapters";
import { createAdminClient } from "@/lib/supabase/admin";
import { recomputeTrust } from "@/lib/domain/trust";
import { runFaceDedup } from "@/lib/domain/fraud";
import { sendEmail } from "@/lib/domain/email";
import type { KycDecision } from "@/lib/adapters/types";

/** Start a hosted KYC session for a worker. Returns the URL to redirect them to. */
export async function startKyc(userId: string) {
  return getKycProvider().createSession(userId);
}

/**
 * Apply a KYC decision to a worker: persist ONLY the decision + ref + non-sensitive scores (never a
 * raw document), run face de-dup, recompute trust, and email the result. Called by the KYC webhook.
 */
export async function processKycDecision(userId: string, decision: KycDecision) {
  const admin = createAdminClient();

  await admin
    .from("workers")
    .update({
      kyc_status: decision.status,
      kyc_ref: decision.ref,
      liveness_passed: decision.livenessPassed,
      face_match_score: decision.faceMatchScore,
      device_risk_score: decision.deviceRiskScore,
      face_dedup_group: decision.faceDedupGroup,
    })
    .eq("id", userId);

  await runFaceDedup(userId, decision.faceDedupGroup, decision.deviceRiskScore);
  const trust = await recomputeTrust(userId);

  const { data: worker } = await admin.from("workers").select("name").eq("id", userId).single();
  const { data: contact } = await admin
    .from("worker_contacts")
    .select("contact_email")
    .eq("worker_id", userId)
    .single();
  if (contact?.contact_email) {
    await sendEmail("kyc_result", contact.contact_email, {
      name: worker?.name ?? "there",
      status: decision.status,
    });
  }

  return trust;
}
