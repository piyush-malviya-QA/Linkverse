-- Server-side re-hosted preview thumbnails. SHIPPED DISABLED.
--
-- Signed CDN preview URLs (Instagram/Facebook fbcdn `oe`, CloudFront/S3
-- `Expires`) stop working after a few weeks (403 "URL signature expired").
-- The clients already re-scrape those themselves (Linkverse/utils/
-- refreshLinkImage.ts, extension/src/background/refreshImage.ts). This is the
-- server-side backstop for Pro users: the refresh-thumbnails edge function
-- copies each signed preview into the private `thumbnails` bucket while it is
-- still valid (re-scraping the page if it already lapsed), so there is always
-- a permanent copy.
--
-- It never writes to public.links: a server-side write to links.data would
-- stamp edited_at = now() (sync_stamp) and could win LWW over a concurrent
-- edit made on a device. Clients look the copy up in link_thumbnails instead.
--
-- To enable:
--   1. supabase secrets set THUMBNAILS_ENABLED=true REFRESH_THUMBNAILS_CRON_SECRET=<random>
--   2. store the same secret in Vault:
--        select vault.create_secret('<random>', 'refresh_thumbnails_cron_secret');
--   3. run the cron.schedule block at the bottom of this file
--   4. flip SERVER_THUMBNAILS_ENABLED in Linkverse/utils/serverThumbnail.ts and
--      extension/src/shared/supabaseConfig.ts

-- ── table ───────────────────────────────────────────────────────────────────
create table if not exists public.link_thumbnails (
  user_id uuid not null,
  link_id text not null,
  -- The image URL that was copied (the link's stored image, or a freshly
  -- scraped one if that had already expired).
  source_url text,
  storage_path text,
  -- When source_url's signature expires, if it has one.
  expires_at timestamptz,
  status text not null default 'pending' check (status in ('ok', 'failed', 'pending')),
  error text,
  refreshed_at timestamptz not null default now(),
  primary key (user_id, link_id),
  foreign key (user_id, link_id) references public.links (user_id, id) on delete cascade
);

alter table public.link_thumbnails enable row level security;

drop policy if exists "users read own thumbnails" on public.link_thumbnails;
create policy "users read own thumbnails" on public.link_thumbnails
  for select to authenticated using ((select auth.uid()) = user_id);
-- Writes only from the edge function (service role bypasses RLS).

-- ── storage ─────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbnails', 'thumbnails', false, 2097152,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
on conflict (id) do nothing;

-- Objects live at <user_id>/<link_id>.<ext>; owners read through signed URLs.
drop policy if exists "users read own thumbnail objects" on storage.objects;
create policy "users read own thumbnail objects" on storage.objects
  for select to authenticated
  using (bucket_id = 'thumbnails' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── helpers ─────────────────────────────────────────────────────────────────
-- Expiry encoded in a signed image URL, or null. Same rules as the clients'
-- imageExpiry.ts: fbcdn/cdninstagram `oe` is HEX unix seconds; otherwise a
-- decimal `Expires`. (S3 SigV4 URLs are left to the clients.)
create or replace function public.signed_url_expiry(url text)
returns timestamptz language plpgsql immutable set search_path = '' as $$
declare
  host text := lower(substring(url from '^https?://([^/:?#]+)'));
  oe text;
  expires text;
begin
  if host is null then return null; end if;
  if host ~ '(^|\.)(fbcdn\.net|cdninstagram\.com)$' then
    oe := substring(url from '[?&]oe=([0-9A-Fa-f]{1,15})(&|#|$)');
    if oe is null then return null; end if;
    return to_timestamp(('x' || lpad(oe, 16, '0'))::bit(64)::bigint);
  end if;
  expires := substring(url from '[?&]Expires=([0-9]{1,13})(&|#|$)');
  if expires is null then return null; end if;
  return to_timestamp(case when expires::bigint < 1e12 then expires::bigint else expires::bigint / 1000 end);
end;
$$;

-- Links the edge function should (re)host, soonest-expiring first: live links
-- of active Pro users whose stored image is signed and has no current copy,
-- skipping ones that failed within the last 6h. Pass p_user/p_link to target
-- one link (the function's single-link mode).
create or replace function public.thumbnail_refresh_candidates(
  lim int default 50,
  p_user uuid default null,
  p_link text default null
)
returns table (user_id uuid, link_id text, url text, image text, image_expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.user_id, l.id, l.data->>'url', l.data->>'image', public.signed_url_expiry(l.data->>'image')
  from public.links l
  left join public.link_thumbnails t on t.user_id = l.user_id and t.link_id = l.id
  where l.deleted_at is null
    and coalesce(l.data->>'image', '') <> ''
    and public.signed_url_expiry(l.data->>'image') is not null
    and (p_user is null or l.user_id = p_user)
    and (p_link is null or l.id = p_link)
    -- Pro = active Paddle subscription or active manual grant, same as
    -- my_pro_subscription_id() but for an arbitrary user.
    and (
      exists (
        select 1
        from public.subscriptions s
        join public.customers c on c.customer_id = s.customer_id
        where c.user_id = l.user_id and s.subscription_status in ('active', 'trialing')
      )
      or exists (
        select 1 from public.pro_grants g
        where g.user_id = l.user_id and g.revoked_at is null
          and (g.expires_at is null or g.expires_at > now())
      )
    )
    and (
      t.link_id is null
      or (t.status = 'ok' and t.source_url is distinct from l.data->>'image'
          and t.refreshed_at < now() - interval '6 hours')
      or (t.status <> 'ok' and t.refreshed_at < now() - interval '6 hours')
    )
  order by public.signed_url_expiry(l.data->>'image') asc
  limit greatest(1, least(lim, 500));
$$;

revoke execute on function public.thumbnail_refresh_candidates(int, uuid, text) from public, anon, authenticated;
grant execute on function public.thumbnail_refresh_candidates(int, uuid, text) to service_role;

-- ── schedule (DISABLED) ─────────────────────────────────────────────────────
-- Uncomment and run once the secrets above are set.
--
-- select cron.schedule(
--   'refresh-thumbnails-daily',
--   '30 3 * * *',
--   $cron$
--   select net.http_post(
--     url := 'https://wiydzctrxqkwasmbouzt.supabase.co/functions/v1/refresh-thumbnails',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer ' || (
--         select decrypted_secret from vault.decrypted_secrets
--         where name = 'refresh_thumbnails_cron_secret'
--       )
--     ),
--     body := '{"mode": "cron"}'::jsonb,
--     timeout_milliseconds := 150000
--   );
--   $cron$
-- );
