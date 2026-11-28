import { CheckCircle2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { cn } from '../lib/cn';

export function ToastHost() {
  const toasts = useAppStore((state) => state.toasts);
  const dismiss = useAppStore((state) => state.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="fade-enter pointer-events-auto flex w-full max-w-sm items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2.5 shadow-soft"
        >
          <CheckCircle2 size={18} className="shrink-0 text-emerald-500" />
          <span className="min-w-0 flex-1 text-sm text-ink">{toast.message}</span>
          {toast.actionLabel && toast.onAction ? (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                dismiss(toast.id);
              }}
              className="min-h-9 rounded-lg px-2 text-xs font-bold text-accent hover:bg-accent/10"
            >
              {toast.actionLabel}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => dismiss(toast.id)}
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-ink',
              !toast.actionLabel && '-mr-2',
            )}
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}
