import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { AdminShell } from '@/components/shell/admin-shell';

export const metadata: Metadata = {
  title: 'لوحة الإدارة',
  robots: { index: false, follow: false },
};

/**
 * Admin route group. `(admin)` does not appear in the URL, so `/admin/*` keeps
 * its top-level path while getting its own chrome.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
