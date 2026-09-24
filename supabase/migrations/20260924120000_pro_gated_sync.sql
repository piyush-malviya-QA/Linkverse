-- Sync is a Pro feature.
--
-- Free: links live only on the device. Nothing may be written to links,
-- collections, device_sync_state or push_tokens.
-- Pro: sync runs only after the user has accepted the storage notice
-- ("With Pro, your links are stored on our servers…") for their current
-- subscription.
--
-- The clients gate every sync path too, but this migration is the actual
-- guarantee: a Free (or not-yet-consented) account cannot write synced data,
-- whatever client version it runs.
--
-- Reads and deletes of a user's own rows stay open to that user whatever the
-- plan, so someone who left Pro (or a pre-Pro tester whose rows were synced
-- before this change) can still download and then delete the server copy.

-- ── consent ─────────────────────────────────────────────────────────────────
-- One row per account. Consent is bound to the Paddle subscription it was
-- given under: a new subscription after a lapse has a new id, so the notice
-- is shown again before anything is uploaded.
create table if not exists public.sync_consents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  subscription_id text not null,
  notice_version int not null,
  accepted_at timestamptz not null default now()
);

alter table public.sync_consents enable row level security;

drop policy if exists "users read own sync consent" on public.sync_consents;
create policy "users read own sync consent" on public.sync_consents
  for select to authenticated using ((select auth.uid()) = user_id);
-- Writes only through accept_sync_consent() / delete_my_cloud_data().

-- ── entitlement helpers ─────────────────────────────────────────────────────
-- The caller's active Pro subscription id, or null. Same statuses the clients
-- treat as Pro (SubscriptionProvider / AccountSettings).
create or replace function public.my_pro_subscription_id()
returns text language sql stable security definer set search_path = '' as $$
  select s.subscription_id
  from public.subscriptions s
  join public.customers c on c.customer_id = s.customer_id
  where c.user_id = auth.uid()
    and s.subscription_status in ('active', 'trialing')
  order by s.updated_at desc
  limit 1;
$$;

-- True when the caller may sync: active Pro AND consent given for that
-- subscription.
create or replace function public.can_sync()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.sync_consents sc
    where sc.user_id = auth.uid()
      and sc.subscription_id = public.my_pro_subscription_id()
  );
$$;

-- What the clients need to decide whether to sync and which notice to show.
create or replace function public.get_sync_access()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sub_id text;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  sub_id := public.my_pro_subscription_id();
  return jsonb_build_object(
    'entitled', sub_id is not null,
    'consented', sub_id is not null and exists (
      select 1 from public.sync_consents sc where sc.user_id = uid and sc.subscription_id = sub_id),
    'has_cloud_data',
      exists (select 1 from public.links where user_id = uid)
      or exists (select 1 from public.collections where user_id = uid)
      or exists (select 1 from public.device_sync_state where user_id = uid)
      or exists (select 1 from public.push_tokens where user_id = uid)
  );
end;
$$;

-- Record that the user accepted the storage notice. Only possible while Pro.
create or replace function public.accept_sync_consent(p_notice_version int)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sub_id text;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  sub_id := public.my_pro_subscription_id();
  if sub_id is null then
    raise exception 'sync requires an active LinkVerse Pro subscription' using errcode = '42501';
  end if;
  insert into public.sync_consents (user_id, subscription_id, notice_version, accepted_at)
  values (uid, sub_id, p_notice_version, now())
  on conflict (user_id) do update
    set subscription_id = excluded.subscription_id,
        notice_version = excluded.notice_version,
        accepted_at = excluded.accepted_at;
  return public.get_sync_access();
end;
$$;

-- Delete everything this account has on our servers (links, collections,
-- device heartbeats, push tokens) and withdraw sync consent, so no device
-- re-uploads until the user opts in again. Returns the number of links and
-- collections removed.
create or replace function public.delete_my_cloud_data()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n_links int;
  n_cols int;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  delete from public.sync_consents where user_id = uid;
  delete from public.links where user_id = uid;
  get diagnostics n_links = row_count;
  delete from public.collections where user_id = uid;
  get diagnostics n_cols = row_count;
  delete from public.device_sync_state where user_id = uid;
  delete from public.push_tokens where user_id = uid;
  return jsonb_build_object('links', n_links, 'collections', n_cols);
end;
$$;

revoke execute on function public.my_pro_subscription_id() from public, anon;
revoke execute on function public.can_sync() from public, anon;
revoke execute on function public.get_sync_access() from public, anon;
revoke execute on function public.accept_sync_consent(int) from public, anon;
revoke execute on function public.delete_my_cloud_data() from public, anon;
grant execute on function public.my_pro_subscription_id() to authenticated;
grant execute on function public.can_sync() to authenticated;
grant execute on function public.get_sync_access() to authenticated;
grant execute on function public.accept_sync_consent(int) to authenticated;
grant execute on function public.delete_my_cloud_data() to authenticated;

-- ── RLS: owner may read and delete; only a syncing account may write ────────
-- Replaces the FOR ALL owner policies. `(select public.can_sync())` is
-- evaluated once per statement, not per row.
do $$
declare
  t text;
begin
  foreach t in array array['links', 'collections', 'device_sync_state', 'push_tokens'] loop
    execute format('drop policy if exists "users manage own links" on public.%I', t);
    execute format('drop policy if exists "users manage own collections" on public.%I', t);
    execute format('drop policy if exists "users manage own device sync state" on public.%I', t);
    execute format('drop policy if exists "users manage own push tokens" on public.%I', t);
    execute format('drop policy if exists "owner reads" on public.%I', t);
    execute format('drop policy if exists "owner deletes" on public.%I', t);
    execute format('drop policy if exists "syncing owner inserts" on public.%I', t);
    execute format('drop policy if exists "syncing owner updates" on public.%I', t);

    execute format($p$create policy "owner reads" on public.%I for select to authenticated
      using ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "owner deletes" on public.%I for delete to authenticated
      using ((select auth.uid()) = user_id)$p$, t);
    execute format($p$create policy "syncing owner inserts" on public.%I for insert to authenticated
      with check ((select auth.uid()) = user_id and (select public.can_sync()))$p$, t);
    execute format($p$create policy "syncing owner updates" on public.%I for update to authenticated
      using ((select auth.uid()) = user_id and (select public.can_sync()))
      with check ((select auth.uid()) = user_id and (select public.can_sync()))$p$, t);
  end loop;
end $$;

-- ── sync RPCs: fail fast with a clear error instead of an RLS violation ─────
-- Bodies are unchanged from 20260923081451 apart from the can_sync() gate.
create or replace function public.sync_push(p_table text, p_rows jsonb)
returns table (id text, data jsonb, updated_at timestamptz, deleted_at timestamptz, edited_at timestamptz)
language plpgsql security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not public.can_sync() then
    raise exception 'sync_not_allowed' using errcode = '42501',
      hint = 'Sync needs an active LinkVerse Pro subscription and accepted storage consent.';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'p_rows must be an array of at most 500 rows' using errcode = '22023';
  end if;

  if p_table = 'links' then
    insert into public.links as t (id, user_id, data, deleted_at, edited_at)
    select r.id, uid,
           case
             when r.data->>'collectionId' is not null and not exists (
               select 1 from public.collections c where c.user_id = uid and c.id = r.data->>'collectionId')
             then r.data - 'notificationId' - 'collectionId'
             else r.data - 'notificationId'
           end,
           r.deleted_at, coalesce(r.edited_at, now())
    from (
      select distinct on (x.id) x.*
      from jsonb_to_recordset(p_rows) as x(id text, data jsonb, deleted_at timestamptz, edited_at timestamptz)
      where x.id is not null and x.data is not null
      order by x.id, x.edited_at desc nulls last
    ) r
    on conflict (user_id, id) do update
      set data = excluded.data, deleted_at = excluded.deleted_at, edited_at = excluded.edited_at
      where (excluded.edited_at, excluded.deleted_at is not null, md5(excluded.data::text))
          > (t.edited_at, t.deleted_at is not null, md5(t.data::text));

    return query
      select l.id, l.data, l.updated_at, l.deleted_at, l.edited_at
      from public.links l
      where l.user_id = uid and l.id in (select e->>'id' from jsonb_array_elements(p_rows) e);

  elsif p_table = 'collections' then
    insert into public.collections as t (id, user_id, data, deleted_at, edited_at)
    select r.id, uid, r.data, r.deleted_at, coalesce(r.edited_at, now())
    from (
      select distinct on (x.id) x.*
      from jsonb_to_recordset(p_rows) as x(id text, data jsonb, deleted_at timestamptz, edited_at timestamptz)
      where x.id is not null and x.data is not null
      order by x.id, x.edited_at desc nulls last
    ) r
    on conflict (user_id, id) do update
      set data = excluded.data, deleted_at = excluded.deleted_at, edited_at = excluded.edited_at
      where (excluded.edited_at, excluded.deleted_at is not null, md5(excluded.data::text))
          > (t.edited_at, t.deleted_at is not null, md5(t.data::text));

    return query
      select c.id, c.data, c.updated_at, c.deleted_at, c.edited_at
      from public.collections c
      where c.user_id = uid and c.id in (select e->>'id' from jsonb_array_elements(p_rows) e);

  else
    raise exception 'unknown table %', p_table using errcode = '22023';
  end if;
end;
$$;

create or replace function public.sync_pull(p_cursor jsonb default '{}'::jsonb, p_limit int default 200)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  lim int := least(greatest(coalesce(p_limit, 200), 1), 500);
  l_ts timestamptz := coalesce((p_cursor->'links'->>'ts')::timestamptz, 'epoch'::timestamptz);
  l_id text := coalesce(p_cursor->'links'->>'id', '');
  c_ts timestamptz := coalesce((p_cursor->'collections'->>'ts')::timestamptz, 'epoch'::timestamptz);
  c_id text := coalesce(p_cursor->'collections'->>'id', '');
  out_links jsonb;
  out_cols jsonb;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not public.can_sync() then
    raise exception 'sync_not_allowed' using errcode = '42501',
      hint = 'Sync needs an active LinkVerse Pro subscription and accepted storage consent.';
  end if;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at, x.id), '[]'::jsonb) into out_links
  from (
    select l.id, l.data, l.updated_at, l.deleted_at, l.edited_at
    from public.links l
    where l.user_id = uid and (l.updated_at, l.id) > (l_ts, l_id)
    order by l.updated_at, l.id
    limit lim
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at, x.id), '[]'::jsonb) into out_cols
  from (
    select c.id, c.data, c.updated_at, c.deleted_at, c.edited_at
    from public.collections c
    where c.user_id = uid and (c.updated_at, c.id) > (c_ts, c_id)
    order by c.updated_at, c.id
    limit lim
  ) x;

  return jsonb_build_object('links', out_links, 'collections', out_cols, 'limit', lim, 'server_now', now());
end;
$$;

revoke execute on function public.sync_push(text, jsonb) from public, anon;
revoke execute on function public.sync_pull(jsonb, int) from public, anon;
grant execute on function public.sync_push(text, jsonb) to authenticated;
grant execute on function public.sync_pull(jsonb, int) to authenticated;

-- ── legacy data from before sync was Pro-only ───────────────────────────────
-- Accounts that never had a Paddle subscription but have rows from the
-- pre-Pro test builds. Not scheduled: run by hand, as service_role, once the
-- affected testers have had the notice period (see supabase/PRO_SYNC_MIGRATION.md).
-- Accounts that were Pro at some point are left alone: the privacy policy
-- keeps their server copy until they ask for it to be deleted.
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
