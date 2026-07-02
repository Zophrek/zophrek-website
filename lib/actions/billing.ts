"use server";
import { redirect } from "next/navigation";
import { getPaymentsProvider } from "@/lib/adapters";
import { MockPaymentsProvider } from "@/lib/adapters/payments/mock";
import { startCheckout, openBillingPortal, processPaymentsEvent } from "@/lib/domain/subscriptions";
import { requireRole } from "@/lib/domain/auth";
import { paymentsProvider } from "@/lib/config/env";
import { PAID_PLANS, type PlanId } from "@/lib/config/tiers";

/** Kick off checkout for a paid plan and redirect to the (real or mock) checkout page. */
export async function startCheckoutAction(formData: FormData) {
  const user = await requireRole("employer");
  const plan = String(formData.get("plan") ?? "") as PlanId;
  if (!PAID_PLANS.includes(plan)) redirect("/pricing");
  const session = await startCheckout(user.id, user.email ?? "", plan);
  redirect(session.url);
}

export async function openPortalAction() {
  const user = await requireRole("employer");
  const portal = await openBillingPortal(user.id, user.email ?? "");
  redirect(portal.url);
}

/**
 * Complete a MOCK checkout (the /billing/mock-checkout page). Builds the signed checkout.completed
 * webhook and pushes it through the same verification + sync path the real Stripe webhook uses.
 * Mock mode only.
 */
export async function completeMockCheckoutAction(formData: FormData) {
  if (paymentsProvider() !== "mock") redirect("/dashboard/employer/billing");
  const user = await requireRole("employer");

  const plan = String(formData.get("plan") ?? "") as PlanId;
  if (!PAID_PLANS.includes(plan)) redirect("/pricing");

  // Ensure the customer id exists and belongs to this employer (never trust the query param).
  const { customerId } = await getPaymentsProvider().createCustomer({
    email: user.email ?? "",
    employerId: user.id,
  });

  const { payload, signature } = MockPaymentsProvider.buildSignedWebhook({
    type: "checkout.completed",
    customerId,
    plan,
    status: "active",
  });
  const event = await getPaymentsProvider().handleWebhook(payload, signature);
  await processPaymentsEvent(event);
  redirect("/dashboard/employer/billing?checkout=success");
}
