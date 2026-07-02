/**
 * Real Didit KYC adapter (primary). Full bundle = ID verification + passive liveness + face match
 * + Device/IP. We persist ONLY the decision + ref + non-sensitive scores (never the raw document).
 *
 * IMPORTANT: re-fetch https://docs.didit.me before enabling live — API shapes drift. Endpoint/field
 * names below follow Didit v2 (create session, get decision, HMAC webhook). Use the Didit MCP /
 * integration prompt when wiring the production workflow id.
 *
 * This adapter is only constructed when SERVICES_MODE=live and KYC_PROVIDER=didit; requireEnv()
 * throws early if keys are missing rather than failing mid-request.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- parses Didit's untyped JSON responses at the external boundary; shapes are normalized into typed KycDecision immediately below. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { env, requireEnv } from "@/lib/config/env";
import type {
  KycProvider,
  KycSession,
  KycDecision,
  KycWebhookEvent,
  KycDecisionStatus,
} from "@/lib/adapters/types";

const BASE = "https://verification.didit.me";

function mapStatus(s: string | undefined): KycDecisionStatus {
  const v = (s || "").toLowerCase();
  if (v === "approved") return "approved";
  if (v === "declined" || v === "rejected") return "declined";
  return "pending";
}

function toDecision(body: Record<string, any>): KycDecision {
  const face = body.face_match ?? body.faceMatch ?? {};
  const liveness = body.liveness ?? {};
  const idv = body.id_verification ?? body.idVerification ?? {};
  const device = body.ip_analysis ?? body.device ?? {};
  return {
    status: mapStatus(body.status),
    livenessPassed: (liveness.status || "").toLowerCase() === "approved" || !!liveness.passed,
    faceMatchScore:
      typeof face.score === "number" ? clamp01(face.score / 100) : face.match ? 0.9 : null,
    deviceRiskScore: typeof device.risk_score === "number" ? clamp01(device.risk_score / 100) : null,
    ref: String(body.session_id ?? body.id ?? ""),
    // Didit duplicate-detection reference if the workflow includes it; else null.
    faceDedupGroup: idv.duplicate_of ?? body.duplicate_group ?? null,
  };
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export class DiditKycProvider implements KycProvider {
  readonly name = "didit";
  private apiKey = requireEnv("DIDIT_API_KEY");
  private workflowId = requireEnv("DIDIT_WORKFLOW_ID");
  private webhookSecret = requireEnv("DIDIT_WEBHOOK_SECRET");

  async createSession(userId: string): Promise<KycSession> {
    const res = await fetch(`${BASE}/v2/session/`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": this.apiKey },
      body: JSON.stringify({
        workflow_id: this.workflowId,
        vendor_data: userId,
        callback: `${env.siteUrl}/api/webhooks/kyc`,
      }),
    });
    if (!res.ok) throw new Error(`Didit createSession failed: ${res.status} ${await res.text()}`);
    const body = (await res.json()) as Record<string, any>;
    return { sessionId: String(body.session_id ?? body.id), url: String(body.url) };
  }

  async getDecision(sessionId: string): Promise<KycDecision> {
    const res = await fetch(`${BASE}/v2/session/${encodeURIComponent(sessionId)}/decision/`, {
      headers: { "x-api-key": this.apiKey },
    });
    if (!res.ok) throw new Error(`Didit getDecision failed: ${res.status} ${await res.text()}`);
    return toDecision((await res.json()) as Record<string, any>);
  }

  async handleWebhook(payload: string, signature: string | null): Promise<KycWebhookEvent> {
    const expected = createHmac("sha256", this.webhookSecret).update(payload).digest("hex");
    const ok =
      !!signature &&
      signature.length === expected.length &&
      timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    if (!ok) throw new Error("Invalid Didit webhook signature");

    const body = JSON.parse(payload) as Record<string, any>;
    const decision = toDecision(body);
    const type =
      decision.status === "approved"
        ? "verification.approved"
        : decision.status === "declined"
          ? "verification.declined"
          : "verification.pending";
    return {
      type,
      sessionId: String(body.session_id ?? body.id ?? ""),
      userId: body.vendor_data ?? null,
      decision,
    };
  }
}
