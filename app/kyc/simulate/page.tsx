import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { simulateKycAction } from "@/lib/actions/kyc";
import { requireRole } from "@/lib/domain/auth";
import { kycProvider } from "@/lib/config/env";

export const dynamic = "force-dynamic";

/**
 * Mock hosted KYC page — stands in for Didit's hosted verification UI in mock mode. Completing it
 * fires the same signed-webhook processing path as the real provider. 404s in live mode.
 */
export default async function KycSimulatePage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  if (kycProvider() !== "mock") notFound();
  await requireRole("worker", "/kyc/simulate");
  const { session } = await searchParams;
  if (!session) notFound();

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <ShieldCheck className="h-8 w-8 text-accent" />
          <CardTitle>Identity verification (simulated)</CardTitle>
          <CardDescription>
            This stands in for the hosted verification flow (document capture, liveness check, face
            match). In production this page is operated by our identity partner — your documents
            never touch Zophrek&apos;s servers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form action={simulateKycAction} className="space-y-2">
            <input type="hidden" name="session" value={session} />
            <Button type="submit" name="outcome" value="approve" className="w-full">
              Complete verification (approve)
            </Button>
            <Button type="submit" name="outcome" value="decline" variant="outline" className="w-full">
              Simulate a declined verification
            </Button>
            <Button type="submit" name="outcome" value="auto" variant="ghost" className="w-full">
              Deterministic outcome (seeded)
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
