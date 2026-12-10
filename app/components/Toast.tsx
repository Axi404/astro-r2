import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'info';
  duration?: number;
  onClose?: () => void;
}

export default function Toast({
  message,
  type = 'success',
  duration = 2600,
  onClose,
}: ToastProps) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      setTimeout(() => {
        onClose?.();
      }, 220);
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const toneClass =
    type === 'error'
      ? 'border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-bg))] text-[hsl(var(--danger))]'
      : 'border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--fg))]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex max-w-[420px] items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium shadow-[0_12px_30px_-12px_rgb(0_0_0_/_0.25)] transition-all duration-200 ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'
      } ${toneClass}`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
          type === 'error' ? 'bg-[hsl(var(--danger))]' : 'bg-[hsl(var(--fg))]'
        }`}
      />
      <p className="truncate">{message}</p>
    </div>
  );
}

export interface ToastItem {
  id: string;
  message: string;
  type?: 'success' | 'error' | 'info';
  duration?: number;
}

interface ToastManagerProps {
  toasts: ToastItem[];
  removeToast: (id: string) => void;
}

export function ToastManager({ toasts, removeToast }: ToastManagerProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === 'undefined' || toasts.length === 0) {
    return null;
  }

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[100] flex flex-col items-center gap-2 px-4">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <Toast
            message={toast.message}
            type={toast.type}
            duration={toast.duration}
            onClose={() => removeToast(toast.id)}
          />
        </div>
      ))}
    </div>,
    document.body
  );
}
