-- Manual Pro grants: give or take away Pro by hand, without Paddle.
--
-- Run from the Supabase SQL editor (service role):
--   select * from grant_pro('a@b.com');                                  -- forever
--   select * from grant_pro('a@b.com', now() + interval '30 days', 'tester');
--   select revoke_pro('a@b.com');                                        -- back to Free
--   select * from list_pro_users();
--
-- A grant counts exactly like an active Paddle subscription for the sync gate
-- (my_pro_subscription_id) and the Pro badge (get_my_subscription). Consent is
-- bound to 'grant:<id>', so a new grant shows the storage notice again.
-- revoke_pro only ends grants: a paying user's Pro is changed in Paddle.

create table if not exists public.pro_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  note text
);

create index if not exists pro_grants_user_idx on public.pro_grants (user_id);

alter table public.pro_grants enable row level security;

drop policy if exists "users read own pro grants" on public.pro_grants;
create policy "users read own pro grants" on public.pro_grants
  for select to authenticated using ((select auth.uid()) = user_id);
-- No write policies: grants are written by grant_pro / revoke_pro only.

-- Clients listen for grant changes on their realtime subscription channel.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pro_grants') then
    alter publication supabase_realtime add table public.pro_grants;
  end if;
end $$;

-- The caller's active manual grant, or null.
create or replace function public.my_active_pro_grant()
returns public.pro_grants language sql stable security definer set search_path = '' as $$
  select g.*
  from public.pro_grants g
  where g.user_id = auth.uid()
    and g.revoked_at is null
    and (g.expires_at is null or g.expires_at > now())
  order by g.granted_at desc
  limit 1;
$$;

-- Paid subscription first, else a manual grant.
create or replace function public.my_pro_subscription_id()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select s.subscription_id
     from public.subscriptions s
     join public.customers c on c.customer_id = s.customer_id
     where c.user_id = auth.uid()
       and s.subscription_status in ('active', 'trialing')
     order by s.updated_at desc
     limit 1),
    (select 'grant:' || g.id::text from public.my_active_pro_grant() g where g.id is not null)
  );
$$;

-- Same shape as before. Order: active Paddle subscription, then an active
-- grant (as a synthetic 'active' row), then the latest Paddle row of any status.
create or replace function public.get_my_subscription()
returns table (
  subscription_id text,
  subscription_status text,
  price_id text,
  product_id text,
  scheduled_change text
)
language sql stable security definer set search_path = public as $$
  select x.subscription_id, x.subscription_status, x.price_id, x.product_id, x.scheduled_change
  from (
    select s.subscription_id, s.subscription_status, s.price_id, s.product_id, s.scheduled_change,
           case when s.subscription_status in ('active', 'trialing') then 0 else 2 end as rank,
           s.updated_at as at
    from public.subscriptions s
    join public.customers c on c.customer_id = s.customer_id
    where c.user_id = auth.uid()
    union all
    select 'grant:' || g.id::text, 'active', null, 'manual_grant',
           case when g.expires_at is null then null else 'expires ' || g.expires_at::text end,
           1, g.granted_at
    from public.my_active_pro_grant() g
    where g.id is not null
  ) x
  order by x.rank, x.at desc
  limit 1;
$$;

revoke execute on function public.my_active_pro_grant() from public, anon;
grant execute on function public.my_active_pro_grant() to authenticated;
grant execute on function public.get_my_subscription() to authenticated;

-- ── admin (service role only) ──────────────────────────────────────────────

create or replace function public.grant_pro(p_email text, p_until timestamptz default null, p_note text default null)
returns public.pro_grants language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.find_user_id_by_email(p_email);
  g public.pro_grants;
begin
  if uid is null then
    raise exception 'no user with email %', p_email using errcode = 'P0002';
  end if;
  if p_until is not null and p_until <= now() then
    raise exception 'p_until must be in the future' using errcode = '22023';
  end if;
  update public.pro_grants set revoked_at = now()
    where user_id = uid and revoked_at is null and (expires_at is null or expires_at > now());
  insert into public.pro_grants (user_id, expires_at, note)
    values (uid, p_until, p_note)
    returning * into g;
  return g;
end;
$$;

create or replace function public.revoke_pro(p_email text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := public.find_user_id_by_email(p_email);
  n int;
  paid boolean;
begin
  if uid is null then
    raise exception 'no user with email %', p_email using errcode = 'P0002';
  end if;
  update public.pro_grants set revoked_at = now()
    where user_id = uid and revoked_at is null and (expires_at is null or expires_at > now());
  get diagnostics n = row_count;
  select exists (
    select 1 from public.subscriptions s
    join public.customers c on c.customer_id = s.customer_id
    where c.user_id = uid and s.subscription_status in ('active', 'trialing')) into paid;
  return jsonb_build_object(
    'grants_revoked', n,
    'still_pro_via_paddle', paid,
    'note', case when paid then 'User has a paid Paddle subscription; cancel it in Paddle to make them Free.' end);
end;
$$;

create or replace function public.list_pro_users()
returns table (email text, source text, status text, until timestamptz, note text)
language sql stable security definer set search_path = '' as $$
  select u.email::text, 'paddle', s.subscription_status, null::timestamptz, s.subscription_id
  from public.subscriptions s
  join public.customers c on c.customer_id = s.customer_id
  join auth.users u on u.id = c.user_id
  where s.subscription_status in ('active', 'trialing')
  union all
  select u.email::text, 'grant', 'active', g.expires_at, g.note
  from public.pro_grants g
  join auth.users u on u.id = g.user_id
  where g.revoked_at is null and (g.expires_at is null or g.expires_at > now())
  order by 1;
$$;

revoke execute on function public.grant_pro(text, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.revoke_pro(text) from public, anon, authenticated;
revoke execute on function public.list_pro_users() from public, anon, authenticated;
grant execute on function public.grant_pro(text, timestamptz, text) to service_role;
grant execute on function public.revoke_pro(text) to service_role;
grant execute on function public.list_pro_users() to service_role;

-- ── legacy purge: someone who was comped Pro counts as "was Pro" ────────────
create or replace function public.purge_never_pro_cloud_data(p_dry_run boolean default true)
returns table (user_id uuid, links bigint, collections bigint)
language plpgsql volatile security definer set search_path = '' as $$
begin
  create temp table _never_pro on commit drop as
    select u.id as uid
    from auth.users u
    where not exists (
      select 1 from public.subscriptions s
      join public.customers c on c.customer_id = s.customer_id
      where c.user_id = u.id)
    and not exists (select 1 from public.pro_grants g where g.user_id = u.id)
    and (exists (select 1 from public.links l where l.user_id = u.id)
         or exists (select 1 from public.collections c2 where c2.user_id = u.id)
         or exists (select 1 from public.device_sync_state d where d.user_id = u.id)
         or exists (select 1 from public.push_tokens p where p.user_id = u.id));

  return query
    select np.uid,
           (select count(*) from public.links l where l.user_id = np.uid),
           (select count(*) from public.collections c where c.user_id = np.uid)
    from _never_pro np;

  if not p_dry_run then
    delete from public.links l using _never_pro np where l.user_id = np.uid;
    delete from public.collections c using _never_pro np where c.user_id = np.uid;
    delete from public.device_sync_state d using _never_pro np where d.user_id = np.uid;
    delete from public.push_tokens p using _never_pro np where p.user_id = np.uid;
    delete from public.sync_consents sc using _never_pro np where sc.user_id = np.uid;
  end if;
end;
$$;

revoke execute on function public.purge_never_pro_cloud_data(boolean) from public, anon, authenticated;
grant execute on function public.purge_never_pro_cloud_data(boolean) to service_role;
