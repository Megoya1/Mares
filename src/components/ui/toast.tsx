'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Alert, CheckCircle, CloudOff, Sparkle } from '@/components/ui/icons';
import { cn, uuid } from '@/lib/utils';

type ToastTone = 'success' | 'error' | 'info' | 'credit' | 'offline';

interface Toast {
  id: string;
  tone: ToastTone;
  title: string;
  body?: string;
  duration: number;
}

const TONE_STYLES: Record<ToastTone, { ring: string; icon: ReactNode }> = {
  success: {
    ring: 'ring-success-500/30',
    icon: <CheckCircle className="size-[18px] text-success-400" />,
  },
  error: { ring: 'ring-danger-500/30', icon: <Alert className="size-[18px] text-danger-400" /> },
  info: { ring: 'ring-info-500/30', icon: <Sparkle className="size-[18px] text-info-400" /> },
  credit: { ring: 'ring-credit-500/30', icon: <Sparkle className="size-[18px] text-credit-400" /> },
  offline: { ring: 'ring-warn-500/30', icon: <CloudOff className="size-[18px] text-warn-400" /> },
};

interface ToastContextValue {
  toast: (input: { tone?: ToastTone; title: string; body?: string; duration?: number }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback<ToastContextValue['toast']>(
    ({ tone = 'info', title, body, duration = 4200 }) => {
      const id = uuid();
      setToasts((current) => [...current.slice(-3), { id, tone, title, body, duration }]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration),
      );
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/*
        Bottom-start: in RTL that is the bottom-right corner, away from the
        thumb's reach on the primary action bar.
      */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-start gap-2 p-4 sm:max-w-sm"
        aria-live="polite"
        aria-atomic="false"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                'pointer-events-auto flex w-full items-start gap-3 rounded-2xl px-4 py-3',
                'glass shadow-lifted ring-1',
                TONE_STYLES[item.tone].ring,
              )}
            >
              <span className="mt-0.5 shrink-0">{TONE_STYLES[item.tone].icon}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] leading-5 font-semibold text-fg">{item.title}</p>
                {item.body ? (
                  <p className="mt-0.5 text-[12.5px] leading-5 text-muted">{item.body}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="shrink-0 text-[11.5px] text-subtle transition-colors hover:text-fg"
              >
                إغلاق
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}
