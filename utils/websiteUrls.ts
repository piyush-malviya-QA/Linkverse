import * as WebBrowser from 'expo-web-browser';

export const WEBSITE_URL = process.env.EXPO_PUBLIC_WEBSITE_URL ?? 'https://geassforge.com';

/** Where signup-confirmation emails send the user (shared with the extension and website). */
export const EMAIL_CONFIRMED_URL = `${WEBSITE_URL}/linkverse/auth/confirmed`;

/** Password reset lives on the website: the reset email returns to the browser that requested it. */
export function openPasswordReset(): Promise<unknown> {
  return WebBrowser.openBrowserAsync(`${WEBSITE_URL}/linkverse/reset-password`);
}

export type FeedbackType = 'feature' | 'idea' | 'complaint';

/** Opens the website's Get-in-touch form, prefilled for LinkVerse and the chosen category. */
export function openFeedback(type: FeedbackType): Promise<unknown> {
  return WebBrowser.openBrowserAsync(`${WEBSITE_URL}/contact?app=linkverse&type=${type}&from=app`);
}
