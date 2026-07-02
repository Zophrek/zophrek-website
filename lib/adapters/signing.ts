/**
 * Small HMAC helpers. Mock providers sign their webhook payloads with these so that the same
 * signature-verification code path exists (and is tested) in mock mode as in live mode — a common
 * failure is webhook verification that only exists on the real adapter.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** Fixed secret used by mock providers. Not a real credential — deterministic for tests. */
export const MOCK_WEBHOOK_SECRET = "mock_webhook_secret_zophrek";

export function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function verify(payload: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = sign(payload, secret);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Stable non-cryptographic hash → used by deterministic mocks (dedup groups, decisions). */
export function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
