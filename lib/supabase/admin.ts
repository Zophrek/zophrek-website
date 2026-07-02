import "server-only";
import { createClient as createSbClient } from "@supabase/supabase-js";
import { env } from "@/lib/config/env";

/**
 * Admin client using the SECRET key. Bypasses RLS — SERVER ONLY, never import into client code.
 * Used by webhook handlers (no user session), the seed script, and admin/service writes to
 * audit_log / fraud_signals / email_log. `server-only` makes a client import a build error.
 */
export function createAdminClient() {
  return createSbClient(env.supabase.url, env.supabase.secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
