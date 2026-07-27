import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { CloudOff, Logo } from '@/components/ui/icons';

export const metadata: Metadata = {
  title: 'لا يوجد اتصال',
  description: 'شاشة انقطاع الاتصال في Design OS.',
  robots: { index: false, follow: false },
};

/**
 * Connection-lost screen, precached by the service worker.
 *
 * It used to list what still worked offline, because the platform promised
 * offline use. It no longer does — the media caching, the queued uploads and the
 * background sync that backed that promise were removed. So this page says the
 * one true thing instead of four half-true ones, and offers the retry.
 */
export default function OfflinePage() {
  return (
    <div className="grid min-h-dvh place-items-center px-5 py-16">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-warn-500/14 text-warn-400">
          <CloudOff className="size-7" />
        </div>

        <h1 className="display-2 mt-6">لا يوجد اتصال</h1>
        <p className="mt-3 text-[14.5px] leading-[1.85] text-muted">
          الاستوديو يحتاج اتصالًا: البريفات والرفع والتسليم والمراجعة كلها تمر بالشبكة. المسودة التي
          كتبتها محفوظة على جهازك ولن تُفقد.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/dashboard" size="md">
            أعد المحاولة
          </ButtonLink>
          <ButtonLink href="/" size="md" variant="outline">
            الصفحة الرئيسية
          </ButtonLink>
        </div>

        <div className="mt-10 flex items-center justify-center gap-2 text-[12px] text-subtle">
          <Logo className="size-5 rounded-md" />
          Design OS
        </div>
      </div>
    </div>
  );
}
