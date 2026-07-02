import "server-only";
import { getEmailProvider } from "@/lib/adapters";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailTemplate } from "@/lib/adapters/types";

/**
 * Send a transactional email through the configured provider (mock or Resend) and record it in
 * `email_log` for audit + test assertions. The log write is best-effort so email never breaks a
 * core flow. In mock mode the send lands in the in-memory outbox (unit-assertable) and the DB log.
 */
export async function sendEmail(
  template: EmailTemplate,
  to: string,
  vars: Record<string, unknown>,
) {
  const provider = getEmailProvider();
  const result = await provider.send(template, to, vars);
  try {
    const admin = createAdminClient();
    await admin
      .from("email_log")
      .insert({ template, to_email: to, vars, provider: result.provider });
  } catch {
    // best-effort audit log; a missing DB must not break the surrounding flow
  }
  return result;
}
