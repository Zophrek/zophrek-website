import { notFound } from "next/navigation";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { completeMockCheckoutAction } from "@/lib/actions/billing";
import { requireRole } from "@/lib/domain/auth";
import { paymentsProvider } from "@/lib/config/env";
import { TIERS, PAID_PLANS, type PlanId } from "@/lib/config/tiers";

export const dynamic = "force-dynamic";

/**
 * Mock Stripe Checkout — stands in for checkout.stripe.com in mock mode. "Paying" fires the same
 * signed checkout.completed webhook path as real Stripe. 404s in live mode.
 */
export default async function MockCheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  if (paymentsProvider() !== "mock") notFound();
  await requireRole("employer", "/pricing");
  const { plan } = await searchParams;
  if (!plan || !PAID_PLANS.includes(plan as PlanId)) notFound();
  const tier = TIERS[plan as PlanId];

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CreditCard className="h-8 w-8 text-accent" />
          <CardTitle>Checkout (simulated)</CardTitle>
          <CardDescription>
            This stands in for Stripe Checkout. In production, card entry happens on
            checkout.stripe.com — Zophrek never sees card numbers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border p-4">
            <p className="font-semibold">{tier.name} plan</p>
            <p className="text-2xl font-bold">
              ${tier.priceUsd}
              <span className="text-sm font-normal text-muted-foreground">/month</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {tier.contactQuota} contacts per month
            </p>
          </div>
          <form action={completeMockCheckoutAction} className="mt-4">
            <input type="hidden" name="plan" value={tier.id} />
            <Button type="submit" className="w-full">
              Pay ${tier.priceUsd} (simulated)
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
