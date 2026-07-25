import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';

/**
 * Studio route group.
 *
 * The group `(studio)` does not appear in the URL — `/dashboard`, `/task/[id]`,
 * `/review-room`, `/portfolio` and `/settings` all share this chrome while
 * keeping their top-level paths.
 */
export default function StudioLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
