-- Sync hardening, part 2: replace the per-row "sync-notify" database webhooks.
--
-- Before: every inserted/updated row fired an HTTP call to the sync-notify edge
-- function (which then read push_tokens and called Expo). A 200-row push meant
-- 200 invocations, even for users with no push tokens, and the trigger
-- definition embedded a service_role JWT.
--
-- After: one statement-level trigger per table and event collects the owners
-- of the rows that really changed (sync_stamp drops no-op writes before they
-- reach the transition table), skips the sending device (x-device-id request
-- header), and posts silent pushes straight to Expo via pg_net, chunked at
-- Expo's 100-messages-per-request limit. Users without tokens cost nothing.

drop trigger if exists "sync-notify-link" on public.links;
drop trigger if exists "sync-notify-collections" on public.collections;

create or replace function public.sync_notify_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  headers_raw text := nullif(current_setting('request.headers', true), '');
  sender text := case when headers_raw is null then null else headers_raw::json->>'x-device-id' end;
  batch jsonb;
begin
  for batch in
    select jsonb_agg(m.msg)
    from (
      select jsonb_build_object(
               'to', pt.token,
               'data', jsonb_build_object('type', 'sync'),
               '_contentAvailable', true,
               'priority', 'high') as msg,
             (row_number() over () - 1) / 100 as grp
      from (select distinct user_id from changed_rows) u
      join public.push_tokens pt on pt.user_id = u.user_id
      where sender is null or pt.device_id is distinct from sender
    ) m
    group by m.grp
  loop
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := batch,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end loop;
  return null;
end;
$$;

revoke execute on function public.sync_notify_changed() from public, anon, authenticated;

drop trigger if exists links_sync_notify_ins on public.links;
drop trigger if exists links_sync_notify_upd on public.links;
drop trigger if exists collections_sync_notify_ins on public.collections;
drop trigger if exists collections_sync_notify_upd on public.collections;

create trigger links_sync_notify_ins after insert on public.links
  referencing new table as changed_rows for each statement execute function public.sync_notify_changed();
create trigger links_sync_notify_upd after update on public.links
  referencing new table as changed_rows for each statement execute function public.sync_notify_changed();
create trigger collections_sync_notify_ins after insert on public.collections
  referencing new table as changed_rows for each statement execute function public.sync_notify_changed();
create trigger collections_sync_notify_upd after update on public.collections
  referencing new table as changed_rows for each statement execute function public.sync_notify_changed();
