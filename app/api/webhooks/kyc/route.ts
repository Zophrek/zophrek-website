import { NextResponse } from "next/server";
import { getKycProvider } from "@/lib/adapters";
import { processKycDecision } from "@/lib/domain/kyc";

/**
 * KYC webhook (Didit / Shufti / mock). The adapter verifies the signature and normalizes the
 * payload; we then persist ONLY the decision + scores (never a document) and recompute trust.
 * Signature header varies by provider — we accept the common ones.
 */
export async function POST(req: Request) {
  const payload = await req.text();
  const signature =
    req.headers.get("x-signature") ??
    req.headers.get("x-didit-signature") ??
    req.headers.get("signature") ??
    null;

  try {
    const event = await getKycProvider().handleWebhook(payload, signature);
    if (event.userId && event.decision.status !== "pending") {
      await processKycDecision(event.userId, event.decision);
    }
    return NextResponse.json({ received: true });
  } catch (e) {
    const message = (e as Error).message;
    // Bad signature → 401 so the provider retries/alerts; anything else → 400.
    const status = /signature/i.test(message) ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
