/**
 * Real Stripe payments adapter. Billing + Checkout + Customer Portal + webhooks.
 *
 * Quota is NOT modeled with Stripe Entitlements (those are boolean feature flags and can't express
 * "75 contacts / month"). Numeric quota lives in Postgres (subscriptions.contact_quota +
 * contact_usage) and is enforced by open_contact(). Stripe only tells us plan + status + period.
 *
 * Re-check https://docs.stripe.com/billing before enabling live. Note the 2025+ change: the billing
 * period (current_period_start/end) moved onto subscription ITEMS — handled defensively below.
 * Only constructed when SERVICES_MODE=live and PAYMENTS_PROVIDER=stripe.
 */
import Stripe from "stripe";
import { env, requireEnv } from "@/lib/config/env";
import {
  planForStripePrice,
  stripePriceForPlan,
  type PlanId,
} from "@/lib/config/tiers";
import type {
  PaymentsProvider,
  CheckoutSession,
  SubscriptionInfo,
  PaymentsWebhookEvent,
  PaymentsEventType,
  SubStatus,
} from "@/lib/adapters/types";

function mapStatus(s: Stripe.Subscription.Status | string): SubStatus {
  switch (s) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return "incomplete";
  }
}

// The billing period lives on the subscription in older API versions and on subscription items in
// 2025+ versions — read defensively from a narrowly-typed view of the object.
type PeriodView = {
  current_period_start?: number;
  current_period_end?: number;
  items?: { data?: Array<{ current_period_start?: number; current_period_end?: number }> };
};
function periodEnd(sub: Stripe.Subscription): number | null {
  const v = sub as unknown as PeriodView;
  return v.current_period_end ?? v.items?.data?.[0]?.current_period_end ?? null;
}
function periodStart(sub: Stripe.Subscription): number | null {
  const v = sub as unknown as PeriodView;
  return v.current_period_start ?? v.items?.data?.[0]?.current_period_start ?? null;
}

export class StripePaymentsProvider implements PaymentsProvider {
  readonly name = "stripe";
  private stripe = new Stripe(requireEnv("STRIPE_SECRET_KEY"));
  private webhookSecret = requireEnv("STRIPE_WEBHOOK_SECRET");

  async createCustomer(input: {
    email: string;
    name?: string;
    employerId: string;
  }): Promise<{ customerId: string }> {
    const customer = await this.stripe.customers.create({
      email: input.email,
      name: input.name,
      metadata: { employerId: input.employerId },
    });
    return { customerId: customer.id };
  }

  async createCheckout(customerId: string, plan: PlanId): Promise<CheckoutSession> {
    const price = stripePriceForPlan(plan);
    if (!price) throw new Error(`No Stripe price configured for plan ${plan}`);
    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price, quantity: 1 }],
      success_url: `${env.siteUrl}/dashboard/employer/billing?checkout=success`,
      cancel_url: `${env.siteUrl}/pricing?checkout=cancel`,
      allow_promotion_codes: true,
    });
    return { id: session.id, url: session.url ?? "" };
  }

  private toInfo(sub: Stripe.Subscription): SubscriptionInfo {
    const priceId = sub.items.data[0]?.price?.id;
    const ps = periodStart(sub);
    const pe = periodEnd(sub);
    return {
      customerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      status: mapStatus(sub.status),
      plan: planForStripePrice(priceId),
      currentPeriodStart: ps ? new Date(ps * 1000).toISOString() : null,
      currentPeriodEnd: pe ? new Date(pe * 1000).toISOString() : null,
      stripeSubscriptionId: sub.id,
    };
  }

  async getSubscription(customerId: string): Promise<SubscriptionInfo | null> {
    const subs = await this.stripe.subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 1,
    });
    const sub = subs.data[0];
    return sub ? this.toInfo(sub) : null;
  }

  async openBillingPortal(customerId: string): Promise<{ url: string }> {
    const portal = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${env.siteUrl}/dashboard/employer/billing`,
    });
    return { url: portal.url };
  }

  async handleWebhook(payload: string, signature: string | null): Promise<PaymentsWebhookEvent> {
    if (!signature) throw new Error("Missing Stripe-Signature header");
    const event = this.stripe.webhooks.constructEvent(payload, signature, this.webhookSecret);

    let type: PaymentsEventType;
    let subscription: SubscriptionInfo;

    switch (event.type) {
      case "checkout.session.completed": {
        const cs = event.data.object as Stripe.Checkout.Session;
        const subId = cs.subscription as string;
        const sub = await this.stripe.subscriptions.retrieve(subId);
        type = "checkout.completed";
        subscription = this.toInfo(sub);
        break;
      }
      case "customer.subscription.updated": {
        type = "subscription.updated";
        subscription = this.toInfo(event.data.object as Stripe.Subscription);
        break;
      }
      case "customer.subscription.deleted": {
        type = "subscription.canceled";
        subscription = this.toInfo(event.data.object as Stripe.Subscription);
        break;
      }
      case "invoice.payment_failed": {
        const inv = event.data.object as Stripe.Invoice;
        const customerId = typeof inv.customer === "string" ? inv.customer : inv.customer?.id ?? "";
        type = "payment.failed";
        subscription = (await this.getSubscription(customerId)) ?? {
          customerId,
          status: "past_due",
          plan: null,
          currentPeriodStart: null,
          currentPeriodEnd: null,
          stripeSubscriptionId: null,
        };
        subscription.status = "past_due";
        break;
      }
      default:
        // Unhandled event types are acknowledged but produce a no-op event.
        type = "subscription.updated";
        subscription = {
          customerId: "",
          status: "none",
          plan: null,
          currentPeriodStart: null,
          currentPeriodEnd: null,
          stripeSubscriptionId: null,
        };
    }

    return { type, customerId: subscription.customerId, subscription };
  }
}
