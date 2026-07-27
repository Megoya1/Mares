'use client';

import { useEffect, useState } from 'react';
import { Card, CardBody, CardHeader, Eyebrow, Stat } from '@/components/ui/card';
import { Badge, CreditChip } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { ProgressBar } from '@/components/ui/progress';
import { useTheme } from '@/components/theme';
import {
  Alert,
  Check,
  Cloud,
  CloudOff,
  Coin,
  Layers,
  Moon,
  Refresh,
  Settings as SettingsIcon,
  Sun,
  Trash,
} from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useOffline } from '@/components/offline-provider';
import { useRepo } from '@/hooks/use-repo';
import { getCredits, getSubmissions, notifyChange } from '@/lib/data/repo';
import { clearLearnerData, estimateStorage, metaGet } from '@/lib/offline/db';
import { isSupabaseConfigured } from '@/lib/env';
import { bytesToSize, cn } from '@/lib/utils';
import { creditsLabel, formatNumber } from '@/lib/format';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const { online, sync, syncNow, retry } = useOffline();

  const { data: credits } = useRepo(() => getCredits(), []);
  const { data: submissions } = useRepo(() => getSubmissions(), []);
  const { data: name } = useRepo(() => metaGet<string>('user.name'), []);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void estimateStorage().then(setStorage);
  }, [submissions]);

  const draftCount = submissions?.filter((s) => s.status === 'draft').length ?? 0;
  const deliveredCount =
    submissions?.filter((s) =>
      ['submitted', 'in_review', 'approved'].includes(s.status),
    ).length ?? 0;

  const clearCaches = async () => {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      registration?.active?.postMessage({ type: 'CLEAR_CACHES' });
    }
    toast({
      tone: 'success',
      title: 'أُفرغت الذاكرة المؤقتة',
      body: 'ستُحمّل الملفات من جديد عند الحاجة. تسليماتك لم تتأثر.',
    });
    setStorage(await estimateStorage());
  };

  const wipeLocal = async () => {
    setBusy(true);
    await clearLearnerData();
    notifyChange();
    setBusy(false);
    setWipeOpen(false);
    toast({
      tone: 'info',
      title: 'حُذفت البيانات المحلية',
      body: isSupabaseConfigured
        ? 'سيُعاد تحميل تقدّمك من السيرفر.'
        : 'لم يكن هناك مشروع مربوط — البيانات كانت محلية فقط.',
      duration: 6000,
    });
  };

  return (
    <div className="space-y-5">
      <header>
        <Eyebrow>الإعدادات</Eyebrow>
        <h1 className="mt-1.5 text-[clamp(1.4rem,3.6vw,1.9rem)] leading-tight font-bold tracking-tight">
          {name ? name : 'حسابك'}
        </h1>
        <p className="mt-2 text-[13.5px] leading-6 text-muted">
          المظهر، والرصيد، والتخزين المؤقت على هذا الجهاز.
        </p>
      </header>

      {/* ---------------------------------------------------------- appearance */}
      <Card>
        <CardHeader
          icon={<SettingsIcon className="size-[18px]" />}
          title="المظهر"
          subtitle="الوضع الليلي هو الافتراضي"
        />
        <CardBody>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                ['dark', 'ليلي', <Moon key="m" className="size-4" />],
                ['light', 'نهاري', <Sun key="s" className="size-4" />],
              ] as const
            ).map(([value, label, icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTheme(value)}
                className={cn(
                  'flex items-center justify-center gap-2.5 rounded-xl py-3.5 text-[13.5px] font-medium transition-colors',
                  theme === value
                    ? 'bg-accent-wash text-accent-ink ring-1 ring-inset ring-accent/38'
                    : 'bg-raised text-muted hairline hover:text-fg',
                )}
              >
                {icon}
                {label}
                {theme === value ? <Check className="size-3.5" /> : null}
              </button>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* -------------------------------------------------------------- credits */}
      {/*
        A pointer, not a second wallet. Balances, the ledger, receipts and the
        subscription all live on /wallet; duplicating any of it here would mean
        two screens to keep in step and two places for them to disagree.
      */}
      <Card id="credits">
        <CardHeader
          icon={<Coin className="size-[18px]" />}
          title="الرصيد والاشتراك"
          subtitle="الكريدت يُصرف لفتح التحديات"
          action={<CreditChip amount={credits?.balance ?? 0} />}
        />
        <CardBody>
          <p className="measure text-[13px] leading-[1.8] text-muted">
            رصيدك الحالي{' '}
            <span className="num font-semibold text-credit-400">
              {formatNumber(credits?.balance ?? 0)}
            </span>{' '}
            {creditsLabel(credits?.balance ?? 0)}. كل الحركات والفواتير وحالة اشتراكك في المحفظة.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <ButtonLink href="/wallet" size="sm">
              افتح المحفظة
            </ButtonLink>
            <ButtonLink href="/pricing" size="sm" variant="secondary">
              الخطط والحزم
            </ButtonLink>
          </div>
        </CardBody>
      </Card>

      {/* ------------------------------------------------------------- storage */}
      <Card>
        <CardHeader
          icon={online ? <Cloud className="size-[18px]" /> : <CloudOff className="size-[18px]" />}
          title="التخزين والمزامنة"
          subtitle="ذاكرة مؤقتة لسرعة الفتح — لا وضع بلا اتصال"
          action={
            <Badge tone={online ? 'success' : 'warn'} dot>
              {online ? 'متصل' : 'غير متصل'}
            </Badge>
          }
        />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="مسوّدات محلية" value={formatNumber(draftCount)} icon={<Layers className="size-[18px]" />} />
            <Stat
              label="تسليمات"
              value={formatNumber(deliveredCount)}
              tone="success"
              icon={<Check className="size-[18px]" />}
            />
            <Stat
              label="بانتظار الإرسال"
              value={formatNumber(sync.pending + sync.failed)}
              tone={sync.failed > 0 ? 'default' : 'brand'}
              icon={<Refresh className="size-[18px]" />}
            />
          </div>

          {storage && storage.quota > 0 ? (
            <div className="mt-4">
              <ProgressBar
                value={storage.usage}
                max={storage.quota}
                showLabel
                label={`${bytesToSize(storage.usage)} من ${bytesToSize(storage.quota)} مستخدمة`}
                tone={storage.usage / storage.quota > 0.85 ? 'danger' : 'brand'}
              />
              {storage.usage / storage.quota > 0.85 ? (
                <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-warn-400">
                  <Alert className="mt-px size-3.5 shrink-0" />
                  المساحة تقترب من الحد. أرسل التسليمات المعلّقة ثم أفرغ الذاكرة المؤقتة.
                </p>
              ) : null}
            </div>
          ) : null}

          {!isSupabaseConfigured ? (
            <p className="mt-4 rounded-xl bg-warn-500/10 px-3.5 py-3 text-[12px] leading-5 text-warn-400 ring-1 ring-inset ring-warn-500/25">
              وضع العرض: لا يوجد مشروع Supabase مربوط، فكل شيء يبقى على هذا الجهاز. أضف
              <span className="num mx-1" dir="ltr">
                NEXT_PUBLIC_SUPABASE_URL
              </span>
              و
              <span className="num mx-1" dir="ltr">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </span>
              لتشغيل المزامنة.
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap gap-2.5">
            <Button
              size="sm"
              variant="secondary"
              icon={<Refresh className="size-3.5" />}
              disabled={!online}
              onClick={() => void syncNow()}
            >
              مزامنة الآن
            </Button>
            {sync.failed > 0 ? (
              <Button size="sm" variant="secondary" onClick={() => void retry()}>
                {`إعادة إرسال ${sync.failed}`}
              </Button>
            ) : null}
            <Button size="sm" variant="ghost" onClick={() => void clearCaches()}>
              إفراغ الذاكرة المؤقتة
            </Button>
            <Button
              size="sm"
              variant="danger"
              icon={<Trash className="size-3.5" />}
              onClick={() => setWipeOpen(true)}
            >
              حذف البيانات المحلية
            </Button>
          </div>
        </CardBody>
      </Card>

      <Modal
        open={wipeOpen}
        onClose={() => setWipeOpen(false)}
        title="حذف البيانات المحلية"
        description="يشمل المسوّدات والملفات التي لم تُرسل بعد."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setWipeOpen(false)}>
              إلغاء
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void wipeLocal()}>
              احذف
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {sync.pending + sync.failed > 0 ? (
            <p className="rounded-xl bg-danger-500/10 px-3.5 py-3 text-[12.5px] leading-5 text-danger-400 ring-1 ring-inset ring-danger-500/25">
              {`لديك ${sync.pending + sync.failed} عنصرًا لم يُرسل. الحذف الآن يفقدها نهائيًا.`}
            </p>
          ) : (
            <p className="text-[13px] leading-6 text-muted">
              قائمة الإرسال فارغة، فالحذف آمن.
              {isSupabaseConfigured ? ' سيُعاد تحميل تقدّمك من السيرفر.' : ''}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}
