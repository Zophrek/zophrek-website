import { requireRole } from "@/lib/domain/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

interface SubRow {
  employer_id: string;
  plan: string | null;
  status: string;
  current_period_start: string | null;
  current_period_end: string | null;
  contact_quota: number;
  employers: { company_name: string } | null;
}

export default async function AdminSubscriptionsPage() {
  await requireRole("admin", "/admin/subscriptions");
  const admin = createAdminClient();
  const { data } = await admin
    .from("subscriptions")
    .select("employer_id, plan, status, current_period_start, current_period_end, contact_quota, employers(company_name)")
    .order("updated_at", { ascending: false })
    .limit(100);
  const subs = (data ?? []) as unknown as SubRow[];

  // Usage per employer for the current period.
  const usage = new Map<string, number>();
  if (subs.length) {
    const { data: usageRows } = await admin
      .from("contact_usage")
      .select("employer_id, period_start, contacts_used")
      .in("employer_id", subs.map((s) => s.employer_id));
    for (const u of usageRows ?? []) {
      const sub = subs.find((s) => s.employer_id === u.employer_id);
      if (sub?.current_period_start && u.period_start === sub.current_period_start) {
        usage.set(u.employer_id as string, u.contacts_used as number);
      }
    }
  }

  const badge = (status: string) =>
    status === "active" || status === "trialing"
      ? ("success" as const)
      : status === "past_due"
        ? ("warning" as const)
        : ("secondary" as const);

  return (
    <div>
      <h1 className="text-2xl font-bold">Subscriptions</h1>
      <div className="mt-6 space-y-2">
        {subs.length === 0 && <p className="text-muted-foreground">No subscriptions yet.</p>}
        {subs.map((s) => (
          <Card key={s.employer_id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{s.employers?.company_name ?? s.employer_id}</p>
                <p className="text-sm text-muted-foreground">
                  {s.plan ? `${s.plan} · ` : ""}
                  {usage.get(s.employer_id) ?? 0}/{s.contact_quota} contacts
                  {s.current_period_end &&
                    ` · renews ${new Date(s.current_period_end).toLocaleDateString()}`}
                </p>
              </div>
              <Badge variant={badge(s.status)} className="capitalize">
                {s.status}
              </Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
