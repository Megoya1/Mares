'use client';

import { motion } from 'framer-motion';
import { Lock } from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import { getTrackProgress, setActiveTrack } from '@/lib/data/repo';
import { TRACKS, TRACK_ORDER, TOTAL_CREDITS_BY_TRACK, type TrackSlug } from '@/lib/data/curriculum';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Three tracks, one row.
 *
 * A learner can hold progress in all three at once, so this is a view switch
 * rather than a commitment — clicking a track shows its board immediately and
 * remembers the choice for the next visit. Prerequisites are shown, not enforced:
 * telling someone Photoshop goes better after Foundations is useful, refusing to
 * let them look at it is not.
 */
export function TrackSwitcher({
  active,
  onSelect,
}: {
  active: TrackSlug;
  onSelect: (track: TrackSlug) => void;
}) {
  const { data: progress } = useRepo(() => getTrackProgress(), []);

  const choose = (slug: TrackSlug) => {
    onSelect(slug);
    void setActiveTrack(slug);
  };

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <p className="overline">المسارات</p>
        <p className="text-[11.5px] text-subtle">تقدّمك محفوظ في كل مسار على حدة</p>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {TRACK_ORDER.map((slug) => {
          const meta = TRACKS[slug];
          const done = progress?.[slug]?.done ?? 0;
          const total = progress?.[slug]?.total ?? 14;
          const pct = total > 0 ? done / total : 0;
          const isActive = slug === active;
          const prerequisite = meta.prerequisite ? TRACKS[meta.prerequisite] : null;
          const prerequisiteDone =
            !meta.prerequisite || (progress?.[meta.prerequisite]?.done ?? 0) > 0;

          return (
            <button
              key={slug}
              type="button"
              onClick={() => choose(slug)}
              aria-current={isActive ? 'true' : undefined}
              className={cn(
                'group relative overflow-hidden rounded-2xl px-4 py-4 text-start transition-colors',
                isActive
                  ? 'bg-accent-wash ring-1 ring-inset ring-accent/32'
                  : 'bg-raised hairline hover:bg-sunken',
              )}
            >
              <span
                aria-hidden
                className="numeral-xl pointer-events-none absolute -top-4 end-2 select-none"
              >
                {String(TRACK_ORDER.indexOf(slug) + 1).padStart(2, '0')}
              </span>

              <span className="relative block">
                <span
                  className={cn(
                    'block text-[14px] font-semibold',
                    isActive ? 'text-accent-ink' : 'text-fg',
                  )}
                >
                  {meta.title}
                </span>

                <span className="mt-1 block text-[11.5px] text-subtle">
                  <span className="num">{done}</span>/<span className="num">{total}</span> مُسلَّم ·{' '}
                  <span className="num">{formatNumber(TOTAL_CREDITS_BY_TRACK[slug])}</span> كريدت
                </span>

                <span className="mt-3 block h-1 overflow-hidden rounded-full bg-fg/10">
                  <motion.span
                    className={cn('block h-full rounded-full', isActive ? 'bg-accent' : 'bg-fg/30')}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: pct }}
                    transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: 'right center' }}
                  />
                </span>

                {prerequisite && !prerequisiteDone ? (
                  <span className="mt-2.5 flex items-center gap-1.5 text-[10.5px] text-subtle">
                    <Lock className="size-3" />
                    يُنصح بعد {prerequisite.title}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
