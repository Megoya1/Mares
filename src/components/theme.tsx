'use client';

import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Moon, Sun } from '@/components/ui/icons';
import { cn } from '@/lib/utils';

export type Theme = 'dark' | 'light';

const STORAGE_KEY = 'design-os:theme';
const CHANGE_EVENT = 'design-os:theme-change';

/**
 * Theme state lives on `<html data-theme>`, not in React.
 *
 * That is deliberate: `ThemeScript` writes the attribute before the first paint
 * to avoid a flash, so the DOM is already the source of truth by the time React
 * hydrates. Reading it through `useSyncExternalStore` keeps the two in sync
 * without an effect that would re-render after mount.
 */
function subscribe(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  // A second tab (or devtools) can change the attribute directly.
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    observer.disconnect();
  };
}

function getSnapshot(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/**
 * Runs before React hydrates so the correct theme is painted on the very first
 * frame. Dark is the product default; an explicit choice always wins over the
 * OS preference.
 */
export function ThemeScript() {
  const script = `(function(){try{var s=localStorage.getItem('${STORAGE_KEY}');var t=(s==='light'||s==='dark')?s:'dark';document.documentElement.setAttribute('data-theme',t);document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;
  return <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: script }} />;
}

/**
 * Kept as a component for symmetry with the rest of the providers, but it holds
 * no state — `useTheme` reads the DOM store directly, so there is nothing to
 * provide and nothing to re-render.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, () => 'dark' as Theme);

  const setTheme = useCallback((next: Theme) => {
    document.documentElement.setAttribute('data-theme', next);
    document.documentElement.style.colorScheme = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* private mode — the attribute still applies for this session */
    }
    // Keep the PWA chrome in step with the canvas.
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#0B0C12' : '#F7F8FA');

    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return useMemo(
    () => ({
      theme,
      setTheme,
      toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    }),
    [theme, setTheme],
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
      title={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
      className={cn(
        'relative grid size-9 place-items-center rounded-xl text-muted transition-colors',
        'hover:bg-raised hover:text-fg',
        className,
      )}
    >
      <motion.span
        key={theme}
        initial={{ opacity: 0, rotate: -35, scale: 0.7 }}
        animate={{ opacity: 1, rotate: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="grid place-items-center"
      >
        {isDark ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
      </motion.span>
    </button>
  );
}
