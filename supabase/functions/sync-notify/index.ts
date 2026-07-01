// Edge Function: sync-notify
//
// Invoked by a Database Webhook on INSERT/UPDATE of public.links / public.collections.
// Sends a SILENT (data-only) Expo push of type 'sync' to all of the row owner's
// registered devices, which wake and run a delta pull. The push carries no link
// content — only a "something changed, pull now" signal — so end-to-end privacy
// is preserved (the server never decrypts anything).
//
// Deploy: supabase functions deploy sync-notify
// Wire up: add a Database Webhook (Dashboard → Database → Webhooks) on
// public.links and public.collections for INSERT+UPDATE, pointing at this
// function's URL (the webhook handles auth via Vault).

import { createClient } from 'jsr:@supabase/supabase-js@2'

interface WebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE'
  table: string
  record: { user_id?: string } | null
  old_record: { user_id?: string } | null
}

Deno.serve(async (req) => {
  try {
    const payload = (await req.json()) as WebhookPayload
    const userId = payload.record?.user_id ?? payload.old_record?.user_id
    if (!userId) return new Response('no user_id', { status: 200 })

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data: tokens } = await supabase
      .from('push_tokens')
      .select('token')
      .eq('user_id', userId)

    if (!tokens || tokens.length === 0) return new Response('no tokens', { status: 200 })

    // Silent, data-only push. No title/body so nothing user-visible appears;
    // the client's notification-received handler triggers a sync.
    const messages = tokens.map((t: { token: string }) => ({
      to: t.token,
      data: { type: 'sync' },
      _contentAvailable: true, // background delivery on iOS
      priority: 'high',
    }))

    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
    })

    return new Response('ok', { status: 200 })
  } catch (e) {
    // Never fail the triggering transaction over a push.
    return new Response(`error: ${String(e)}`, { status: 200 })
  }
})
