"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/domain/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { recomputeTrust } from "@/lib/domain/trust";
import { sendEmail } from "@/lib/domain/email";
import type { EmailTemplate } from "@/lib/adapters/types";

/**
 * Admin actions. Every action:
 *  1. requires the admin role (server-side check — the admin client bypasses RLS),
 *  2. performs the mutation,
 *  3. writes an audit_log row,
 *  4. revalidates the admin pages.
 */

async function audit(adminId: string, action: string, targetType: string, targetId: string, detail: Record<string, unknown> = {}) {
  const admin = createAdminClient();
  await admin.from("audit_log").insert({
    admin_id: adminId,
    action,
    target_type: targetType,
    target_id: targetId,
    detail,
  });
}

export async function setWorkerVisibilityAction(formData: FormData) {
  const user = await requireRole("admin");
  const workerId = String(formData.get("workerId"));
  const action = String(formData.get("action")); // hide | unhide | suspend | reinstate
  const admin = createAdminClient();

  const patch =
    action === "hide"
      ? { is_hidden: true }
      : action === "unhide"
        ? { is_hidden: false }
        : action === "suspend"
          ? { is_suspended: true }
          : { is_suspended: false };

  await admin.from("workers").update(patch).eq("id", workerId);
  await audit(user.id, `worker.${action}`, "worker", workerId);
  revalidatePath("/admin", "layout");
}

export async function resolveFraudFlagAction(formData: FormData) {
  const user = await requireRole("admin");
  const flagId = String(formData.get("flagId"));
  const workerId = String(formData.get("workerId"));
  const resolution = String(formData.get("resolution")); // dismiss | confirmed
  const admin = createAdminClient();

  await admin
    .from("fraud_signals")
    .update({ status: resolution === "dismiss" ? "dismissed" : "reviewed" })
    .eq("id", flagId);

  if (resolution === "dismiss" && workerId) {
    // If no other open flags remain, clear the worker's flagged state and refresh trust.
    const { data: remaining } = await admin
      .from("fraud_signals")
      .select("id")
      .eq("worker_id", workerId)
      .eq("status", "open")
      .limit(1);
    if (!remaining?.length) {
      await admin.from("workers").update({ is_flagged: false }).eq("id", workerId);
      await recomputeTrust(workerId);
    }
  }

  await audit(user.id, `fraud.${resolution}`, "fraud_signal", flagId, { workerId });
  revalidatePath("/admin", "layout");
}

export async function recomputeTrustAction(formData: FormData) {
  const user = await requireRole("admin");
  const workerId = String(formData.get("workerId"));
  const result = await recomputeTrust(workerId);
  await audit(user.id, "trust.recompute", "worker", workerId, { newScore: result?.score });
  revalidatePath("/admin", "layout");
}

export async function moderateReviewAction(formData: FormData) {
  const user = await requireRole("admin");
  const reviewId = String(formData.get("reviewId"));
  const action = String(formData.get("action")); // hide | unhide
  const admin = createAdminClient();

  await admin.from("reviews").update({ is_hidden: action === "hide" }).eq("id", reviewId);

  // Hidden reviews stop feeding the worker's trust score.
  const { data: review } = await admin.from("reviews").select("worker_id").eq("id", reviewId).single();
  if (review?.worker_id) await recomputeTrust(review.worker_id);

  await audit(user.id, `review.${action}`, "review", reviewId);
  revalidatePath("/admin", "layout");
}

export async function resendEmailAction(formData: FormData) {
  const user = await requireRole("admin");
  const logId = String(formData.get("logId"));
  const admin = createAdminClient();

  const { data: log } = await admin.from("email_log").select("*").eq("id", logId).single();
  if (!log) return;

  await sendEmail(
    log.template as EmailTemplate,
    log.to_email as string,
    (log.vars ?? {}) as Record<string, unknown>,
  );
  await audit(user.id, "email.resend", "email_log", logId, { template: log.template, to: log.to_email });
  revalidatePath("/admin/emails");
}
