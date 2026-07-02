/**
 * RLS coverage for the rest of the model: profile isolation, protected identity columns, public
 * worker visibility + masking, contact-PII gating, messaging participation, review gating, and
 * admin-only logs.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { createHarness, type Harness } from "@/tests/helpers/pg";
import { subscribe, openContact } from "@/tests/helpers/factories";

let h: Harness;
let employer: string;
let employer2: string;
let worker: string;
let worker2: string;
let admin: string;

beforeAll(async () => {
  h = await createHarness();
});
afterAll(async () => {
  await h.close();
});
beforeEach(async () => {
  await h.reset();
  employer = await h.createUser({ email: "e1@x.com", role: "employer", companyName: "Acme" });
  employer2 = await h.createUser({ email: "e2@x.com", role: "employer", companyName: "Globex" });
  worker = await h.createUser({ email: "w1@x.com", role: "worker", fullName: "Worker One" });
  worker2 = await h.createUser({ email: "w2@x.com", role: "worker", fullName: "Worker Two" });
  admin = await h.createUser({ email: "admin@x.com", role: "admin" });
});

describe("profiles isolation", () => {
  it("a user sees only their own profile row", async () => {
    const rows = await h.asUser(worker, (q) => q(`select id from profiles`));
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe(worker);
  });
  it("an admin sees all profiles", async () => {
    const rows = await h.asUser(admin, (q) => q(`select id from profiles`));
    expect(rows.length).toBeGreaterThanOrEqual(5);
  });
});

describe("workers: ownership + protected identity columns", () => {
  it("a worker can edit their own public profile", async () => {
    const rows = await h.asUser(worker, (q) =>
      q(`update workers set headline=$1, city=$2 where id=$3 returning headline, city`, [
        "Senior VA",
        "Karachi",
        worker,
      ]),
    );
    expect(rows[0].headline).toBe("Senior VA");
    expect(rows[0].city).toBe("Karachi");
  });

  it("a worker CANNOT raise their own trust_score / unsuspend / unflag (trigger reverts)", async () => {
    const rows = await h.asUser(worker, (q) =>
      q(
        `update workers set trust_score=99, is_suspended=false, is_flagged=false, kyc_status='approved'
         where id=$1 returning trust_score, kyc_status`,
        [worker],
      ),
    );
    expect(Number(rows[0].trust_score)).toBe(0);
    expect(rows[0].kyc_status).toBe("none");
  });

  it("a worker cannot edit another worker's row (0 rows affected)", async () => {
    const rows = await h.asUser(worker, (q) =>
      q(`update workers set headline='hacked' where id=$1 returning id`, [worker2]),
    );
    expect(rows.length).toBe(0);
  });

  it("only service/admin can set trust + moderation state", async () => {
    await h.asService((q) =>
      q(`update workers set trust_score=80, kyc_status='approved' where id=$1`, [worker]),
    );
    const rows = await h.raw(`select trust_score, kyc_status from workers where id=$1`, [worker]);
    expect(Number(rows[0].trust_score)).toBe(80);
    expect(rows[0].kyc_status).toBe("approved");
  });
});

describe("public worker visibility", () => {
  it("anon sees non-hidden workers but not hidden/suspended ones", async () => {
    let rows = await h.asAnon((q) => q(`select id from workers order by id`));
    expect(rows.map((r) => r.id).sort()).toContain(worker);

    await h.asUser(worker, (q) => q(`update workers set is_hidden=true where id=$1`, [worker]));
    await h.asService((q) => q(`update workers set is_suspended=true where id=$1`, [worker2]));

    rows = await h.asAnon((q) => q(`select id from workers`));
    const ids = rows.map((r) => r.id);
    expect(ids).not.toContain(worker);
    expect(ids).not.toContain(worker2);
  });

  it("a hidden worker can still see their own row", async () => {
    await h.asUser(worker, (q) => q(`update workers set is_hidden=true where id=$1`, [worker]));
    const rows = await h.asUser(worker, (q) => q(`select id from workers where id=$1`, [worker]));
    expect(rows.length).toBe(1);
  });
});

describe("worker_contacts PII gating", () => {
  beforeEach(async () => {
    await h.asUser(worker, (q) =>
      q(`update worker_contacts set phone='+92300', whatsapp='+92300' where worker_id=$1`, [worker]),
    );
  });

  it("anon cannot read contact PII (no table privilege at all — strongest posture)", async () => {
    await expect(
      h.asAnon((q) => q(`select phone from worker_contacts where worker_id=$1`, [worker])),
    ).rejects.toThrow(/permission denied/i);
  });

  it("an employer WITHOUT a contact cannot read PII", async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
    const rows = await h.asUser(employer, (q) =>
      q(`select phone from worker_contacts where worker_id=$1`, [worker]),
    );
    expect(rows.length).toBe(0);
  });

  it("an employer WITH a spent contact can read PII; the worker sees their own", async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
    await openContact(h, employer, worker);
    const emp = await h.asUser(employer, (q) =>
      q(`select phone from worker_contacts where worker_id=$1`, [worker]),
    );
    expect(emp[0].phone).toBe("+92300");
    const own = await h.asUser(worker, (q) => q(`select phone from worker_contacts where worker_id=$1`, [worker]));
    expect(own[0].phone).toBe("+92300");
  });
});

describe("messaging participation", () => {
  beforeEach(async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
  });

  it("participants can exchange messages; outsiders cannot read or post", async () => {
    const threadId = await openContact(h, employer, worker);

    await h.asUser(employer, (q) =>
      q(`insert into messages(thread_id, sender_id, body) values ($1,$2,'Hi, available?')`, [
        threadId,
        employer,
      ]),
    );
    // worker replies
    await h.asUser(worker, (q) =>
      q(`insert into messages(thread_id, sender_id, body) values ($1,$2,'Yes!')`, [threadId, worker]),
    );
    const workerView = await h.asUser(worker, (q) =>
      q(`select body from messages where thread_id=$1 order by created_at`, [threadId]),
    );
    expect(workerView.map((r) => r.body)).toEqual(["Hi, available?", "Yes!"]);

    // an unrelated worker sees nothing and cannot post
    const outsider = await h.asUser(worker2, (q) =>
      q(`select body from messages where thread_id=$1`, [threadId]),
    );
    expect(outsider.length).toBe(0);
    await expect(
      h.asUser(worker2, (q) =>
        q(`insert into messages(thread_id, sender_id, body) values ($1,$2,'sneak')`, [
          threadId,
          worker2,
        ]),
      ),
    ).rejects.toThrow(/row-level security/i);

    // an unrelated employer cannot read the thread
    const otherEmp = await h.asUser(employer2, (q) =>
      q(`select id from threads where id=$1`, [threadId]),
    );
    expect(otherEmp.length).toBe(0);
  });
});

describe("reviews gating", () => {
  beforeEach(async () => {
    await subscribe(h, employer, { status: "active", quota: 5 });
  });

  it("only an employer with a prior contact may review", async () => {
    await openContact(h, employer, worker);
    await h.asUser(employer, (q) =>
      q(`insert into reviews(employer_id, worker_id, rating, body) values ($1,$2,5,'Great')`, [
        employer,
        worker,
      ]),
    );
    const rows = await h.raw(`select rating from reviews where worker_id=$1`, [worker]);
    expect(Number(rows[0].rating)).toBe(5);

    // employer2 never contacted this worker → refused
    await subscribe(h, employer2, { status: "active", quota: 5 });
    await expect(
      h.asUser(employer2, (q) =>
        q(`insert into reviews(employer_id, worker_id, rating) values ($1,$2,1)`, [
          employer2,
          worker,
        ]),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it("public sees non-hidden reviews; admin can hide them", async () => {
    await openContact(h, employer, worker);
    await h.asUser(employer, (q) =>
      q(`insert into reviews(employer_id, worker_id, rating, body) values ($1,$2,4,'Good')`, [
        employer,
        worker,
      ]),
    );
    let anon = await h.asAnon((q) => q(`select id from reviews where worker_id=$1`, [worker]));
    expect(anon.length).toBe(1);

    await h.asUser(admin, (q) => q(`update reviews set is_hidden=true where worker_id=$1`, [worker]));
    anon = await h.asAnon((q) => q(`select id from reviews where worker_id=$1`, [worker]));
    expect(anon.length).toBe(0);
  });
});

describe("admin-only logs", () => {
  beforeEach(async () => {
    await h.asService((q) =>
      q(`insert into fraud_signals(worker_id, reason, risk) values ($1,'test','{}'::jsonb)`, [worker]),
    );
    await h.asService((q) =>
      q(`insert into email_log(template, to_email) values ('worker_welcome','w1@x.com')`),
    );
    await h.asService((q) =>
      q(`insert into audit_log(admin_id, action) values ($1,'test')`, [admin]),
    );
  });

  it("a non-admin sees no fraud/email/audit rows", async () => {
    for (const t of ["fraud_signals", "email_log", "audit_log"]) {
      const rows = await h.asUser(employer, (q) => q(`select * from ${t}`));
      expect(rows.length, t).toBe(0);
    }
  });

  it("an admin sees them", async () => {
    for (const t of ["fraud_signals", "email_log", "audit_log"]) {
      const rows = await h.asUser(admin, (q) => q(`select * from ${t}`));
      expect(rows.length, t).toBeGreaterThanOrEqual(1);
    }
  });
});
