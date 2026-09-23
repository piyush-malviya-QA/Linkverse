-- Sync hardening, part 1 (additive; old clients keep working).
--
-- * edited_at: when the record was last edited on a device (conflict clock).
--   updated_at stays server-stamped and is only the pull cursor.
-- * No-op writes (identical data/deleted_at/edited_at) are skipped entirely:
--   no cursor bump, no realtime event, no push wake.
-- * sync_push: LWW on edited_at, returns server truth for every id sent.
-- * sync_pull: both tables in one round trip on the (updated_at, id) keyset.
-- * Tombstones are kept (no reaping) so a stale device can never resurrect or
--   miss a delete.

-- ── edited_at ────────────────────────────────────────────────────────────────
alter table public.links add column if not exists edited_at timestamptz;
alter table public.collections add column if not exists edited_at timestamptz;

-- Backfill without firing any user trigger (would bump every updated_at and
-- fire one sync-notify webhook per row).
alter table public.links disable trigger user;
alter table public.collections disable trigger user;
update public.links set edited_at = updated_at where edited_at is null;
update public.collections set edited_at = updated_at where edited_at is null;
alter table public.links enable trigger user;
alter table public.collections enable trigger user;

alter table public.links alter column edited_at set default now(), alter column edited_at set not null;
alter table public.collections alter column edited_at set default now(), alter column edited_at set not null;

-- ── stamping trigger ────────────────────────────────────────────────────────
create or replace function public.sync_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.updated_at := now();
    if new.edited_at is null then new.edited_at := now(); end if;
    return new;
  end if;

  if new.data is not distinct from old.data
     and new.deleted_at is not distinct from old.deleted_at
     and new.edited_at is not distinct from old.edited_at then
    return null;
  end if;

  -- Writer didn't supply an edit time (pre-edited_at client): the upload is
  -- the edit, same as the old behaviour.
  if new.edited_at is not distinct from old.edited_at then
    new.edited_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists links_touch_updated_at on public.links;
drop trigger if exists collections_touch_updated_at on public.collections;
create trigger links_sync_stamp before insert or update on public.links
  for each row execute function public.sync_stamp();
create trigger collections_sync_stamp before insert or update on public.collections
  for each row execute function public.sync_stamp();
drop function if exists public.touch_updated_at();

-- ── sync_push ───────────────────────────────────────────────────────────────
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

-- ── sync_pull ───────────────────────────────────────────────────────────────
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

-- ── tombstones: keep, never reap ─────────────────────────────────────────────
do $$
begin
  if exists (select 1 from cron.job where jobname = 'reap-tombstones-daily') then
    perform cron.unschedule('reap-tombstones-daily');
  end if;
end $$;
drop function if exists public.reap_tombstones();

-- ── hygiene ─────────────────────────────────────────────────────────────────
alter policy "users manage own links" on public.links to authenticated;
alter policy "users manage own collections" on public.collections to authenticated;
alter policy "users manage own push tokens" on public.push_tokens to authenticated;

drop index if exists public.links_user_updated_idx;
drop index if exists public.collections_user_updated_idx;
