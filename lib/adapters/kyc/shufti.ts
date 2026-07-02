/**
 * Real Shufti Pro KYC adapter (fallback). Document + face verification. Same data-minimization rule:
 * store only decision + ref + scores. Re-fetch https://developers.shuftipro.com before enabling live.
 *
 * Only constructed when SERVICES_MODE=live and KYC_PROVIDER=shufti.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- parses Shufti Pro's untyped JSON responses at the external boundary; shapes are normalized into typed KycDecision immediately. */
import { createHash } from "node:crypto";
import { env, requireEnv } from "@/lib/config/env";
import type {
  KycProvider,
  KycSession,
  KycDecision,
  KycWebhookEvent,
  KycDecisionStatus,
} from "@/lib/adapters/types";

const BASE = "https://api.shuftipro.com";

function mapEvent(evt: string | undefined): KycDecisionStatus {
  const v = (evt || "").toLowerCase();
  if (v.includes("accepted")) return "approved";
  if (v.includes("declined")) return "declined";
  return "pending";
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export class ShuftiKycProvider implements KycProvider {
  readonly name = "shufti";
  private clientId = requireEnv("SHUFTI_CLIENT_ID");
  private secret = requireEnv("SHUFTI_SECRET_KEY");

  private authHeader() {
    const token = Buffer.from(`${this.clientId}:${this.secret}`).toString("base64");
    return `Basic ${token}`;
  }

  async createSession(userId: string): Promise<KycSession> {
    const reference = `zophrek_${userId}_${Date.now()}`;
    const res = await fetch(`${BASE}/`, {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: this.authHeader() },
      body: JSON.stringify({
        reference,
        callback_url: `${env.siteUrl}/api/webhooks/kyc`,
        redirect_url: `${env.siteUrl}/dashboard/worker/kyc`,
        verification_mode: "any",
        document: { supported_types: ["id_card", "passport"], name: "", dob: "" },
        face: {},
      }),
    });
    if (!res.ok) throw new Error(`Shufti createSession failed: ${res.status} ${await res.text()}`);
    const body = (await res.json()) as Record<string, any>;
    return { sessionId: reference, url: String(body.verification_url) };
  }

  async getDecision(sessionId: string): Promise<KycDecision> {
    const res = await fetch(`${BASE}/status`, {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: this.authHeader() },
      body: JSON.stringify({ reference: sessionId }),
    });
    if (!res.ok) throw new Error(`Shufti getDecision failed: ${res.status} ${await res.text()}`);
    return this.toDecision((await res.json()) as Record<string, any>);
  }

  private toDecision(body: Record<string, any>): KycDecision {
    const proofs = body.verification_data ?? {};
    const face = proofs.face ?? {};
    return {
      status: mapEvent(body.event),
      livenessPassed: !!face?.liveness || mapEvent(body.event) === "approved",
      faceMatchScore:
        typeof face?.confidence === "number" ? clamp01(face.confidence / 100) : null,
      deviceRiskScore: null,
      ref: String(body.reference ?? ""),
      faceDedupGroup: body.duplicate_detected ? String(body.duplicate_reference ?? "dup") : null,
    };
  }

  async handleWebhook(payload: string, signature: string | null): Promise<KycWebhookEvent> {
    // Shufti signs: sha256( rawBody + sha256(secret_key) ).
    const secretHash = createHash("sha256").update(this.secret).digest("hex");
    const expected = createHash("sha256").update(payload + secretHash).digest("hex");
    if (!signature || signature !== expected) {
      throw new Error("Invalid Shufti webhook signature");
    }
    const body = JSON.parse(payload) as Record<string, any>;
    const decision = this.toDecision(body);
    const type =
      decision.status === "approved"
        ? "verification.approved"
        : decision.status === "declined"
          ? "verification.declined"
          : "verification.pending";
    // Shufti reference format: zophrek_<userId>_<ts>
    const userId = String(body.reference ?? "").split("_")[1] ?? null;
    return { type, sessionId: String(body.reference ?? ""), userId, decision };
  }
}
