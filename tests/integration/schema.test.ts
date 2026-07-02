import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHarness, type Harness } from "@/tests/helpers/pg";

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});

describe("migrations apply in PGlite", () => {
  it("creates the expected tables", async () => {
    const rows = await h.raw(
      `select table_name from information_schema.tables where table_schema='public' order by table_name`,
    );
    const names = rows.map((r) => r.table_name);
    for (const t of [
      "profiles",
      "workers",
      "worker_contacts",
      "employers",
      "skills",
      "worker_skills",
      "subscriptions",
      "contact_usage",
      "contacts",
      "threads",
      "messages",
      "reviews",
      "fraud_signals",
      "email_log",
      "audit_log",
    ]) {
      expect(names).toContain(t);
    }
  });

  it("creating an auth user fires handle_new_user → profile + worker + contact row", async () => {
    const id = await h.createUser({ email: "w1@example.com", role: "worker", fullName: "Ali Khan" });
    const profile = await h.raw(`select role, full_name from profiles where id=$1`, [id]);
    expect(profile[0].role).toBe("worker");
    const worker = await h.raw(`select slug, name from workers where id=$1`, [id]);
    expect(worker[0].name).toBe("Ali Khan");
    expect(String(worker[0].slug)).toContain("ali-khan");
    const contact = await h.raw(`select contact_email from worker_contacts where worker_id=$1`, [id]);
    expect(contact[0].contact_email).toBe("w1@example.com");
  });

  it("employer signup creates an employer row", async () => {
    const id = await h.createUser({
      email: "e1@example.com",
      role: "employer",
      companyName: "Acme Co",
    });
    const emp = await h.raw(`select company_name from employers where id=$1`, [id]);
    expect(emp[0].company_name).toBe("Acme Co");
  });

  it("a client cannot self-assign admin via metadata (privilege escalation blocked)", async () => {
    const id = await h.createUser({ email: "sneaky@example.com", role: "admin" as never });
    // createUser promotes 'admin' explicitly via service; but the TRIGGER alone must NOT.
    // Simulate a raw signup with role=admin metadata and confirm the trigger forced 'worker'.
    const rawId = (
      await h.raw(
        `insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at)
         values (gen_random_uuid(),'attacker@example.com','{"role":"admin"}'::jsonb, now())
         returning id`,
      )
    )[0].id as string;
    const role = (await h.raw(`select role from profiles where id=$1`, [rawId]))[0].role;
    expect(role).toBe("worker"); // trigger refused to honor admin
    expect(id).toBeTruthy();
  });
});
