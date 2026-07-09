'use client';

import { createContext, useContext, useState, useCallback, useEffect } from 'react';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration: number;
}

interface ToastContextType {
  toast: (message: string, type?: ToastType, duration?: number) => void;
}

const ToastContext = createContext<ToastContextType>({
  toast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

const TOAST_ICONS: Record<ToastType, string> = {
  success: '✓',
  error: '✕',
  info: 'ℹ',
  warning: '⚠',
};

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const colorVar = toast.type === 'success' ? 'var(--color-success)' : toast.type === 'error' ? 'var(--color-error)' : toast.type === 'warning' ? 'var(--color-warning)' : 'var(--color-accent)';
  const bgVar = toast.type === 'success' ? 'var(--color-success-bg)' : toast.type === 'error' ? 'var(--color-error-bg)' : toast.type === 'warning' ? 'var(--color-warning-bg)' : 'var(--color-info-bg)';
  const textVar = toast.type === 'success' ? 'var(--color-success-text)' : toast.type === 'error' ? 'var(--color-error-text)' : toast.type === 'warning' ? 'var(--color-warning-text)' : 'var(--color-info-text)';

  useEffect(() => {
    if (toast.duration <= 0) return;
    const timer = setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div
      className="animate-slide-in flex items-center gap-3 px-4 py-3 rounded-2xl shadow-md border-l-4 min-w-[300px] max-w-[420px]"
      style={{ background: bgVar, borderLeftColor: colorVar }}
    >
      <span className="text-lg font-bold" style={{ color: colorVar }}>
        {TOAST_ICONS[toast.type]}
      </span>
      <span className="flex-1 text-sm font-medium" style={{ color: textVar }}>
        {toast.message}
      </span>
      <button
        onClick={() => onDismiss(toast.id)}
        className="text-lg leading-none opacity-50 hover:opacity-100 transition"
        style={{ color: textVar }}
      >
        ×
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, type: ToastType = 'info', duration = 4000) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, type, message, duration }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast: addToast }}>
      {children}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto">
            <ToastItem toast={t} onDismiss={dismissToast} />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
