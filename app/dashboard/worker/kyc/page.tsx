import { requireRole } from "@/lib/domain/auth";
import { getMyWorker } from "@/lib/domain/workers";
import { startKycAction } from "@/lib/actions/kyc";
import { TrustBadge } from "@/components/trust-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ShieldCheck, ShieldX, Clock } from "lucide-react";

export const dynamic = "force-dynamic";

interface TrustComponentRow {
  label: string;
  earned: number;
  max: number;
  detail: string;
}

export default async function WorkerKycPage() {
  const user = await requireRole("worker", "/dashboard/worker/kyc");
  const w = await getMyWorker(user.id);
  if (!w) return <p className="text-muted-foreground">Profile not found.</p>;

  const breakdown = (w.trust_breakdown ?? []) as TrustComponentRow[];

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold">Identity verification</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Verification checks your ID document is authentic and that you match it (liveness + face
        match). Your CNIC image and number are never stored on Zophrek&apos;s servers.
      </p>

      <Card className="mt-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Status</CardTitle>
            {w.kyc_status === "approved" ? (
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Verified
              </Badge>
            ) : w.kyc_status === "declined" ? (
              <Badge variant="destructive" className="gap-1">
                <ShieldX className="h-3.5 w-3.5" /> Declined
              </Badge>
            ) : w.kyc_status === "pending" ? (
              <Badge variant="warning" className="gap-1">
                <Clock className="h-3.5 w-3.5" /> In review
              </Badge>
            ) : (
              <Badge variant="secondary">Not started</Badge>
            )}
          </div>
          <CardDescription>
            {w.kyc_status === "approved"
              ? "Your identity is verified. This contributes up to 55 points to your trust score."
              : w.kyc_status === "declined"
                ? "We couldn't verify your documents. You can retry — make sure the photo is sharp and matches your face."
                : w.kyc_status === "pending"
                  ? "Your verification is being reviewed. We'll email you when it completes."
                  : "Takes about 2 minutes with your CNIC or passport and your phone camera."}
          </CardDescription>
        </CardHeader>
        {w.kyc_status !== "approved" && w.kyc_status !== "pending" && (
          <CardContent>
            <form action={startKycAction}>
              <Button type="submit">
                {w.kyc_status === "declined" ? "Retry verification" : "Start verification"}
              </Button>
            </form>
          </CardContent>
        )}
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Trust score</CardTitle>
            <TrustBadge score={w.trust_score} kycStatus={w.kyc_status} />
          </div>
          <CardDescription>
            How employers gauge identity confidence. Score components:
          </CardDescription>
        </CardHeader>
        <CardContent>
          {breakdown.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Complete your profile and verification to build your score.
            </p>
          ) : (
            <ul className="space-y-3">
              {breakdown.map((c) => (
                <li key={c.label}>
                  <div className="flex items-center justify-between text-sm">
                    <span>{c.label}</span>
                    <span className="font-medium">
                      {c.earned}/{c.max}
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-secondary">
                    <div
                      className="h-2 rounded-full bg-accent"
                      style={{ width: `${c.max > 0 ? (c.earned / c.max) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
