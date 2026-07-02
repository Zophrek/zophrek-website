import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { env } from "@/lib/config/env";

/**
 * Refresh the auth token on every request and mirror cookies onto the response. Per Supabase's
 * current guidance we call getClaims() (not getSession) and apply the returned cache headers so a
 * CDN never caches an authenticated response.
 */
export async function updateSession(request: NextRequest) {
  const supabaseResponse = NextResponse.next({ request });

  // If Supabase isn't configured yet (e.g. first-run before `supabase start`), skip gracefully.
  if (!env.supabase.url || !env.supabase.publishableKey) return supabaseResponse;

  const supabase = createServerClient(env.supabase.url, env.supabase.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, cacheHeaders?: Record<string, string>) {
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        if (cacheHeaders) {
          Object.entries(cacheHeaders).forEach(([k, v]) => supabaseResponse.headers.set(k, v));
        }
      },
    },
  });

  await supabase.auth.getClaims();
  return supabaseResponse;
}
