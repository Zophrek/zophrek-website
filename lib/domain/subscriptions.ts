import "server-only";
import { getPaymentsProvider } from "@/lib/adapters";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/domain/email";
import { quotaForPlan, type PlanId } from "@/lib/config/tiers";
import type { PaymentsWebhookEvent, SubscriptionInfo } from "@/lib/adapters/types";

/** Ensure the employer has a payments customer id, creating one on first use. Returns the id. */
export async function ensureEmployerCustomer(employerId: string, email: string): Promise<string> {
  const admin = createAdminClient();
  const { data: emp } = await admin
    .from("employers")
    .select("stripe_customer_id, company_name")
    .eq("id", employerId)
    .single();
  if (emp?.stripe_customer_id) return emp.stripe_customer_id;

  const { customerId } = await getPaymentsProvider().createCustomer({
    email,
    name: emp?.company_name ?? undefined,
    employerId,
  });
  await admin.from("employers").update({ stripe_customer_id: customerId }).eq("id", employerId);
  return customerId;
}

/** Create a checkout session for a plan. Returns the URL to redirect the employer to. */
export async function startCheckout(employerId: string, email: string, plan: PlanId) {
  const customerId = await ensureEmployerCustomer(employerId, email);
  return getPaymentsProvider().createCheckout(customerId, plan);
}

export async function openBillingPortal(employerId: string, email: string) {
  const customerId = await ensureEmployerCustomer(employerId, email);
  return getPaymentsProvider().openBillingPortal(customerId);
}

/** The current employer's subscription row (source of truth for quota), read under RLS. */
export async function getMySubscription(employerId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("employer_id", employerId)
    .maybeSingle();
  return data;
}

/** Current-period usage for the employer. */
export async function getMyUsage(employerId: string, periodStart: string | null) {
  if (!periodStart) return 0;
  const supabase = await createClient();
  const { data } = await supabase
    .from("contact_usage")
    .select("contacts_used")
    .eq("employer_id", employerId)
    .eq("period_start", periodStart)
    .maybeSingle();
  return data?.contacts_used ?? 0;
}

/**
 * Apply a payments webhook event to the subscriptions table (source of truth for the paywall).
 * Sets contact_quota from the plan (quota is enforced in Postgres, NOT via Stripe Entitlements).
 */
export async function processPaymentsEvent(event: PaymentsWebhookEvent) {
  const admin = createAdminClient();
  const sub: SubscriptionInfo = event.subscription;
  if (!sub.customerId) return;

  const { data: emp } = await admin
    .from("employers")
    .select("id")
    .eq("stripe_customer_id", sub.customerId)
    .single();
  if (!emp) return; // webhook for an unknown customer — ignore

  const quota = sub.plan ? quotaForPlan(sub.plan) : 0;
  await admin.from("subscriptions").upsert(
    {
      employer_id: emp.id,
      stripe_sub_id: sub.stripeSubscriptionId,
      plan: sub.plan,
      status: sub.status,
      current_period_start: sub.currentPeriodStart,
      current_period_end: sub.currentPeriodEnd,
      contact_quota: quota,
    },
    { onConflict: "employer_id" },
  );

  const { data: authUser } = await admin.auth.admin.getUserById(emp.id);
  const user = authUser?.user;
  if (!user?.email) return;
  const email = user.email;
  const companyName = (user.user_metadata?.company_name as string) ?? "there";

  if (event.type === "checkout.completed") {
    await sendEmail("subscription_receipt", email, {
      companyName,
      plan: sub.plan,
      periodEnd: sub.currentPeriodEnd,
    });
  } else if (event.type === "payment.failed") {
    await sendEmail("subscription_dunning", email, { companyName, plan: sub.plan });
  }
}
