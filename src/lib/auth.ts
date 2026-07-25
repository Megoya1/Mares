'use client';

import { getSupabaseBrowser } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { metaSet } from '@/lib/offline/db';
import { notifyChange, refreshFromServer } from '@/lib/data/repo';

/**
 * Auth actions.
 *
 * Every function is safe to call in demo mode (no Supabase project): it records
 * the learner's name locally and reports success, so the onboarding flow — and
 * the Day 1 Shock behind it — is never blocked by missing configuration.
 */

export interface AuthResult {
  ok: boolean;
  /** True when the account was created locally because no project is configured. */
  demo?: boolean;
  /** Set when Supabase requires the learner to confirm their email first. */
  needsConfirmation?: boolean;
  error?: string;
}

/** Supabase surfaces English error strings; learners should read Arabic. */
function translate(message: string): string {
  const map: [RegExp, string][] = [
    [/invalid login credentials/i, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'],
    [/email not confirmed/i, 'لم تُفعّل بريدك بعد. افتح رسالة التأكيد أولًا.'],
    [/user already registered|already been registered/i, 'هذا البريد مسجّل بالفعل. جرّب الدخول.'],
    [/password should be at least/i, 'كلمة المرور قصيرة — ٨ أحرف على الأقل.'],
    [/unable to validate email|invalid email/i, 'صيغة البريد الإلكتروني غير صحيحة.'],
    [/rate limit|too many requests/i, 'محاولات كثيرة. انتظر دقيقة ثم أعد المحاولة.'],
    [/network|fetch failed|load failed/i, 'تعذّر الاتصال بالسيرفر. تحقّق من الشبكة.'],
    [/for security purposes/i, 'انتظر لحظة قبل إعادة المحاولة.'],
  ];
  for (const [pattern, arabic] of map) {
    if (pattern.test(message)) return arabic;
  }
  return message;
}

export async function signUpWithPassword(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<AuthResult> {
  await metaSet('user.name', input.fullName.trim());

  const supabase = getSupabaseBrowser();
  if (!supabase || !isSupabaseConfigured) {
    await metaSet('user.demo', true);
    notifyChange();
    return { ok: true, demo: true };
  }

  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: { full_name: input.fullName.trim() },
      emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
    },
  });

  if (error) return { ok: false, error: translate(error.message) };

  // With email confirmation enabled Supabase returns a user but no session.
  if (data.user && !data.session) {
    return { ok: true, needsConfirmation: true };
  }

  if (data.user) await metaSet('user.id', data.user.id);
  await refreshFromServer();
  return { ok: true };
}

export async function signInWithPassword(input: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  const supabase = getSupabaseBrowser();
  if (!supabase || !isSupabaseConfigured) {
    await metaSet('user.demo', true);
    notifyChange();
    return { ok: true, demo: true };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: input.email.trim(),
    password: input.password,
  });

  if (error) return { ok: false, error: translate(error.message) };
  if (data.user) await metaSet('user.id', data.user.id);
  await refreshFromServer();
  return { ok: true };
}

/** Passwordless entry — the lowest-friction path on mobile. */
export async function sendMagicLink(email: string, next = '/dashboard'): Promise<AuthResult> {
  const supabase = getSupabaseBrowser();
  if (!supabase || !isSupabaseConfigured) {
    await metaSet('user.demo', true);
    return { ok: true, demo: true };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) return { ok: false, error: translate(error.message) };
  return { ok: true, needsConfirmation: true };
}

export async function signInWithGoogle(next = '/dashboard'): Promise<AuthResult> {
  const supabase = getSupabaseBrowser();
  if (!supabase || !isSupabaseConfigured) {
    await metaSet('user.demo', true);
    return { ok: true, demo: true };
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: 'select_account' },
    },
  });

  if (error) return { ok: false, error: translate(error.message) };
  return { ok: true };
}

export async function getCurrentUser() {
  const supabase = getSupabaseBrowser();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
