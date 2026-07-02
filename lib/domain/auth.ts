import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "worker" | "employer" | "admin";
export interface CurrentUser {
  id: string;
  email: string | null;
  role: Role;
}

/** The authenticated user + role, or null. Uses getUser() which validates the JWT with the auth server. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    return { id: user.id, email: user.email ?? null, role: (profile?.role ?? "worker") as Role };
  } catch {
    // Supabase unreachable/unconfigured (e.g. first run before `supabase start`) → treat as logged out.
    return null;
  }
}

export async function requireUser(next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

export async function requireRole(role: Role, next?: string): Promise<CurrentUser> {
  const user = await requireUser(next);
  if (user.role !== role) redirect(dashboardPath(user.role));
  return user;
}

export function dashboardPath(role: Role): string {
  if (role === "admin") return "/admin";
  if (role === "employer") return "/dashboard/employer";
  return "/dashboard/worker";
}
