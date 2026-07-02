import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/domain/auth";
import { createClient } from "@/lib/supabase/server";
import { MessageComposer } from "@/components/message-composer";
import { cn } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/dashboard/messages/${id}`);
  const supabase = await createClient();

  // RLS: only participants can read the thread; strangers get null → 404.
  const { data: thread } = await supabase
    .from("threads")
    .select("id, employer_id, worker_id, workers(name, slug)")
    .eq("id", id)
    .maybeSingle();
  if (!thread) notFound();

  const { data: messages } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("thread_id", id)
    .order("created_at", { ascending: true });

  const workerInfo = thread.workers as unknown as { name: string; slug: string | null } | null;
  let counterpartyName = workerInfo?.name ?? "Worker";
  if (user.id === thread.worker_id) {
    const { data: emp } = await supabase
      .from("employer_public")
      .select("company_name")
      .eq("id", thread.employer_id)
      .maybeSingle();
    counterpartyName = (emp?.company_name as string) ?? "Employer";
  }

  return (
    <div className="flex h-[calc(100vh-12rem)] flex-col">
      <div className="flex items-center gap-3 border-b pb-3">
        <Link href="/dashboard/messages" className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-semibold">{counterpartyName}</h1>
          {user.id === thread.employer_id && workerInfo?.slug && (
            <Link href={`/workers/${workerInfo.slug}`} className="text-xs text-accent hover:underline">
              View profile
            </Link>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto py-4">
        {(messages ?? []).length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            No messages yet. Introduce yourself and describe the role.
          </p>
        )}
        {(messages ?? []).map((m) => {
          const mine = m.sender_id === user.id;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[75%] rounded-2xl px-4 py-2 text-sm",
                  mine ? "bg-primary text-primary-foreground" : "bg-secondary",
                )}
              >
                <p className="whitespace-pre-line">{m.body}</p>
                <p
                  className={cn(
                    "mt-1 text-[10px]",
                    mine ? "text-primary-foreground/60" : "text-muted-foreground",
                  )}
                >
                  {new Date(m.created_at).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t pt-3">
        <MessageComposer threadId={id} />
      </div>
    </div>
  );
}
