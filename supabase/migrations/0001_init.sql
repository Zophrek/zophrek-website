-- 0001_init — schema. RLS policies are in 0002; functions/triggers in 0003.
-- Design notes:
--  * No raw CNIC/document columns anywhere (data minimization / PECA 2016). We store only KYC
--    DECISION + ref + non-sensitive biometric scores.
--  * Sensitive contact PII lives in its own table `worker_contacts`, gated by RLS to entitled
--    viewers (the worker, admins, and employers who have spent a contact). `workers` is public-safe.

create extension if not exists pg_trgm;

-- ---------- enums ----------
do $$ begin
  create type user_role as enum ('worker','employer','admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type rate_type as enum ('hourly','monthly');
exception when duplicate_object then null; end $$;
do $$ begin
  create type kyc_status as enum ('none','pending','approved','declined');
exception when duplicate_object then null; end $$;
do $$ begin
  create type sub_status as enum ('none','active','trialing','past_due','canceled','incomplete');
exception when duplicate_object then null; end $$;
do $$ begin
  create type plan_id as enum ('free','starter','pro','premium');
exception when duplicate_object then null; end $$;
do $$ begin
  create type english_level as enum ('basic','conversational','fluent','native');
exception when duplicate_object then null; end $$;

-- ---------- core identity ----------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'worker',
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists workers (
  id uuid primary key references profiles(id) on delete cascade,
  slug text unique,
  name text not null default '',
  headline text not null default '',
  city text,
  bio text,
  rate_type rate_type not null default 'hourly',
  rate_amount integer,
  availability text,
  english_level english_level,
  portfolio_links text[] not null default '{}',
  photo_path text,
  phone_verified boolean not null default false,
  email_verified boolean not null default false,
  -- identity / trust (set by service + admin only; guarded in 0003)
  trust_score integer not null default 0,
  trust_breakdown jsonb not null default '[]'::jsonb,
  kyc_status kyc_status not null default 'none',
  kyc_ref text,
  liveness_passed boolean not null default false,
  face_match_score numeric,
  device_risk_score numeric,
  face_dedup_group text,
  is_hidden boolean not null default false,
  is_flagged boolean not null default false,
  is_suspended boolean not null default false,
  search_tsv tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Sensitive direct-contact PII. Separate table so RLS can gate it independently of the public row.
create table if not exists worker_contacts (
  worker_id uuid primary key references workers(id) on delete cascade,
  contact_email text,
  phone text,
  whatsapp text,
  updated_at timestamptz not null default now()
);

create table if not exists employers (
  id uuid primary key references profiles(id) on delete cascade,
  company_name text not null default '',
  website text,
  stripe_customer_id text unique,
  min_trust_filter integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- skills ----------
create table if not exists skills (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  vertical_slug text not null
);
create table if not exists worker_skills (
  worker_id uuid not null references workers(id) on delete cascade,
  skill_id uuid not null references skills(id) on delete cascade,
  years integer,
  primary key (worker_id, skill_id)
);

-- ---------- billing ----------
-- One subscription row per employer (their current plan state, synced from Stripe webhooks).
create table if not exists subscriptions (
  employer_id uuid primary key references employers(id) on delete cascade,
  stripe_sub_id text,
  plan plan_id,
  status sub_status not null default 'none',
  current_period_start timestamptz,
  current_period_end timestamptz,
  contact_quota integer not null default 0,
  updated_at timestamptz not null default now()
);

-- Quota counter — the source of truth for enforcement, one row per (employer, period).
create table if not exists contact_usage (
  employer_id uuid not null references employers(id) on delete cascade,
  period_start timestamptz not null,
  period_end timestamptz not null,
  contacts_used integer not null default 0,
  primary key (employer_id, period_start)
);

-- One "spend" per worker per period. UNIQUE prevents double-charging for the same worker.
create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references employers(id) on delete cascade,
  worker_id uuid not null references workers(id) on delete cascade,
  period_start timestamptz not null,
  created_at timestamptz not null default now(),
  unique (employer_id, worker_id, period_start)
);

-- ---------- messaging ----------
create table if not exists threads (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references employers(id) on delete cascade,
  worker_id uuid not null references workers(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (employer_id, worker_id)
);
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references threads(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

-- ---------- reviews ----------
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  employer_id uuid not null references employers(id) on delete cascade,
  worker_id uuid not null references workers(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  body text,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (employer_id, worker_id)
);

-- ---------- anti-fraud + ops logs ----------
create table if not exists fraud_signals (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid references workers(id) on delete cascade,
  device_hash text,
  ip text,
  face_dedup_group text,
  risk jsonb not null default '{}'::jsonb,
  reason text,
  status text not null default 'open', -- open | reviewed | dismissed
  created_at timestamptz not null default now()
);
create table if not exists email_log (
  id uuid primary key default gen_random_uuid(),
  template text not null,
  to_email text not null,
  vars jsonb not null default '{}'::jsonb,
  provider text not null default 'mock',
  sent_at timestamptz not null default now()
);
create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references profiles(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- indexes ----------
create index if not exists workers_search_tsv_idx on workers using gin (search_tsv);
create index if not exists workers_headline_trgm_idx on workers using gin (headline gin_trgm_ops);
create index if not exists workers_city_trgm_idx on workers using gin (city gin_trgm_ops);
create index if not exists workers_trust_idx on workers (trust_score desc);
create index if not exists workers_flags_idx on workers (is_hidden, is_suspended);
create index if not exists worker_skills_skill_idx on worker_skills (skill_id);
create index if not exists skills_vertical_idx on skills (vertical_slug);
create index if not exists contacts_worker_idx on contacts (worker_id);
create index if not exists contacts_employer_period_idx on contacts (employer_id, period_start);
create index if not exists messages_thread_idx on messages (thread_id, created_at);
create index if not exists reviews_worker_idx on reviews (worker_id) where is_hidden = false;
create index if not exists fraud_status_idx on fraud_signals (status, created_at desc);
create index if not exists fraud_group_idx on fraud_signals (face_dedup_group);
