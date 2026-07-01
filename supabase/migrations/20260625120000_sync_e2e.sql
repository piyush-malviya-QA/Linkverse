-- Cross-device sync — end-to-end-encrypted rows (Option B).
-- The server stores ONLY ciphertext + sync metadata. Link/collection contents
-- (url, title, tags, …) live inside the AES-256-GCM `ciphertext` blob and are
-- never readable by the server. Conflict resolution is per-record Last-Write-Wins
-- on the server-stamped `updated_at`; deletes are soft (`deleted_at`).

-- ---------------------------------------------------------------------------
-- Shared trigger: stamp updated_at on every write so LWW is clock-skew-proof
-- (the last write to REACH the server wins, regardless of device clocks).
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- links
-- ---------------------------------------------------------------------------
create table if not exists public.links (
  id          text not null,                       -- client-generated, stable
  user_id     uuid not null references auth.users(id) on delete cascade,
  ciphertext  text not null,                       -- AES-256-GCM blob (all link fields)
  nonce       text not null,                       -- per-record IV
  key_version int  not null default 1,             -- supports future key rotation
  updated_at  timestamptz not null default now(),  -- LWW key, server-stamped
  deleted_at  timestamptz,                         -- soft delete tombstone
  primary key (user_id, id)
);

create index if not exists links_user_updated_idx
  on public.links (user_id, updated_at);

drop trigger if exists links_touch_updated_at on public.links;
create trigger links_touch_updated_at
  before insert or update on public.links
  for each row execute function public.touch_updated_at();

alter table public.links enable row level security;

drop policy if exists "users manage own links" on public.links;
create policy "users manage own links"
  on public.links
  for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- collections (identical shape)
-- ---------------------------------------------------------------------------
create table if not exists public.collections (
  id          text not null,
  user_id     uuid not null references auth.users(id) on delete cascade,
  ciphertext  text not null,
  nonce       text not null,
  key_version int  not null default 1,
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  primary key (user_id, id)
);

create index if not exists collections_user_updated_idx
  on public.collections (user_id, updated_at);

drop trigger if exists collections_touch_updated_at on public.collections;
create trigger collections_touch_updated_at
  before insert or update on public.collections
  for each row execute function public.touch_updated_at();

alter table public.collections enable row level security;

drop policy if exists "users manage own collections" on public.collections;
create policy "users manage own collections"
  on public.collections
  for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- user_keys — the master key, wrapped with a passphrase-derived KEK.
-- The server sees only the wrapped (encrypted) key, never the passphrase or the
-- plaintext master key. Any device unwraps it by re-entering the passphrase.
-- ---------------------------------------------------------------------------
create table if not exists public.user_keys (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  wrapped_key text not null,   -- master key encrypted with passphrase-derived KEK
  salt        text not null,   -- KDF salt
  kdf         text not null,   -- e.g. 'argon2id:t=3,m=65536,p=1' or 'pbkdf2-sha256:600000'
  created_at  timestamptz not null default now()
);

alter table public.user_keys enable row level security;

drop policy if exists "users manage own key" on public.user_keys;
create policy "users manage own key"
  on public.user_keys
  for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Realtime: stream row changes (ciphertext only) to subscribed devices.
-- RLS is enforced on the stream, so a socket only ever sees its own user's rows.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.links;
alter publication supabase_realtime add table public.collections;
