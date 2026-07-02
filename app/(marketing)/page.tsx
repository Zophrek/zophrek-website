import Link from "next/link";
import { ArrowRight, ShieldCheck, MessageSquare, BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { WorkerCard, type WorkerCardData } from "@/components/worker-card";
import { JsonLd } from "@/components/json-ld";
import { VERTICALS } from "@/lib/config/skills";
import { searchWorkers } from "@/lib/domain/search";
import { env } from "@/lib/config/env";

export const dynamic = "force-dynamic";

async function featuredWorkers(): Promise<WorkerCardData[]> {
  try {
    const { items } = await searchWorkers("", { minTrust: 60, limit: 6 });
    return items.map((w) => ({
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
    return [];
  }
}

export default async function HomePage() {
  const featured = await featuredWorkers();
  return (
    <div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Zophrek",
          url: env.siteUrl,
          potentialAction: {
            "@type": "SearchAction",
            target: `${env.siteUrl}/talent?q={search_term_string}`,
            "query-input": "required name=search_term_string",
          },
        }}
      />

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 py-20 text-center">
        <div className="mx-auto max-w-3xl">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-[var(--success)]" /> Identity-verified remote workers
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Hire verified Pakistani remote talent — directly.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
            Search thousands of virtual assistants, developers, designers, and support agents.
            Subscribe to message candidates directly. No commissions, no middleman — you hire and pay
            them directly.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/talent">
                Browse talent <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/pricing">See pricing</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y bg-secondary/40">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-14 md:grid-cols-3">
          {[
            { icon: BadgeCheck, title: "Verified profiles", body: "Every worker can complete ID verification with liveness + face match. A trust score shows identity confidence at a glance." },
            { icon: MessageSquare, title: "Message directly", body: "Subscribe to a plan and message candidates in-app within your monthly contact quota. Replies are always free for workers." },
            { icon: ShieldCheck, title: "You stay in control", body: "Hire and pay workers directly, off-platform. No commissions on their pay, no escrow, no lock-in." },
          ].map((s) => (
            <Card key={s.title}>
              <CardContent className="p-6">
                <s.icon className="h-6 w-6 text-accent" />
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-bold">Browse by category</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {VERTICALS.map((v) => (
            <Link key={v.slug} href={`/category/${v.slug}`}>
              <Card className="h-full transition-shadow hover:shadow-md">
                <CardContent className="p-5">
                  <h3 className="font-semibold">{v.name}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{v.description}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      {featured.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-16">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold">Top verified talent</h2>
            <Link href="/talent" className="text-sm text-accent hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((w) => (
              <WorkerCard key={w.slug} w={w} />
            ))}
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <Card className="bg-primary text-primary-foreground">
          <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
            <h2 className="text-2xl font-bold">Are you a remote worker in Pakistan?</h2>
            <p className="max-w-xl text-primary-foreground/80">
              Create a free profile, get identity-verified, and get discovered by employers worldwide.
            </p>
            <Button asChild variant="secondary" size="lg">
              <Link href="/signup?role=worker">Create your profile</Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
