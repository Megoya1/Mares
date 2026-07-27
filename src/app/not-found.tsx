import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { Logo, Target } from '@/components/ui/icons';

export const metadata: Metadata = {
  title: 'الصفحة غير موجودة',
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-5">
      <div aria-hidden className="grid-bg pointer-events-none absolute inset-0 opacity-60" />

      <div className="relative max-w-md text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-raised text-accent-ink">
          <Target className="size-6" />
        </div>

        <p className="num mt-6 text-[13px] font-semibold text-accent-ink">404</p>
        <h1 className="mt-2 text-2xl leading-tight font-bold tracking-tight">
          لا يوجد شيء على هذا الرابط
        </h1>
        <p className="mt-3 text-[14px] leading-7 text-muted">
          إما أن الرابط قديم، أو أن دراسة الحالة أُلغي نشرها.
        </p>

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/dashboard">متتبّع السبرنت</ButtonLink>
          <ButtonLink href="/" variant="outline">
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
