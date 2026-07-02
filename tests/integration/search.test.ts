/**
 * search_workers() — FTS ranking, filters, and the crucial visibility property: it runs as
 * SECURITY INVOKER so RLS keeps hidden/suspended workers out of anon results.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHarness, type Harness } from "@/tests/helpers/pg";

let h: Harness;
let vaWorker: string;
let devWorker: string;
let hiddenWorker: string;

interface SearchPayload {
  total: number;
  items: { id: string; headline: string; skills: string[]; verticalSlugs: string[] }[];
}

async function search(
  as: "anon" | { uid: string },
  q: string,
  args: Partial<Record<string, unknown>> = {},
): Promise<SearchPayload> {
  const sql = `select public.search_workers($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) as r`;
  const params = [
    q,
    args.vertical ?? null,
    args.skill ?? null,
    args.city ?? null,
    args.minTrust ?? 0,
    args.english ?? null,
    args.rateType ?? null,
    args.rateMax ?? null,
    args.limit ?? 20,
    args.offset ?? 0,
  ];
  const rows =
    as === "anon"
      ? await h.asAnon((query) => query(sql, params))
      : await h.asUser(as.uid, (query) => query(sql, params));
  return rows[0].r as SearchPayload;
}

beforeAll(async () => {
  h = await createHarness();

  // Seed skills + three workers with distinct profiles.
  await h.asService(async (q) => {
    await q(`insert into skills(slug, name, vertical_slug) values
      ('shopify','Shopify','ecommerce-ops'),
      ('react','React','development'),
      ('inbox-management','Inbox Management','virtual-assistant')`);
  });

  vaWorker = await h.createUser({ email: "va@x.com", fullName: "Ayesha Khan" });
  devWorker = await h.createUser({ email: "dev@x.com", fullName: "Bilal Raza" });
  hiddenWorker = await h.createUser({ email: "hidden@x.com", fullName: "Hidden Person" });

  await h.asService(async (q) => {
    await q(
      `update workers set headline='Executive virtual assistant for founders', city='Karachi',
       bio='Inbox management, calendars, and travel booking for US founders.',
       rate_type='hourly', rate_amount=8, english_level='fluent', trust_score=75 where id=$1`,
      [vaWorker],
    );
    await q(
      `update workers set headline='Full-stack React developer', city='Lahore',
       bio='React, Node and Postgres apps for startups.', rate_type='monthly',
       rate_amount=1800, english_level='fluent', trust_score=50 where id=$1`,
      [devWorker],
    );
    await q(
      `update workers set headline='Secret shopify guru', city='Karachi', is_hidden=true,
       trust_score=90 where id=$1`,
      [hiddenWorker],
    );
    await q(
      `insert into worker_skills(worker_id, skill_id)
       select $1, id from skills where slug='inbox-management'`,
      [vaWorker],
    );
    await q(
      `insert into worker_skills(worker_id, skill_id) select $1, id from skills where slug='react'`,
      [devWorker],
    );
  });
});
afterAll(async () => {
  await h.close();
});

describe("search_workers", () => {
  it("full-text matches headline terms", async () => {
    const r = await search("anon", "virtual assistant");
    expect(r.items.some((i) => i.id === vaWorker)).toBe(true);
    expect(r.items.some((i) => i.id === devWorker)).toBe(false);
  });

  it("matches skill names via the weighted tsvector", async () => {
    const r = await search("anon", "react");
    expect(r.items.some((i) => i.id === devWorker)).toBe(true);
  });

  it("trgm fuzzy catches a typo'd city", async () => {
    const r = await search("anon", "Karchi"); // missing 'a'
    expect(r.items.some((i) => i.id === vaWorker)).toBe(true);
  });

  it("filters: vertical, city, minTrust, rate cap", async () => {
    const byVertical = await search("anon", "", { vertical: "development" });
    expect(byVertical.items.map((i) => i.id)).toEqual([devWorker]);

    const byCity = await search("anon", "", { city: "Karachi" });
    expect(byCity.items.some((i) => i.id === vaWorker)).toBe(true);
    expect(byCity.items.some((i) => i.id === devWorker)).toBe(false);

    const byTrust = await search("anon", "", { minTrust: 70 });
    expect(byTrust.items.map((i) => i.id)).toEqual([vaWorker]);

    const byRate = await search("anon", "", { rateType: "hourly", rateMax: 10 });
    expect(byRate.items.map((i) => i.id)).toEqual([vaWorker]);
  });

  it("RLS: anon NEVER sees hidden workers, even with a matching query", async () => {
    const r = await search("anon", "shopify guru");
    expect(r.items.some((i) => i.id === hiddenWorker)).toBe(false);
    const all = await search("anon", "");
    expect(all.items.some((i) => i.id === hiddenWorker)).toBe(false);
  });

  it("RLS: a suspended worker disappears from results", async () => {
    await h.asService((q) => q(`update workers set is_suspended=true where id=$1`, [devWorker]));
    const r = await search("anon", "");
    expect(r.items.some((i) => i.id === devWorker)).toBe(false);
    await h.asService((q) => q(`update workers set is_suspended=false where id=$1`, [devWorker]));
  });

  it("returns items with skills + vertical slugs and a correct total", async () => {
    const r = await search("anon", "", { vertical: "virtual-assistant" });
    expect(r.total).toBe(1);
    expect(r.items[0].skills).toContain("Inbox Management");
    expect(r.items[0].verticalSlugs).toContain("virtual-assistant");
  });

  it("pagination: limit + offset", async () => {
    const page1 = await search("anon", "", { limit: 1, offset: 0 });
    const page2 = await search("anon", "", { limit: 1, offset: 1 });
    expect(page1.items.length).toBe(1);
    expect(page2.items.length).toBe(1);
    expect(page1.items[0].id).not.toBe(page2.items[0].id);
  });
});
