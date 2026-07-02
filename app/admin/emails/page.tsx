import { requireRole } from "@/lib/domain/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { resendEmailAction } from "@/lib/actions/admin";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminEmailsPage() {
  await requireRole("admin", "/admin/emails");
  const admin = createAdminClient();
  const { data: logs } = await admin
    .from("email_log")
    .select("*")
    .order("sent_at", { ascending: false })
    .limit(100);

  return (
    <div>
      <h1 className="text-2xl font-bold">Email log</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Every transactional email (mock and live) is recorded here. Resend re-delivers with the
        same template and variables.
      </p>
      <div className="mt-6 space-y-2">
        {(logs ?? []).length === 0 && <p className="text-muted-foreground">No emails sent yet.</p>}
        {(logs ?? []).map((l) => (
          <Card key={l.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-medium">
                  {l.template} → {l.to_email}
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(l.sent_at).toLocaleString()} · via {l.provider}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{l.provider}</Badge>
                <form action={resendEmailAction}>
                  <input type="hidden" name="logId" value={l.id} />
                  <Button type="submit" size="sm" variant="outline">
                    Resend
                  </Button>
                </form>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
