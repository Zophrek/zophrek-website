import Link from "next/link";
import { requireUser } from "@/lib/domain/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export const dynamic = "force-dynamic";

interface ThreadRow {
  id: string;
  employer_id: string;
  worker_id: string;
  created_at: string;
  workers: { name: string; slug: string | null } | null;
  messages: { body: string; created_at: string }[];
}

export default async function MessagesPage() {
  const user = await requireUser("/dashboard/messages");
  const supabase = await createClient();

  // RLS restricts to threads the user participates in.
  const { data: threads } = await supabase
    .from("threads")
    .select("id, employer_id, worker_id, created_at, workers(name, slug), messages(body, created_at)")
    .order("created_at", { ascending: false });

  const rows = (threads ?? []) as unknown as ThreadRow[];

  // Company names for worker-view threads (via the non-sensitive public projection).
  const employerIds = Array.from(new Set(rows.map((t) => t.employer_id)));
  const companyById = new Map<string, string>();
  if (employerIds.length) {
    const { data: emps } = await supabase
      .from("employer_public")
      .select("id, company_name")
      .in("id", employerIds);
    for (const e of emps ?? []) companyById.set(e.id as string, (e.company_name as string) ?? "Employer");
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Messages</h1>
      {rows.length === 0 ? (
        <p className="mt-6 text-muted-foreground">
          No conversations yet.{" "}
          {user.role === "employer" ? (
            <>
              <Link href="/talent" className="text-accent hover:underline">
                Search talent
              </Link>{" "}
              and open your first contact.
            </>
          ) : (
            "When an employer contacts you, the conversation appears here."
          )}
        </p>
      ) : (
        <div className="mt-6 space-y-2">
          {rows.map((t) => {
            const counterparty =
              user.id === t.worker_id
                ? companyById.get(t.employer_id) ?? "Employer"
                : t.workers?.name ?? "Worker";
            const last = [...(t.messages ?? [])].sort(
              (a, b) => +new Date(b.created_at) - +new Date(a.created_at),
            )[0];
            return (
              <Link key={t.id} href={`/dashboard/messages/${t.id}`} className="block">
                <Card className="transition-colors hover:bg-secondary/40">
                  <CardContent className="flex items-center gap-3 p-4">
                    <Avatar>
                      <AvatarFallback>{counterparty.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{counterparty}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {last?.body ?? "No messages yet — say hello."}
                      </p>
                    </div>
                    {last && (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {new Date(last.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    )}
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
