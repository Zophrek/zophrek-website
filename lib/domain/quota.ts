/**
 * Pure quota logic used for UI/preview (badges, "X contacts left", paywall messaging). The
 * AUTHORITATIVE enforcement is the SQL open_contact() SECURITY DEFINER function — this mirrors its
 * rules so the UI can show the right state without a round-trip, but it is NOT the security
 * boundary. Kept pure so it is trivially unit-tested and always agrees with the SQL.
 */
import { quotaForPlan, type PlanId } from "@/lib/config/tiers";

export type QuotaReason = "ok" | "no_subscription" | "inactive" | "expired" | "over_quota";

export interface QuotaInput {
  status: string;
  plan: PlanId | null;
  periodStart: string | null;
  periodEnd: string | null;
  contactsUsed: number;
  now?: Date;
}

export interface QuotaState {
  allowed: boolean;
  remaining: number;
  quota: number;
  reason: QuotaReason;
}

export function quotaState(input: QuotaInput): QuotaState {
  const now = input.now ?? new Date();
  const quota = input.plan ? quotaForPlan(input.plan) : 0;

  if (!input.plan || input.status === "none") {
    return { allowed: false, remaining: 0, quota, reason: "no_subscription" };
  }
  if (input.status !== "active" && input.status !== "trialing") {
    return { allowed: false, remaining: 0, quota, reason: "inactive" };
  }
  const periodOk =
    !!input.periodEnd &&
    new Date(input.periodEnd) >= now &&
    (!input.periodStart || new Date(input.periodStart) <= now);
  if (!periodOk) {
    return { allowed: false, remaining: 0, quota, reason: "expired" };
  }
  const remaining = Math.max(0, quota - Math.max(0, input.contactsUsed));
  if (remaining <= 0) {
    return { allowed: false, remaining: 0, quota, reason: "over_quota" };
  }
  return { allowed: true, remaining, quota, reason: "ok" };
}

export const QUOTA_REASON_MESSAGE: Record<QuotaReason, string> = {
  ok: "You can message this worker.",
  no_subscription: "Subscribe to a plan to message workers.",
  inactive: "Your subscription is inactive. Update billing to message workers.",
  expired: "Your billing period has lapsed. Renew to message workers.",
  over_quota: "You've used all your contacts this period. Upgrade or wait for the reset.",
};
