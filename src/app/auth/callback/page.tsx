'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ButtonLink } from '@/components/ui/button';
import { Alert, Logo } from '@/components/ui/icons';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/env';
import { hasCompletedOnboarding, refreshFromServer } from '@/lib/data/repo';
import { metaSet } from '@/lib/offline/db';

/**
 * PKCE / magic-link landing point.
 *
 * Client-side rather than a route handler on purpose: a route handler cannot
 * exist in the static-export target, and this page works in both. The exchange
 * is still safe — `createBrowserClient` from `@supabase/ssr` persists the
 * session to **cookies**, so `proxy.ts` and any server component read the same
 * session a server-side exchange would have produced.
 */
function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const description = params.get('error_description') ?? params.get('error');
      if (description) {
        if (!cancelled) setError(description);
        return;
      }

      // Only same-origin relative paths, so `next` cannot become an open redirect.
      const raw = params.get('next') ?? '/dashboard';
      const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/dashboard';

      const supabase = getSupabaseBrowser();
      if (!supabase || !isSupabaseConfigured) {
        router.replace(next);
        return;
      }

      const code = params.get('code');
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          if (!cancelled) setError(exchangeError.message);
          return;
        }
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (!user) {
        setError('انتهت صلاحية الرابط. اطلب رابطًا جديدًا.');
        return;
      }

      await metaSet('user.id', user.id);
      const displayName =
        (user.user_metadata?.full_name as string | undefined) ??
        (user.user_metadata?.name as string | undefined);
      if (displayName) await metaSet('user.name', displayName);

      await refreshFromServer();

      if (cancelled) return;

      // A learner who has not done the Day 1 Shock yet belongs in onboarding.
      const onboarded = await hasCompletedOnboarding();
      router.replace(onboarded ? next : '/onboarding');
    })();

    return () => {
      cancelled = true;
    };
  }, [params, router]);

  if (error) {
    return (
      <div className="max-w-md text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-danger-500/14 text-danger-400">
          <Alert className="size-6" />
        </div>
        <h1 className="mt-5 text-xl font-bold tracking-tight">تعذّر إكمال الدخول</h1>
        <p className="mt-3 text-[13.5px] leading-7 text-muted">{error}</p>
        <ButtonLink href="/login" className="mt-6">
          العودة إلى صفحة الدخول
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <Logo className="size-10 rounded-xl" />
      <div className="size-5 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
      <p className="text-[13px] text-muted">جارٍ إكمال الدخول…</p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <div className="grid min-h-dvh place-items-center px-5">
      <Suspense
        fallback={
          <div className="size-5 animate-spin rounded-full border-2 border-brand-400 border-t-transparent" />
        }
      >
        <Callback />
      </Suspense>
    </div>
  );
}
