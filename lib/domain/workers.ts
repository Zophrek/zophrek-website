import "server-only";
import { createClient } from "@/lib/supabase/server";
import { recomputeTrust } from "@/lib/domain/trust";

/** Public worker profile by slug (RLS returns it only if public/own/admin), with skills + reviews. */
export async function getPublicWorker(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workers")
    .select(
      `*, worker_skills(years, skill:skills(slug, name, vertical_slug)),
       reviews(id, rating, body, created_at)`,
    )
    .eq("slug", slug)
    .maybeSingle();
  return data;
}

/** Contact PII — RLS returns a row only for the worker, an admin, or an entitled employer. */
export async function getWorkerContact(workerId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("worker_contacts")
    .select("contact_email, phone, whatsapp")
    .eq("worker_id", workerId)
    .maybeSingle();
  return data;
}

/** The logged-in worker's own full row + skills. */
export async function getMyWorker(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workers")
    .select(`*, worker_skills(skill_id, years, skill:skills(slug, name, vertical_slug))`)
    .eq("id", userId)
    .single();
  return data;
}

export interface WorkerProfileInput {
  headline: string;
  city: string | null;
  bio: string | null;
  rate_type: "hourly" | "monthly";
  rate_amount: number | null;
  availability: string | null;
  english_level: string | null;
  portfolio_links: string[];
  is_hidden?: boolean;
}

export async function updateWorkerProfile(userId: string, input: WorkerProfileInput) {
  const supabase = await createClient();
  const { error } = await supabase.from("workers").update(input).eq("id", userId);
  if (error) return { ok: false as const, error: error.message };
  await recomputeTrust(userId); // profile completeness feeds trust
  return { ok: true as const };
}

export async function updateWorkerContact(
  userId: string,
  contact: { contact_email?: string | null; phone?: string | null; whatsapp?: string | null },
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("worker_contacts")
    .upsert({ worker_id: userId, ...contact }, { onConflict: "worker_id" });
  return error ? { ok: false as const, error: error.message } : { ok: true as const };
}

/** Replace a worker's skill set from a list of skill slugs. */
export async function setWorkerSkills(userId: string, skillSlugs: string[]) {
  const supabase = await createClient();
  const { data: skills } = await supabase.from("skills").select("id, slug").in("slug", skillSlugs);
  const ids = (skills ?? []).map((s) => s.id);

  await supabase.from("worker_skills").delete().eq("worker_id", userId);
  if (ids.length) {
    await supabase
      .from("worker_skills")
      .insert(ids.map((skill_id) => ({ worker_id: userId, skill_id })));
  }
  await recomputeTrust(userId);
  return { ok: true as const };
}

/** Average rating + review count from an embedded reviews array. */
export function reviewStats(reviews: { rating: number }[] | null | undefined) {
  const list = reviews ?? [];
  if (list.length === 0) return { count: 0, average: null as number | null };
  const average = list.reduce((a, r) => a + r.rating, 0) / list.length;
  return { count: list.length, average: Math.round(average * 10) / 10 };
}
