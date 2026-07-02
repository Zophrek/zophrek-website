"use client";
import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/config/env";

/** Browser Supabase client (uses the publishable key — safe to expose). */
export function createClient() {
  return createBrowserClient(env.supabase.url, env.supabase.publishableKey);
}
