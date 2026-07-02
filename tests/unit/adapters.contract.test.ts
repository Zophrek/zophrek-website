/**
 * Contract tests. The SAME assertions run against the mock adapters here; the `live` block runs
 * them against the real adapters only when SERVICES_MODE=live and credentials are present (CI with
 * secrets), so mock and real can't silently drift. Signature verification is asserted for both
 * KYC and payments — a webhook path that only exists on the real adapter is a classic bug.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { getKycProvider, getPaymentsProvider, getEmailProvider } from "@/lib/adapters";
import { MockKycProvider } from "@/lib/adapters/kyc/mock";
import { MockPaymentsProvider } from "@/lib/adapters/payments/mock";
import { getMockOutbox, clearMockOutbox } from "@/lib/adapters/email/mock";
import { PostgresSearchProvider, type RpcClient } from "@/lib/adapters/search/postgres";
import type { KycProvider, PaymentsProvider, EmailProvider } from "@/lib/adapters/types";

const ALLOWED_DECISION_KEYS = new Set([
  "status",
  "livenessPassed",
  "faceMatchScore",
  "deviceRiskScore",
  "ref",
  "faceDedupGroup",
]);

function kycContract(makeProvider: () => KycProvider) {
  it("createSession returns a hosted url", async () => {
    const p = makeProvider();
    const s = await p.createSession("user-123");
    expect(s.sessionId).toBeTruthy();
    expect(s.url).toMatch(/^https?:\/\//);
  });

  it("getDecision returns only non-sensitive fields (no raw document)", async () => {
    const p = makeProvider();
    const s = await p.createSession("user-abc");
    const decision = await p.getDecision(s.sessionId);
    expect(["approved", "declined", "pending"]).toContain(decision.status);
    for (const k of Object.keys(decision)) expect(ALLOWED_DECISION_KEYS.has(k)).toBe(true);
    expect(JSON.stringify(decision)).not.toMatch(/cnic|document|image|passport/i);
  });

  it("rejects a webhook with a bad signature", async () => {
    const p = makeProvider();
    await expect(p.handleWebhook("{}", "deadbeef")).rejects.toThrow();
  });
}

function paymentsContract(makeProvider: () => PaymentsProvider) {
  it("creates a customer + checkout", async () => {
    const p = makeProvider();
    const { customerId } = await p.createCustomer({ email: "e@x.com", employerId: "emp-1" });
    expect(customerId).toBeTruthy();
    const cs = await p.createCheckout(customerId, "pro");
    expect(cs.url).toMatch(/^https?:\/\//);
    const portal = await p.openBillingPortal(customerId);
    expect(portal.url).toMatch(/^https?:\/\//);
  });

  it("rejects a webhook with a bad signature", async () => {
    const p = makeProvider();
    await expect(p.handleWebhook("{}", "deadbeef")).rejects.toThrow();
  });
}

function emailContract(makeProvider: () => EmailProvider) {
  it("send returns an id and provider", async () => {
    const p = makeProvider();
    const r = await p.send("worker_welcome", "a@b.com", { name: "Ali" });
    expect(r.id).toBeTruthy();
    expect(r.provider).toBeTruthy();
  });
}

describe("KYC adapter contract — mock", () => {
  kycContract(() => new MockKycProvider());

  it("mock: a valid signed webhook is accepted and normalized", async () => {
    const p = new MockKycProvider();
    const { payload, signature } = MockKycProvider.buildSignedWebhook("user-xyz");
    const evt = await p.handleWebhook(payload, signature);
    expect(evt.userId).toBe("user-xyz");
    expect(evt.type).toMatch(/^verification\./);
  });

  it("factory returns the mock in mock mode", () => {
    expect(getKycProvider().name).toBe("mock");
  });
});

describe("Payments adapter contract — mock", () => {
  paymentsContract(() => new MockPaymentsProvider());

  it("mock: signed checkout.completed webhook activates the subscription", async () => {
    const p = new MockPaymentsProvider();
    const { customerId } = await p.createCustomer({ email: "e@x.com", employerId: "emp-2" });
    const { payload, signature } = MockPaymentsProvider.buildSignedWebhook({
      type: "checkout.completed",
      customerId,
      plan: "pro",
      status: "active",
    });
    const evt = await p.handleWebhook(payload, signature);
    expect(evt.type).toBe("checkout.completed");
    expect(evt.subscription.status).toBe("active");
    expect(evt.subscription.plan).toBe("pro");
    const sub = await p.getSubscription(customerId);
    expect(sub?.status).toBe("active");
  });

  it("factory returns the mock in mock mode", () => {
    expect(getPaymentsProvider().name).toBe("mock");
  });
});

describe("Email adapter contract — mock", () => {
  beforeEach(() => clearMockOutbox());
  emailContract(() => getEmailProvider());

  it("mock records into the in-memory outbox", async () => {
    const p = getEmailProvider();
    await p.send("employer_welcome", "hr@co.com", { companyName: "Acme" });
    expect(getMockOutbox().length).toBe(1);
    expect(getMockOutbox()[0].to).toBe("hr@co.com");
  });
});

describe("Search adapter contract — postgres wrapper", () => {
  it("search delegates to the search_workers RPC and maps the result", async () => {
    const fake: RpcClient = {
      async rpc(fn, args) {
        expect(fn).toBe("search_workers");
        expect(args.p_limit).toBe(5);
        return { data: { items: [{ id: "w1" }], total: 1 }, error: null };
      },
    };
    const provider = new PostgresSearchProvider(fake);
    const res = await provider.search("va", { verticalSlug: "virtual-assistant", limit: 5 });
    expect(res.total).toBe(1);
    expect(res.items[0].id).toBe("w1");
    // indexing is a no-op (trigger-maintained) and must not throw
    await expect(provider.indexWorker({} as never)).resolves.toBeUndefined();
  });
});

/**
 * Same assertions against the REAL adapters — only when explicitly running live with creds.
 * Skipped in mock/CI-without-secrets so the suite never needs a live key.
 */
const LIVE = process.env.SERVICES_MODE === "live";
describe.skipIf(!LIVE)("live adapters (creds present)", () => {
  if (process.env.KYC_PROVIDER && process.env.KYC_PROVIDER !== "mock") {
    describe("KYC live", () => kycContract(() => getKycProvider()));
  }
  if (process.env.PAYMENTS_PROVIDER === "stripe") {
    describe("Payments live", () => paymentsContract(() => getPaymentsProvider()));
  }
});
