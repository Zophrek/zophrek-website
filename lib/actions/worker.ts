"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/domain/auth";
import {
  updateWorkerProfile,
  updateWorkerContact,
  setWorkerSkills,
} from "@/lib/domain/workers";
import { ENGLISH_LEVELS } from "@/lib/config/skills";

const profileSchema = z.object({
  headline: z.string().min(8, "Headline must be at least 8 characters").max(120),
  city: z.string().max(60).optional(),
  bio: z.string().max(4000).optional(),
  rate_type: z.enum(["hourly", "monthly"]),
  rate_amount: z.coerce.number().int().min(1).max(100000).optional(),
  availability: z.string().max(120).optional(),
  english_level: z.enum(ENGLISH_LEVELS).optional(),
  portfolio_links: z.string().optional(),
  is_hidden: z.coerce.boolean().optional(),
  phone: z.string().max(30).optional(),
  whatsapp: z.string().max(30).optional(),
  skills: z.array(z.string()).max(15),
});

export type WorkerProfileState = { error?: string; ok?: boolean };

export async function updateProfileAction(
  _prev: WorkerProfileState,
  formData: FormData,
): Promise<WorkerProfileState> {
  const user = await requireRole("worker");

  const parsed = profileSchema.safeParse({
    headline: formData.get("headline"),
    city: formData.get("city") || undefined,
    bio: formData.get("bio") || undefined,
    rate_type: formData.get("rate_type"),
    rate_amount: formData.get("rate_amount") || undefined,
    availability: formData.get("availability") || undefined,
    english_level: formData.get("english_level") || undefined,
    portfolio_links: formData.get("portfolio_links") || undefined,
    is_hidden: formData.get("is_hidden") === "on",
    phone: formData.get("phone") || undefined,
    whatsapp: formData.get("whatsapp") || undefined,
    skills: formData.getAll("skills").map(String),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const d = parsed.data;

  const links = (d.portfolio_links ?? "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => /^https?:\/\//.test(l))
    .slice(0, 5);

  const res = await updateWorkerProfile(user.id, {
    headline: d.headline,
    city: d.city ?? null,
    bio: d.bio ?? null,
    rate_type: d.rate_type,
    rate_amount: d.rate_amount ?? null,
    availability: d.availability ?? null,
    english_level: d.english_level ?? null,
    portfolio_links: links,
    is_hidden: d.is_hidden ?? false,
  });
  if (!res.ok) return { error: res.error };

  await setWorkerSkills(user.id, d.skills);
  if (d.phone !== undefined || d.whatsapp !== undefined) {
    await updateWorkerContact(user.id, {
      phone: d.phone ?? null,
      whatsapp: d.whatsapp ?? null,
    });
  }

  revalidatePath("/dashboard/worker");
  return { ok: true };
}
