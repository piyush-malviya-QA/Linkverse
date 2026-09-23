// Legacy confirmation landing URL, kept alive for emails sent by older app,
// extension and website builds (which used this as emailRedirectTo).
//
// It used to render its own HTML page, but supabase.co serves edge-function
// HTML as text/plain, so users saw raw markup. It now forwards to the
// website's /linkverse/auth/confirmed page. The browser carries the URL fragment
// (#access_token=… / #error=…, the implicit-flow result) across the redirect,
// so that page can still read it.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CONFIRMED_URL =
  (Deno.env.get("WEBSITE_URL") ?? "https://geassforge.com") + "/linkverse/auth/confirmed";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_ANON_KEY") ?? "",
);

function redirect(params: Record<string, string> = {}): Response {
  const target = new URL(CONFIRMED_URL);
  for (const [k, v] of Object.entries(params)) target.searchParams.set(k, v);
  return Response.redirect(target.toString(), 302);
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const error = url.searchParams.get("error");
  const errorCode = url.searchParams.get("error_code");
  if (error || errorCode) {
    return redirect({ error: error ?? "access_denied", error_code: errorCode ?? "" });
  }

  // A token hash forwarded as a query param can be verified here without any
  // browser state, unlike a PKCE ?code (whose verifier lives in the browser
  // that signed up; Supabase has already confirmed the email by then anyway).
  const token = url.searchParams.get("token_hash") ?? url.searchParams.get("token");
  const type = url.searchParams.get("type");
  if (token && type) {
    const { error: otpError } = await supabase.auth.verifyOtp({
      token_hash: token,
      type: type as "signup" | "email" | "email_change" | "invite" | "magiclink" | "recovery",
    });
    if (otpError) return redirect({ error: "access_denied", error_code: otpError.code ?? "otp_invalid" });
  }

  return redirect();
});
