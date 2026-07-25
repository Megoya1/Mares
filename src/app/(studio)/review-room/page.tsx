'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Card, CardBody, EmptyState, Eyebrow } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button, ButtonLink } from '@/components/ui/button';
import { SkeletonCard } from '@/components/ui/skeleton';
import {
  Alert,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Play,
  Send,
  Users,
  Video,
} from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useRepo } from '@/hooks/use-repo';
import { useNow } from '@/hooks/use-external';
import { getBoard, getRsvp, getSessions, setRsvp } from '@/lib/data/repo';
import {
  countdownParts,
  formatDateFull,
  formatMinutes,
  formatTimeRange,
  formatRelative,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ReviewSession } from '@/types/database';

const PROVIDER_LABELS: Record<ReviewSession['provider'], string> = {
  zoom: 'Zoom',
  meet: 'Google Meet',
  custom: 'بث مباشر',
};

/** The join window opens 10 minutes early and closes when the session ends. */
function joinState(session: ReviewSession, now: number) {
  const start = new Date(session.starts_at).getTime();
  const end = new Date(session.ends_at).getTime();
  if (now >= start - 10 * 60_000 && now <= end) return 'open' as const;
  if (now > end) return 'ended' as const;
  return 'early' as const;
}

/* -------------------------------------------------------------------------- */
/* Countdown                                                                  */
/* -------------------------------------------------------------------------- */

function Countdown({ target }: { target: string }) {
  const now = useNow(1000);
  const parts = countdownParts(target, now);

  const cells: [number, string][] = [
    [parts.days, 'يوم'],
    [parts.hours, 'ساعة'],
    [parts.minutes, 'دقيقة'],
    [parts.seconds, 'ثانية'],
  ];

  return (
    <div className="flex gap-2">
      {cells.map(([value, label]) => (
        <div
          key={label}
          className="min-w-[58px] rounded-xl bg-sunken px-2.5 py-2 text-center hairline"
        >
          <p className="num text-xl leading-7 font-semibold text-fg">
            {String(value).padStart(2, '0')}
          </p>
          <p className="text-[10px] text-subtle">{label}</p>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* RSVP                                                                       */
/* -------------------------------------------------------------------------- */

const RSVP_OPTIONS = [
  { id: 'going', label: 'سأحضر' },
  { id: 'maybe', label: 'ربما' },
  { id: 'declined', label: 'لن أحضر' },
] as const;

function RsvpBlock({ session }: { session: ReviewSession }) {
  const { toast } = useToast();
  const { data: rsvp, reload } = useRepo(() => getRsvp(session.id), [session.id]);
  const { data: board } = useRepo(() => getBoard(), []);
  const [question, setQuestion] = useState('');
  const [pieceId, setPieceId] = useState('');
  const [busy, setBusy] = useState(false);

  const submittedWork = useMemo(
    () =>
      board?.days
        .flatMap((d) => d.rows)
        .filter(
          (r) =>
            r.submission_id &&
            r.submission_status &&
            ['submitted', 'in_review', 'approved'].includes(r.submission_status),
        ) ?? [],
    [board],
  );

  const current = rsvp?.status ?? null;

  const save = async (status: (typeof RSVP_OPTIONS)[number]['id']) => {
    setBusy(true);
    await setRsvp(session.id, status, {
      submissionId: pieceId || (rsvp?.submission_id ?? null),
      question: question || (rsvp?.question ?? null),
    });
    setBusy(false);
    reload();
    toast({
      tone: 'success',
      title: status === 'going' ? 'سُجّل حضورك' : 'حُدّث ردّك',
      body:
        status === 'going'
          ? 'ستصلك تذكرة قبل الجلسة بساعة.'
          : undefined,
    });
  };

  return (
    <div className="rounded-xl bg-sunken p-4">
      <p className="text-[12.5px] font-semibold">تأكيد الحضور</p>

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        {RSVP_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            disabled={busy}
            onClick={() => void save(option.id)}
            className={cn(
              'rounded-lg py-2.5 text-[12.5px] font-medium transition-colors',
              current === option.id
                ? option.id === 'going'
                  ? 'bg-success-500/16 text-success-400 ring-1 ring-inset ring-success-500/35'
                  : option.id === 'maybe'
                    ? 'bg-warn-500/16 text-warn-400 ring-1 ring-inset ring-warn-500/35'
                    : 'bg-raised text-muted ring-1 ring-inset ring-[var(--hairline)]'
                : 'bg-raised text-muted hover:text-fg',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {current === 'going' ? (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="mt-4 space-y-3.5 overflow-hidden"
        >
          <div>
            <label htmlFor="piece" className="text-[11.5px] font-medium text-muted">
              العمل الذي تريد نقده
            </label>
            <select
              id="piece"
              value={pieceId || (rsvp?.submission_id ?? '')}
              onChange={(event) => setPieceId(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl bg-raised px-3 text-[13px] text-fg outline-none hairline focus:ring-2 focus:ring-brand-500/40"
            >
              <option value="">— اختر تسليمًا —</option>
              {submittedWork.map((row) => (
                <option key={row.submission_id} value={row.submission_id ?? ''}>
                  {`اليوم ${row.day_number} · ${row.task_title}`}
                </option>
              ))}
            </select>
            {submittedWork.length === 0 ? (
              <p className="mt-1.5 text-[11px] text-warn-400">
                لا يوجد تسليم بعد. سلّم مهمة واحدة على الأقل لتُنقد في الجلسة.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="question" className="text-[11.5px] font-medium text-muted">
              سؤالك المحدد للمديرة الفنية
            </label>
            <textarea
              id="question"
              rows={3}
              value={question || (rsvp?.question ?? '')}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="مثال: هل الشبكة تنكسر عندما يطول العنوان العربي؟ وما البديل؟"
              className="mt-1.5 w-full resize-y rounded-xl bg-raised px-3.5 py-2.5 text-[13px] leading-6 text-fg outline-none hairline placeholder:text-subtle focus:ring-2 focus:ring-brand-500/40"
            />
          </div>

          <Button
            size="sm"
            variant="secondary"
            icon={<Send className="size-3.5" />}
            loading={busy}
            onClick={() => void save('going')}
          >
            حفظ التفاصيل
          </Button>
        </motion.div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function ReviewRoomPage() {
  const { data: sessions, loading } = useRepo(() => getSessions(), []);
  const now = useNow(30_000);

  const { next, upcoming, past } = useMemo(() => {
    const all = sessions ?? [];
    const future = all
      .filter((s) => s.status !== 'canceled' && new Date(s.ends_at).getTime() >= now)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const previous = all
      .filter((s) => new Date(s.ends_at).getTime() < now || s.status === 'ended')
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    return { next: future[0] ?? null, upcoming: future.slice(1), past: previous };
  }, [sessions, now]);

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <Eyebrow>غرفة المراجعة المباشرة</Eyebrow>
        <h1 className="mt-1.5 text-[clamp(1.4rem,3.6vw,1.9rem)] leading-tight font-bold tracking-tight">
          جلسة المدير الفني
        </h1>
        <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-muted">
          عملك على الشاشة أمام الدفعة، وأنت تشرح قراراتك. هذا التمرين — لا التسليم نفسه — هو ما
          يفرّق المصمم عن منفّذ الطلبات.
        </p>
      </header>

      {/* --------------------------------------------------------- next up */}
      {next ? (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        >
          <Card className="relative overflow-hidden">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-28 end-10 size-72 rounded-full opacity-[0.18] blur-3xl"
              style={{ background: 'radial-gradient(circle, oklch(62% 0.215 285), transparent 70%)' }}
            />

            <div className="relative px-5 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {joinState(next, now) === 'open' ? (
                      <Badge tone="danger" dot>
                        الآن مباشر
                      </Badge>
                    ) : (
                      <Badge tone="brand" dot>
                        الجلسة القادمة
                      </Badge>
                    )}
                    <Badge tone="neutral" icon={<Video className="size-3.5" />}>
                      {PROVIDER_LABELS[next.provider]}
                    </Badge>
                    {next.cohort_id === null ? <Badge tone="credit">مفتوحة للجميع</Badge> : null}
                  </div>

                  <h2 className="mt-3 text-[clamp(1.15rem,2.8vw,1.45rem)] leading-tight font-bold">
                    {next.title}
                  </h2>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-muted">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="size-4" />
                      {formatDateFull(next.starts_at)}
                    </span>
                    <span className="num flex items-center gap-1.5">
                      <Clock className="size-4" />
                      {formatTimeRange(next.starts_at, next.ends_at)}
                    </span>
                    <span className="text-subtle">{next.timezone}</span>
                  </div>
                </div>

                {joinState(next, now) === 'early' ? <Countdown target={next.starts_at} /> : null}
              </div>
            </div>

            <CardBody className="relative pt-5">
              <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
                <div>
                  {/* Director */}
                  <div className="flex items-center gap-3.5 rounded-xl bg-sunken p-4">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-500/15 text-[16px] font-bold text-brand-400">
                      {next.director_name.charAt(0)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold">{next.director_name}</p>
                      <p className="mt-0.5 truncate text-[12px] text-muted">{next.director_role}</p>
                    </div>
                    <span className="ms-auto flex shrink-0 items-center gap-1.5 text-[11.5px] text-subtle">
                      <Users className="size-3.5" />
                      <span className="num">{next.capacity}</span> مقعد
                    </span>
                  </div>

                  {/* Agenda */}
                  <div className="mt-4">
                    <p className="text-[12.5px] font-semibold">جدول الجلسة</p>
                    <ol className="mt-3 space-y-0">
                      {next.agenda.map((item, index) => {
                        const offset = next.agenda
                          .slice(0, index)
                          .reduce((sum, a) => sum + a.minutes, 0);
                        return (
                          <li key={item.label} className="relative flex gap-3.5 pb-4 last:pb-0">
                            {/* Spine on the inline-start side (right, in RTL). */}
                            {index < next.agenda.length - 1 ? (
                              <span
                                aria-hidden
                                className="absolute top-6 bottom-0 start-[11px] w-px bg-line"
                              />
                            ) : null}
                            <span className="relative z-10 mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-raised text-[10.5px] font-semibold text-brand-400 ring-1 ring-inset ring-brand-500/25">
                              <span className="num">{index + 1}</span>
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] leading-5 text-fg">{item.label}</p>
                              <p className="mt-0.5 text-[11px] text-subtle">
                                <span className="num">{`${offset}–${offset + item.minutes}`}</span>{' '}
                                دقيقة · {formatMinutes(item.minutes)}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Join — the streaming integration point. */}
                  <div className="rounded-xl bg-sunken p-4">
                    <p className="text-[12.5px] font-semibold">الانضمام</p>

                    {next.stream_url ? (
                      <>
                        <ButtonLink
                          href={next.stream_url}
                          external
                          block
                          className="mt-3"
                          size="md"
                          variant={joinState(next, now) === 'open' ? 'primary' : 'secondary'}
                          icon={<Play className="size-4" />}
                        >
                          {joinState(next, now) === 'open' ? 'انضم الآن' : 'رابط الجلسة'}
                        </ButtonLink>
                        <p className="num mt-2 truncate text-[10.5px] text-subtle" dir="ltr">
                          {next.stream_url}
                        </p>
                      </>
                    ) : (
                      <p className="mt-3 rounded-lg bg-raised px-3.5 py-3 text-[12px] leading-5 text-subtle">
                        رابط البث يُنشر قبل الجلسة بـ ٣٠ دقيقة، ويظهر هنا تلقائيًا.
                      </p>
                    )}

                    {joinState(next, now) === 'early' ? (
                      <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-5 text-subtle">
                        <Clock className="mt-px size-3.5 shrink-0" />
                        يُفتح الانضمام قبل الموعد بعشر دقائق.
                      </p>
                    ) : null}
                  </div>

                  <RsvpBlock session={next} />

                  <div className="rounded-xl bg-warn-500/8 p-4 ring-1 ring-inset ring-warn-500/20">
                    <p className="flex items-center gap-2 text-[12px] font-semibold text-warn-400">
                      <Alert className="size-4" />
                      قاعدة الجلسة
                    </p>
                    <p className="mt-1.5 text-[12px] leading-6 text-muted">
                      «ما عندي أسئلة» غير مقبول. اكتب سؤالك قبل الجلسة — بدونه لا يُعرض عملك.
                    </p>
                  </div>
                </div>
              </div>
            </CardBody>
          </Card>
        </motion.section>
      ) : (
        <EmptyState
          icon={<Calendar className="size-6" />}
          title="لا جلسات مجدولة حاليًا"
          body="تُنشر جلسات النقد في بداية كل أسبوع من السبرنت، وستظهر هنا مع رابط البث."
        />
      )}

      {/* -------------------------------------------------------- upcoming */}
      {upcoming.length > 0 ? (
        <section>
          <h2 className="text-[14px] font-semibold">جلسات قادمة</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {upcoming.map((session) => (
              <Card key={session.id} interactive className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold">{session.title}</p>
                    <p className="mt-1 text-[12px] text-muted">{session.director_name}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-subtle">
                      <span>{formatRelative(session.starts_at)}</span>
                      <span className="num">
                        {formatTimeRange(session.starts_at, session.ends_at)}
                      </span>
                    </p>
                  </div>
                  {session.cohort_id === null ? <Badge tone="credit">مفتوحة</Badge> : null}
                </div>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {/* ------------------------------------------------------------ past */}
      {past.length > 0 ? (
        <section>
          <h2 className="text-[14px] font-semibold">جلسات سابقة</h2>
          <div className="mt-3 space-y-2.5">
            {past.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-raised px-4 py-3.5 hairline"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">{session.title}</p>
                  <p className="mt-0.5 text-[11.5px] text-subtle">
                    {formatDateFull(session.starts_at)} · {session.director_name}
                  </p>
                </div>
                {session.replay_url ? (
                  <ButtonLink
                    href={session.replay_url}
                    external
                    size="sm"
                    variant="secondary"
                    icon={<Play className="size-3.5" />}
                    trailing={<ExternalLink className="size-3.5" />}
                  >
                    التسجيل
                  </ButtonLink>
                ) : (
                  <span className="flex items-center gap-1.5 text-[11.5px] text-subtle">
                    <Check className="size-3.5" />
                    انتهت
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
