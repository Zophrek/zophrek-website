-- 0002_rls — Row Level Security. RLS is THE security boundary; every table is default-deny with
-- explicit policies. See docs/rls.md for the threat each policy defends against.
-- service_role bypasses RLS (used by webhook handlers / admin client / seed).

-- ---------- authz helper functions (SECURITY DEFINER to avoid RLS recursion) ----------
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_employer() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from employers where id = auth.uid());
$$;

-- Has the current employer already spent a contact on this worker (ever)? Gates contact PII + reviews.
create or replace function public.has_contact(p_worker_id uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from contacts where employer_id = auth.uid() and worker_id = p_worker_id
  );
$$;

grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_employer() to anon, authenticated;
grant execute on function public.has_contact(uuid) to anon, authenticated;

-- ---------- base grants (RLS still filters rows/actions) ----------
grant usage on schema public to anon, authenticated;
grant select on skills, worker_skills, workers, reviews to anon, authenticated;
grant select, insert, update, delete on
  profiles, workers, worker_contacts, worker_skills, employers, subscriptions,
  contact_usage, contacts, threads, messages, reviews
  to authenticated;
grant select on fraud_signals, email_log, audit_log to authenticated;

-- =====================================================================================
-- profiles
alter table profiles enable row level security;
create policy profiles_select on profiles for select
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on profiles for update
  using (id = auth.uid()) with check (id = auth.uid()); -- role change blocked by trigger (0003)

-- =====================================================================================
-- workers — public row visibility (non-hidden, non-suspended) + own + admin
alter table workers enable row level security;
create policy workers_select on workers for select
  using ((is_hidden = false and is_suspended = false) or id = auth.uid() or public.is_admin());
create policy workers_update on workers for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin()); -- protected cols enforced by trigger (0003)

-- worker_contacts — sensitive PII: worker, admin, or an employer who has spent a contact
alter table worker_contacts enable row level security;
create policy worker_contacts_select on worker_contacts for select
  using (worker_id = auth.uid() or public.is_admin() or public.has_contact(worker_id));
create policy worker_contacts_write on worker_contacts for all
  using (worker_id = auth.uid() or public.is_admin())
  with check (worker_id = auth.uid() or public.is_admin());

-- worker_skills — public read, worker/admin write
alter table worker_skills enable row level security;
create policy worker_skills_select on worker_skills for select using (true);
create policy worker_skills_write on worker_skills for all
  using (worker_id = auth.uid() or public.is_admin())
  with check (worker_id = auth.uid() or public.is_admin());

-- =====================================================================================
-- employers
alter table employers enable row level security;
create policy employers_select on employers for select
  using (id = auth.uid() or public.is_admin());
create policy employers_update on employers for update
  using (id = auth.uid()) with check (id = auth.uid()); -- stripe_customer_id protected by trigger

-- Minimal, non-sensitive projection of employers for messaging display (company name only).
-- security_invoker off → runs as owner, exposes ONLY these 3 columns (never stripe_customer_id).
create or replace view employer_public with (security_invoker = off) as
  select id, company_name, website from employers;
grant select on employer_public to authenticated;

-- =====================================================================================
-- subscriptions / contact_usage — read own; writes only via service_role / open_contact()
alter table subscriptions enable row level security;
create policy subscriptions_select on subscriptions for select
  using (employer_id = auth.uid() or public.is_admin());

alter table contact_usage enable row level security;
create policy contact_usage_select on contact_usage for select
  using (employer_id = auth.uid() or public.is_admin());

-- contacts — readable by either party; NO insert policy → only open_contact() (SECURITY DEFINER) writes
alter table contacts enable row level security;
create policy contacts_select on contacts for select
  using (employer_id = auth.uid() or worker_id = auth.uid() or public.is_admin());

-- =====================================================================================
-- threads — participants only; NO insert policy → only open_contact() creates threads
alter table threads enable row level security;
create policy threads_select on threads for select
  using (employer_id = auth.uid() or worker_id = auth.uid() or public.is_admin());

-- messages — participants read; participants insert their own; a worker may ALWAYS reply
alter table messages enable row level security;
create policy messages_select on messages for select
  using (
    public.is_admin() or exists (
      select 1 from threads t
      where t.id = messages.thread_id
        and (t.employer_id = auth.uid() or t.worker_id = auth.uid())
    )
  );
create policy messages_insert on messages for insert
  with check (
    sender_id = auth.uid() and exists (
      select 1 from threads t
      where t.id = messages.thread_id
        and (t.employer_id = auth.uid() or t.worker_id = auth.uid())
    )
  );
create policy messages_update on messages for update -- mark-as-read by a participant
  using (
    exists (
      select 1 from threads t
      where t.id = messages.thread_id
        and (t.employer_id = auth.uid() or t.worker_id = auth.uid())
    )
  );

-- =====================================================================================
-- reviews — public reads non-hidden; only an employer with a prior contact may insert
alter table reviews enable row level security;
create policy reviews_select on reviews for select
  using (is_hidden = false or employer_id = auth.uid() or public.is_admin());
create policy reviews_insert on reviews for insert
  with check (employer_id = auth.uid() and public.has_contact(worker_id));
create policy reviews_update on reviews for update
  using (employer_id = auth.uid() or public.is_admin())
  with check (employer_id = auth.uid() or public.is_admin());
create policy reviews_delete on reviews for delete
  using (employer_id = auth.uid() or public.is_admin());

-- =====================================================================================
-- skills — public read; writes via service_role only
alter table skills enable row level security;
create policy skills_select on skills for select using (true);

-- fraud_signals / email_log / audit_log — admin read only; writes via service_role
alter table fraud_signals enable row level security;
create policy fraud_select on fraud_signals for select using (public.is_admin());

alter table email_log enable row level security;
create policy email_log_select on email_log for select using (public.is_admin());

alter table audit_log enable row level security;
create policy audit_log_select on audit_log for select using (public.is_admin());
