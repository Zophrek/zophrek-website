import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MapPin, Clock, Star, Link as LinkIcon, Phone, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { TrustBadge } from "@/components/trust-badge";
import { ContactWorker } from "@/components/contact-worker";
import { ReviewForm } from "@/components/review-form";
import { JsonLd } from "@/components/json-ld";
import { getPublicWorker, getWorkerContact, reviewStats } from "@/lib/domain/workers";
import { getCurrentUser } from "@/lib/domain/auth";
import { createClient } from "@/lib/supabase/server";
import { formatRate } from "@/lib/utils";
import { env } from "@/lib/config/env";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const w = await getPublicWorker(slug).catch(() => null);
  if (!w) return { title: "Worker not found" };

  // SEO rule: NOINDEX incomplete/unverified profiles (thin-content protection).
  const complete = !!(w.headline && w.bio && w.bio.length >= 60 && w.city);
  const indexable = complete && w.kyc_status === "approved" && !w.is_hidden && !w.is_suspended;

  return {
    title: `${w.name} — ${w.headline}`,
    description: (w.bio ?? "").slice(0, 155),
    alternates: { canonical: `${env.siteUrl}/workers/${slug}` },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
  };
}

type SkillRow = { years: number | null; skill: { slug: string; name: string; vertical_slug: string } | null };
type ReviewRow = { id: string; rating: number; body: string | null; created_at: string };

function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export default async function WorkerProfilePage({ params }: Props) {
  const { slug } = await params;
  const w = await getPublicWorker(slug).catch(() => null);
  if (!w) notFound();

  const user = await getCurrentUser();
  const skills = ((w.worker_skills ?? []) as SkillRow[])
    .map((ws) => ws.skill)
    .filter((s): s is NonNullable<SkillRow["skill"]> => !!s);
  const reviews = ((w.reviews ?? []) as ReviewRow[]).sort(
    (a, b) => +new Date(b.created_at) - +new Date(a.created_at),
  );
  const { count: reviewCount, average } = reviewStats(reviews);

  // Contact PII: RLS returns a row only for the worker themself, an admin, or an entitled employer.
  const contact = user ? await getWorkerContact(w.id).catch(() => null) : null;

  // Has this employer spent a contact on this worker? (RLS: employers see only their own contacts.)
  let hasContact = false;
  let myReview: { rating: number; body: string | null } | null = null;
  if (user?.role === "employer") {
    const supabase = await createClient();
    const { data: c } = await supabase
      .from("contacts")
      .select("id")
      .eq("worker_id", w.id)
      .limit(1);
    hasContact = !!c?.length;
    if (hasContact) {
      const { data: r } = await supabase
        .from("reviews")
        .select("rating, body")
        .eq("worker_id", w.id)
        .eq("employer_id", user.id)
        .maybeSingle();
      myReview = r ?? null;
    }
  }

  const personId = `${env.siteUrl}/workers/${w.slug}#person`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    mainEntity: {
      "@type": "Person",
      "@id": personId,
      name: w.name,
      jobTitle: w.headline,
      address: w.city ? { "@type": "PostalAddress", addressLocality: w.city, addressCountry: "PK" } : undefined,
      knowsAbout: skills.map((s) => s.name),
      sameAs: (w.portfolio_links ?? []).length ? w.portfolio_links : undefined,
      ...(average
        ? {
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: average,
              reviewCount,
              bestRating: 5,
              worstRating: 1,
            },
          }
        : {}),
    },
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <JsonLd data={jsonLd} />

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        {/* Main column */}
        <div>
          <div className="flex items-start gap-4">
            <Avatar className="h-20 w-20 text-xl">
              <AvatarFallback>{initials(w.name || "ZK")}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold">{w.name}</h1>
                <TrustBadge score={w.trust_score} kycStatus={w.kyc_status} />
              </div>
              <p className="mt-1 text-lg text-muted-foreground">{w.headline}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {w.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4" /> {w.city}, Pakistan
                  </span>
                )}
                {w.availability && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-4 w-4" /> {w.availability}
                  </span>
                )}
                {w.english_level && <span className="capitalize">English: {w.english_level}</span>}
              </div>
            </div>
          </div>

          {w.bio && (
            <>
              <Separator className="my-6" />
              <section>
                <h2 className="font-semibold">About</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">{w.bio}</p>
              </section>
            </>
          )}

          {skills.length > 0 && (
            <section className="mt-6">
              <h2 className="font-semibold">Skills</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <Badge key={s.slug} variant="outline">{s.name}</Badge>
                ))}
              </div>
            </section>
          )}

          {(w.portfolio_links ?? []).length > 0 && (
            <section className="mt-6">
              <h2 className="font-semibold">Portfolio</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {(w.portfolio_links as string[]).map((l) => (
                  <li key={l}>
                    <a href={l} rel="nofollow noopener" target="_blank" className="inline-flex items-center gap-1 text-accent hover:underline">
                      <LinkIcon className="h-3.5 w-3.5" /> {l}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Separator className="my-6" />
          <section>
            <h2 className="font-semibold">
              Reviews {reviewCount > 0 && (
                <span className="text-sm font-normal text-muted-foreground">
                  · {average} ★ ({reviewCount})
                </span>
              )}
            </h2>
            {reviews.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No reviews yet.</p>
            ) : (
              <ul className="mt-3 space-y-4">
                {reviews.map((r) => (
                  <li key={r.id} className="rounded-lg border p-4">
                    <div className="flex items-center gap-1 text-[var(--warning)]">
                      {Array.from({ length: r.rating }).map((_, i) => (
                        <Star key={i} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                    {r.body && <p className="mt-2 text-sm text-muted-foreground">{r.body}</p>}
                    <p className="mt-2 text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short" })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Rate</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{formatRate(w.rate_type, w.rate_amount)}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Paid directly by you — Zophrek takes no commission.
              </p>
            </CardContent>
          </Card>

          <ContactWorker workerId={w.id} canMessage={user?.role === "employer"} />

          {hasContact && <ReviewForm workerId={w.id} slug={w.slug} existing={myReview} />}

          {contact && (contact.phone || contact.whatsapp || contact.contact_email) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Direct contact</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {contact.contact_email && (
                  <p className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" /> {contact.contact_email}
                  </p>
                )}
                {contact.phone && (
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-muted-foreground" /> {contact.phone}
                  </p>
                )}
                {contact.whatsapp && (
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-muted-foreground" /> WhatsApp: {contact.whatsapp}
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
