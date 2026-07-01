-- Drop end-to-end encryption; store server-readable rows instead.
--
-- The app no longer encrypts records client-side. Link/collection contents now
-- live in a plaintext `data` (jsonb) column. Privacy is enforced by the
-- database: row-level security scopes every row to its owner (auth.uid()).
-- Conflict resolution stays per-record Last-Write-Wins on the server-stamped
-- `updated_at`; deletes stay soft (`deleted_at`).
--
-- NOTE: existing rows held only ciphertext the server could never read. After
-- this migration their `data` defaults to '{}' and is overwritten the next time
-- each client pushes the record by id from its local (authoritative) copy.

-- ---------------------------------------------------------------------------
-- links: swap ciphertext columns for a readable data column
-- ---------------------------------------------------------------------------
alter table public.links add column if not exists data jsonb not null default '{}'::jsonb;
alter table public.links drop column if exists ciphertext;
alter table public.links drop column if exists nonce;
alter table public.links drop column if exists key_version;

-- ---------------------------------------------------------------------------
-- collections: identical reshape
-- ---------------------------------------------------------------------------
alter table public.collections add column if not exists data jsonb not null default '{}'::jsonb;
alter table public.collections drop column if exists ciphertext;
alter table public.collections drop column if exists nonce;
alter table public.collections drop column if exists key_version;

-- ---------------------------------------------------------------------------
-- user_keys held the wrapped master key for E2E. No longer needed.
-- ---------------------------------------------------------------------------
drop table if exists public.user_keys;

-- RLS policies, the touch_updated_at trigger, the user_updated indexes, and the
-- supabase_realtime publication from the previous migration remain in force and
-- are unaffected by the column changes above.
