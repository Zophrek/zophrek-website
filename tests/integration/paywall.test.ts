/**
 * HIGHEST-PRIORITY SUITE. Proves the messaging paywall + monthly contact quota are enforced by the
 * database (open_contact + RLS), not the UI. If any of these regress, the business model breaks.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { createHarness, type Harness } from "@/tests/helpers/pg";
import { subscribe, openContact, contactsUsed } from "@/tests/helpers/factories";

let h: Harness;
let employer: string;
let worker: string;
let worker2: string;

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
  employer = await h.createUser({ email: "emp@x.com", role: "employer", companyName: "Acme" });
  worker = await h.createUser({ email: "w1@x.com", role: "worker", fullName: "Worker One" });
  worker2 = await h.createUser({ email: "w2@x.com", role: "worker", fullName: "Worker Two" });
});

describe("paywall: who may open a contact", () => {
  it("BLOCKS a free employer with no subscription", async () => {
    await expect(openContact(h, employer, worker)).rejects.toThrow(/no active subscription/i);
    expect(await contactsUsed(h, employer)).toBe(0);
  });

  it("BLOCKS a past_due (inactive) subscription", async () => {
    await subscribe(h, employer, { status: "past_due", quota: 10 });
    await expect(openContact(h, employer, worker)).rejects.toThrow(/no active subscription/i);
  });

  it("BLOCKS an active subscription whose period has lapsed", async () => {
    await subscribe(h, employer, {
      status: "active",
      quota: 10,
      startOffsetDays: -40,
      endOffsetDays: -10,
    });
    await expect(openContact(h, employer, worker)).rejects.toThrow(/period lapsed/i);
  });

  it("ALLOWS an active, in-quota employer and records exactly one spend", async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
    const threadId = await openContact(h, employer, worker);
    expect(threadId).toBeTruthy();
    expect(await contactsUsed(h, employer)).toBe(1);

    const contacts = await h.raw(`select count(*)::int as n from contacts where employer_id=$1`, [
      employer,
    ]);
    expect(contacts[0].n).toBe(1);
    const threads = await h.raw(`select count(*)::int as n from threads where employer_id=$1`, [
      employer,
    ]);
    expect(threads[0].n).toBe(1);
  });
});

describe("quota: decrement, exhaustion, idempotency, reset", () => {
  it("decrements once per distinct worker", async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
    await openContact(h, employer, worker);
    await openContact(h, employer, worker2);
    expect(await contactsUsed(h, employer)).toBe(2);
  });

  it("BLOCKS once quota is exhausted and does NOT over-count", async () => {
    await subscribe(h, employer, { status: "active", quota: 1 });
    await openContact(h, employer, worker);
    await expect(openContact(h, employer, worker2)).rejects.toThrow(/quota exhausted/i);
    expect(await contactsUsed(h, employer)).toBe(1);
  });

  it("is idempotent: re-opening the same worker in the same period does not spend again", async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
    const t1 = await openContact(h, employer, worker);
    const t2 = await openContact(h, employer, worker);
    expect(t1).toBe(t2);
    expect(await contactsUsed(h, employer)).toBe(1);
  });

  it("resets per billing period: a fresh period gets a fresh quota", async () => {
    await subscribe(h, employer, { status: "active", quota: 1 });
    await openContact(h, employer, worker);
    await expect(openContact(h, employer, worker2)).rejects.toThrow(/quota exhausted/i);

    // New billing period (Stripe webhook would push this): usage is keyed by period_start.
    await subscribe(h, employer, {
      status: "active",
      quota: 1,
      startOffsetDays: 0,
      endOffsetDays: 30,
    });
    const threadId = await openContact(h, employer, worker2);
    expect(threadId).toBeTruthy();
    // The new period's usage row starts at 1; the old period's row still shows its own count.
    const perPeriod = await h.raw(
      `select contacts_used from contact_usage where employer_id=$1 order by period_start`,
      [employer],
    );
    expect(perPeriod.map((r) => Number(r.contacts_used))).toEqual([1, 1]);
  });
});

describe("no back door: direct writes bypassing open_contact are refused by RLS", () => {
  it("an employer cannot directly INSERT a contact row", async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
    await expect(
      h.asUser(employer, (q) =>
        q(
          `insert into contacts(employer_id, worker_id, period_start) values ($1,$2, now())`,
          [employer, worker],
        ),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it("an employer cannot directly INSERT a thread row", async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
    await expect(
      h.asUser(employer, (q) =>
        q(`insert into threads(employer_id, worker_id) values ($1,$2)`, [employer, worker]),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it("an employer cannot inflate their own quota by editing contact_usage", async () => {
    await subscribe(h, employer, { status: "active", quota: 1 });
    await openContact(h, employer, worker);
    // No UPDATE policy on contact_usage → update affects 0 rows (silently no-op), quota still spent.
    await h.asUser(employer, (q) =>
      q(`update contact_usage set contacts_used = 0 where employer_id=$1`, [employer]),
    );
    expect(await contactsUsed(h, employer)).toBe(1);
    await expect(openContact(h, employer, worker2)).rejects.toThrow(/quota exhausted/i);
  });
});
