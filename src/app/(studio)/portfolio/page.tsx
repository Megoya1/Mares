'use client';

import { EmptyState, Eyebrow } from '@/components/ui/card';
import { SkeletonCard } from '@/components/ui/skeleton';
import { PortfolioEditor } from '@/components/portfolio/portfolio-editor';
import { Trophy } from '@/components/ui/icons';
import { useRepo } from '@/hooks/use-repo';
import { getActiveSprint, getBoard, getPortfolio, getSubmissions } from '@/lib/data/repo';
import { metaGet } from '@/lib/offline/db';

export default function PortfolioPage() {
  const { data: sprint } = useRepo(() => getActiveSprint(), []);

  const { data: board, loading: boardLoading } = useRepo(() => getBoard(), []);
  const { data: submissions, loading: subsLoading } = useRepo(() => getSubmissions(), []);
  const { data: stored, loading: storedLoading } = useRepo(() => getPortfolio(), []);
  const { data: name } = useRepo(() => metaGet<string>('user.name'), []);

  const loading = boardLoading || subsLoading || storedLoading || !sprint;
  const authorName = (name ?? '').trim() || 'مصمم Design OS';

  const delivered =
    board?.days
      .flatMap((d) => d.rows)
      .filter(
        (row) =>
          row.submission_status &&
          ['submitted', 'in_review', 'approved'].includes(row.submission_status),
      ) ?? [];

  return (
    <div className="space-y-5">
      <header className="print:hidden">
        <Eyebrow>مصدّر الأعمال</Eyebrow>
        <h1 className="mt-1.5 text-[clamp(1.4rem,3.6vw,1.9rem)] leading-tight font-bold tracking-tight">
          حوّل تسليماتك إلى دراسة حالة
        </h1>
        <p className="mt-2 max-w-2xl text-[13.5px] leading-6 text-muted">
          من يوظّفك لا يقرأ اثنتي عشرة صفحة، بل أول تسع ثوانٍ. اختر الأعمال، اكتب القرار خلف كل
          واحد، ثم صدّر PDF أو انشر رابطًا عامًا.
        </p>
      </header>

      {loading || !board || !submissions || !sprint ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : delivered.length === 0 ? (
        <EmptyState
          icon={<Trophy className="size-6" />}
          title="لا يوجد ما تصدّره بعد"
          body="سلّم مهمة واحدة على الأقل، وستظهر هنا جاهزة للإضافة إلى دراسة الحالة."
        />
      ) : (
        /*
          Keyed on the stored portfolio so the editor's lazy state initialisers
          run against real data — no effect copying props into state.
        */
        <PortfolioEditor
          key={stored?.id ?? 'new'}
          board={board}
          submissions={submissions}
          stored={stored}
          authorName={authorName}
          sprintTitle={sprint.title}
        />
      )}
    </div>
  );
}
