'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Alert, Cloud, CloudOff, Refresh } from '@/components/ui/icons';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useOffline } from '@/components/offline-provider';
import { useRepo } from '@/hooks/use-repo';
import { listOutbox } from '@/lib/offline/outbox';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

const KIND_LABELS: Record<string, string> = {
  'submission.upsert': 'تسليم مهمة',
  'dayOne.complete': 'مهمة اليوم الأول',
  'hint.reveal': 'فتح شرح أداة',
  'challenge.unlock': 'فتح تحدٍّ',
  'purchase.record': 'تسجيل فاتورة',
  'subscription.save': 'تحديث الاشتراك',
  'profile.save': 'حفظ الملف الشخصي',
  'rsvp.set': 'تأكيد حضور جلسة',
  'portfolio.save': 'حفظ ملف الأعمال',
  'audit.request': 'تدقيق آلي',
};

/**
 * Connection + write-queue status.
 *
 * Always visible rather than only on failure. The learner's real question is
 * "did my work actually save?", and a permanent, specific answer is worth the
 * header space — more so now that files upload immediately and only small
 * mutations pass through the queue, so a non-empty queue is genuinely unusual.
 */
export function SyncIndicator() {
  const { online, sync, retry } = useOffline();
  const [open, setOpen] = useState(false);
  const { data: entries } = useRepo(() => listOutbox(), []);

  const pending = sync.pending;
  const failed = sync.failed;

  /*
   * Order matters. `local-only` outranks a non-empty queue: with no project
   * connected those entries will never drain, and showing a spinner labelled
   * "syncing" would be a lie about where the learner's work lives.
   */
  const state =
    sync.phase === 'local-only'
      ? { tone: 'warn' as const, label: 'محلي فقط', icon: <CloudOff className="size-4" /> }
      : !online
        ? { tone: 'warn' as const, label: 'غير متصل', icon: <CloudOff className="size-4" /> }
        : failed > 0
          ? { tone: 'danger' as const, label: 'فشل إرسال', icon: <Alert className="size-4" /> }
          : pending > 0
            ? {
                tone: 'info' as const,
                label: 'قيد المزامنة',
                icon: <Refresh className="size-4 animate-spin" />,
              }
            : { tone: 'success' as const, label: 'محفوظ', icon: <Cloud className="size-4" /> };

  const tones = {
    warn: 'text-warn-400 bg-warn-500/12 ring-warn-500/25',
    danger: 'text-danger-400 bg-danger-500/12 ring-danger-500/25',
    info: 'text-info-400 bg-info-500/12 ring-info-500/25',
    success: 'text-success-400 bg-success-500/10 ring-success-500/20',
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'flex h-9 items-center gap-2 rounded-xl px-2.5 text-[12px] font-medium ring-1 ring-inset transition-colors',
          tones[state.tone],
        )}
        aria-label={`حالة المزامنة: ${state.label}`}
      >
        {state.icon}
        <span className="hidden sm:inline">{state.label}</span>
        <AnimatePresence>
          {pending + failed > 0 ? (
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              className="num rounded-full bg-current/20 px-1.5 text-[10.5px]"
            >
              {pending + failed}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="حالة المزامنة"
        description="الملفات تُرفع فورًا. ما ينتظر هنا هو التسليمات والملاحظات فقط."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              إغلاق
            </Button>
            <Button
              variant="secondary"
              icon={<Refresh className="size-4" />}
              onClick={() => void retry()}
              disabled={!online}
            >
              إعادة المحاولة الآن
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl bg-sunken p-3.5">
              <p className="text-[11px] text-subtle">الاتصال</p>
              <p className="mt-1 text-[13.5px] font-semibold">{online ? 'متصل' : 'غير متصل'}</p>
            </div>
            <div className="rounded-xl bg-sunken p-3.5">
              <p className="text-[11px] text-subtle">في الانتظار</p>
              <p className="num mt-1 text-[13.5px] font-semibold">{pending}</p>
            </div>
            <div className="rounded-xl bg-sunken p-3.5">
              <p className="text-[11px] text-subtle">آخر مزامنة</p>
              <p className="mt-1 text-[13.5px] font-semibold">
                {sync.lastSyncedAt ? formatRelative(new Date(sync.lastSyncedAt)) : '—'}
              </p>
            </div>
          </div>

          {sync.phase === 'local-only' ? (
            <p className="rounded-xl bg-warn-500/10 px-3.5 py-3 text-[12.5px] leading-5 text-warn-400 ring-1 ring-inset ring-warn-500/25">
              لا يوجد مشروع Supabase مربوط، لذا يبقى كل شيء على هذا الجهاز. اربط المشروع لمزامنة
              تسليماتك ومشاركة ملف أعمالك.
            </p>
          ) : null}

          {sync.lastError && failed > 0 ? (
            <p className="rounded-xl bg-danger-500/10 px-3.5 py-3 text-[12px] leading-5 text-danger-400 ring-1 ring-inset ring-danger-500/25">
              <span dir="ltr" className="font-mono text-[11px]">
                {sync.lastError}
              </span>
            </p>
          ) : null}

          <div>
            <p className="text-[12px] font-medium text-muted">قائمة الإرسال</p>
            {entries && entries.length > 0 ? (
              <ul className="mt-2.5 space-y-2">
                {entries.slice(0, 12).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-sunken px-3.5 py-2.5"
                  >
                    <span className="min-w-0 text-[12.5px] text-fg">
                      {KIND_LABELS[entry.kind] ?? entry.kind}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {entry.attempts > 0 ? (
                        <span className="text-[10.5px] text-subtle">
                          محاولة <span className="num">{entry.attempts}</span>
                        </span>
                      ) : null}
                      <Badge
                        tone={
                          entry.status === 'failed'
                            ? 'danger'
                            : entry.status === 'syncing'
                              ? 'info'
                              : 'warn'
                        }
                        dot
                      >
                        {entry.status === 'failed'
                          ? 'فشل'
                          : entry.status === 'syncing'
                            ? 'جارٍ'
                            : 'بالانتظار'}
                      </Badge>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2.5 rounded-xl bg-sunken px-3.5 py-4 text-center text-[12.5px] text-subtle">
                لا يوجد شيء بانتظار الإرسال.
              </p>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
