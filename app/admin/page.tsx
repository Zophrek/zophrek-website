import Link from "next/link";
import { requireRole } from "@/lib/domain/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveFraudFlagAction, setWorkerVisibilityAction } from "@/lib/actions/admin";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/confirm-button";

export const dynamic = "force-dynamic";

interface FlagRow {
  id: string;
  worker_id: string | null;
  reason: string | null;
  risk: Record<string, unknown>;
  face_dedup_group: string | null;
  device_hash: string | null;
  ip: string | null;
  created_at: string;
  workers: { name: string; slug: string | null; trust_score: number; is_suspended: boolean } | null;
}

export default async function AdminQueuePage() {
  await requireRole("admin", "/admin");
  const admin = createAdminClient();

  const [{ data: flags }, { count: workerCount }, { count: employerCount }, { count: activeSubs }] =
    await Promise.all([
      admin
        .from("fraud_signals")
        .select("*, workers(name, slug, trust_score, is_suspended)")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(50),
      admin.from("workers").select("*", { count: "exact", head: true }),
      admin.from("employers").select("*", { count: "exact", head: true }),
      admin.from("subscriptions").select("*", { count: "exact", head: true }).eq("status", "active"),
    ]);

  const rows = (flags ?? []) as unknown as FlagRow[];

  return (
    <div>
      <h1 className="text-2xl font-bold">Review queue</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Fraud and multi-account flags awaiting a human decision. Nothing is auto-banned.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: "Workers", value: workerCount ?? 0 },
          { label: "Employers", value: employerCount ?? 0 },
          { label: "Active subscriptions", value: activeSubs ?? 0 },
        ].map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-1">
              <CardDescription>{s.label}</CardDescription>
              <CardTitle className="text-2xl">{s.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <div className="mt-8 space-y-4">
        {rows.length === 0 && (
          <Card>
            <CardContent className="p-6 text-center text-muted-foreground">
              Queue is empty — no open flags. 🎉
            </CardContent>
          </Card>
        )}
        {rows.map((f) => (
          <Card key={f.id}>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  {f.workers?.name ?? "Unknown worker"}{" "}
                  {f.workers?.slug && (
                    <Link href={`/workers/${f.workers.slug}`} className="text-sm font-normal text-accent hover:underline">
                      view profile
                    </Link>
                  )}
                </CardTitle>
                <div className="flex gap-2">
                  <Badge variant={f.reason === "face_dedup_match" ? "destructive" : "warning"}>
                    {f.reason === "face_dedup_match"
                      ? "Same face, multiple accounts"
                      : f.reason === "device_ip_match"
                        ? "Shared device/IP"
                        : f.reason}
                  </Badge>
                  {f.workers?.is_suspended && <Badge variant="destructive">Suspended</Badge>}
                </div>
              </div>
              <CardDescription>
                Flagged {new Date(f.created_at).toLocaleString()} · trust score{" "}
                {f.workers?.trust_score ?? "?"}
                {f.face_dedup_group && ` · face group ${f.face_dedup_group}`}
                {f.device_hash && ` · device ${f.device_hash.slice(0, 8)}…`}
                {f.ip && ` · IP ${f.ip}`}
                {Array.isArray(f.risk?.matches) && f.risk.matches.length > 0 && (
                  <> · matches {String((f.risk.matches as string[]).length)} other account(s)</>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <form action={resolveFraudFlagAction}>
                <input type="hidden" name="flagId" value={f.id} />
                <input type="hidden" name="workerId" value={f.worker_id ?? ""} />
                <input type="hidden" name="resolution" value="dismiss" />
                <Button type="submit" size="sm" variant="outline">
                  Dismiss (false positive)
                </Button>
              </form>
              <form action={resolveFraudFlagAction}>
                <input type="hidden" name="flagId" value={f.id} />
                <input type="hidden" name="workerId" value={f.worker_id ?? ""} />
                <input type="hidden" name="resolution" value="confirmed" />
                <Button type="submit" size="sm" variant="secondary">
                  Mark reviewed (keep flag)
                </Button>
              </form>
              {f.worker_id && !f.workers?.is_suspended && (
                <form action={setWorkerVisibilityAction}>
                  <input type="hidden" name="workerId" value={f.worker_id} />
                  <input type="hidden" name="action" value="suspend" />
                  <ConfirmButton
                    size="sm"
                    variant="destructive"
                    confirmMessage="Suspend this worker? Their profile disappears from the site until reinstated."
                  >
                    Suspend worker
                  </ConfirmButton>
                </form>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
