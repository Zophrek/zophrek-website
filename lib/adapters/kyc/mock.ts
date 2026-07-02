/**
 * Mock KYC provider. Deterministic decisions from a seed + userId, so tests and the local hosted
 * flow are reproducible. NEVER stores or returns raw ID documents/CNIC — only a decision + ref +
 * non-sensitive biometric SCORES (data minimization). The hosted "url" points at an in-app page
 * (/kyc/simulate) that lets a worker complete the flow and fires a signed webhook.
 */
import { env } from "@/lib/config/env";
import { MOCK_WEBHOOK_SECRET, sign, verify, stableHash } from "@/lib/adapters/signing";
import type {
  KycProvider,
  KycSession,
  KycDecision,
  KycWebhookEvent,
  KycDecisionStatus,
} from "@/lib/adapters/types";

const SESSION_PREFIX = "mock_kyc";

/** sessionId encodes the userId so getDecision/webhook are deterministic & stateless. */
export function encodeSession(userId: string): string {
  return `${SESSION_PREFIX}_${userId}`;
}
export function decodeSession(sessionId: string): string | null {
  return sessionId.startsWith(`${SESSION_PREFIX}_`)
    ? sessionId.slice(SESSION_PREFIX.length + 1)
    : null;
}

/** Deterministic decision for a user. ~10% declined, ~10% pending, rest approved. */
export function mockDecisionFor(userId: string): KycDecision {
  const seed = env.kycMockSeed;
  const h = stableHash(`${seed}:${userId}`);
  const bucket = h % 10;
  let status: KycDecisionStatus;
  if (bucket === 0) status = "declined";
  else if (bucket === 1) status = "pending";
  else status = "approved";

  const faceMatchScore =
    status === "approved" ? 0.8 + ((h >> 3) % 20) / 100 : 0.3 + ((h >> 3) % 30) / 100;
  const deviceRiskScore = ((h >> 7) % 100) / 100;

  return {
    status,
    livenessPassed: status === "approved",
    faceMatchScore: Math.min(0.99, Number(faceMatchScore.toFixed(2))),
    deviceRiskScore: Number(deviceRiskScore.toFixed(2)),
    ref: `mockref_${h.toString(16)}`,
    // Unique per user by default — the seed/tests force collisions explicitly to exercise dedup.
    faceDedupGroup: `face_${(h % 100000).toString(16)}`,
  };
}

export class MockKycProvider implements KycProvider {
  readonly name = "mock";

  async createSession(userId: string): Promise<KycSession> {
    const sessionId = encodeSession(userId);
    return {
      sessionId,
      url: `${env.siteUrl}/kyc/simulate?session=${encodeURIComponent(sessionId)}`,
    };
  }

  async getDecision(sessionId: string): Promise<KycDecision> {
    const userId = decodeSession(sessionId);
    if (!userId) throw new Error(`Unknown mock KYC session: ${sessionId}`);
    return mockDecisionFor(userId);
  }

  /** Build a signed webhook payload (used by the /kyc/simulate page + tests). */
  static buildSignedWebhook(userId: string, override?: Partial<KycDecision>) {
    const decision = { ...mockDecisionFor(userId), ...override };
    const sessionId = encodeSession(userId);
    const type =
      decision.status === "approved"
        ? "verification.approved"
        : decision.status === "declined"
          ? "verification.declined"
          : "verification.pending";
    const payload = JSON.stringify({ type, sessionId, userId, decision });
    return { payload, signature: sign(payload, MOCK_WEBHOOK_SECRET) };
  }

  async handleWebhook(payload: string, signature: string | null): Promise<KycWebhookEvent> {
    if (!verify(payload, signature, MOCK_WEBHOOK_SECRET)) {
      throw new Error("Invalid mock KYC webhook signature");
    }
    const parsed = JSON.parse(payload) as KycWebhookEvent;
    return parsed;
  }
}
