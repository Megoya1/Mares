'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { CaseStudyView, type CaseStudyItem } from '@/components/portfolio/case-study-view';
import {
  Check,
  Copy,
  Eye,
  Layers,
  Link as LinkIcon,
  Printer,
  Sparkle,
  Target,
} from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { savePortfolio, type Board, type LocalPortfolio } from '@/lib/data/repo';
import type { LocalSubmission } from '@/lib/offline/db';
import { isSupabaseConfigured, siteUrl } from '@/lib/env';
import { formatNumber, tasksLabel } from '@/lib/format';
import { cn, slugify } from '@/lib/utils';

/**
 * Portfolio editor.
 *
 * Mounted only once its data has loaded and keyed on the stored portfolio, so
 * every field is seeded by a lazy `useState` initialiser instead of an effect
 * that copies props into state after the first render.
 */
export function PortfolioEditor({
  board,
  submissions,
  stored,
  authorName,
  sprintTitle,
}: {
  board: Board;
  submissions: LocalSubmission[];
  stored: LocalPortfolio | null;
  authorName: string;
  sprintTitle: string;
}) {
  const { toast } = useToast();

  /* Eligible pieces: anything actually delivered. */
  const eligible = useMemo(
    () =>
      board.days
        .flatMap((d) => d.rows)
        .filter(
          (row) =>
            row.submission_status &&
            ['submitted', 'in_review', 'approved'].includes(row.submission_status),
        ),
    [board],
  );

  const [title, setTitle] = useState(() => stored?.title ?? `دراسة حالة · ${sprintTitle}`);
  const [headline, setHeadline] = useState(
    () =>
      stored?.headline ??
      'أربعة عشر يومًا داخل استوديو: بريف عميل كل يوم، تسليم واحد، ومراجعة مدير فني.',
  );
  const [bio, setBio] = useState(() => stored?.bio ?? '');
  const [slug, setSlug] = useState(() => stored?.slug ?? slugify(authorName, 'design-os-case'));
  const [isPublic, setIsPublic] = useState(() => stored?.is_public ?? false);
  const [watermark, setWatermark] = useState(() => stored?.watermark ?? true);

  // Default to everything delivered — editing down is easier than building up.
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(eligible.map((row) => [row.task_id, true])),
  );
  const [details, setDetails] = useState<
    Record<string, { role: string; process: string; outcome: string }>
  >({});

  const [publishOpen, setPublishOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const items: CaseStudyItem[] = useMemo(
    () =>
      eligible
        .filter((row) => selected[row.task_id])
        .map((row) => {
          const submission = submissions.find((s) => s.task_id === row.task_id);
          const extra = details[row.task_id];
          return {
            id: row.task_id,
            headline: row.task_title,
            client_name: row.client_name,
            day_number: row.day_number,
            task_title: row.task_title,
            role_summary: extra?.role?.trim() || null,
            process_notes: extra?.process?.trim() || submission?.notes || null,
            outcome_notes: extra?.outcome?.trim() || null,
            cover_path: null,
            score: row.score,
            reviewer_notes: submission?.reviewer_notes ?? null,
            submitted_at: row.submitted_at,
          } satisfies CaseStudyItem;
        })
        .sort((a, b) => a.day_number - b.day_number),
    [eligible, selected, submissions, details],
  );

  const publicUrl = `${siteUrl || 'https://design-os.app'}/case/${slug || 'my-case-study'}`;

  const persist = useCallback(
    async (extra: Partial<LocalPortfolio> = {}) => {
      await savePortfolio({
        title,
        headline: headline || null,
        bio: bio || null,
        slug: slugify(slug, 'design-os-case'),
        is_public: isPublic,
        watermark,
        items: items.map((item, index) => ({
          id: item.id,
          portfolio_id: 'local-portfolio',
          submission_id: submissions.find((s) => s.task_id === item.id)?.id ?? item.id,
          order_index: index,
          headline: item.headline,
          role_summary: item.role_summary,
          process_notes: item.process_notes,
          outcome_notes: item.outcome_notes,
          cover_path: null,
          created_at: new Date().toISOString(),
        })),
        ...extra,
      });
    },
    [title, headline, bio, slug, isPublic, watermark, items, submissions],
  );

  /* Debounced autosave. The write is async, so nothing sets state in the body. */
  useEffect(() => {
    const timer = setTimeout(() => void persist(), 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, headline, bio, slug, watermark, items.length]);

  const publish = async () => {
    setBusy(true);
    setIsPublic(true);
    await persist({ is_public: true, published_at: new Date().toISOString() });
    setBusy(false);
    setPublishOpen(false);
    toast({
      tone: 'success',
      title: 'نُشرت دراسة الحالة',
      body: isSupabaseConfigured
        ? 'الرابط جاهز للمشاركة.'
        : 'الرابط سيعمل بعد ربط مشروع Supabase ونشر الموقع.',
      duration: 6000,
    });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast({ tone: 'success', title: 'نُسخ الرابط' });
    } catch {
      toast({ tone: 'error', title: 'تعذّر النسخ', body: publicUrl });
    }
  };

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr] lg:items-start">
        {/* -------------------------------------------------------- controls */}
        <div className="space-y-4 print:hidden">
          <Card>
            <CardHeader
              icon={<Layers className="size-[18px]" />}
              title="الأعمال المضمّنة"
              subtitle={`${formatNumber(items.length)} من ${formatNumber(eligible.length)} ${tasksLabel(eligible.length)}`}
            />
            <CardBody>
              <ul className="space-y-2">
                {eligible.map((row) => {
                  const on = Boolean(selected[row.task_id]);
                  return (
                    <li key={row.task_id}>
                      <label
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-xl px-3.5 py-3 transition-colors',
                          on
                            ? 'bg-brand-500/8 ring-1 ring-inset ring-brand-500/25'
                            : 'bg-raised hairline hover:bg-sunken',
                        )}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={on}
                          onChange={(event) =>
                            setSelected((current) => ({
                              ...current,
                              [row.task_id]: event.target.checked,
                            }))
                          }
                        />
                        <span
                          className={cn(
                            'grid size-[18px] shrink-0 place-items-center rounded-md transition-colors',
                            on
                              ? 'bg-brand-500 text-white'
                              : 'bg-sunken ring-1 ring-inset ring-[var(--hairline)]',
                          )}
                        >
                          {on ? <Check className="size-3" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium">
                            {row.task_title}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-subtle">
                            اليوم <span className="num">{row.day_number}</span>
                          </span>
                        </span>
                        {row.score != null ? (
                          <Badge tone="success">
                            <span className="num">{row.score}</span>
                          </Badge>
                        ) : null}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader icon={<Target className="size-[18px]" />} title="الغلاف" />
            <CardBody className="space-y-3.5">
              <div>
                <label htmlFor="pf-title" className="text-[11.5px] font-medium text-muted">
                  العنوان
                </label>
                <input
                  id="pf-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl bg-raised px-3.5 text-[13.5px] outline-none hairline focus:ring-2 focus:ring-brand-500/40"
                />
              </div>

              <div>
                <label htmlFor="pf-headline" className="text-[11.5px] font-medium text-muted">
                  السطر الأول — ما تغيّر عند العميل
                </label>
                <textarea
                  id="pf-headline"
                  rows={3}
                  value={headline}
                  onChange={(event) => setHeadline(event.target.value)}
                  className="mt-1.5 w-full resize-y rounded-xl bg-raised px-3.5 py-2.5 text-[13px] leading-6 outline-none hairline focus:ring-2 focus:ring-brand-500/40"
                />
              </div>

              <div>
                <label htmlFor="pf-bio" className="text-[11.5px] font-medium text-muted">
                  نبذة عنك
                </label>
                <textarea
                  id="pf-bio"
                  rows={3}
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  placeholder="سطران: ماذا تفعل، وما الذي تريد أن يُوظَّف من أجله."
                  className="mt-1.5 w-full resize-y rounded-xl bg-raised px-3.5 py-2.5 text-[13px] leading-6 outline-none hairline placeholder:text-subtle focus:ring-2 focus:ring-brand-500/40"
                />
              </div>

              <div>
                <label htmlFor="pf-slug" className="text-[11.5px] font-medium text-muted">
                  الرابط العام
                </label>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl bg-raised px-3 hairline focus-within:ring-2 focus-within:ring-brand-500/40">
                  <span className="num shrink-0 text-[11px] text-subtle" dir="ltr">
                    /case/
                  </span>
                  <input
                    id="pf-slug"
                    dir="ltr"
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    className="h-10 min-w-0 flex-1 bg-transparent text-start font-mono text-[12.5px] outline-none"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-sunken px-3.5 py-3">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={watermark}
                  onChange={(event) => setWatermark(event.target.checked)}
                />
                <span
                  className={cn(
                    'mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-md transition-colors',
                    watermark
                      ? 'bg-brand-500 text-white'
                      : 'bg-raised ring-1 ring-inset ring-[var(--hairline)]',
                  )}
                >
                  {watermark ? <Check className="size-3" /> : null}
                </span>
                <span>
                  <span className="block text-[12.5px] font-medium">علامة Design OS</span>
                  <span className="mt-0.5 block text-[11px] leading-5 text-subtle">
                    تظهر في تذييل الملف والرابط العام.
                  </span>
                </span>
              </label>
            </CardBody>
          </Card>

          {/* Per-item narrative: situation → choice → effect. */}
          {items.length > 0 ? (
            <Card>
              <CardHeader
                icon={<Sparkle className="size-[18px]" />}
                title="القرار خلف كل عمل"
                subtitle="ثلاثة أسطر لكل قطعة تكفي"
              />
              <CardBody className="space-y-4">
                {items.map((item) => (
                  <div key={item.id} className="rounded-xl bg-sunken p-3.5">
                    <p className="text-[12px] font-semibold">
                      <span className="num me-1.5 text-brand-400">
                        {String(item.day_number).padStart(2, '0')}
                      </span>
                      {item.task_title}
                    </p>
                    <div className="mt-2.5 space-y-2">
                      {(
                        [
                          ['role', 'دورك'],
                          ['process', 'القرار'],
                          ['outcome', 'الأثر'],
                        ] as const
                      ).map(([field, label]) => (
                        <input
                          key={field}
                          value={details[item.id]?.[field] ?? ''}
                          placeholder={label}
                          onChange={(event) =>
                            setDetails((current) => ({
                              ...current,
                              [item.id]: {
                                role: current[item.id]?.role ?? '',
                                process: current[item.id]?.process ?? '',
                                outcome: current[item.id]?.outcome ?? '',
                                [field]: event.target.value,
                              },
                            }))
                          }
                          className="h-9 w-full rounded-lg bg-raised px-3 text-[12.5px] outline-none hairline placeholder:text-subtle focus:ring-2 focus:ring-brand-500/35"
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </CardBody>
            </Card>
          ) : null}

          {/* ------------------------------------------------------- export */}
          <Card>
            <CardHeader icon={<Printer className="size-[18px]" />} title="التصدير" />
            <CardBody className="space-y-2.5">
              <Button
                block
                icon={<Printer className="size-4" />}
                onClick={() => window.print()}
                disabled={items.length === 0}
              >
                صدّر PDF
              </Button>
              <p className="text-[11px] leading-5 text-subtle">
                يفتح نافذة الطباعة — اختر «حفظ كـ PDF». التنسيق مُهيّأ لمقاس A4 بهوامش صحيحة.
              </p>

              <div className="hairline-t pt-3">
                {isPublic ? (
                  <>
                    <div className="flex items-center gap-2 rounded-xl bg-success-500/10 px-3.5 py-3 ring-1 ring-inset ring-success-500/25">
                      <Check className="size-4 shrink-0 text-success-400" />
                      <p className="text-[12px] text-success-400">الرابط العام مُفعّل</p>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-raised px-3 py-2 hairline">
                      <LinkIcon className="size-3.5 shrink-0 text-subtle" />
                      <span dir="ltr" className="num min-w-0 flex-1 truncate text-[11px] text-muted">
                        {publicUrl}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyLink()}
                        aria-label="نسخ الرابط"
                        className="grid size-7 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-sunken hover:text-fg"
                      >
                        <Copy className="size-3.5" />
                      </button>
                    </div>
                    <Button
                      block
                      variant="ghost"
                      size="sm"
                      className="mt-2"
                      onClick={async () => {
                        setIsPublic(false);
                        await persist({ is_public: false });
                        toast({ tone: 'info', title: 'أُلغي النشر' });
                      }}
                    >
                      إلغاء النشر
                    </Button>
                  </>
                ) : (
                  <Button
                    block
                    variant="secondary"
                    icon={<LinkIcon className="size-4" />}
                    disabled={items.length === 0}
                    onClick={() => setPublishOpen(true)}
                  >
                    انشر رابطًا عامًا
                  </Button>
                )}
              </div>
            </CardBody>
          </Card>
        </div>

        {/* --------------------------------------------------------- preview */}
        <motion.div
          id="preview"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="mb-3 flex items-center justify-between gap-3 print:hidden">
            <p className="flex items-center gap-2 text-[12.5px] text-muted">
              <Eye className="size-4" />
              معاينة — هذا بالضبط ما سيراه من يفتح الرابط
            </p>
            {isPublic ? <Badge tone="success">منشور</Badge> : <Badge tone="neutral">مسوّدة</Badge>}
          </div>

          <div className="panel overflow-hidden px-5 py-8 sm:px-9 sm:py-10">
            <CaseStudyView
              data={{
                title,
                headline: headline || null,
                bio: bio || null,
                authorName,
                authorHandle: null,
                authorHeadline: null,
                sprintTitle,
                publishedAt: stored?.published_at ?? null,
                watermark,
                items,
              }}
            />
          </div>
        </motion.div>
      </div>

      {/* ----------------------------------------------------------- publish */}
      <Modal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        title="نشر رابط عام"
        description="سيصبح المحتوى مقروءًا لأي شخص يملك الرابط."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPublishOpen(false)}>
              إلغاء
            </Button>
            <Button loading={busy} onClick={() => void publish()} data-autofocus>
              انشر الآن
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-raised px-3.5 py-3 hairline">
            <p className="text-[11px] text-subtle">الرابط</p>
            <p dir="ltr" className="num mt-1 truncate text-[12px] text-fg">
              {publicUrl}
            </p>
          </div>
          <ul className="space-y-2 text-[12.5px] leading-6 text-muted">
            {[
              'يظهر اسمك، عناوين الأعمال، والقرارات التي كتبتها.',
              'لا تظهر ملفاتك الأصلية ولا ملاحظاتك الخاصة.',
              'يمكنك إلغاء النشر في أي وقت.',
            ].map((line) => (
              <li key={line} className="flex gap-2.5">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-400" />
                {line}
              </li>
            ))}
          </ul>
          {!isSupabaseConfigured ? (
            <p className="rounded-xl bg-warn-500/10 px-3.5 py-3 text-[12px] leading-5 text-warn-400 ring-1 ring-inset ring-warn-500/25">
              وضع العرض: الرابط يُحفظ محليًا ولن يعمل للآخرين حتى يُربط مشروع Supabase.
            </p>
          ) : null}
        </div>
      </Modal>
    </>
  );
}
