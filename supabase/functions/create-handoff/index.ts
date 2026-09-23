// Edge Function: create-handoff
//
// Called by an already-authenticated app or extension user (their Supabase
// JWT is the Authorization header — verify_jwt stays on, unlike auth-callback)
// right before opening the website's /pricing page in a browser. Mints a
// single-use magic-link token for that same user via the admin API and
// returns just the token_hash, which the website's /auth/handoff route
// exchanges for a real session (supabase.auth.verifyOtp). This lets the
// browser tab land already signed in as the same account, without ever
// passing a raw access/refresh token through a URL.
//
// Deploy: supabase functions deploy create-handoff

import { createClient } from 'jsr:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return new Response('missing Authorization header', { status: 401 })

    // Identify the caller using their own JWT (anon client + forwarded header
    // — Supabase Gateway already verified it before invoking this function).
    const callerClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    )
    const { data: userData, error: userError } = await callerClient.auth.getUser()
    if (userError || !userData.user?.email) {
      return new Response('not signed in', { status: 401 })
    }

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: userData.user.email,
    })
    if (linkError || !linkData.properties?.hashed_token) {
      return new Response(`failed to mint handoff: ${linkError?.message ?? 'no token'}`, { status: 500 })
    }

    return new Response(JSON.stringify({ token_hash: linkData.properties.hashed_token }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (e) {
    return new Response(`error: ${String(e)}`, { status: 500 })
  }
})
