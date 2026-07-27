import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { CloudOff, Layers, Logo } from '@/components/ui/icons';

export const metadata: Metadata = {
  title: 'غير متصل',
  description: 'شرح ما يعمل وما لا يعمل بدون اتصال في Design OS.',
  robots: { index: false, follow: false },
};

/**
 * Offline fallback, precached by the service worker. Reached only when a
 * navigation misses both the network and the page cache — so it explains
 * exactly what still works instead of showing a dead-end error.
 */
export default function OfflinePage() {
  return (
    <div className="grid min-h-dvh place-items-center px-5 py-16">
      <div className="w-full max-w-lg text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-warn-500/14 text-warn-400">
          <CloudOff className="size-7" />
        </div>

        <h1 className="mt-6 text-2xl leading-tight font-bold tracking-tight">
          هذه الصفحة غير محفوظة على جهازك
        </h1>
        <p className="mt-3 text-[14.5px] leading-7 text-muted">
          لا يوجد اتصال بالإنترنت حاليًا، وهذه الصفحة تحديدًا لم تُحفظ بعد. لكن ما زلت تستطيع
          العمل.
        </p>

        <div className="panel mt-8 p-5 text-start">
          <div className="flex items-center gap-2.5">
            <Layers className="size-[18px] text-accent-ink" />
            <h2 className="text-[14px] font-semibold text-fg">ما يعمل الآن بدون اتصال</h2>
          </div>
          <ul className="mt-4 space-y-2.5 text-[13.5px] leading-6 text-muted">
            {[
              'متتبّع السبرنت وكل البريفات التي زرتها',
              'كتابة الملاحظات وإرفاق الملفات — تُحفظ على جهازك',
              'شرح الأدوات الذي فتحته سابقًا',
            ].map((item) => (
              <li key={item} className="flex gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-success-400" />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-xl bg-sunken px-3.5 py-3 text-[12.5px] leading-5 text-subtle">
            كل ما تنجزه أثناء انقطاع الشبكة يُرسل تلقائيًا بمجرد عودة الاتصال — لن تفقد شيئًا.
          </p>
        </div>

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/dashboard" size="md">
            العودة إلى متتبّع السبرنت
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
