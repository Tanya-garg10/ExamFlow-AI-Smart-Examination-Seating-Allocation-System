import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, ChevronRight, Info, Loader2, X } from 'lucide-react';
import { cn } from '../lib/format';

/* ------------------------------------------------------------------ buttons */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'secondary',
  size,
  loading,
  icon,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'sm';
  loading?: boolean;
  icon?: ReactNode;
}) {
  const base =
    variant === 'primary'
      ? 'btn-primary'
      : variant === 'danger'
        ? 'btn-danger'
        : variant === 'ghost'
          ? 'btn-ghost'
          : 'btn-secondary';
  return (
    <button className={cn(base, size === 'sm' && 'btn-sm', className)} disabled={loading || rest.disabled} {...rest}>
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ surfaces */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('panel', className)}>{children}</div>;
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 px-5 pt-4', className)}>
      <div className="flex items-start gap-3">
        {icon ? (
          <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-lav-50 text-violet-400">
            {icon}
          </span>
        ) : null}
        <div>
          <h3 className="section-title">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs leading-relaxed text-mist-400">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="animate-fade-up">
        {eyebrow ? (
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-400">{eyebrow}</p>
        ) : null}
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight text-mist-100 sm:text-[28px]">
          {title}
        </h1>
        {subtitle ? <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-mist-400">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* --------------------------------------------------------------------- form */

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn('block', className)}>
      <span className="label">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-400">
          <AlertTriangle className="h-3 w-3" />
          {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-[11px] text-mist-500">{hint}</span>
      ) : null}
    </label>
  );
}

export function Input({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={cn('input', invalid && 'input-invalid', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('select', className)} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('textarea', className)} {...rest} />;
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-left transition hover:border-white/15"
    >
      <span
        className={cn(
          'mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors',
          checked ? 'bg-violet-500' : 'bg-ink-600',
        )}
      >
        <span
          className={cn(
            'h-4 w-4 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-4' : 'translate-x-0',
          )}
        />
      </span>
      <span>
        <span className="block text-[13px] font-medium text-mist-100">{label}</span>
        {description ? <span className="mt-0.5 block text-[11px] leading-relaxed text-mist-400">{description}</span> : null}
      </span>
    </button>
  );
}

/* -------------------------------------------------------------------- badges */

export function Badge({
  tone = 'muted',
  children,
  className,
}: {
  tone?: 'violet' | 'cyan' | 'mint' | 'amber' | 'rose' | 'muted';
  children: ReactNode;
  className?: string;
}) {
  const map = {
    violet: 'badge-violet',
    cyan: 'badge-cyan',
    mint: 'badge-mint',
    amber: 'badge-amber',
    rose: 'badge-rose',
    muted: 'badge-muted',
  } as const;
  return <span className={cn(map[tone], className)}>{children}</span>;
}

export function ProgressBar({ value, tone = 'violet' }: { value: number; tone?: 'violet' | 'cyan' | 'mint' | 'amber' | 'rose' }) {
  const colors = {
    violet: 'bg-violet-500',
    cyan: 'bg-cyan-400',
    mint: 'bg-mint-500',
    amber: 'bg-amber-400',
    rose: 'bg-rose-500',
  } as const;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
      <div
        className={cn('h-full rounded-full transition-all duration-500', colors[tone])}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------- states */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-4 w-4 animate-spin text-violet-400', className)} />;
}

export function LoadingBlock({ rows = 4, label }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3 p-5" role="status" aria-live="polite">
      {label ? <p className="text-xs text-mist-500">{label}</p> : null}
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="skeleton h-9 w-full" style={{ opacity: 1 - index * 0.14 }} />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-10' : 'py-16')}>
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/20 bg-violet-500/[0.07] text-violet-400">
        {icon ?? <Info className="h-5 w-5" />}
      </div>
      <h3 className="font-display text-[15px] font-semibold text-mist-100">{title}</h3>
      {description ? <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-mist-400">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-400">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <h3 className="font-display text-[15px] font-semibold text-mist-100">Something went wrong</h3>
      <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-mist-400">{message}</p>
      {onRetry ? (
        <Button className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'violet',
  footer,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: 'violet' | 'cyan' | 'mint' | 'amber' | 'rose';
  footer?: ReactNode;
}) {
  const toneRing = {
    violet: 'text-violet-400 border-violet-500/20 bg-violet-500/[0.07]',
    cyan: 'text-cyan-300 border-cyan-400/20 bg-cyan-400/[0.07]',
    mint: 'text-mint-400 border-mint-500/20 bg-mint-500/[0.07]',
    amber: 'text-amber-400 border-amber-400/20 bg-amber-400/[0.07]',
    rose: 'text-rose-400 border-rose-500/20 bg-rose-500/[0.07]',
  } as const;
  return (
    <div className="panel-interactive group flex flex-col justify-between p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mist-400">{label}</p>
        {icon ? (
          <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg border', toneRing[tone])}>{icon}</span>
        ) : null}
      </div>
      <div className="mt-3 font-display text-[24px] font-semibold leading-none tracking-tight text-mist-100">
        {value}
      </div>
      {hint ? <p className="mt-2 text-[11.5px] leading-snug text-mist-500">{hint}</p> : null}
      {footer ? <div className="mt-3">{footer}</div> : null}
    </div>
  );
}

/* --------------------------------------------------------------------- modal */

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' } as const;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-mist-100/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/[0.08] bg-ink-850 shadow-[0_24px_64px_-16px_rgba(23,23,28,0.35)] animate-fade-up sm:rounded-2xl',
          widths[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] px-5 py-4">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-mist-100">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-xs leading-relaxed text-mist-400">{subtitle}</p> : null}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-mist-400 transition hover:bg-white/[0.06] hover:text-mist-100"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-white/[0.06] px-5 py-3.5">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'danger',
  loading,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={tone} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-[13px] leading-relaxed text-mist-300">{description}</p>
    </Modal>
  );
}

/* -------------------------------------------------------------------- toasts */

type ToastTone = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
}

const ToastContext = createContext<{ push: (message: string, tone?: ToastTone) => void }>({ push: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((toast) => toast.id !== id)), 4200);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return createElement(
    ToastContext.Provider,
    { value },
    children,
    createElement(
      'div',
      { className: 'pointer-events-none fixed bottom-5 right-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2' },
      toasts.map((toast) =>
        createElement(
          'div',
          {
            key: toast.id,
            className: cn(
              'pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[12.5px] shadow-[0_12px_32px_-12px_rgba(23,23,28,0.3)] animate-fade-up',
              toast.tone === 'success' && 'border-mint-500/30 bg-ink-850 text-mint-400',
              toast.tone === 'error' && 'border-rose-500/30 bg-ink-850 text-rose-400',
              toast.tone === 'info' && 'border-violet-500/30 bg-ink-850 text-mist-200',
            ),
          },
          toast.tone === 'success'
            ? createElement(Check, { className: 'mt-0.5 h-3.5 w-3.5 shrink-0' })
            : toast.tone === 'error'
              ? createElement(AlertTriangle, { className: 'mt-0.5 h-3.5 w-3.5 shrink-0' })
              : createElement(Info, { className: 'mt-0.5 h-3.5 w-3.5 shrink-0' }),
          createElement('span', { className: 'leading-relaxed' }, toast.message),
        ),
      ),
    ),
  );
}

export function useToast() {
  return useContext(ToastContext);
}

/* ------------------------------------------------------------------ helpers */

export function InlineLink({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-0.5 text-[12px] font-medium text-violet-400 transition hover:text-violet-300"
    >
      {children}
      <ChevronRight className="h-3 w-3" />
    </button>
  );
}

export function KeyValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-mist-500">{label}</dt>
      <dd className="mt-0.5 text-[13px] font-medium text-mist-100">{value}</dd>
    </div>
  );
}
