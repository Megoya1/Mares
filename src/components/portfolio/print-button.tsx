'use client';

import { Printer } from '@/components/ui/icons';

/**
 * Print trigger for the public case study. Split into its own client component
 * because the page around it is a server component (and needs to stay one so
 * the route can be statically pre-rendered).
 */
export function PrintButton({ label = 'PDF' }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="flex h-9 items-center gap-2 rounded-xl bg-raised px-3 text-[12.5px] font-medium text-fg hairline transition-colors hover:bg-sunken"
    >
      <Printer className="size-4" />
      {label}
    </button>
  );
}
