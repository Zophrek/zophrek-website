import Link from "next/link";
import { requireRole } from "@/lib/domain/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  setWorkerVisibilityAction,
  recomputeTrustAction,
} from "@/lib/actions/admin";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/components/confirm-button";
import { TrustBadge } from "@/components/trust-badge";

export const dynamic = "force-dynamic";

interface TrustComponentRow {
  label: string;
  earned: number;
  max: number;
  detail: string;
}

export default async function AdminWorkersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireRole("admin", "/admin/workers");
  const { q } = await searchParams;
  const admin = createAdminClient();

  let query = admin
    .from("workers")
    .select("id, slug, name, headline, city, trust_score, trust_breakdown, kyc_status, is_hidden, is_flagged, is_suspended, created_at")
    .order("created_at", { ascending: false })
    .limit(25);
  if (q) query = query.or(`name.ilike.%${q}%,headline.ilike.%${q}%,slug.ilike.%${q}%`);
  const { data: workers } = await query;

  return (
    <div>
      <h1 className="text-2xl font-bold">Users — workers</h1>
      <form method="get" className="mt-4 flex max-w-md gap-2">
        <Input name="q" defaultValue={q ?? ""} placeholder="Search by name, headline, or slug…" />
        <Button type="submit" variant="outline">Search</Button>
      </form>

      <div className="mt-6 space-y-4">
        {(workers ?? []).map((w) => {
          const breakdown = (w.trust_breakdown ?? []) as TrustComponentRow[];
          return (
            <Card key={w.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {w.name}{" "}
                    {w.slug && (
                      <Link href={`/workers/${w.slug}`} className="text-sm font-normal text-accent hover:underline">
                        view
                      </Link>
                    )}
                  </CardTitle>
                  <div className="flex flex-wrap gap-1.5">
                    <TrustBadge score={w.trust_score} kycStatus={w.kyc_status} />
                    <Badge variant={w.kyc_status === "approved" ? "success" : "secondary"}>
                      KYC: {w.kyc_status}
                    </Badge>
                    {w.is_flagged && <Badge variant="warning">Flagged</Badge>}
                    {w.is_hidden && <Badge variant="outline">Hidden</Badge>}
                    {w.is_suspended && <Badge variant="destructive">Suspended</Badge>}
                  </div>
                </div>
                <CardDescription>
                  {w.headline || "No headline"} · {w.city ?? "No city"} · joined{" "}
                  {new Date(w.created_at).toLocaleDateString()}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {breakdown.length > 0 && (
                  <details className="mb-3">
                    <summary className="cursor-pointer text-sm text-accent">
                      Trust breakdown ({w.trust_score}/100)
                    </summary>
                    <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                      {breakdown.map((c) => (
                        <li key={c.label} className="flex justify-between">
                          <span>
                            {c.label} <span className="text-xs">({c.detail})</span>
                          </span>
                          <span className="font-medium text-foreground">
                            {c.earned}/{c.max}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="flex flex-wrap gap-2">
                  <form action={recomputeTrustAction}>
                    <input type="hidden" name="workerId" value={w.id} />
                    <Button type="submit" size="sm" variant="outline">
                      Recompute trust
                    </Button>
                  </form>
                  <form action={setWorkerVisibilityAction}>
                    <input type="hidden" name="workerId" value={w.id} />
                    <input type="hidden" name="action" value={w.is_hidden ? "unhide" : "hide"} />
                    <Button type="submit" size="sm" variant="outline">
                      {w.is_hidden ? "Unhide profile" : "Hide profile"}
                    </Button>
                  </form>
                  <form action={setWorkerVisibilityAction}>
                    <input type="hidden" name="workerId" value={w.id} />
                    <input type="hidden" name="action" value={w.is_suspended ? "reinstate" : "suspend"} />
                    {w.is_suspended ? (
                      <Button type="submit" size="sm" variant="outline">
                        Reinstate
                      </Button>
                    ) : (
                      <ConfirmButton
                        size="sm"
                        variant="destructive"
                        confirmMessage={`Suspend ${w.name}? Their profile disappears from the site until reinstated.`}
                      >
                        Suspend
                      </ConfirmButton>
                    )}
                  </form>
                </div>
              </CardContent>
            </Card>
          );
        })}
        {(workers ?? []).length === 0 && (
          <p className="text-muted-foreground">No workers match.</p>
        )}
      </div>
    </div>
  );
}
