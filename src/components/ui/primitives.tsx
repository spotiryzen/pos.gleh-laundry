import React, { createContext, useCallback, useContext, useState } from 'react';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

// --- Button ---
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary:
        'bg-brand-teal text-white hover:bg-brand-teal-hover border border-transparent disabled:opacity-50',
      secondary:
        'bg-surface-muted text-brand-emerald hover:bg-[#daf0f2] border border-transparent disabled:opacity-50',
      outline:
        'bg-surface text-foreground hover:bg-background border border-border disabled:opacity-50',
      ghost: 'bg-transparent text-foreground hover:bg-surface-muted border border-transparent',
      danger: 'bg-danger text-white hover:bg-[#b03e3e] border border-transparent disabled:opacity-50',
    };

    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-9 px-3 text-[13px]',
      md: 'h-10 px-4 text-[14px]',
      lg: 'h-11 px-5 text-[14px]',
    };

    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-aqua disabled:pointer-events-none select-none',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

// --- Input ---
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-[14px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-aqua disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

// --- Textarea ---
export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[80px] w-full rounded-md border border-border bg-surface px-3 py-2 text-[14px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-aqua disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

// --- Select ---
export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-[14px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-aqua disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

// --- Label ---
export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('block text-[13px] font-medium text-foreground mb-1.5', className)}
      {...props}
    />
  );
}

// --- Status Badge (subtle, operational, not decorative) ---
export function StatusBadge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: 'neutral' | 'teal' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: 'bg-background text-muted-foreground border-border',
    teal: 'bg-surface-muted text-brand-emerald border-[#c5e6ea]',
    success: 'bg-[#ebf7f1] text-success border-[#cbe9d8]',
    warning: 'bg-[#fdf6e7] text-warning border-[#f0dfb8]',
    danger: 'bg-[#fceeee] text-danger border-[#f2d0d0]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded border px-2 py-0.5 text-[12px] font-medium whitespace-nowrap',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

// --- Modal Dialog ---
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#123B43]/35 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'w-full rounded-lg border border-border bg-surface shadow-lg max-h-[90vh] flex flex-col',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div>
            <h2 id="modal-title" className="text-[16px] font-semibold text-brand-emerald">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

// --- Confirm Dialog ---
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  variant = 'danger',
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-[14px] text-foreground">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={loading}>
          Batal
        </Button>
        <Button variant={variant} onClick={onConfirm} disabled={loading}>
          {loading ? 'Memproses...' : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

// --- Empty State ---
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-border bg-surface-muted/50 px-6 py-10 text-center">
      <p className="text-[15px] font-medium text-foreground">{title}</p>
      {description && <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

// --- Toast System ---
interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

const ToastContext = createContext<{
  toast: (message: string, type?: ToastItem['type']) => void;
}>({
  toast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-20 right-4 z-50 flex flex-col gap-2 md:bottom-5 no-print max-w-sm">
        {items.map((item) => (
          <div
            key={item.id}
            className={cn(
              'flex items-center gap-2.5 rounded-md border bg-surface px-4 py-3 text-[13px] shadow-md',
              item.type === 'success' && 'border-[#cbe9d8] text-foreground',
              item.type === 'error' && 'border-[#f2d0d0] text-danger',
              item.type === 'info' && 'border-border text-foreground'
            )}
          >
            {item.type === 'success' && <CheckCircle2 className="h-4 w-4 text-success shrink-0" />}
            {item.type === 'error' && <AlertCircle className="h-4 w-4 text-danger shrink-0" />}
            {item.type === 'info' && <Info className="h-4 w-4 text-brand-teal shrink-0" />}
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
