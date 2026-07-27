'use client';

import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/card';
import { SkeletonCard } from '@/components/ui/skeleton';
import { Alert, Coin, Flame, Users } from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import { getLearners, type AdminLearner } from '@/lib/data/admin';
import { TRACKS, TRACK_ORDER } from '@/lib/data/curriculum';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

type SortKey = 'risk' | 'progress' | 'score' | 'name';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'risk', label: 'الأكثر تعرّضًا للتسرّب' },
  { key: 'progress', label: 'الأبعد في السبرنت' },
  { key: 'score', label: 'أعلى تقييمًا' },
  { key: 'name', label: 'الاسم' },
];

function sortLearners(list: AdminLearner[], key: SortKey): AdminLearner[] {
  const copy = [...list];
  switch (key) {
    case 'risk':
      return copy.sort(
        (a, b) =>
          Number(b.atRisk) - Number(a.atRisk) || b.lastActiveDaysAgo - a.lastActiveDaysAgo,
      );
    case 'progress':
      return copy.sort((a, b) => b.delivered - a.delivered);
    case 'score':
      return copy.sort((a, b) => (b.avgScore ?? -1) - (a.avgScore ?? -1));
    case 'name':
      return copy.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    default:
      return copy;
  }
}

/** Fourteen ticks: a compact read of exactly where a learner stopped. */
function ProgressTicks({ delivered, current }: { delivered: number; current: number }) {
  return (
    <span className="flex gap-[2px]" aria-label={`${delivered} من 14 مُسلَّم`}>
      {Array.from({ length: 14 }, (_, i) => {
        const day = i + 1;
        return (
          <span
            key={day}
            className={cn(
              'h-4 w-[3px] rounded-full',
              day <= delivered
                ? 'bg-accent'
                : day === current
                  ? 'bg-warn-400'
                  : 'bg-line-strong/60',
            )}
          />
        );
      })}
    </span>
  );
}

export default function AdminLearnersPage() {
  const { data: learners, loading } = useRepo(() => getLearners(), []);
  const [sort, setSort] = useState<SortKey>('risk');
  const [track, setTrack] = useState<string>('all');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    let list = learners ?? [];
    if (track !== 'all') list = list.filter((l) => l.track === track);
    if (query.trim()) {
      const q = query.trim();
      list = list.filter((l) => l.name.includes(q));
    }
    return sortLearners(list, sort);
  }, [learners, sort, track, query]);

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <header>
        <p className="overline">الدفعة الأولى</p>
        <h1 className="display-2 mt-2">المتدربون</h1>
        <p className="measure mt-3 text-[14.5px] leading-[1.85] text-muted">
          مرتّبون بالأولوية التي تخدمك: من توقّف أولًا، لا من سجّل أولًا.
        </p>
      </header>

      {/* ------------------------------------------------------------ controls */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="ابحث بالاسم…"
          className="h-9 w-44 rounded-lg bg-raised px-3 text-[13px] outline-none hairline placeholder:text-subtle focus:ring-2 focus:ring-accent/40"
        />

        <span aria-hidden className="hairline-s hidden h-6 sm:block" />

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTrack('all')}
            className={cn(
              'rounded-lg px-2.5 py-1.5 text-[12px] transition-colors',
              track === 'all' ? 'bg-fg text-canvas font-medium' : 'bg-raised text-muted hover:text-fg',
            )}
          >
            كل المسارات
          </button>
          {TRACK_ORDER.map((slug) => (
            <button
              key={slug}
              type="button"
              onClick={() => setTrack(slug)}
              className={cn(
                'rounded-lg px-2.5 py-1.5 text-[12px] transition-colors',
                track === slug ? 'bg-fg text-canvas font-medium' : 'bg-raised text-muted hover:text-fg',
              )}
            >
              {TRACKS[slug].title}
            </button>
          ))}
        </div>

        <select
          value={sort}
          onChange={(event) => setSort(event.target.value as SortKey)}
          className="ms-auto h-9 rounded-lg bg-raised px-3 text-[12.5px] outline-none hairline focus:ring-2 focus:ring-accent/40"
        >
          {SORTS.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {/* --------------------------------------------------------------- rows */}
      {rows.length === 0 ? (
        <EmptyState
          icon={<Users className="size-6" />}
          title="لا نتائج"
          body="جرّب تغيير المسار أو مسح البحث."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-start">
            <thead>
              <tr className="border-b border-[var(--hairline)]">
                {['المتدرب', 'المسار', 'التقدّم', 'التقييم', 'الرصيد', 'الحالة'].map((head) => (
                  <th key={head} className="overline pb-3 text-start font-semibold">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((learner) => (
                <tr
                  key={learner.id}
                  className="border-b border-[var(--hairline)] transition-colors hover:bg-raised/50"
                >
                  <td className="py-3.5 pe-4">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-raised text-[13px] font-semibold text-muted">
                        {learner.initial}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px] font-medium">
                          {learner.name}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-subtle">
                          آخر نشاط قبل <span className="num">{learner.lastActiveDaysAgo}</span> يوم
                        </span>
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 pe-4 text-[12.5px] text-muted">
                    {TRACKS[learner.track].title}
                  </td>

                  <td className="py-3.5 pe-4">
                    <div className="flex items-center gap-2.5">
                      <ProgressTicks delivered={learner.delivered} current={learner.currentDay} />
                      <span className="num text-[12px] text-subtle">
                        {learner.delivered}/{learner.total}
                      </span>
                    </div>
                  </td>

                  <td className="py-3.5 pe-4">
                    {learner.avgScore != null ? (
                      <span className="num text-[14px] font-semibold">{learner.avgScore}</span>
                    ) : (
                      <span className="text-[12px] text-subtle">—</span>
                    )}
                  </td>

                  <td className="py-3.5 pe-4">
                    <span className="flex items-center gap-1.5 text-[12.5px] text-credit-400">
                      <Coin className="size-3.5" />
                      <span className="num">{formatNumber(learner.credits)}</span>
                    </span>
                  </td>

                  <td className="py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {learner.atRisk ? (
                        <Badge tone="warn" icon={<Alert className="size-3" />}>
                          متعرّض للتسرّب
                        </Badge>
                      ) : learner.streak > 0 ? (
                        <Badge tone="credit" icon={<Flame className="size-3" />}>
                          <span className="num">{learner.streak}</span> يوم
                        </Badge>
                      ) : (
                        <Badge tone="neutral">نشط</Badge>
                      )}
                      {learner.awaitingReview > 0 ? (
                        <Badge tone="accent">
                          <span className="num">{learner.awaitingReview}</span> للمراجعة
                        </Badge>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
