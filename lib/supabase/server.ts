import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/config/env";

/**
 * Server Supabase client, request-scoped. Uses the publishable key + the user's cookies, so all
 * queries run as the logged-in user and RLS applies. `cookies()` is async in Next 16.
 */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(env.supabase.url, env.supabase.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component (read-only cookies) — middleware refreshes the session.
        }
      },
    },
  });
}
