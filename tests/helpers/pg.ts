/**
 * PGlite integration harness. Real Postgres 16 in-process (no Docker), with a minimal Supabase
 * "auth shim" (roles anon/authenticated/service_role, auth schema, auth.uid()/role()/jwt(),
 * auth.users) so our ACTUAL migrations apply unchanged and RLS behaves exactly as it will on
 * Supabase. Storage migration is skipped (needs the storage schema).
 *
 * Usage:
 *   const h = await createHarness();
 *   const empId = await h.createUser({ email, role: 'employer' });
 *   await h.asUser(empId, q => q('select ...'));   // runs as `authenticated` with jwt sub=empId
 *   await h.asAnon(q => q('select ...'));           // runs as `anon`
 *   await h.asService(q => q('insert ...'));        // bypasses RLS (webhook/admin/seed)
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "../../supabase/migrations");

const SUPABASE_SHIM = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;
  create role supabase_auth_admin nologin noinherit bypassrls;

  create schema if not exists auth;
  grant usage on schema auth to anon, authenticated, service_role;

  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    email_confirmed_at timestamptz,
    created_at timestamptz not null default now()
  );

  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create or replace function auth.role() returns text language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon')
  $$;
  create or replace function auth.email() returns text language sql stable as $$
    select nullif(current_setting('request.jwt.claim.email', true), '')
  $$;
  create or replace function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
  $$;
`;

export type Q = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

export interface Harness {
  db: PGlite;
  raw: Q; // superuser, bypasses RLS
  asAnon<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  asUser<T>(uid: string, fn: (q: Q) => Promise<T>): Promise<T>;
  asService<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  createUser(opts: {
    email: string;
    role?: "worker" | "employer" | "admin";
    fullName?: string;
    companyName?: string;
    confirmed?: boolean;
  }): Promise<string>;
  reset(): Promise<void>;
  close(): Promise<void>;
}

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql") && !f.includes("storage"))
    .sort();
}

export async function createHarness(): Promise<Harness> {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(SUPABASE_SHIM);
  for (const file of migrationFiles()) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    try {
      await db.exec(sql);
    } catch (e) {
      throw new Error(`Migration ${file} failed: ${(e as Error).message}`);
    }
  }

  // Supabase grants service_role full privileges on public by default; emulate that here so the
  // service-role path (webhooks / admin / seed) behaves as it will in production.
  await db.exec(`
    grant usage on schema public to service_role;
    grant all on all tables in schema public to service_role;
    grant all on all sequences in schema public to service_role;
    grant all on all functions in schema public to service_role;
  `);

  const raw: Q = async (sql, params = []) => (await db.query(sql, params)).rows as Record<string, unknown>[];

  async function withRole<T>(role: string, uid: string | null, fn: (q: Q) => Promise<T>): Promise<T> {
    await db.exec("begin");
    try {
      await db.exec(`set local role ${role}`);
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ""]);
      await db.query(`select set_config('request.jwt.claim.role', $1, true)`, [role]);
      const q: Q = async (sql, params = []) =>
        (await db.query(sql, params)).rows as Record<string, unknown>[];
      const result = await fn(q);
      await db.exec("commit");
      return result;
    } catch (e) {
      await db.exec("rollback");
      throw e;
    }
  }

  return {
    db,
    raw,
    asAnon: (fn) => withRole("anon", null, fn),
    asUser: (uid, fn) => withRole("authenticated", uid, fn),
    // service_role bypasses RLS; used for webhook/admin/seed writes.
    asService: (fn) => withRole("service_role", null, fn),

    async createUser({ email, role = "worker", fullName, companyName, confirmed = true }) {
      const id = randomUUID();
      const meta = JSON.stringify({
        role,
        ...(fullName ? { full_name: fullName } : {}),
        ...(companyName ? { company_name: companyName } : {}),
      });
      await db.query(
        `insert into auth.users(id, email, raw_user_meta_data, email_confirmed_at)
         values ($1, $2, $3::jsonb, $4)`,
        [id, email, meta, confirmed ? new Date().toISOString() : null],
      );
      // 'admin' can't be self-assigned via metadata (trigger forces worker); promote explicitly.
      if (role === "admin") {
        await db.query(`update profiles set role = 'admin' where id = $1`, [id]);
      }
      return id;
    },

    async reset() {
      await db.exec(`truncate auth.users, skills restart identity cascade;`);
    },

    async close() {
      await db.close();
    },
  };
}
