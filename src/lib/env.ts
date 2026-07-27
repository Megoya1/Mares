/**
 * Environment access.
 *
 * The app is deliberately runnable with **zero** configuration: when Supabase
 * credentials are absent we fall back to a fully-populated local dataset (see
 * `src/lib/data/demo.ts`) so the UI can be reviewed, and `npm run build`
 * succeeds in CI where no secrets exist. Nothing here throws at import time.
 */

const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
const publicAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export const supabaseUrl = publicUrl;
export const supabaseAnonKey = publicAnonKey;

/** True when both public Supabase values look usable. */
export const isSupabaseConfigured = Boolean(
  publicUrl && publicAnonKey && publicUrl.startsWith('http'),
);

export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000')
).replace(/\/$/, '');

/** Server-only. Never referenced from a client component. */
export const serverEnv = {
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() ?? '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  supabaseServiceRole: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '',
};

export const isGeminiConfigured = () => Boolean(serverEnv.geminiApiKey);

/**
 * Payments. Server-only — the secret key must never reach a bundle.
 *
 * The client learns whether payments are live from the separate public flag
 * `NEXT_PUBLIC_PAYMENTS_LIVE`, so it can choose a provider without ever being
 * told anything about the credentials behind it.
 */
const paymentSecret = process.env.PAYMENT_SECRET_KEY?.trim() ?? '';

export const paymentsEnv = {
  provider: process.env.PAYMENT_PROVIDER?.trim() || 'moyasar',
  secretKey: paymentSecret,
  /** Verifies the gateway's server-to-server callback. */
  webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET?.trim() ?? '',
  siteUrl,
  isConfigured: Boolean(paymentSecret && siteUrl),
};
