import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_ANON_KEY") ?? "",
);

// Inline script downgrades the success page to the error state when the URL
// fragment reports a failure. GoTrue's implicit flow returns the verification
// result in the hash (#access_token=... on success, #error=... on failure),
// which the server cannot read — so the client checks it.
const HASH_CHECK = `<script>
if (location.hash && /error=/.test(location.hash)) {
  document.querySelector('.icon').textContent='\\u274C';
  document.querySelector('h1').textContent='Confirmation failed';
  document.querySelector('p').textContent='The confirmation link may be expired or invalid. Please try signing up again.';
}
</script>`;

const STYLE = `<style>body{font-family:-apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#fafafa;color:#333}.card{text-align:center;padding:40px}.icon{font-size:48px;margin-bottom:16px}h1{font-size:24px;margin:0 0 8px}p{font-size:15px;color:#666}</style>`;

const SUCCESS_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Email confirmed</title>${STYLE}
</head><body><div class="card"><div class="icon">✅</div><h1>Email confirmed</h1><p>You can now close this page and sign in to LinkVerse.</p></div>${HASH_CHECK}</body></html>`;

const ERROR_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Confirmation failed</title>${STYLE}
</head><body><div class="card"><div class="icon">❌</div><h1>Confirmation failed</h1><p>The confirmation link may be expired or invalid. Please try signing up again.</p></div></body></html>`;

const html = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const token = url.searchParams.get("token_hash") ?? url.searchParams.get("token");
  const type = url.searchParams.get("type");
  const errorParam = url.searchParams.get("error") ?? url.searchParams.get("error_code");

  // PKCE flow: GoTrue redirects here with ?code=... to be exchanged.
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return html(error ? ERROR_HTML : SUCCESS_HTML, error ? 400 : 200);
  }

  // Explicit token hash forwarded as a query param.
  if (token && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: token,
      type: type as any,
    });
    return html(error ? ERROR_HTML : SUCCESS_HTML, error ? 400 : 200);
  }

  // Implicit flow: GoTrue already verified the token before redirecting here.
  // A query-string error means failure; otherwise the link worked and the
  // result (success or error) is in the fragment, handled by HASH_CHECK.
  if (errorParam) return html(ERROR_HTML, 400);
  return html(SUCCESS_HTML);
});
