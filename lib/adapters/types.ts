/**
 * Adapter contracts. Every external service is behind one of these interfaces with a mock + real
 * implementation. Business logic depends only on these types, never on a concrete SDK. A single
 * contract test (tests/unit/adapters.contract.test.ts) runs the same assertions against both
 * implementations so mock and real can't drift.
 */
import type { PlanId } from "@/lib/config/tiers";

/* ------------------------------------------------------------------ KYC ---- */

export type KycDecisionStatus = "approved" | "declined" | "pending";

export interface KycSession {
  sessionId: string;
  /** Hosted verification URL the worker is redirected to. */
  url: string;
}

export interface KycDecision {
  status: KycDecisionStatus;
  livenessPassed: boolean;
  /** 0..1 biometric face-match confidence, or null if not run. */
  faceMatchScore: number | null;
  /** 0..1 device/IP risk (higher = riskier), or null if not captured. */
  deviceRiskScore: number | null;
  /** Provider reference id. Safe to store (not sensitive). */
  ref: string;
  /**
   * Deterministic 1:N face-dedup group. Workers sharing a group are flagged for admin review.
   * We store only this opaque group id, never the biometric template or raw ID document.
   */
  faceDedupGroup: string | null;
}

export type KycEventType =
  | "verification.approved"
  | "verification.declined"
  | "verification.pending";

export interface KycWebhookEvent {
  type: KycEventType;
  sessionId: string;
  userId: string | null;
  decision: KycDecision;
}

export interface KycProvider {
  readonly name: string;
  createSession(userId: string): Promise<KycSession>;
  getDecision(sessionId: string): Promise<KycDecision>;
  /** Verify signature + parse a provider webhook into a normalized event. Throws on bad signature. */
  handleWebhook(payload: string, signature: string | null): Promise<KycWebhookEvent>;
}

/* ------------------------------------------------------------- Payments ---- */

export type SubStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "none";

export interface CheckoutSession {
  id: string;
  url: string;
}

export interface SubscriptionInfo {
  customerId: string;
  status: SubStatus;
  plan: PlanId | null;
  currentPeriodStart: string | null; // ISO
  currentPeriodEnd: string | null; // ISO
  stripeSubscriptionId: string | null;
}

export type PaymentsEventType =
  | "checkout.completed"
  | "subscription.updated"
  | "subscription.canceled"
  | "payment.failed";

export interface PaymentsWebhookEvent {
  type: PaymentsEventType;
  customerId: string;
  subscription: SubscriptionInfo;
}

export interface PaymentsProvider {
  readonly name: string;
  createCustomer(input: {
    email: string;
    name?: string;
    employerId: string;
  }): Promise<{ customerId: string }>;
  /** Create a checkout for a paid plan. (We take a PlanId and resolve the Stripe Price internally.) */
  createCheckout(customerId: string, plan: PlanId): Promise<CheckoutSession>;
  getSubscription(customerId: string): Promise<SubscriptionInfo | null>;
  openBillingPortal(customerId: string): Promise<{ url: string }>;
  handleWebhook(payload: string, signature: string | null): Promise<PaymentsWebhookEvent>;
}

/* ---------------------------------------------------------------- Email ---- */

export type EmailTemplate =
  | "worker_welcome"
  | "kyc_result"
  | "employer_welcome"
  | "subscription_receipt"
  | "subscription_dunning"
  | "new_message"
  | "review_request";

export interface EmailSendResult {
  id: string;
  provider: string;
}

export interface EmailProvider {
  readonly name: string;
  send(
    template: EmailTemplate,
    to: string,
    vars: Record<string, unknown>,
  ): Promise<EmailSendResult>;
}

/* --------------------------------------------------------------- Search ---- */

export interface WorkerSearchDoc {
  id: string;
  slug: string;
  name: string;
  headline: string;
  city: string | null;
  bio: string | null;
  skills: string[];
  verticalSlugs: string[];
  rateType: "hourly" | "monthly";
  rateAmount: number | null;
  trustScore: number;
  englishLevel: string | null;
  kycStatus: string;
  isHidden: boolean;
}

export interface SearchFilters {
  verticalSlug?: string;
  skillSlug?: string;
  city?: string;
  minTrust?: number;
  englishLevel?: string;
  rateType?: "hourly" | "monthly";
  rateMax?: number;
  limit?: number;
  offset?: number;
}

export interface SearchResult {
  items: WorkerSearchDoc[];
  total: number;
}

export interface SearchProvider {
  readonly name: string;
  indexWorker(doc: WorkerSearchDoc): Promise<void>;
  removeWorker(id: string): Promise<void>;
  search(query: string, filters: SearchFilters): Promise<SearchResult>;
}
