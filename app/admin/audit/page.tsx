import { requireRole } from "@/lib/domain/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage() {
  await requireRole("admin", "/admin/audit");
  const admin = createAdminClient();
  const { data: logs } = await admin
    .from("audit_log")
    .select("*, profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div>
      <h1 className="text-2xl font-bold">Audit log</h1>
      <p className="mt-1 text-sm text-muted-foreground">Every admin action, most recent first.</p>
      <div className="mt-6 space-y-2">
        {(logs ?? []).length === 0 && <p className="text-muted-foreground">No admin actions yet.</p>}
        {(logs ?? []).map((l) => (
          <Card key={l.id}>
            <CardContent className="p-4 text-sm">
              <span className="font-medium">
                {(l.profiles as { full_name?: string } | null)?.full_name ?? "Admin"}
              </span>{" "}
              — <code className="rounded bg-secondary px-1">{l.action}</code> on {l.target_type}{" "}
              <span className="text-muted-foreground">{String(l.target_id ?? "").slice(0, 8)}</span>
              <span className="ml-2 text-xs text-muted-foreground">
                {new Date(l.created_at).toLocaleString()}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
