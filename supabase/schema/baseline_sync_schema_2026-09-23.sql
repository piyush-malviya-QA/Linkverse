-- Baseline of the sync schema as it existed in production (LinkVerse 2.0)
-- on 2026-09-23, reconstructed from the catalog. Idempotent so it is safe to
-- replay against the live project; it exists so the schema lives in git.

create table if not exists public.links (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  data jsonb not null default '{}'::jsonb,
  primary key (user_id, id)
);

create table if not exists public.collections (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  data jsonb not null default '{}'::jsonb,
  primary key (user_id, id)
);

create table if not exists public.device_sync_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  last_synced_at timestamptz not null default now(),
  device_name text,
  primary key (user_id, device_id)
);

create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null,
  platform text not null check (platform = any (array['ios'::text, 'android'::text])),
  device_id text,
  updated_at timestamptz default now(),
  created_at timestamptz default now(),
  unique (user_id, token)
);

create index if not exists links_user_updated_idx on public.links (user_id, updated_at);
create index if not exists links_user_updated_id_idx on public.links (user_id, updated_at, id);
create index if not exists collections_user_updated_idx on public.collections (user_id, updated_at);
create index if not exists collections_user_updated_id_idx on public.collections (user_id, updated_at, id);

alter table public.links enable row level security;
alter table public.collections enable row level security;
alter table public.device_sync_state enable row level security;
alter table public.push_tokens enable row level security;

do $$
begin
  if not exists (select 1 from pg_policy where polname = 'users manage own links') then
    create policy "users manage own links" on public.links
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policy where polname = 'users manage own collections') then
    create policy "users manage own collections" on public.collections
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policy where polname = 'users manage own device sync state') then
    create policy "users manage own device sync state" on public.device_sync_state to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
  if not exists (select 1 from pg_policy where polname = 'users manage own push tokens') then
    create policy "users manage own push tokens" on public.push_tokens
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  end if;
end $$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists links_touch_updated_at on public.links;
create trigger links_touch_updated_at before insert or update on public.links
  for each row execute function public.touch_updated_at();
drop trigger if exists collections_touch_updated_at on public.collections;
create trigger collections_touch_updated_at before insert or update on public.collections
  for each row execute function public.touch_updated_at();

create or replace function public.reap_tombstones()
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.links where deleted_at is not null and deleted_at < now() - interval '180 days';
  delete from public.collections where deleted_at is not null and deleted_at < now() - interval '180 days';
end;
$$;

-- Also present in production, managed outside SQL and not reproduced here:
--   * Database webhooks "sync-notify-link" / "sync-notify-collections"
--     (AFTER INSERT OR UPDATE FOR EACH ROW → supabase_functions.http_request
--     to /functions/v1/sync-notify). Replaced by the sync-notify statement-trigger migration.
--   * cron job "reap-tombstones-daily" at 0 3 * * * → select public.reap_tombstones();
--   * publication supabase_realtime includes public.links, public.collections.
