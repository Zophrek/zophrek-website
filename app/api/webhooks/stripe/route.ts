import { NextResponse } from "next/server";
import { getPaymentsProvider } from "@/lib/adapters";
import { processPaymentsEvent } from "@/lib/domain/subscriptions";

/**
 * Payments webhook (Stripe or mock). The adapter verifies the signature (Stripe-Signature header
 * for real Stripe; HMAC for mock) and normalizes the event; we sync the subscriptions table —
 * the source of truth the open_contact() paywall reads.
 */
export async function POST(req: Request) {
  const payload = await req.text();
  const signature =
    req.headers.get("stripe-signature") ?? req.headers.get("x-signature") ?? null;

  try {
    const event = await getPaymentsProvider().handleWebhook(payload, signature);
    await processPaymentsEvent(event);
    return NextResponse.json({ received: true });
  } catch (e) {
    const message = (e as Error).message;
    const status = /signature/i.test(message) ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
