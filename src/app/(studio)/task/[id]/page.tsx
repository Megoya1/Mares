import { TaskWorkspace } from '@/components/task/task-workspace';
import { getSupabasePublic } from '@/lib/supabase/public';
import { TASKS } from '@/lib/data/curriculum';
import { SHOCK_TASKS } from '@/lib/data/shocks';

/**
 * Task route shell.
 *
 * A server component purely so it can declare `generateStaticParams` — the
 * static-export target requires every dynamic segment to be enumerable at build
 * time. The workspace itself is a client component: it reads from IndexedDB so a
 * brief opens with no network.
 */

export async function generateStaticParams() {
  const supabase = getSupabasePublic();

  if (supabase) {
    const { data } = await supabase.from('tasks').select('id').limit(1000);
    if (data && data.length > 0) return data.map((row) => ({ id: row.id }));
  }

  // No project configured (CI, or a pure demo deployment): the bundled
  // curriculum plus the onboarding shocks are the full set of task ids.
  return [...TASKS, ...SHOCK_TASKS].map((task) => ({ id: task.id }));
}

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TaskWorkspace taskId={id} />;
}
