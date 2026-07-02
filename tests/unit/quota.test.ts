import { describe, it, expect } from "vitest";
import { quotaState } from "@/lib/domain/quota";
import { quotaForPlan } from "@/lib/config/tiers";

const now = new Date("2026-07-15T00:00:00Z");
const activePeriod = {
  periodStart: "2026-07-01T00:00:00Z",
  periodEnd: "2026-08-01T00:00:00Z",
};

describe("quotaState (mirrors SQL open_contact)", () => {
  it("free / no subscription cannot message", () => {
    const s = quotaState({ status: "none", plan: null, ...activePeriod, contactsUsed: 0, now });
    expect(s.allowed).toBe(false);
    expect(s.reason).toBe("no_subscription");
  });

  it("active in-quota can message and remaining decrements", () => {
    const s = quotaState({ status: "active", plan: "pro", ...activePeriod, contactsUsed: 10, now });
    expect(s.allowed).toBe(true);
    expect(s.quota).toBe(quotaForPlan("pro"));
    expect(s.remaining).toBe(quotaForPlan("pro") - 10);
  });

  it("exactly at quota is blocked (over_quota)", () => {
    const s = quotaState({
      status: "active",
      plan: "starter",
      ...activePeriod,
      contactsUsed: quotaForPlan("starter"),
      now,
    });
    expect(s.allowed).toBe(false);
    expect(s.reason).toBe("over_quota");
    expect(s.remaining).toBe(0);
  });

  it("past_due is inactive → blocked", () => {
    const s = quotaState({ status: "past_due", plan: "pro", ...activePeriod, contactsUsed: 0, now });
    expect(s.allowed).toBe(false);
    expect(s.reason).toBe("inactive");
  });

  it("expired period → blocked even if status active", () => {
    const s = quotaState({
      status: "active",
      plan: "pro",
      periodStart: "2026-05-01T00:00:00Z",
      periodEnd: "2026-06-01T00:00:00Z",
      contactsUsed: 0,
      now,
    });
    expect(s.allowed).toBe(false);
    expect(s.reason).toBe("expired");
  });

  it("quota resets: same used count in a new period is allowed again", () => {
    const usedUp = quotaState({
      status: "active",
      plan: "starter",
      periodStart: "2026-06-01T00:00:00Z",
      periodEnd: "2026-07-01T00:00:00Z",
      contactsUsed: 30,
      now: new Date("2026-06-15T00:00:00Z"),
    });
    expect(usedUp.allowed).toBe(false);
    const newPeriod = quotaState({
      status: "active",
      plan: "starter",
      ...activePeriod,
      contactsUsed: 0,
      now,
    });
    expect(newPeriod.allowed).toBe(true);
    expect(newPeriod.remaining).toBe(30);
  });
});
