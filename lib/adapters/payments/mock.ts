/**
 * Mock payments provider. Deterministic customer ids, an in-memory subscription store, and signed
 * webhook events so the same webhook code path runs in mock mode. The mock checkout page
 * (/billing/mock-checkout) posts a signed "checkout.completed" event to /api/webhooks/stripe, which
 * upserts the `subscriptions` table — the DB, not this map, is the source of truth for quota.
 */
import { env } from "@/lib/config/env";
import { MOCK_WEBHOOK_SECRET, sign, verify, stableHash } from "@/lib/adapters/signing";
import { quotaForPlan, type PlanId } from "@/lib/config/tiers";
import type {
  PaymentsProvider,
  CheckoutSession,
  SubscriptionInfo,
  PaymentsWebhookEvent,
  PaymentsEventType,
  SubStatus,
} from "@/lib/adapters/types";

const store = new Map<string, SubscriptionInfo>();

export function mockCustomerId(employerId: string): string {
  return `cus_mock_${stableHash(employerId).toString(16)}`;
}

function periodFromNow(days = 30, startAt = new Date()) {
  const start = new Date(startAt);
  const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

export class MockPaymentsProvider implements PaymentsProvider {
  readonly name = "mock";

  async createCustomer(input: { email: string; employerId: string }): Promise<{ customerId: string }> {
    const customerId = mockCustomerId(input.employerId);
    if (!store.has(customerId)) {
      store.set(customerId, {
        customerId,
        status: "none",
        plan: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        stripeSubscriptionId: null,
      });
    }
    return { customerId };
  }

  async createCheckout(customerId: string, plan: PlanId): Promise<CheckoutSession> {
    const id = `cs_mock_${stableHash(customerId + plan).toString(16)}`;
    const url = `${env.siteUrl}/billing/mock-checkout?customer=${encodeURIComponent(
      customerId,
    )}&plan=${plan}&cs=${id}`;
    return { id, url };
  }

  async getSubscription(customerId: string): Promise<SubscriptionInfo | null> {
    return store.get(customerId) ?? null;
  }

  async openBillingPortal(customerId: string): Promise<{ url: string }> {
    return {
      url: `${env.siteUrl}/dashboard/employer/billing?portal=mock&customer=${encodeURIComponent(customerId)}`,
    };
  }

  /**
   * Build a signed webhook. Tests and the mock-checkout page use this to simulate the full range of
   * Stripe events: active / past_due / canceled and expired periods.
   */
  static buildSignedWebhook(opts: {
    type: PaymentsEventType;
    customerId: string;
    plan: PlanId | null;
    status: SubStatus;
    periodStart?: string;
    periodEnd?: string;
  }) {
    const p =
      opts.periodStart && opts.periodEnd
        ? { start: opts.periodStart, end: opts.periodEnd }
        : periodFromNow();
    const subscription: SubscriptionInfo = {
      customerId: opts.customerId,
      status: opts.status,
      plan: opts.plan,
      currentPeriodStart: opts.status === "none" ? null : p.start,
      currentPeriodEnd: opts.status === "none" ? null : p.end,
      stripeSubscriptionId:
        opts.status === "none" ? null : `sub_mock_${stableHash(opts.customerId).toString(16)}`,
    };
    const payload = JSON.stringify({ type: opts.type, customerId: opts.customerId, subscription });
    return { payload, signature: sign(payload, MOCK_WEBHOOK_SECRET), subscription };
  }

  async handleWebhook(payload: string, signature: string | null): Promise<PaymentsWebhookEvent> {
    if (!verify(payload, signature, MOCK_WEBHOOK_SECRET)) {
      throw new Error("Invalid mock payments webhook signature");
    }
    const event = JSON.parse(payload) as PaymentsWebhookEvent;
    // Keep the in-memory view consistent for getSubscription within this process.
    store.set(event.customerId, event.subscription);
    return event;
  }
}

export { quotaForPlan };
