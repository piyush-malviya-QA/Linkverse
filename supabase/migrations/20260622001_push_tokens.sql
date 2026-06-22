-- Push tokens for cross-device notifications.
-- Stores only the Expo push token (handles FCM/APNs routing) — no link data.
-- Users opt in by signing in on the mobile app.

create table if not exists public.push_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users(id) on delete cascade not null,
  token        text not null,
  platform     text not null check (platform in ('ios', 'android')),
  device_id    text,
  updated_at   timestamptz default now(),
  created_at   timestamptz default now(),
  unique (user_id, token)
);

alter table public.push_tokens enable row level security;

create policy "users manage own push tokens"
  on public.push_tokens
  for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);
