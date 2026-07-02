import { describe, it, expect } from "vitest";
import { TIERS, PAID_PLANS, planForStripePrice, quotaForPlan } from "@/lib/config/tiers";
import { VERTICALS, VERTICAL_SLUGS, ALL_SUBSKILLS, vertical } from "@/lib/config/skills";

describe("tiers", () => {
  it("free has zero quota, paid tiers ascend", () => {
    expect(TIERS.free.contactQuota).toBe(0);
    expect(quotaForPlan("starter")).toBe(30);
    expect(quotaForPlan("pro")).toBe(75);
    expect(quotaForPlan("premium")).toBe(500);
    const quotas = PAID_PLANS.map(quotaForPlan);
    expect(quotas).toEqual([...quotas].sort((a, b) => a - b));
  });

  it("planForStripePrice maps configured env price ids back to plans", () => {
    process.env.STRIPE_PRICE_PRO = "price_pro_123";
    expect(planForStripePrice("price_pro_123")).toBe("pro");
    expect(planForStripePrice("price_unknown")).toBeNull();
    expect(planForStripePrice(null)).toBeNull();
    delete process.env.STRIPE_PRICE_PRO;
  });
});

describe("skill verticals", () => {
  it("has the 6 configured verticals, all with sub-skills", () => {
    expect(VERTICALS.length).toBe(6);
    expect(VERTICAL_SLUGS).toContain("virtual-assistant");
    for (const v of VERTICALS) expect(v.subSkills.length).toBeGreaterThanOrEqual(3);
  });

  it("sub-skill slugs are globally unique", () => {
    const slugs = ALL_SUBSKILLS.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("vertical() looks up by slug", () => {
    expect(vertical("development")?.name).toBe("Development");
    expect(vertical("nope")).toBeUndefined();
  });
});
