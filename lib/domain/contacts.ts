import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/domain/email";
import { env } from "@/lib/config/env";

/** Map an open_contact() SQL error to a stable reason code + friendly message. */
export function humanizePaywall(message: string): { reason: string; message: string } {
  const m = message.toLowerCase();
  if (m.includes("quota exhausted"))
    return { reason: "over_quota", message: "You've used all your contacts this period." };
  if (m.includes("period lapsed"))
    return { reason: "expired", message: "Your billing period has lapsed. Renew to continue." };
  if (m.includes("no active subscription"))
    return { reason: "no_subscription", message: "Subscribe to a plan to message workers." };
  if (m.includes("not an employer"))
    return { reason: "not_employer", message: "Only employer accounts can message workers." };
  if (m.includes("worker unavailable"))
    return { reason: "unavailable", message: "This worker is not currently available." };
  return { reason: "error", message: "Could not open the conversation. Please try again." };
}

/**
 * Spend a contact and open a thread with a worker. All enforcement is in open_contact() (DB); this
 * just surfaces the result. Returns the thread id on success or a reason on paywall failure.
 */
export async function openContact(
  workerId: string,
): Promise<{ ok: true; threadId: string } | { ok: false; reason: string; message: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_contact", { p_worker_id: workerId });
  if (error) return { ok: false, ...humanizePaywall(error.message) };
  return { ok: true, threadId: data as string };
}

/** Insert a message (RLS enforces participation) and notify the counterparty by email. */
export async function sendMessage(
  threadId: string,
  body: string,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "not authenticated" };
  const trimmed = body.trim();
  if (!trimmed) return { ok: false, error: "empty message" };

  const { error } = await supabase
    .from("messages")
    .insert({ thread_id: threadId, sender_id: user.id, body: trimmed });
  if (error) return { ok: false, error: error.message };

  void notifyNewMessage(threadId, user.id, trimmed).catch(() => {});
  return { ok: true };
}

/** Email the other participant that they have a new message (best-effort). */
async function notifyNewMessage(threadId: string, senderId: string, body: string) {
  const admin = createAdminClient();
  const { data: thread } = await admin
    .from("threads")
    .select("employer_id, worker_id")
    .eq("id", threadId)
    .single();
  if (!thread) return;

  const recipientId = senderId === thread.worker_id ? thread.employer_id : thread.worker_id;
  const senderName =
    senderId === thread.worker_id ? await workerName(admin, thread.worker_id) : await companyName(admin, thread.employer_id);

  const { data: authUser } = await admin.auth.admin.getUserById(recipientId);
  const toEmail = authUser?.user?.email;
  if (!toEmail) return;
  const toName =
    recipientId === thread.worker_id
      ? await workerName(admin, thread.worker_id)
      : await companyName(admin, thread.employer_id);

  await sendEmail("new_message", toEmail, {
    toName,
    fromName: senderName,
    snippet: body.slice(0, 120),
    threadUrl: `${env.siteUrl}/dashboard/messages/${threadId}`,
  });
}

async function workerName(admin: ReturnType<typeof createAdminClient>, id: string) {
  const { data } = await admin.from("workers").select("name").eq("id", id).single();
  return data?.name ?? "A worker";
}
async function companyName(admin: ReturnType<typeof createAdminClient>, id: string) {
  const { data } = await admin.from("employers").select("company_name").eq("id", id).single();
  return data?.company_name ?? "An employer";
}
