-- Sync hardening, part 3: one-off data repair. Applied after 20260923081451.

-- 1. Strip the device-local notificationId that older builds uploaded. Mobile
--    already ignores it on apply, so nobody needs to re-pull: bypass the
--    stamping trigger so neither updated_at nor edited_at moves.
alter table public.links disable trigger user;
update public.links set data = data - 'notificationId' where data ? 'notificationId';

-- 2. Orphan collectionId (the referenced collection doesn't exist server-side):
--    drop the reference and bump updated_at only, so devices re-pull the
--    corrected row without the repair winning LWW over a real pending edit.
update public.links l
set data = l.data - 'collectionId', updated_at = now()
where l.data->>'collectionId' is not null
  and not exists (
    select 1 from public.collections c
    where c.user_id = l.user_id and c.id = l.data->>'collectionId');
alter table public.links enable trigger user;

-- 3. Starter collections: the extension used to seed Reading/Work/Personal with
--    random ids next to the mobile app's fixed col_default_* set. For users who
--    have the mobile set, re-point links from the extension's "Reading" to
--    col_default_reading, then tombstone that "Reading" and any other empty
--    extension starter. Non-empty Work/Personal stay as ordinary collections.
--    Users without the mobile set are left alone. These go through the
--    stamping trigger on purpose: they are real edits that must propagate.
with ext_reading as (
  select c.user_id, c.id
  from public.collections c
  where c.deleted_at is null and c.id not like 'col_default_%' and c.data->>'name' = 'Reading'
    and exists (select 1 from public.collections d
                where d.user_id = c.user_id and d.id = 'col_default_reading' and d.deleted_at is null)
)
update public.links l
set data = jsonb_set(l.data, '{collectionId}', '"col_default_reading"'), edited_at = now()
from ext_reading e
where l.user_id = e.user_id and l.data->>'collectionId' = e.id;

update public.collections c
set deleted_at = now(), edited_at = now()
where c.deleted_at is null
  and c.id not like 'col_default_%'
  and c.data->>'name' in ('Reading', 'Work', 'Personal')
  and exists (select 1 from public.collections d
              where d.user_id = c.user_id and d.id = 'col_default_reading' and d.deleted_at is null)
  and not exists (select 1 from public.links l
                  where l.user_id = c.user_id and l.deleted_at is null and l.data->>'collectionId' = c.id);
