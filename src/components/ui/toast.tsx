import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cx } from '../../lib/utils';

type ToastVariant = 'success' | 'error' | 'info' | 'warning';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  action?: ToastAction;
}

interface ToastContextValue {
  toast: (input: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const remove = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback(
    (input: Omit<ToastItem, 'id'>) => {
      counter.current += 1;
      const id = `toast_${counter.current}`;
      setToasts((current) => [...current.slice(-4), { ...input, id }]);
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, input.variant === 'error' ? 8000 : 5200);
    },
    [],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  const icons = {
    success: CheckCircle2,
    error: XCircle,
    info: Info,
    warning: AlertTriangle,
  } as const;

  const tones = {
    success: 'text-success-fg',
    error: 'text-danger-fg',
    info: 'text-info-fg',
    warning: 'text-warn-fg',
  } as const;

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="no-print fixed bottom-16 right-3 z-[120] flex w-[min(92vw,390px)] flex-col gap-2 sm:bottom-4 sm:right-4"
        role="region"
        aria-label="Notifications"
        aria-live="polite"
      >
        {toasts.map((item) => {
          const Icon = icons[item.variant];
          return (
            <div
              key={item.id}
              className="anim-slide-up flex items-start gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-lg"
              role="status"
            >
              <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', tones[item.variant])} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-text">{item.title}</p>
                {item.description ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{item.description}</p> : null}
                {item.action ? (
                  <button
                    type="button"
                    onClick={() => {
                      item.action?.onClick();
                      remove(item.id);
                    }}
                    className="mt-1.5 text-xs font-semibold text-accent-fg underline underline-offset-2"
                  >
                    {item.action.label}
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => remove(item.id)}
                className="text-muted transition-colors hover:text-text"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}
