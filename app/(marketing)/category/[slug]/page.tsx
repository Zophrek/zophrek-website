import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { WorkerCard, type WorkerCardData } from "@/components/worker-card";
import { JsonLd } from "@/components/json-ld";
import { vertical, VERTICALS, CATEGORY_MIN_WORKERS_FOR_INDEX } from "@/lib/config/skills";
import { searchWorkers } from "@/lib/domain/search";
import { env } from "@/lib/config/env";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

async function loadCategory(slug: string) {
  const v = vertical(slug);
  if (!v) return null;
  try {
    const { items, total } = await searchWorkers("", { verticalSlug: slug, limit: 24 });
    return { v, items, total };
  } catch {
    return { v, items: [], total: 0 };
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadCategory(slug);
  if (!data) return { title: "Category not found" };
  const { v, total } = data;

  // SEO rule: category pages with fewer than N real workers are noindexed (scaled-content-abuse
  // protection). The threshold is config: CATEGORY_MIN_WORKERS_FOR_INDEX.
  const indexable = total >= CATEGORY_MIN_WORKERS_FOR_INDEX;

  return {
    title: `Hire ${v.name} from Pakistan${total ? ` — ${total} verified profiles` : ""}`,
    description: v.description,
    alternates: { canonical: `${env.siteUrl}/category/${slug}` },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const data = await loadCategory(slug);
  if (!data) notFound();
  const { v, items, total } = data;

  const cards: WorkerCardData[] = items.map((w) => ({
    slug: w.slug,
    name: w.name ?? w.headline,
    headline: w.headline,
    city: w.city,
    skills: w.skills,
    rateType: w.rateType,
    rateAmount: w.rateAmount,
    trustScore: w.trustScore,
    kycStatus: w.kycStatus,
    englishLevel: w.englishLevel,
  }));

  const rates = items.map((w) => w.rateAmount).filter((r): r is number => r != null);
  const minRate = rates.length ? Math.min(...rates) : null;
  const maxRate = rates.length ? Math.max(...rates) : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${v.name} in Pakistan`,
    url: `${env.siteUrl}/category/${slug}`,
    description: v.description,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: total,
      itemListElement: cards.slice(0, 10).map((w, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${env.siteUrl}/workers/${w.slug}`,
        name: w.name,
      })),
    },
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <JsonLd data={jsonLd} />

      <nav className="text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Home</Link> /{" "}
        <Link href="/talent" className="hover:text-foreground">Talent</Link> /{" "}
        <span className="text-foreground">{v.name}</span>
      </nav>

      <h1 className="mt-3 text-3xl font-bold">Hire {v.name} from Pakistan</h1>
      <p className="mt-2 max-w-3xl text-muted-foreground">{v.description}</p>

      {/* Unique per-page data: real counts + rate ranges make this page non-thin. */}
      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        <span className="rounded-full border px-3 py-1">
          <strong>{total}</strong> verified profiles
        </span>
        {minRate != null && maxRate != null && (
          <span className="rounded-full border px-3 py-1">
            Rates from <strong>${minRate}</strong> to <strong>${maxRate}</strong>
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {v.subSkills.map((s) => (
          <Link key={s.slug} href={`/talent?vertical=${v.slug}&q=${encodeURIComponent(s.name)}`}>
            <Badge variant="secondary" className="hover:bg-secondary/70">{s.name}</Badge>
          </Link>
        ))}
      </div>

      {cards.length === 0 ? (
        <p className="mt-12 text-center text-muted-foreground">
          No public profiles in this category yet. Check back soon.
        </p>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((w) => (
            <WorkerCard key={w.slug} w={w} />
          ))}
        </div>
      )}

      {/* Hub-and-spoke: link sibling categories for internal linking */}
      <section className="mt-14">
        <h2 className="font-semibold">Other categories</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {VERTICALS.filter((o) => o.slug !== v.slug).map((o) => (
            <Link key={o.slug} href={`/category/${o.slug}`}>
              <Badge variant="outline" className="hover:bg-secondary">{o.name}</Badge>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
