'use client';

import * as React from 'react';

import { cn } from '../utils/cn';

export type ToastTone = 'info' | 'success' | 'danger';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  body?: string;
}

const TONES: Record<ToastTone, string> = {
  info: 'bg-dg-surface-raised border-l-dg-primary-border',
  success: 'bg-dg-secondary-subtle border-l-dg-secondary',
  danger: 'bg-dg-danger-subtle border-l-dg-danger',
};

export interface ToastProps {
  toast: ToastMessage;
  onDismiss?: (id: string) => void;
}

export function Toast({ toast, onDismiss }: ToastProps): React.ReactElement {
  return (
    <div
      // `alert` interrupts; `status` waits for a pause. A failed refund should
      // interrupt, "address saved" should not.
      role={toast.tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-auto flex w-[min(24rem,calc(100vw-2rem))] items-start gap-3',
        'rounded-md border border-dg-border border-l-4 p-4 text-dg-text',
        'shadow-[var(--dg-shadow-md)]',
        TONES[toast.tone],
      )}
    >
      <div className="flex-1">
        <p className="font-medium">{toast.title}</p>
        {toast.body ? <p className="mt-1 text-sm text-dg-text-muted">{toast.body}</p> : null}
      </div>

      {onDismiss ? (
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label={`Dismiss: ${toast.title}`}
          className={cn(
            'shrink-0 rounded-sm px-2 text-lg leading-none text-dg-text-muted',
            'min-h-touch min-w-touch hover:text-dg-text',
            'outline-none focus-visible:outline focus-visible:outline-2',
            'focus-visible:outline-offset-2 focus-visible:outline-dg-border-focus',
          )}
        >
          <span aria-hidden="true">×</span>
        </button>
      ) : null}
    </div>
  );
}

/**
 * Fixed container for the toast stack. Rendered once in the app shell.
 *
 * `aria-live` lives on the individual toasts rather than here, because a live region
 * only announces content added *after* it exists — putting it on a container that
 * mounts with the page is the usual reason toasts are silent.
 */
export function ToastViewport({
  toasts,
  onDismiss,
  className,
}: {
  toasts: ToastMessage[];
  onDismiss?: (id: string) => void;
  className?: string;
}): React.ReactElement {
  return (
    <div
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-0 z-[var(--dg-z-toast)]',
        'flex flex-col items-center gap-2 p-4',
        className,
      )}
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

interface ToastContextValue {
  toasts: ToastMessage[];
  show: (toast: Omit<ToastMessage, 'id'> & { id?: string }) => string;
  dismiss: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);
  const counter = React.useRef(0);

  const dismiss = React.useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = React.useCallback((toast: Omit<ToastMessage, 'id'> & { id?: string }) => {
    counter.current += 1;
    const id = toast.id ?? `toast-${counter.current}`;
    setToasts((current) => [...current, { ...toast, id }]);
    return id;
  }, []);

  const value = React.useMemo(() => ({ toasts, show, dismiss }), [toasts, show, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = React.useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside a <ToastProvider>.');
  return context;
}
