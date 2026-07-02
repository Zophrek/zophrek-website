"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { openContact, sendMessage } from "@/lib/domain/contacts";

export type ContactState = { error?: string; reason?: string };

/** Spend a contact + open a thread, then redirect to the conversation. Surfaces paywall reasons. */
export async function openContactAction(
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  const workerId = String(formData.get("workerId") ?? "");
  if (!workerId) return { error: "Missing worker" };
  const result = await openContact(workerId);
  if (!result.ok) return { error: result.message, reason: result.reason };
  redirect(`/dashboard/messages/${result.threadId}`);
}

export type MessageState = { error?: string; ok?: boolean };

export async function sendMessageAction(
  _prev: MessageState,
  formData: FormData,
): Promise<MessageState> {
  const threadId = String(formData.get("threadId") ?? "");
  const body = String(formData.get("body") ?? "");
  const r = await sendMessage(threadId, body);
  if (!r.ok) return { error: r.error };
  revalidatePath(`/dashboard/messages/${threadId}`);
  return { ok: true };
}
