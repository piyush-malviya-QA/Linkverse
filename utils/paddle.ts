/**
 * "Get Pro" handoff (mobile).
 *
 * Paddle.js only runs in a browser context — there's no native Paddle SDK for
 * React Native / Expo, and the previous hosted-checkout-in-a-webview approach
 * couldn't check subscription status or offer cancellation. Instead, checkout
 * always happens on the website: this mints a one-time sign-in token for the
 * already-authenticated user (via the create-handoff Edge Function) and opens
 * the website's /pricing page in the system browser, already signed in as the
 * same account. Payment, success messaging, and subscription management all
 * live on the website; the app/extension only need to know the resulting
 * subscription status (see hooks/useSubscription.ts), not run checkout
 * themselves.
 */

import * as WebBrowser from "expo-web-browser";
import { supabase } from "./supabase";

const CREATE_HANDOFF_URL =
  "https://wiydzctrxqkwasmbouzt.supabase.co/functions/v1/create-handoff";
const WEBSITE_URL =
  process.env.EXPO_PUBLIC_WEBSITE_URL ?? "https://geassforge.com";

export type OpenGetProResult =
  | { status: "opened" }
  | { status: "not-signed-in" }
  | { status: "error"; message: string };

/**
 * Mints a handoff token for the signed-in user and opens the website's
 * pricing page in the system browser, already authenticated as the same
 * account. The browser tab (not the app) shows the "you are subscribed"
 * confirmation after payment.
 */
export async function openGetPro(): Promise<OpenGetProResult> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return { status: "not-signed-in" };

  try {
    const resp = await fetch(CREATE_HANDOFF_URL, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!resp.ok) {
      return { status: "error", message: `create-handoff failed: ${resp.status}` };
    }
    const { token_hash } = (await resp.json()) as { token_hash: string };

    const url = new URL(`${WEBSITE_URL}/auth/handoff`);
    url.searchParams.set("token_hash", token_hash);
    url.searchParams.set("next", "/pricing");

    await WebBrowser.openBrowserAsync(url.toString());
    return { status: "opened" };
  } catch (err) {
    return { status: "error", message: err instanceof Error ? err.message : String(err) };
  }
}
