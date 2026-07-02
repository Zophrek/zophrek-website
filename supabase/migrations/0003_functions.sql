-- 0003_functions — triggers + the paywall/quota enforcer + search.

-- ---------- updated_at ----------
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;

create trigger trg_workers_updated before update on workers
  for each row execute function set_updated_at();
create trigger trg_worker_contacts_updated before update on worker_contacts
  for each row execute function set_updated_at();
create trigger trg_subscriptions_updated before update on subscriptions
  for each row execute function set_updated_at();

-- ---------- new user → profile + role row ----------
-- Only 'worker'|'employer' are honored from client metadata; 'admin' can NEVER be self-assigned
-- (admins are promoted via service_role only). This closes a privilege-escalation hole.
create or replace function handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  v_role user_role;
  v_name text;
  v_base text;
  v_slug text;
begin
  v_role := case when (new.raw_user_meta_data->>'role') in ('worker','employer')
                 then (new.raw_user_meta_data->>'role')::user_role else 'worker' end;
  v_name := coalesce(nullif(new.raw_user_meta_data->>'full_name',''),
                     split_part(coalesce(new.email,'user'),'@',1));

  insert into profiles(id, role, full_name) values (new.id, v_role, v_name)
    on conflict (id) do nothing;

  if v_role = 'worker' then
    v_base := trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g'));
    if v_base = '' then v_base := 'worker'; end if;
    v_slug := v_base || '-' || substr(replace(new.id::text,'-',''), 1, 8);
    insert into workers(id, name, slug, email_verified)
      values (new.id, v_name, v_slug, new.email_confirmed_at is not null)
      on conflict (id) do nothing;
    insert into worker_contacts(worker_id, contact_email)
      values (new.id, new.email) on conflict (worker_id) do nothing;
  elsif v_role = 'employer' then
    insert into employers(id, company_name)
      values (new.id, coalesce(nullif(new.raw_user_meta_data->>'company_name',''), v_name))
      on conflict (id) do nothing;
  end if;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------- column protection (defense in depth beside RLS) ----------
create or replace function acting_is_privileged() returns boolean language sql stable as $$
  select public.is_admin()
      or current_user in ('postgres','service_role','supabase_admin','supabase_auth_admin');
$$;

create or replace function protect_profile_role() returns trigger language plpgsql as $$
begin
  if not acting_is_privileged() then new.role := old.role; end if;
  return new;
end; $$;
create trigger trg_protect_profile before update on profiles
  for each row execute function protect_profile_role();

create or replace function protect_worker_columns() returns trigger language plpgsql as $$
begin
  if acting_is_privileged() then return new; end if;
  -- A worker may edit their public profile + hide themselves, but NOT their trust/KYC/moderation state.
  new.trust_score := old.trust_score;
  new.trust_breakdown := old.trust_breakdown;
  new.kyc_status := old.kyc_status;
  new.kyc_ref := old.kyc_ref;
  new.liveness_passed := old.liveness_passed;
  new.face_match_score := old.face_match_score;
  new.device_risk_score := old.device_risk_score;
  new.face_dedup_group := old.face_dedup_group;
  new.is_flagged := old.is_flagged;
  new.is_suspended := old.is_suspended;
  new.slug := old.slug;
  new.email_verified := old.email_verified;
  new.phone_verified := old.phone_verified;
  return new;
end; $$;
create trigger trg_protect_worker before update on workers
  for each row execute function protect_worker_columns();

create or replace function protect_employer_columns() returns trigger language plpgsql as $$
begin
  if not acting_is_privileged() then new.stripe_customer_id := old.stripe_customer_id; end if;
  return new;
end; $$;
create trigger trg_protect_employer before update on employers
  for each row execute function protect_employer_columns();

-- ---------- search_tsv maintenance ----------
create or replace function worker_tsv(p_worker_id uuid) returns tsvector language sql stable as $$
  select setweight(to_tsvector('english', coalesce(w.headline,'')), 'A')
      || setweight(to_tsvector('english', coalesce(w.name,'')), 'A')
      || setweight(to_tsvector('english',
           coalesce((select string_agg(s.name,' ') from worker_skills ws
                     join skills s on s.id = ws.skill_id where ws.worker_id = w.id),'')), 'B')
      || setweight(to_tsvector('english', coalesce(w.city,'')), 'C')
      || setweight(to_tsvector('english', coalesce(w.bio,'')), 'D')
  from workers w where w.id = p_worker_id;
$$;

create or replace function refresh_worker_search() returns trigger language plpgsql as $$
declare wid uuid;
begin
  if TG_TABLE_NAME = 'workers' then
    new.search_tsv :=
        setweight(to_tsvector('english', coalesce(new.headline,'')), 'A')
     || setweight(to_tsvector('english', coalesce(new.name,'')), 'A')
     || setweight(to_tsvector('english',
          coalesce((select string_agg(s.name,' ') from worker_skills ws
                    join skills s on s.id = ws.skill_id where ws.worker_id = new.id),'')), 'B')
     || setweight(to_tsvector('english', coalesce(new.city,'')), 'C')
     || setweight(to_tsvector('english', coalesce(new.bio,'')), 'D');
    return new;
  else
    wid := coalesce(new.worker_id, old.worker_id);
    update workers set search_tsv = worker_tsv(wid) where id = wid;
    return coalesce(new, old);
  end if;
end; $$;

create trigger trg_workers_tsv before insert or update of headline, name, city, bio on workers
  for each row execute function refresh_worker_search();
create trigger trg_worker_skills_tsv after insert or delete on worker_skills
  for each row execute function refresh_worker_search();

-- =====================================================================================
-- open_contact(worker) — THE paywall + quota enforcer. SECURITY DEFINER so it (and only it) may
-- insert into contacts/threads/contact_usage (those tables have no user INSERT policy). Atomic:
-- checks active subscription + current period, locks the usage row, checks quota, increments, and
-- records the contact + thread — all in one transaction. Idempotent per (employer, worker, period):
-- re-opening an already-contacted worker in the same period does NOT spend again.
-- Raises with SQLSTATE 'P0001' on any paywall failure; the app maps that to a 402/403.
create or replace function open_contact(p_worker_id uuid) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  v_employer uuid := auth.uid();
  v_sub subscriptions%rowtype;
  v_now timestamptz := now();
  v_used integer;
  v_thread_id uuid;
  v_hidden boolean;
  v_suspended boolean;
begin
  if v_employer is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from employers where id = v_employer) then
    raise exception 'caller is not an employer' using errcode = '42501';
  end if;

  select is_hidden, is_suspended into v_hidden, v_suspended from workers where id = p_worker_id;
  if not found then raise exception 'worker not found' using errcode = 'P0002'; end if;
  if v_suspended then raise exception 'worker unavailable' using errcode = 'P0001'; end if;

  select * into v_sub from subscriptions where employer_id = v_employer;
  if not found or v_sub.status not in ('active','trialing') then
    raise exception 'no active subscription' using errcode = 'P0001';
  end if;
  if v_sub.current_period_start is null or v_sub.current_period_end is null
     or v_now < v_sub.current_period_start or v_now >= v_sub.current_period_end then
    raise exception 'subscription period lapsed' using errcode = 'P0001';
  end if;

  -- Idempotent: already contacted this worker this period → return existing thread, no new spend.
  if exists (
    select 1 from contacts
    where employer_id = v_employer and worker_id = p_worker_id
      and period_start = v_sub.current_period_start
  ) then
    select id into v_thread_id from threads
      where employer_id = v_employer and worker_id = p_worker_id;
    if v_thread_id is null then
      insert into threads(employer_id, worker_id) values (v_employer, p_worker_id)
        returning id into v_thread_id;
    end if;
    return v_thread_id;
  end if;

  -- Ensure + lock the period usage row (serializes concurrent spends → no over-quota race).
  insert into contact_usage(employer_id, period_start, period_end, contacts_used)
    values (v_employer, v_sub.current_period_start, v_sub.current_period_end, 0)
    on conflict (employer_id, period_start) do nothing;
  select contacts_used into v_used from contact_usage
    where employer_id = v_employer and period_start = v_sub.current_period_start
    for update;

  if v_used >= v_sub.contact_quota then
    raise exception 'contact quota exhausted' using errcode = 'P0001';
  end if;

  update contact_usage set contacts_used = contacts_used + 1
    where employer_id = v_employer and period_start = v_sub.current_period_start;
  insert into contacts(employer_id, worker_id, period_start)
    values (v_employer, p_worker_id, v_sub.current_period_start);

  select id into v_thread_id from threads
    where employer_id = v_employer and worker_id = p_worker_id;
  if v_thread_id is null then
    insert into threads(employer_id, worker_id) values (v_employer, p_worker_id)
      returning id into v_thread_id;
  end if;
  return v_thread_id;
end; $$;

grant execute on function open_contact(uuid) to authenticated;

-- =====================================================================================
-- search_workers — Postgres FTS (weighted tsvector) + pg_trgm fuzzy fallback + filters.
-- SECURITY INVOKER: RLS on `workers` applies, so anon/employers only ever see public
-- (non-hidden, non-suspended) workers. Returns { items, total } as jsonb.
create or replace function public.search_workers(
  q text default '',
  p_vertical text default null,
  p_skill text default null,
  p_city text default null,
  p_min_trust int default 0,
  p_english text default null,
  p_rate_type text default null,
  p_rate_max numeric default null,
  p_limit int default 20,
  p_offset int default 0
) returns jsonb language sql stable as $$
  with base as (
    select w.*
    from workers w
    where coalesce(p_min_trust,0) <= w.trust_score
      and (p_city is null or w.city = p_city)
      and (p_english is null or w.english_level::text = p_english)
      and (p_rate_type is null or w.rate_type::text = p_rate_type)
      and (p_rate_max is null or w.rate_amount is null or w.rate_amount <= p_rate_max)
      and (p_vertical is null or exists (
            select 1 from worker_skills ws join skills s on s.id = ws.skill_id
            where ws.worker_id = w.id and s.vertical_slug = p_vertical))
      and (p_skill is null or exists (
            select 1 from worker_skills ws join skills s on s.id = ws.skill_id
            where ws.worker_id = w.id and s.slug = p_skill))
      and (
            coalesce(q,'') = ''
            or w.search_tsv @@ plainto_tsquery('english', q)
            or (w.headline % q) or (coalesce(w.city,'') % q) or (w.name % q)
          )
  ),
  ranked as (
    select b.*,
      case when coalesce(q,'') = '' then 0
           else ts_rank(coalesce(b.search_tsv, ''::tsvector), plainto_tsquery('english', q)) end as rank
    from base b
    order by rank desc, b.trust_score desc, b.created_at desc
    limit greatest(coalesce(p_limit,20), 0) offset greatest(coalesce(p_offset,0), 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from base),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'slug', r.slug, 'headline', r.headline, 'name', r.name,
        'city', r.city, 'bio', r.bio,
        'rateType', r.rate_type::text, 'rateAmount', r.rate_amount,
        'trustScore', r.trust_score, 'englishLevel', r.english_level::text,
        'kycStatus', r.kyc_status::text, 'isHidden', r.is_hidden,
        'skills', coalesce((select jsonb_agg(s.name order by s.name)
                   from worker_skills ws join skills s on s.id = ws.skill_id
                   where ws.worker_id = r.id), '[]'::jsonb),
        'verticalSlugs', coalesce((select jsonb_agg(distinct s.vertical_slug)
                   from worker_skills ws join skills s on s.id = ws.skill_id
                   where ws.worker_id = r.id), '[]'::jsonb)
      )) from ranked r
    ), '[]'::jsonb)
  );
$$;

grant execute on function public.search_workers(text,text,text,text,int,text,text,numeric,int,int)
  to anon, authenticated;
