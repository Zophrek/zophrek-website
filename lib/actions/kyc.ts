"use server";
import { redirect } from "next/navigation";
import { getKycProvider } from "@/lib/adapters";
import { MockKycProvider, decodeSession } from "@/lib/adapters/kyc/mock";
import { processKycDecision } from "@/lib/domain/kyc";
import { requireRole } from "@/lib/domain/auth";
import { kycProvider } from "@/lib/config/env";

/** Start the hosted KYC flow for the logged-in worker and redirect them to it. */
export async function startKycAction() {
  const user = await requireRole("worker");
  const session = await getKycProvider().createSession(user.id);
  redirect(session.url);
}

/**
 * Complete a MOCK verification (the /kyc/simulate page). Builds the deterministic signed webhook
 * and pushes it through the exact same verification + processing path the real webhook uses —
 * signature check included. Mock mode only.
 */
export async function simulateKycAction(formData: FormData) {
  if (kycProvider() !== "mock") redirect("/dashboard/worker");
  const user = await requireRole("worker");

  const sessionId = String(formData.get("session") ?? "");
  const sessionUser = decodeSession(sessionId);
  // A worker may only complete their own session.
  if (!sessionUser || sessionUser !== user.id) redirect("/dashboard/worker/kyc");

  const outcome = String(formData.get("outcome") ?? "auto");
  const override =
    outcome === "approve"
      ? ({ status: "approved", livenessPassed: true, faceMatchScore: 0.93 } as const)
      : outcome === "decline"
        ? ({ status: "declined", livenessPassed: false, faceMatchScore: 0.31 } as const)
        : undefined;

  const { payload, signature } = MockKycProvider.buildSignedWebhook(user.id, override);
  const event = await getKycProvider().handleWebhook(payload, signature);
  if (event.userId && event.decision.status !== "pending") {
    await processKycDecision(event.userId, event.decision);
  }
  redirect("/dashboard/worker/kyc?done=1");
}
