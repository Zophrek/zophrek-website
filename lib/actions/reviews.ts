"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/domain/auth";
import { createClient } from "@/lib/supabase/server";
import { recomputeTrust } from "@/lib/domain/trust";

const reviewSchema = z.object({
  workerId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  body: z.string().max(2000).optional(),
  slug: z.string().optional(),
});

export type ReviewState = { error?: string; ok?: boolean };

/**
 * Submit a review. RLS enforces the "must have a prior contact" rule — an INSERT from an employer
 * who never contacted this worker is refused by the database regardless of what this action does.
 */
export async function submitReviewAction(
  _prev: ReviewState,
  formData: FormData,
): Promise<ReviewState> {
  const user = await requireRole("employer");
  const parsed = reviewSchema.safeParse({
    workerId: formData.get("workerId"),
    rating: formData.get("rating"),
    body: formData.get("body") || undefined,
    slug: formData.get("slug") || undefined,
  });
  if (!parsed.success) return { error: "Choose a rating from 1 to 5." };
  const { workerId, rating, body, slug } = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("reviews").upsert(
    { employer_id: user.id, worker_id: workerId, rating, body: body ?? null },
    { onConflict: "employer_id,worker_id" },
  );
  if (error) {
    if (/row-level security/i.test(error.message)) {
      return { error: "You can only review workers you have contacted." };
    }
    return { error: error.message };
  }

  await recomputeTrust(workerId); // reviews feed the trust score
  if (slug) revalidatePath(`/workers/${slug}`);
  return { ok: true };
}
