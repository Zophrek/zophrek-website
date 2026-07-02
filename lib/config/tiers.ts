/** Subscription tiers. Prices in USD/month; quota = employer→worker contacts per billing period. */

export type PlanId = "free" | "starter" | "pro" | "premium";

export interface Tier {
  id: PlanId;
  name: string;
  priceUsd: number;
  contactQuota: number;
  /** Name of the env var holding this tier's Stripe Price id (paid tiers only). */
  stripePriceEnv?: string;
  blurb: string;
  features: string[];
  highlighted?: boolean;
}

export const TIERS: Record<PlanId, Tier> = {
  free: {
    id: "free",
    name: "Free",
    priceUsd: 0,
    contactQuota: 0,
    blurb: "Browse and search the whole directory.",
    features: ["Search all verified workers", "View full profiles", "Save shortlists"],
  },
  starter: {
    id: "starter",
    name: "Starter",
    priceUsd: 29,
    contactQuota: 30,
    stripePriceEnv: "STRIPE_PRICE_STARTER",
    blurb: "For occasional hiring.",
    features: ["Everything in Free", "Message up to 30 workers / month", "Direct contact details"],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceUsd: 79,
    contactQuota: 75,
    stripePriceEnv: "STRIPE_PRICE_PRO",
    blurb: "For teams hiring regularly.",
    features: ["Everything in Starter", "Message up to 75 workers / month", "Trust-score filters"],
    highlighted: true,
  },
  premium: {
    id: "premium",
    name: "Premium",
    priceUsd: 199,
    contactQuota: 500,
    stripePriceEnv: "STRIPE_PRICE_PREMIUM",
    blurb: "For agencies and high-volume recruiters.",
    features: ["Everything in Pro", "Message up to 500 workers / month", "Priority support"],
  },
};

export const PAID_PLANS: PlanId[] = ["starter", "pro", "premium"];
export const ALL_PLANS: PlanId[] = ["free", "starter", "pro", "premium"];

export function tier(plan: PlanId): Tier {
  return TIERS[plan];
}

export function quotaForPlan(plan: PlanId): number {
  return TIERS[plan]?.contactQuota ?? 0;
}

/** Map a Stripe Price id (from env) back to a plan. Returns null if unknown. */
export function planForStripePrice(priceId: string | null | undefined): PlanId | null {
  if (!priceId) return null;
  for (const plan of PAID_PLANS) {
    const envName = TIERS[plan].stripePriceEnv!;
    if (process.env[envName] && process.env[envName] === priceId) return plan;
  }
  return null;
}

/** The configured Stripe Price id for a paid plan (env-driven). */
export function stripePriceForPlan(plan: PlanId): string | null {
  const envName = TIERS[plan].stripePriceEnv;
  return envName ? process.env[envName] ?? null : null;
}
