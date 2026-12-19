import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from './button';
import { cx } from '../../lib/utils';

const tileTones: Record<string, string> = {
  neutral: 'bg-surface-2 text-muted',
  accent: 'bg-accent-soft text-accent-fg',
  warn: 'bg-warn-soft text-warn-fg',
  danger: 'bg-danger-soft text-danger-fg',
  success: 'bg-success-soft text-success-fg',
  info: 'bg-info-soft text-info-fg',
  purple: 'bg-purple-soft text-purple-fg',
};

/**
 * IconTile — the single treatment for icons sitting in tinted containers:
 * consistent radius, ring, size ratio, and stroke across the product.
 */
export function IconTile({
  children,
  tone = 'neutral',
  size = 'md',
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof tileTones;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const sizes = {
    sm: 'h-7 w-7 [&_svg]:h-3.5 [&_svg]:w-3.5',
    md: 'h-9 w-9 [&_svg]:h-4 [&_svg]:w-4',
    lg: 'h-11 w-11 [&_svg]:h-5 [&_svg]:w-5',
  } as const;
  return (
    <span aria-hidden className={cx('icon-tile', tileTones[tone] ?? tileTones.neutral, sizes[size], className)}>
      {children}
    </span>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
  label = 'Search',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  label?: string;
}) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-8 text-sm text-text shadow-xs placeholder:text-muted transition-[border-color,box-shadow] hover:border-border-strong focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/15"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center rounded-md border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-medium text-text-2 shadow-xs">
      {children}
    </kbd>
  );
}

const tones = {
  neutral: 'bg-surface-2 text-text-2 border-border',
  success: 'bg-success-soft text-success-fg border-success/25',
  warn: 'bg-warn-soft text-warn-fg border-warn/25',
  danger: 'bg-danger-soft text-danger-fg border-danger/25',
  info: 'bg-info-soft text-info-fg border-info/25',
  accent: 'bg-accent-soft text-accent-fg border-accent/25',
};

export function Avatar({
  name,
  status,
  className,
  showStatus = false,
}: {
  name: string;
  status?: string;
  className?: string;
  showStatus?: boolean;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  const toneClass =
    name.toLowerCase().includes('manager') || name.toLowerCase().includes('m ')
      ? 'bg-accent-soft text-accent-fg'
      : name.toLowerCase().includes('review') || name.toLowerCase().includes('lumen')
        ? 'bg-purple-soft text-purple-fg'
        : name.toLowerCase().includes('orchestrator')
          ? 'bg-warn-soft text-warn-fg'
          : 'bg-info-soft text-info-fg';

  return (
    <span className={cx('relative inline-flex shrink-0 items-center', className)}>
      <span
        aria-hidden
        className={cx(
          'flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold ring-1 ring-inset ring-black/[0.06] dark:ring-white/10',
          toneClass,
        )}
      >
        {initials}
      </span>
      {showStatus && status ? (
        <span
          className={cx(
            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface',
            status === 'ACTIVE'
              ? 'bg-success'
              : status === 'BLOCKED'
                ? 'bg-danger'
                : status === 'WAITING'
                  ? 'bg-warn'
                  : status === 'UNKNOWN'
                    ? 'bg-purple'
                    : 'bg-muted',
          )}
        />
      ) : null}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-fg">{eyebrow}</div>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-text lg:text-[26px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      {children}
    </div>
  );
}

export function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cx('text-sm font-semibold tracking-[-0.01em] text-text', className)}>{children}</h2>;
}

export function Pagination({
  page,
  pageCount,
  onChange,
  label = 'Items',
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
  label?: string;
}) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2">
      <p className="text-xs tabular text-muted">
        Page {page} of {pageCount} · {label}
      </p>
      <div className="flex items-center gap-1">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page <= 1}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onChange(Math.min(pageCount, page + 1))}
          disabled={page >= pageCount}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
