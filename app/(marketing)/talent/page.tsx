import type { Metadata } from "next";
import Link from "next/link";
import { WorkerCard, type WorkerCardData } from "@/components/worker-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { searchWorkers } from "@/lib/domain/search";
import { VERTICALS, PK_CITIES, ENGLISH_LEVELS } from "@/lib/config/skills";
import type { SearchFilters } from "@/lib/adapters/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Browse verified remote talent",
  description:
    "Search verified Pakistani virtual assistants, developers, designers, bookkeepers, and support agents by skill, city, English level, and trust score.",
};

const PAGE_SIZE = 12;

function str(v: string | string[] | undefined): string | undefined {
  return typeof v === "string" && v.length ? v : undefined;
}

export default async function TalentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = str(sp.q) ?? "";
  const page = Math.max(1, Number(str(sp.page) ?? "1") || 1);
  const filters: SearchFilters = {
    verticalSlug: str(sp.vertical),
    city: str(sp.city),
    englishLevel: str(sp.english),
    rateType: str(sp.rateType) as SearchFilters["rateType"],
    minTrust: str(sp.minTrust) ? Number(str(sp.minTrust)) : undefined,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  };

  let items: WorkerCardData[] = [];
  let total = 0;
  try {
    const res = await searchWorkers(q, filters);
    total = res.total;
    items = res.items.map((w) => ({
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
  } catch {
    // DB not available (e.g. build) — render an empty state
  }
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-2xl font-bold">Browse verified talent</h1>
      <p className="mt-1 text-muted-foreground">{total} workers match your search.</p>

      <form method="get" className="mt-6 grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-6">
        <Input name="q" defaultValue={q} placeholder="Search skills, keywords…" className="lg:col-span-2" />
        <select name="vertical" defaultValue={filters.verticalSlug ?? ""} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">All categories</option>
          {VERTICALS.map((v) => (
            <option key={v.slug} value={v.slug}>{v.name}</option>
          ))}
        </select>
        <select name="city" defaultValue={filters.city ?? ""} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">All cities</option>
          {PK_CITIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select name="english" defaultValue={filters.englishLevel ?? ""} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">Any English</option>
          {ENGLISH_LEVELS.map((e) => (
            <option key={e} value={e} className="capitalize">{e}</option>
          ))}
        </select>
        <select name="minTrust" defaultValue={String(filters.minTrust ?? "")} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">Any trust</option>
          <option value="40">Established (40+)</option>
          <option value="70">Verified (70+)</option>
        </select>
        <Button type="submit" className="lg:col-span-6 sm:w-auto">Apply filters</Button>
      </form>

      {items.length === 0 ? (
        <p className="mt-12 text-center text-muted-foreground">
          No workers found. Try broadening your filters.
        </p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((w) => (
            <WorkerCard key={w.slug} w={w} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => {
            const params = new URLSearchParams(
              Object.entries({ q, vertical: filters.verticalSlug, city: filters.city, english: filters.englishLevel, minTrust: filters.minTrust, page: p })
                .filter(([, v]) => v != null && v !== "")
                .map(([k, v]) => [k, String(v)]),
            );
            return (
              <Button key={p} asChild variant={p === page ? "default" : "outline"} size="sm">
                <Link href={`/talent?${params.toString()}`}>{p}</Link>
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
