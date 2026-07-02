import type { Harness } from "@/tests/helpers/pg";

const DAY = 86_400_000;

/** Insert/replace a subscription for an employer (as service_role, like the Stripe webhook does). */
export async function subscribe(
  h: Harness,
  employerId: string,
  opts?: {
    plan?: string;
    status?: string;
    quota?: number;
    startOffsetDays?: number;
    endOffsetDays?: number;
  },
) {
  const {
    plan = "starter",
    status = "active",
    quota = 30,
    startOffsetDays = -1,
    endOffsetDays = 29,
  } = opts ?? {};
  const now = Date.now();
  const start = new Date(now + startOffsetDays * DAY).toISOString();
  const end = new Date(now + endOffsetDays * DAY).toISOString();
  await h.asService((q) =>
    q(
      `insert into subscriptions(employer_id, plan, status, current_period_start, current_period_end, contact_quota)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (employer_id) do update set
         plan = excluded.plan, status = excluded.status,
         current_period_start = excluded.current_period_start,
         current_period_end = excluded.current_period_end,
         contact_quota = excluded.contact_quota`,
      [employerId, plan, status, start, end, quota],
    ),
  );
  return { start, end };
}

/** Call open_contact as the employer. Returns the thread id, or throws the SQL error. */
export async function openContact(h: Harness, employerId: string, workerId: string): Promise<string> {
  const rows = await h.asUser(employerId, (q) =>
    q(`select open_contact($1) as thread_id`, [workerId]),
  );
  return rows[0].thread_id as string;
}

/** Current contacts_used for an employer's active period. */
export async function contactsUsed(h: Harness, employerId: string): Promise<number> {
  const rows = await h.raw(
    `select coalesce(max(contacts_used),0) as used from contact_usage where employer_id=$1`,
    [employerId],
  );
  return Number(rows[0].used);
}
