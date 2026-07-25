'use client';

import type { ReactNode } from 'react';
import { ThemeProvider } from '@/components/theme';
import { ToastProvider } from '@/components/ui/toast';
import { OfflineProvider } from '@/components/offline-provider';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <OfflineProvider>{children}</OfflineProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
