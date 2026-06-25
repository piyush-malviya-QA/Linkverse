-- Audit trail for auth confirmation-lifecycle events.
-- Captures data GoTrue discards (issued/consumed tokens, confirmation timing)
-- without ever storing the raw secret tokens themselves.

create table if not exists public.auth_audit_events (
  id          bigint generated always as identity primary key,
  event_type  text        not null,
  user_id     uuid        references auth.users (id) on delete set null,
  email       text,
  occurred_at timestamptz not null default now(),
  detail      jsonb       not null default '{}'::jsonb
);

create index if not exists auth_audit_events_user_id_idx    on public.auth_audit_events (user_id);
create index if not exists auth_audit_events_event_type_idx on public.auth_audit_events (event_type);
create index if not exists auth_audit_events_occurred_at_idx on public.auth_audit_events (occurred_at desc);

comment on table public.auth_audit_events is
  'Append-only audit log of auth confirmation-lifecycle events, fed by a trigger on auth.users. Stores no raw tokens.';

-- Private by default: RLS on with no policies => unreachable by anon/authenticated.
alter table public.auth_audit_events enable row level security;
revoke all on public.auth_audit_events from anon, authenticated;

-- Trigger function: detects lifecycle transitions by comparing OLD vs NEW.
-- SECURITY DEFINER + exception guard so an audit failure can NEVER block auth.
create or replace function public.fn_auth_audit()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  begin
    if tg_op = 'INSERT' then
      if new.confirmation_sent_at is not null and new.email_confirmed_at is null then
        insert into public.auth_audit_events (event_type, user_id, email, detail)
        values ('signup_confirmation_sent', new.id, new.email,
                jsonb_build_object('sent_at', new.confirmation_sent_at));
      end if;
      if new.email_confirmed_at is not null then
        insert into public.auth_audit_events (event_type, user_id, email, detail)
        values ('signup_confirmed', new.id, new.email,
                jsonb_build_object('confirmed_at', new.email_confirmed_at, 'source', 'insert'));
      end if;

    elsif tg_op = 'UPDATE' then
      -- signup confirmation email sent / resent
      if new.confirmation_sent_at is distinct from old.confirmation_sent_at
         and new.confirmation_sent_at is not null then
        insert into public.auth_audit_events (event_type, user_id, email, detail)
        values ('signup_confirmation_sent', new.id, new.email,
                jsonb_build_object('sent_at', new.confirmation_sent_at));
      end if;

      -- signup confirmed (the key success event)
      if old.email_confirmed_at is null and new.email_confirmed_at is not null then
        insert into public.auth_audit_events (event_type, user_id, email, detail)
        values ('signup_confirmed', new.id, new.email,
                jsonb_build_object(
                  'confirmed_at', new.email_confirmed_at,
                  'seconds_to_confirm',
                    case when new.confirmation_sent_at is not null
                         then round(extract(epoch from (new.email_confirmed_at - new.confirmation_sent_at)))
                    end));
      end if;

      -- password recovery email sent
      if new.recovery_sent_at is distinct from old.recovery_sent_at
         and new.recovery_sent_at is not null then
        insert into public.auth_audit_events (event_type, user_id, email, detail)
        values ('recovery_sent', new.id, new.email,
                jsonb_build_object('sent_at', new.recovery_sent_at));
      end if;

      -- password recovery completed (best-effort: recovery token consumed)
      if coalesce(old.recovery_token, '') <> '' and coalesce(new.recovery_token, '') = '' then
        insert into public.auth_audit_events (event_type, user_id, email, detail)
        values ('recovery_completed', new.id, new.email, '{}'::jsonb);
      end if;

      -- email-change confirmation email sent
      if new.email_change_sent_at is distinct from old.email_change_sent_at
         and new.email_change_sent_at is not null then
        insert into public.auth_audit_events (event_type, user_id, email, detail)
        values ('email_change_sent', new.id, new.email,
                jsonb_build_object('sent_at', new.email_change_sent_at,
                                   'new_email', nullif(new.email_change, '')));
      end if;

      -- email-change confirmed (the address actually changed)
      if new.email is distinct from old.email then
        insert into public.auth_audit_events (event_type, user_id, email, detail)
        values ('email_change_confirmed', new.id, new.email,
                jsonb_build_object('old_email', old.email, 'new_email', new.email));
      end if;
    end if;
  exception when others then
    -- Never let auditing break authentication.
    null;
  end;

  return null;  -- AFTER trigger: return value is ignored
end;
$$;

drop trigger if exists trg_auth_audit on auth.users;
create trigger trg_auth_audit
  after insert or update on auth.users
  for each row execute function public.fn_auth_audit();

-- One-time backfill of current state for existing users.
insert into public.auth_audit_events (event_type, user_id, email, occurred_at, detail)
select 'signup_confirmation_sent', u.id, u.email, u.confirmation_sent_at,
       jsonb_build_object('sent_at', u.confirmation_sent_at, 'backfill', true)
from auth.users u
where u.confirmation_sent_at is not null;

insert into public.auth_audit_events (event_type, user_id, email, occurred_at, detail)
select 'signup_confirmed', u.id, u.email, u.email_confirmed_at,
       jsonb_build_object(
         'confirmed_at', u.email_confirmed_at,
         'seconds_to_confirm',
           case when u.confirmation_sent_at is not null
                then round(extract(epoch from (u.email_confirmed_at - u.confirmation_sent_at)))
           end,
         'backfill', true)
from auth.users u
where u.email_confirmed_at is not null;
