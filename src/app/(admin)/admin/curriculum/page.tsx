'use client';

import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Alert, Clock, Coin, Layers, Target, Video } from '@/components/ui/icons';
import { getCurriculumRows } from '@/lib/data/admin';
import { TRACKS, TRACK_ORDER, TOTAL_CREDITS_BY_TRACK, type TrackSlug } from '@/lib/data/curriculum';
import { formatMinutes, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Curriculum browser.
 *
 * Read-only on purpose. The curriculum lives in migrations and in
 * `src/lib/data/curriculum.ts`, which means it is reviewable in a diff and
 * deploys atomically — an in-app editor would make the syllabus mutable without
 * review, which is the wrong trade for the thing the whole product is built on.
 * What this screen exists for is auditing: seeing the shape of all three tracks
 * at once, and seeing exactly which days are missing tutorial media.
 */
export default function AdminCurriculumPage() {
  const rows = useMemo(() => getCurriculumRows(), []);
  const [track, setTrack] = useState<TrackSlug>('foundations');

  const visible = rows.filter((row) => row.track === track);
  const missingMedia = rows.filter((row) => !row.hasHintMedia).length;
  const meta = TRACKS[track];

  return (
    <div className="space-y-7">
      <header>
        <p className="overline">المنهج</p>
        <h1 className="display-2 mt-2">ثلاثة مسارات · ٤٢ مهمة</h1>
        <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
          المنهج يُدار من الكود والـ migrations، فيمرّ بمراجعة ويُنشر ذرّيًا. هذه الشاشة للتدقيق: أن
          ترى شكل المسارات كاملة، وأين ينقص المحتوى.
        </p>
      </header>

      {missingMedia > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-warn-500/8 px-4 py-3.5 ring-1 ring-inset ring-warn-500/22">
          <Alert className="size-4 shrink-0 text-warn-400" />
          <p className="text-[12.5px] leading-5 text-warn-400">
            <span className="num">{missingMedia}</span> مهمة بلا فيديو شرح مرفوع. الشرح داخل في سعر
            التحدي، فالمتدرب دفع مقابل محتوى غير موجود حتى تُرفع الملفات إلى{' '}
            <span className="num" dir="ltr">
              hints/&lt;tool&gt;/
            </span>
            .
          </p>
        </div>
      ) : null}

      {/* -------------------------------------------------------- track tabs */}
      <div className="flex flex-wrap gap-2">
        {TRACK_ORDER.map((slug) => (
          <button
            key={slug}
            type="button"
            onClick={() => setTrack(slug)}
            className={cn(
              'rounded-lg px-3.5 py-2 text-[13px] transition-colors',
              track === slug
                ? 'bg-fg text-canvas font-medium'
                : 'bg-raised text-muted hairline hover:text-fg',
            )}
          >
            {TRACKS[slug].title}
          </button>
        ))}
      </div>

      {/* -------------------------------------------------------- track facts */}
      <section className="grid gap-x-6 gap-y-4 sm:grid-cols-3">
        <div className="hairline-t pt-4">
          <p className="overline">المهام</p>
          <p className="num mt-1.5 text-2xl font-semibold">{visible.length}</p>
        </div>
        <div className="hairline-t pt-4">
          <p className="overline">تكلفة المسار كاملًا</p>
          <p className="num mt-1.5 text-2xl font-semibold text-credit-400">
            {formatNumber(TOTAL_CREDITS_BY_TRACK[track])}
          </p>
        </div>
        <div className="hairline-t pt-4">
          <p className="overline">إجمالي الوقت المقدّر</p>
          <p className="mt-1.5 text-2xl font-semibold">
            {formatMinutes(visible.reduce((sum, row) => sum + row.minutes, 0))}
          </p>
        </div>
      </section>

      <p className="measure text-[13px] leading-[1.8] text-muted">{meta.description}</p>

      {/* -------------------------------------------------------------- days */}
      <ol className="space-y-3">
        {visible.map((row) => (
          <li key={`${row.track}-${row.dayNumber}`}>
            <article className="panel relative overflow-hidden p-5">
              <span aria-hidden className="numeral-xl pointer-events-none absolute -top-3 end-4 select-none">
                {String(row.dayNumber).padStart(2, '0')}
              </span>

              <div className="relative">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral" icon={<Layers className="size-3" />}>
                    اليوم <span className="num">{row.dayNumber}</span> · {row.dayTitle}
                  </Badge>
                  {row.milestone ? <Badge tone="warn">محطة تقييم</Badge> : null}
                  {!row.hasHintMedia ? (
                    <Badge tone="danger" icon={<Video className="size-3" />}>
                      لا فيديو
                    </Badge>
                  ) : null}
                </div>

                <div className="guide mt-4 ps-4">
                  <p className="overline">الهدف المهاري</p>
                  <p className="mt-1 text-[13.5px] leading-[1.7] font-medium">{row.objective}</p>
                </div>

                <p className="mt-4 text-[14px] leading-[1.75] text-fg/90">{row.assignment}</p>

                <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]">
                  <div>
                    <p className="overline">النماذج الثلاثة</p>
                    <ul className="mt-2 grid gap-1.5 sm:grid-cols-3">
                      {row.variants.map((variant, index) => (
                        <li
                          key={variant}
                          className="flex items-start gap-2 rounded-lg bg-sunken px-2.5 py-2 text-[11.5px] leading-[1.6] text-muted"
                        >
                          <span className="num shrink-0 text-[10px] text-subtle">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          {variant}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="hairline-t mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 pt-3.5 text-[11.5px] text-subtle">
                  <span className="flex items-center gap-1.5">
                    <Target className="size-3.5" />
                    {row.deliverable}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Coin className="size-3.5" />
                    <span className="num">{row.cost}</span> كريدت للفتح
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    {formatMinutes(row.minutes)}
                  </span>
                  <span className="num" dir="ltr">
                    {row.tool}
                  </span>
                </div>
              </div>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
