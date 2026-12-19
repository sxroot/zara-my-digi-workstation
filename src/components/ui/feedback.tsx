import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, RotateCcw, ShieldOff } from 'lucide-react';
import { Button } from './button';
import { IconTile } from './data';
import { cx } from '../../lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('rounded-md bg-surface-3/80 shimmer', className)} aria-hidden />;
}

export function LoadingState({ label = 'Loading demo data', rows = 4 }: { label?: string; rows?: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-xs" role="status" aria-live="polite">
      <div className="mb-3 flex items-center gap-2 text-sm text-muted">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        {label}
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3 w-1/3" />
              <Skeleton className="h-2.5 w-2/3" />
            </div>
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center', compact ? 'py-6' : 'py-10')}>
      <IconTile tone="neutral" className="mb-2.5 rounded-full">
        {icon ?? <Inbox className="h-4 w-4" aria-hidden />}
      </IconTile>
      <p className="text-sm font-medium text-text">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-3.5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
  onReset,
  retryLabel = 'Try again',
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  onReset?: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-xl border border-danger/30 bg-danger-soft/50 px-4 py-8 text-center"
      role="alert"
    >
      <IconTile tone="danger" className="mb-2.5 rounded-full">
        <AlertTriangle className="h-4 w-4" aria-hidden />
      </IconTile>
      <p className="text-sm font-semibold text-text">{title}</p>
      {description ? <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">{description}</p> : null}
      <div className="mt-3.5 flex flex-wrap justify-center gap-2">
        {onRetry ? (
          <Button size="sm" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : null}
        {onReset ? (
          <Button size="sm" variant="secondary" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Reset demo data
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function PermissionDenied({
  title = 'Permission required',
  description = 'This action requires the Founder role. Switch the demo role in the command palette (⌘K) to manage it.',
  compact = false,
}: {
  title?: string;
  description?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cx(
        'flex items-start gap-2.5 rounded-lg border border-warn/25 bg-warn-soft/70 text-warn-fg',
        compact ? 'p-2.5' : 'p-3',
      )}
      role="status"
    >
      <ShieldOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="text-xs">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 leading-relaxed opacity-90">{description}</p>
      </div>
    </div>
  );
}

export function Banner({
  variant = 'info',
  title,
  children,
  action,
  className,
}: {
  variant?: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const styles = {
    info: 'border-info/25 bg-info-soft/70 text-info-fg',
    warning: 'border-warn/25 bg-warn-soft/70 text-warn-fg',
    danger: 'border-danger/25 bg-danger-soft/70 text-danger-fg',
    success: 'border-success/25 bg-success-soft/70 text-success-fg',
  } as const;
  return (
    <div className={cx('flex flex-wrap items-start gap-2 rounded-lg border px-3 py-2.5 text-xs shadow-xs', styles[variant], className)}>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-0.5 leading-relaxed opacity-90">{children}</div> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function OfflineBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <Banner
      variant="warning"
      title="Offline — showing last-known demo data"
      action={
        onRetry ? (
          <button type="button" onClick={onRetry} className="font-semibold underline underline-offset-2">
            Retry
          </button>
        ) : null
      }
    >
      Live connections are unavailable in this UI-only build. Values are local demo data with their last known timestamps.
    </Banner>
  );
}

export function StaleBanner({ onClear }: { onClear?: () => void }) {
  return (
    <Banner
      variant="warning"
      title="Demo data is stale"
      action={
        onClear ? (
          <button type="button" onClick={onClear} className="font-semibold underline underline-offset-2">
            Clear stale
          </button>
        ) : null
      }
    >
      Freshness expectations are not met. Treat every value as last-known, not live.
    </Banner>
  );
}
