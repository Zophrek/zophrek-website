import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { VERTICALS, CATEGORY_MIN_WORKERS_FOR_INDEX } from "@/lib/config/skills";
import { env } from "@/lib/config/env";

export const dynamic = "force-dynamic";

/**
 * Sitemap includes only INDEXABLE content: static pages, categories with enough workers, and
 * complete+verified public worker profiles — mirroring the per-page robots rules.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.siteUrl;
  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "daily", priority: 1 },
    { url: `${base}/talent`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/pricing`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/for-workers`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/legal/terms`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/legal/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/legal/acceptable-use`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/legal/anti-scam`, changeFrequency: "yearly", priority: 0.3 },
  ];

  try {
    const admin = createAdminClient();

    // Categories: only those meeting the indexability threshold.
    for (const v of VERTICALS) {
      const { count } = await admin
        .from("worker_skills")
        .select("worker_id, skills!inner(vertical_slug), workers!inner(is_hidden, is_suspended)", {
          count: "exact",
          head: true,
        })
        .eq("skills.vertical_slug", v.slug)
        .eq("workers.is_hidden", false)
        .eq("workers.is_suspended", false);
      if ((count ?? 0) >= CATEGORY_MIN_WORKERS_FOR_INDEX) {
        entries.push({
          url: `${base}/category/${v.slug}`,
          changeFrequency: "daily",
          priority: 0.8,
        });
      }
    }

    // Worker profiles: public + KYC-approved + complete enough to index.
    const { data: workers } = await admin
      .from("workers")
      .select("slug, updated_at, headline, bio, city")
      .eq("is_hidden", false)
      .eq("is_suspended", false)
      .eq("kyc_status", "approved")
      .limit(5000);

    for (const w of workers ?? []) {
      const complete = !!(w.headline && w.bio && (w.bio as string).length >= 60 && w.city);
      if (complete && w.slug) {
        entries.push({
          url: `${base}/workers/${w.slug}`,
          lastModified: w.updated_at ? new Date(w.updated_at) : undefined,
          changeFrequency: "weekly",
          priority: 0.6,
        });
      }
    }
  } catch {
    // DB unavailable (e.g. cold build) — return the static entries only.
  }

  return entries;
}
