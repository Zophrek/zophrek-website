import Link from "next/link";
import { requireRole } from "@/lib/domain/auth";
import { getMySubscription, getMyUsage } from "@/lib/domain/subscriptions";
import { quotaState } from "@/lib/domain/quota";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, MessageSquare, CreditCard } from "lucide-react";
import type { PlanId } from "@/lib/config/tiers";

export const dynamic = "force-dynamic";

export default async function EmployerDashboardPage() {
  const user = await requireRole("employer", "/dashboard/employer");
  const sub = await getMySubscription(user.id);
  const used = await getMyUsage(user.id, sub?.current_period_start ?? null);

  const state = quotaState({
    status: sub?.status ?? "none",
    plan: (sub?.plan as PlanId) ?? null,
    periodStart: sub?.current_period_start ?? null,
    periodEnd: sub?.current_period_end ?? null,
    contactsUsed: used,
  });

  const supabase = await createClient();
  const { data: threads } = await supabase
    .from("threads")
    .select("id, created_at, workers(name)")
    .order("created_at", { ascending: false })
    .limit(5);

  return (
    <div>
      <h1 className="text-2xl font-bold">Overview</h1>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Plan</CardDescription>
            <CardTitle className="flex items-center gap-2 text-xl capitalize">
              {sub?.plan ?? "Free"}
              {state.reason === "ok" ? (
                <Badge variant="success">Active</Badge>
              ) : sub?.status === "past_due" ? (
                <Badge variant="warning">Past due</Badge>
              ) : sub?.status === "canceled" ? (
                <Badge variant="destructive">Canceled</Badge>
              ) : (
                <Badge variant="secondary">No subscription</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/employer/billing">
                <CreditCard className="h-4 w-4" /> Manage billing
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Contacts this period</CardDescription>
            <CardTitle className="text-xl">
              {used} / {state.quota}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-2 rounded-full bg-secondary">
              <div
                className="h-2 rounded-full bg-accent"
                style={{ width: `${state.quota ? Math.min(100, (used / state.quota) * 100) : 0}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {state.reason === "ok"
                ? `${state.remaining} contacts remaining`
                : state.reason === "over_quota"
                  ? "Quota exhausted — upgrade or wait for reset"
                  : "Subscribe to start messaging"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Period renews</CardDescription>
            <CardTitle className="text-xl">
              {sub?.current_period_end
                ? new Date(sub.current_period_end).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })
                : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Unused contacts don&apos;t roll over.</p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/talent">
            <Search className="h-4 w-4" /> Search talent
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard/messages">
            <MessageSquare className="h-4 w-4" /> Messages
          </Link>
        </Button>
      </div>

      <section className="mt-10">
        <h2 className="font-semibold">Recent conversations</h2>
        {(threads ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            None yet — open your first contact from a worker profile.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {(threads ?? []).map((t) => (
              <li key={t.id}>
                <Link href={`/dashboard/messages/${t.id}`} className="text-sm text-accent hover:underline">
                  {((t.workers as unknown as { name: string } | null)?.name) ?? "Worker"} —{" "}
                  {new Date(t.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
