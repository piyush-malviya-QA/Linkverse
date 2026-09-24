# Pro-only sync: rollout and legacy data

The website now promises:

- **Free:** links, collections, tags and reminders live only on the device. Nothing is uploaded and nothing syncs. No account is needed.
- **Pro:** links, including ones saved before upgrading, are stored on our servers (Supabase) and synced. Users are told this before it happens.

This doc covers how the app and extension enforce that, and what happens to data that Free users already have on the server.

## How it's enforced

| Layer | Where | What it does |
| --- | --- | --- |
| Database | `supabase/migrations/20260924120000_pro_gated_sync.sql` | `sync_push` / `sync_pull` fail with `42501` unless `can_sync()` is true: an active Pro subscription (`active` / `trialing`) **and** a `sync_consents` row for that subscription. RLS blocks direct inserts and updates on `links`, `collections`, `device_sync_state` and `push_tokens` the same way. Owners can always **read and delete** their own rows. |
| App | `utils/sync/syncAccess.ts`, `utils/sync/syncEngine.ts` | `runSync` checks access before any request. On Free it returns `sync-off` without sending a pull, push or heartbeat. Covers `SyncProvider` (upload queue, realtime, foreground, safety-net timer), silent push, the background task and share-intent syncs. Push tokens are only registered while syncing. |
| Extension | `src/background/sync/access.ts`, `src/background/sync/syncEngine.ts` | Same gate in the service worker (alarm, mutations, popup open). The popup opens its realtime channel only while syncing. |

Consent is tied to the Paddle `subscription_id`. If someone lapses and later subscribes again, they get a new subscription id and see the notice again before anything uploads.

A signed-in Free device only makes reads: `get_sync_access`, `get_my_subscription` and the realtime subscription on `subscriptions`. It makes no writes. (Signing in itself goes through Supabase Auth; the create-handoff function only runs when the user taps Get Pro.)

## Legacy data: accounts that synced before sync became Pro-only

Live numbers, checked 2026-09-24 against the production project:

- 0 accounts with an active Pro subscription
- 3 accounts with synced data, all Free (test builds): 296 link rows, 16 collection rows, 6 device heartbeat rows, 0 push tokens

**Decision:** stop all new writes immediately and delete the legacy server copies after a 30-day notice period. Don't delete them silently on day one:

1. Every tester device that synced already holds a full local copy (sync pulls everything), so no one loses data by sync stopping.
2. A tester who reinstalled could hold data that exists **only** on the server. The new builds cover this: they show "Sync is off… a copy is still stored on our servers" with **Delete server copy**, which downloads anything newer into the device (last write wins) before deleting it.
3. The privacy policy no longer allows keeping Free users' links on our servers, so we don't keep them indefinitely either.

### Steps

1. **Apply the migration now** (`supabase db push`, or paste it into the SQL editor). From that point no Free account can write synced data, whatever client version it runs. Old builds keep their local data; their sync attempts fail with `42501` and back off.
2. **Ship the app and extension builds** from this branch. Testers see the "Sync is off" dialog and can download and delete their server copy themselves.
3. **Email the 3 affected accounts**: sync is now Pro-only, their links stay on their devices, and the server copy will be deleted on a date 30 days out unless they delete it sooner or subscribe.
4. **After the notice period**, as `service_role`:

   ```sql
   -- Lists who would be affected; deletes nothing.
   select * from public.purge_never_pro_cloud_data(true);
   -- Deletes links, collections, device rows, push tokens and consent
   -- for accounts that never had a Paddle subscription.
   select * from public.purge_never_pro_cloud_data(false);
   ```

   This never touches accounts that have had a subscription. For those, the privacy policy keeps the server copy until the user deletes it (Settings → Sync → Delete server copy, or a support request).

## Giving someone Pro by hand

Migration `20260925000000_manual_pro_grants.sql` adds manual grants. Run these in the Supabase SQL editor (they're service-role only; signed-in users can't call them):

```sql
select * from grant_pro('a@b.com');                                      -- Pro until revoked
select * from grant_pro('a@b.com', now() + interval '30 days', 'tester'); -- Pro until a date
select revoke_pro('a@b.com');                                            -- back to Free
select * from list_pro_users();                                          -- who is Pro, and why
```

- A grant counts exactly like a paid subscription: the Pro badge, the sync gate and the device list all see it. Nothing changes in Paddle.
- Consent is tied to the grant, so the user sees the storage notice before anything uploads, and again after each new grant or on switching to a paid plan.
- `grant_pro` on someone who already has a grant replaces it (use this to change the end date).
- `revoke_pro` and expiry only end grants. For a paying user it reports `still_pro_via_paddle: true`; cancel them in Paddle to make them Free.
- After a revoke or expiry, the user gets the usual "Sync is off" flow: their links stay on their devices and they're offered **Delete server copy**. Anyone who ever had a grant counts as "was Pro", so `purge_never_pro_cloud_data` leaves them alone.
- A revoke shows in the app straight away (realtime). An expiry shows within a few minutes of the next app foreground or extension popup open, and the server stops accepting their uploads at the exact expiry time.

## Leaving Pro

When the subscription is no longer `active` / `trialing`:

- The next access check (a realtime subscription change, app foreground, or the extension popup opening), or the server's first `42501`, switches sync off. The loop, realtime channel and uploads stop. The local database is not touched.
- The app and extension show "Sync is off. Your links stay on this device" with **Delete server copy** / **Keep for now**. The delete option also stays available in Settings.
- `delete_my_cloud_data()` removes links, collections, device heartbeats, push tokens and the consent row, so no other device re-uploads until the user opts in again.

## Open questions

- **Retention for lapsed Pro accounts.** Right now we keep their server copy until they delete it, which matches the privacy page. If we want automatic deletion (say 90 days after lapse), the privacy page has to say so first.
- **`past_due` subscriptions.** These count as not Pro, the same rule the clients already used for the Pro badge, so sync pauses during a failed-payment retry period. Add `past_due` to `my_pro_subscription_id()` and the client `PRO_STATUSES` if billing wants a grace period.
