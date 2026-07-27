'use client';

import { motion } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { ProgressBar } from '@/components/ui/progress';
import { Alert, Bolt, Check, Clock, X } from '@/components/ui/icons';
import { cn } from '@/lib/utils';
import type { AuditResult, AuditState } from '@/types/database';

const METRIC_LABELS: Record<keyof AuditResult['detected'], string> = {
  alignment_issues: 'أخطاء محاذاة',
  spacing_scale_violations: 'خروج عن سلّم المسافات',
  contrast_failures: 'تباين غير كافٍ',
  font_count: 'عدد الخطوط',
  color_count: 'عدد الألوان',
};

/** Zero is good for defects; counts are neutral. */
const LOWER_IS_BETTER: (keyof AuditResult['detected'])[] = [
  'alignment_issues',
  'spacing_scale_violations',
  'contrast_failures',
];

/**
 * Automated micro-audit result.
 *
 * The model is used strictly as a structured extractor — counts, booleans, and
 * a per-criterion evidence string — never as a source of encouragement or prose.
 * The art director gives the opinion; this gives the measurements.
 */
export function AuditPanel({ status, audit }: { status: AuditState; audit: AuditResult | null }) {
  if (status === 'none' && !audit) {
    return (
      <div className="rounded-xl bg-sunken px-4 py-4">
        <p className="flex items-center gap-2 text-[13px] font-medium text-muted">
          <Bolt className="size-4 text-accent-ink" />
          التدقيق الآلي
        </p>
        <p className="mt-1.5 text-[12.5px] leading-6 text-subtle">
          بعد التسليم يُفحص عملك بنيويًا — المحاذاة، سلّم المسافات، التباين، عدد الخطوط والألوان —
          وتظهر النتيجة هنا قبل أن تراها المديرة الفنية.
        </p>
      </div>
    );
  }

  if (status === 'queued' || status === 'running') {
    return (
      <div className="rounded-xl bg-info-500/8 px-4 py-4 ring-1 ring-inset ring-info-500/20">
        <p className="flex items-center gap-2 text-[13px] font-medium text-info-400">
          <Clock className="size-4 animate-pulse" />
          {status === 'queued' ? 'التدقيق في قائمة الانتظار' : 'جارٍ التدقيق'}
        </p>
        <p className="mt-1.5 text-[12.5px] leading-5 text-subtle">
          {status === 'queued'
            ? 'سيبدأ الفحص عند عودة الاتصال. لا حاجة للانتظار — يمكنك إغلاق الصفحة.'
            : 'ثوانٍ فقط.'}
        </p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-sunken">
          <motion.div
            className="h-full w-1/3 rounded-full bg-info-500"
            animate={{ x: ['-100%', '300%'] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          />
        </div>
      </div>
    );
  }

  if (status === 'failed' || !audit) {
    return (
      <div className="rounded-xl bg-warn-500/8 px-4 py-4 ring-1 ring-inset ring-warn-500/20">
        <p className="flex items-center gap-2 text-[13px] font-medium text-warn-400">
          <Alert className="size-4" />
          لم يكتمل التدقيق الآلي
        </p>
        <p className="mt-1.5 text-[12.5px] leading-5 text-subtle">
          هذا لا يؤثر على تسليمك. المديرة الفنية ستراجع العمل كما هو.
        </p>
      </div>
    );
  }

  const verdict = {
    pass: { tone: 'success' as const, label: 'مطابق للمعايير' },
    revise: { tone: 'warn' as const, label: 'يحتاج تعديلًا' },
    incomplete: { tone: 'danger' as const, label: 'ناقص' },
  }[audit.verdict];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl bg-sunken p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[13px] font-semibold">
          <Bolt className="size-4 text-accent-ink" />
          نتيجة التدقيق الآلي
        </p>
        <Badge tone={verdict.tone} dot>
          {verdict.label}
        </Badge>
      </div>

      <div className="mt-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11.5px] text-subtle">الدرجة البنيوية</span>
          <span className="num text-lg font-semibold">{`${audit.score}/100`}</span>
        </div>
        <ProgressBar
          className="mt-1.5"
          value={audit.score}
          tone={audit.score >= 80 ? 'success' : audit.score >= 55 ? 'credit' : 'danger'}
        />
      </div>

      {/* Measurements — the part a model can genuinely be trusted with. */}
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.keys(METRIC_LABELS) as (keyof AuditResult['detected'])[]).map((key) => {
          const value = audit.detected[key];
          const bad = LOWER_IS_BETTER.includes(key) && value > 0;
          return (
            <div key={key} className="rounded-lg bg-raised px-3 py-2.5">
              <dt className="text-[10.5px] leading-4 text-subtle">{METRIC_LABELS[key]}</dt>
              <dd
                className={cn(
                  'num mt-0.5 text-[15px] font-semibold',
                  bad ? 'text-danger-400' : 'text-fg',
                )}
              >
                {value}
              </dd>
            </div>
          );
        })}
      </dl>

      {audit.criteria.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {audit.criteria.map((criterion) => (
            <li key={criterion.id} className="flex gap-2.5">
              <span
                className={cn(
                  'mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full',
                  criterion.met
                    ? 'bg-success-500/18 text-success-400'
                    : 'bg-danger-500/18 text-danger-400',
                )}
              >
                {criterion.met ? <Check className="size-3" /> : <X className="size-3" />}
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    'block text-[12.5px] font-medium',
                    criterion.met ? 'text-fg' : 'text-danger-400',
                  )}
                >
                  {criterion.label}
                </span>
                {criterion.evidence ? (
                  <span className="mt-0.5 block text-[11.5px] leading-5 text-subtle">
                    {criterion.evidence}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {audit.missing_deliverables.length > 0 ? (
        <div className="mt-4 rounded-lg bg-danger-500/8 px-3.5 py-3 ring-1 ring-inset ring-danger-500/20">
          <p className="text-[11.5px] font-semibold text-danger-400">مخرجات ناقصة</p>
          <ul className="mt-1.5 space-y-1">
            {audit.missing_deliverables.map((item) => (
              <li key={item} className="text-[12px] text-muted">
                — {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="num mt-3.5 text-[10.5px] text-subtle">{audit.model}</p>
    </motion.div>
  );
}
