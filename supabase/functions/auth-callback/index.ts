import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_ANON_KEY") ?? "",
);

const SUCCESS_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Email confirmed</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#fafafa;color:#333}.card{text-align:center;padding:40px}.icon{font-size:48px;margin-bottom:16px}h1{font-size:24px;margin:0 0 8px}p{font-size:15px;color:#666}</style>
</head><body><div class="card"><div class="icon">\u2705</div><h1>Email confirmed</h1><p>You can now close this page and sign in to LinkVerse.</p></div></body></html>`;

const ERROR_HTML = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Confirmation failed</title>
<style>body{font-family:-apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#fafafa;color:#333}.card{text-align:center;padding:40px}.icon{font-size:48px;margin-bottom:16px}h1{font-size:24px;margin:0 0 8px}p{font-size:15px;color:#666}</style>
</head><body><div class="card"><div class="icon">\u274C</div><h1>Confirmation failed</h1><p>The confirmation link may be expired or invalid. Please try signing up again.</p></div></body></html>`;

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const token = url.searchParams.get("token");
  const type = url.searchParams.get("type");

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return new Response(SUCCESS_HTML, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
  }

  if (token && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: token,
      type: type as any,
    });
    if (!error) {
      return new Response(SUCCESS_HTML, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
  }

  return new Response(ERROR_HTML, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
    status: 400,
  });
});
