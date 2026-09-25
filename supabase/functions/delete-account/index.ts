// Edge Function: delete-account
//
// Permanently deletes the calling user's account. Called with the user's own
// Supabase JWT (verify_jwt stays on) by the mobile app and by the website's
// /linkverse/dashboard/delete-account page; the extension hands off to that
// page instead of calling this directly.
//
// Order matters: customers.user_id -> auth.users and subscriptions.customer_id
// -> customers have no ON DELETE CASCADE, so those rows must go before the
// auth user or deleteUser fails. Everything else (links, collections,
// device_sync_state, push_tokens, sync_consents, pro_grants) cascades.
//
// A failed Paddle cancellation is reported in `warnings` but never blocks the
// deletion: support can cancel a stuck subscription by hand, while a user who
// can't delete their account is a policy failure.
//
// Secrets: PADDLE_API_KEY, PADDLE_ENV ("production" | "sandbox").
// Deploy: supabase functions deploy delete-account

import { createClient } from 'jsr:@supabase/supabase-js@2'

const PADDLE_API_BASE = Deno.env.get('PADDLE_ENV') === 'production'
  ? 'https://api.paddle.com'
  : 'https://sandbox-api.paddle.com'

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function cancelPaddleSubscription(subscriptionId: string): Promise<string | null> {
  const apiKey = Deno.env.get('PADDLE_API_KEY')
  if (!apiKey) return `PADDLE_API_KEY not set; subscription ${subscriptionId} not canceled`
  try {
    const resp = await fetch(`${PADDLE_API_BASE}/subscriptions/${subscriptionId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ effective_from: 'immediately' }),
    })
    if (resp.ok) return null
    return `Paddle cancel ${subscriptionId} failed: ${resp.status} ${await resp.text()}`
  } catch (e) {
    return `Paddle cancel ${subscriptionId} failed: ${String(e)}`
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405)

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'missing Authorization header' }, 401)

    const callerClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    )
    const { data: userData, error: userError } = await callerClient.auth.getUser()
    if (userError || !userData.user) return json({ error: 'not signed in' }, 401)
    const userId = userData.user.id

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const warnings: string[] = []

    const { data: customers, error: customersError } = await admin
      .from('customers')
      .select('customer_id')
      .eq('user_id', userId)
    if (customersError) return json({ error: `failed to read customers: ${customersError.message}` }, 500)
    const customerIds = (customers ?? []).map((c) => c.customer_id as string)

    if (customerIds.length > 0) {
      const { data: subscriptions, error: subsError } = await admin
        .from('subscriptions')
        .select('subscription_id, subscription_status')
        .in('customer_id', customerIds)
      if (subsError) return json({ error: `failed to read subscriptions: ${subsError.message}` }, 500)

      for (const sub of subscriptions ?? []) {
        if (sub.subscription_status === 'canceled') continue
        const warning = await cancelPaddleSubscription(sub.subscription_id as string)
        if (warning) {
          console.error(`[delete-account] user ${userId}: ${warning}`)
          warnings.push(warning)
        }
      }

      const { error: delSubsError } = await admin.from('subscriptions').delete().in('customer_id', customerIds)
      if (delSubsError) return json({ error: `failed to delete subscriptions: ${delSubsError.message}` }, 500)

      const { error: delCustError } = await admin.from('customers').delete().eq('user_id', userId)
      if (delCustError) return json({ error: `failed to delete customers: ${delCustError.message}` }, 500)
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
    if (deleteError) return json({ error: `failed to delete account: ${deleteError.message}` }, 500)

    return json({ ok: true, warnings }, 200)
  } catch (e) {
    return json({ error: String(e) }, 500)
  }
})
