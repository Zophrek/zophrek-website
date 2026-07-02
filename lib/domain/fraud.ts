import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { recomputeTrust } from "@/lib/domain/trust";

/**
 * Anti-fraud / multi-account detection. We FLAG (never auto-ban) so admins decide — protecting
 * cold-start supply. Two signals: shared device/IP at signup, and a shared face-dedup group from KYC.
 */

/** Record a signup's device/IP fingerprint; flag if it collides with an existing worker. */
export async function recordSignupDevice(workerId: string, deviceHash: string, ip: string) {
  const admin = createAdminClient();

  const [{ data: byDevice }, { data: byIp }] = await Promise.all([
    admin.from("fraud_signals").select("worker_id").eq("device_hash", deviceHash).neq("worker_id", workerId),
    admin.from("fraud_signals").select("worker_id").eq("ip", ip).neq("worker_id", workerId),
  ]);
  const matches = Array.from(
    new Set([...(byDevice ?? []), ...(byIp ?? [])].map((r) => r.worker_id as string)),
  );
  const isCollision = matches.length > 0;

  await admin.from("fraud_signals").insert({
    worker_id: workerId,
    device_hash: deviceHash,
    ip,
    reason: isCollision ? "device_ip_match" : "signup",
    status: isCollision ? "open" : "reviewed",
    risk: { matches },
  });

  if (isCollision) {
    await admin.from("workers").update({ is_flagged: true }).eq("id", workerId);
    await recomputeTrust(workerId);
  }
}

/** After a KYC decision, flag workers who share a 1:N face-dedup group (possible same person). */
export async function runFaceDedup(
  workerId: string,
  faceDedupGroup: string | null,
  deviceRiskScore: number | null,
) {
  if (!faceDedupGroup) return;
  const admin = createAdminClient();

  const { data: others } = await admin
    .from("workers")
    .select("id")
    .eq("face_dedup_group", faceDedupGroup)
    .neq("id", workerId);

  if (others && others.length > 0) {
    const groupIds = [workerId, ...others.map((o) => o.id as string)];
    await admin.from("fraud_signals").insert({
      worker_id: workerId,
      face_dedup_group: faceDedupGroup,
      reason: "face_dedup_match",
      status: "open",
      risk: { deviceRiskScore, matches: others.map((o) => o.id) },
    });
    // Flag everyone in the group (don't suspend) and refresh their trust scores.
    for (const id of groupIds) {
      await admin.from("workers").update({ is_flagged: true }).eq("id", id);
      await recomputeTrust(id);
    }
  }
}
