import Link from "next/link";
import type { Metadata } from "next";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ALL_PLANS, TIERS } from "@/lib/config/tiers";
import { getCurrentUser } from "@/lib/domain/auth";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Simple monthly subscriptions to message verified Pakistani remote workers. No commissions on worker pay — you hire and pay directly.",
};

export default async function PricingPage() {
  const user = await getCurrentUser();

  function ctaFor(planId: string): { href: string; label: string } {
    if (planId === "free")
      return { href: user ? "/talent" : "/signup?role=employer", label: "Browse for free" };
    if (!user) return { href: `/signup?role=employer&plan=${planId}`, label: "Get started" };
    if (user.role === "employer")
      return { href: `/dashboard/employer/billing?plan=${planId}`, label: "Subscribe" };
    return { href: "/talent", label: "Browse talent" };
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">Pricing for employers</h1>
        <p className="mt-3 text-muted-foreground">
          Searching is free. Pick a plan to message workers within a monthly contact quota. No
          commissions on worker pay — you hire and pay them directly.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {ALL_PLANS.map((planId) => {
          const tier = TIERS[planId];
          const cta = ctaFor(planId);
          return (
            <Card
              key={planId}
              className={tier.highlighted ? "border-accent ring-1 ring-accent" : ""}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{tier.name}</CardTitle>
                  {tier.highlighted && <Badge>Most popular</Badge>}
                </div>
                <div className="mt-2">
                  <span className="text-3xl font-bold">${tier.priceUsd}</span>
                  <span className="text-muted-foreground">/mo</span>
                </div>
                <p className="text-sm text-muted-foreground">{tier.blurb}</p>
              </CardHeader>
              <CardContent className="flex h-full flex-col">
                <p className="text-sm font-medium">
                  {tier.contactQuota === 0
                    ? "No messaging"
                    : `${tier.contactQuota} contacts / month`}
                </p>
                <ul className="mt-4 space-y-2 text-sm">
                  {tier.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="h-4 w-4 shrink-0 text-[var(--success)]" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  className="mt-6 w-full"
                  variant={tier.highlighted ? "default" : "outline"}
                >
                  <Link href={cta.href}>{cta.label}</Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-muted-foreground">
        A &ldquo;contact&rdquo; is spent the first time you message a given worker in a billing
        period. Replying within an existing conversation is always free. Quotas reset each period.
      </p>
    </div>
  );
}
