import Link from "next/link";
import { requireRole } from "@/lib/domain/auth";
import { getMyWorker, getWorkerContact } from "@/lib/domain/workers";
import { profileCompleteness } from "@/lib/trust/score";
import { WorkerProfileForm, type ProfileFormValues } from "@/components/worker/profile-form";
import { TrustBadge } from "@/components/trust-badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

type SkillRow = { skill_id: string; skill: { slug: string } | null };

export default async function WorkerDashboardPage() {
  const user = await requireRole("worker", "/dashboard/worker");
  const w = await getMyWorker(user.id);
  if (!w) return <p className="text-muted-foreground">Profile not found.</p>;
  const contact = await getWorkerContact(user.id);

  const skillSlugs = ((w.worker_skills ?? []) as SkillRow[])
    .map((ws) => ws.skill?.slug)
    .filter((s): s is string => !!s);

  const completeness = profileCompleteness({
    headline: w.headline,
    bio: w.bio,
    city: w.city,
    photoPath: w.photo_path,
    rateAmount: w.rate_amount,
    englishLevel: w.english_level,
    skillCount: skillSlugs.length,
  });

  const initial: ProfileFormValues = {
    headline: w.headline ?? "",
    city: w.city,
    bio: w.bio,
    rate_type: w.rate_type,
    rate_amount: w.rate_amount,
    availability: w.availability,
    english_level: w.english_level,
    portfolio_links: w.portfolio_links ?? [],
    is_hidden: w.is_hidden,
    phone: contact?.phone ?? null,
    whatsapp: contact?.whatsapp ?? null,
    skillSlugs,
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My profile</h1>
          <p className="text-sm text-muted-foreground">
            Profile {Math.round(completeness * 100)}% complete — completeness feeds your trust score.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <TrustBadge score={w.trust_score} kycStatus={w.kyc_status} />
          {w.slug && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/workers/${w.slug}`}>View public profile</Link>
            </Button>
          )}
        </div>
      </div>

      {w.kyc_status !== "approved" && (
        <Card className="mt-4 border-accent/50 bg-accent/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm">
              <strong>Boost your trust score by {w.kyc_status === "declined" ? "retrying" : "completing"} identity verification.</strong>{" "}
              Verified workers rank higher and win more contacts.
            </p>
            <Button asChild size="sm">
              <Link href="/dashboard/worker/kyc">Get verified</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="mt-6">
        <WorkerProfileForm initial={initial} />
      </div>
    </div>
  );
}
