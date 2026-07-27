import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { SubmissionState, SyncState, TaskKind } from '@/types/database';

type Tone = 'neutral' | 'accent' | 'brand' | 'credit' | 'success' | 'danger' | 'info' | 'warn';

const TONES: Record<Tone, string> = {
  neutral: 'bg-raised text-muted ring-1 ring-inset ring-[var(--hairline)]',
  accent: 'bg-accent-wash text-accent-ink ring-1 ring-inset ring-accent/28',
  brand: 'bg-accent-wash text-accent-ink ring-1 ring-inset ring-accent/28',
  credit: 'bg-credit-500/14 text-credit-400 ring-1 ring-inset ring-credit-500/25',
  success: 'bg-success-500/12 text-success-400 ring-1 ring-inset ring-success-500/25',
  danger: 'bg-danger-500/12 text-danger-400 ring-1 ring-inset ring-danger-500/25',
  info: 'bg-info-500/12 text-info-400 ring-1 ring-inset ring-info-500/25',
  warn: 'bg-warn-500/14 text-warn-400 ring-1 ring-inset ring-warn-500/25',
};

export function Badge({
  children,
  tone = 'neutral',
  icon,
  className,
  dot = false,
}: {
  children: ReactNode;
  tone?: Tone;
  icon?: ReactNode;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] leading-4 font-medium',
        TONES[tone],
        className,
      )}
    >
      {dot ? <span className="size-1.5 rounded-full bg-current" /> : icon}
      {children}
    </span>
  );
}

const SUBMISSION_LABELS: Record<SubmissionState, { label: string; tone: Tone }> = {
  draft: { label: 'مسوّدة', tone: 'neutral' },
  queued: { label: 'في قائمة الإرسال', tone: 'warn' },
  submitted: { label: 'مُسلَّم', tone: 'brand' },
  in_review: { label: 'تحت المراجعة', tone: 'info' },
  approved: { label: 'مقبول', tone: 'success' },
  revise: { label: 'يحتاج تعديل', tone: 'danger' },
};

export function SubmissionBadge({ status }: { status: SubmissionState }) {
  const config = SUBMISSION_LABELS[status];
  return (
    <Badge tone={config.tone} dot>
      {config.label}
    </Badge>
  );
}

const SYNC_LABELS: Record<SyncState, { label: string; tone: Tone }> = {
  pending: { label: 'بانتظار المزامنة', tone: 'warn' },
  syncing: { label: 'تتم المزامنة', tone: 'info' },
  synced: { label: 'محفوظ على السيرفر', tone: 'success' },
  failed: { label: 'فشل الإرسال', tone: 'danger' },
  conflict: { label: 'تعارض', tone: 'danger' },
};

export function SyncBadge({ status }: { status: SyncState }) {
  const config = SYNC_LABELS[status];
  return (
    <Badge tone={config.tone} dot>
      {config.label}
    </Badge>
  );
}

export const TASK_KIND_LABELS: Record<TaskKind, { label: string; tone: Tone }> = {
  micro: { label: 'مهمة سريعة', tone: 'credit' },
  brief: { label: 'بريف عميل', tone: 'brand' },
  audit: { label: 'تدقيق', tone: 'info' },
  live_review: { label: 'مراجعة مباشرة', tone: 'warn' },
  capstone: { label: 'مشروع ختامي', tone: 'success' },
};

export function TaskKindBadge({ kind }: { kind: TaskKind }) {
  const config = TASK_KIND_LABELS[kind];
  return <Badge tone={config.tone}>{config.label}</Badge>;
}

/** Credits chip. Numerals are LTR-isolated so "+150" never flips. */
export function CreditChip({
  amount,
  className,
  signed = false,
}: {
  amount: number;
  className?: string;
  signed?: boolean;
}) {
  const sign = signed && amount > 0 ? '+' : '';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-credit-500/14 px-2.5 py-1',
        'text-[11.5px] font-semibold text-credit-400 ring-1 ring-inset ring-credit-500/25',
        className,
      )}
    >
      <span className="num text-[11.5px]">{`${sign}${amount}`}</span>
      كريدت
    </span>
  );
}
