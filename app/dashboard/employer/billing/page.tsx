import { requireRole } from "@/lib/domain/auth";
import { getMySubscription, getMyUsage } from "@/lib/domain/subscriptions";
import { startCheckoutAction, openPortalAction } from "@/lib/actions/billing";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import { PAID_PLANS, TIERS, type PlanId } from "@/lib/config/tiers";

export const dynamic = "force-dynamic";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; plan?: string }>;
}) {
  const user = await requireRole("employer", "/dashboard/employer/billing");
  const { checkout } = await searchParams;
  const sub = await getMySubscription(user.id);
  const used = await getMyUsage(user.id, sub?.current_period_start ?? null);
  const currentPlan = (sub?.plan as PlanId | null) ?? null;
  const isActive = sub?.status === "active" || sub?.status === "trialing";

  return (
    <div>
      <h1 className="text-2xl font-bold">Billing</h1>

      {checkout === "success" && (
        <p className="mt-4 rounded-md bg-[var(--success)]/10 p-3 text-sm text-[var(--success)]">
          Subscription activated. You can start messaging workers now.
        </p>
      )}

      <Card className="mt-6">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base capitalize">
              Current plan: {currentPlan ?? "Free"}
            </CardTitle>
            {isActive ? (
              <Badge variant="success">{sub?.status}</Badge>
            ) : sub?.status && sub.status !== "none" ? (
              <Badge variant="warning">{sub.status}</Badge>
            ) : (
              <Badge variant="secondary">No subscription</Badge>
            )}
          </div>
          <CardDescription>
            {isActive && sub?.current_period_end
              ? `${used} of ${sub.contact_quota} contacts used · renews ${new Date(
                  sub.current_period_end,
                ).toLocaleDateString("en-US", { month: "long", day: "numeric" })}`
              : "Subscribe to message workers directly."}
          </CardDescription>
        </CardHeader>
        {sub?.stripe_sub_id && (
          <CardContent>
            <form action={openPortalAction}>
              <Button type="submit" variant="outline" size="sm">
                Open billing portal
              </Button>
            </form>
          </CardContent>
        )}
      </Card>

      <h2 className="mt-10 font-semibold">{isActive ? "Change plan" : "Choose a plan"}</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {PAID_PLANS.map((planId) => {
          const tier = TIERS[planId];
          const isCurrent = isActive && currentPlan === planId;
          return (
            <Card key={planId} className={tier.highlighted ? "border-accent" : ""}>
              <CardHeader>
                <CardTitle className="text-base">{tier.name}</CardTitle>
                <p>
                  <span className="text-2xl font-bold">${tier.priceUsd}</span>
                  <span className="text-sm text-muted-foreground">/mo</span>
                </p>
                <CardDescription>{tier.contactQuota} contacts / month</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1.5 text-sm">
                  {tier.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="h-4 w-4 shrink-0 text-[var(--success)]" /> {f}
                    </li>
                  ))}
                </ul>
                <form action={startCheckoutAction} className="mt-4">
                  <input type="hidden" name="plan" value={planId} />
                  <Button type="submit" className="w-full" disabled={isCurrent} variant={isCurrent ? "secondary" : "default"}>
                    {isCurrent ? "Current plan" : "Subscribe"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
