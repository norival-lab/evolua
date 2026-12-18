import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'positive' | 'danger' | 'neutral';
}

interface ToastProps {
  toast: ToastMessage | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`toast-banner ${
        toast.tone === 'positive'
          ? 'toast-positive'
          : toast.tone === 'danger'
            ? 'toast-danger'
            : ''
      }`}
    >
      {toast.tone === 'positive' && (
        <CheckCircle2 size={16} className="tone-positive" />
      )}
      {toast.tone === 'danger' && <AlertCircle size={16} className="tone-alert" />}
      <span>{toast.text}</span>
    </div>
  );
}
