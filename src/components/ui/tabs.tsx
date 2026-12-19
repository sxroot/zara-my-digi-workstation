import type { ReactNode } from 'react';
import { cx } from '../../lib/utils';

export interface TabItem {
  value: string;
  label: string;
  icon?: ReactNode;
  badge?: number;
}

export function Tabs({
  value,
  onChange,
  items,
  className,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  items: TabItem[];
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cx('no-print flex flex-wrap gap-1 border-b border-border', className)}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cx(
              'relative inline-flex h-9 items-center gap-1.5 rounded-t-md border-b-2 px-3 text-sm font-medium transition-colors',
              active
                ? 'border-accent text-text'
                : 'border-transparent text-muted hover:border-border hover:text-text',
            )}
          >
            {item.icon}
            {item.label}
            {typeof item.badge === 'number' && item.badge > 0 ? (
              <span
                className={cx(
                  'ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular',
                  active ? 'bg-accent-soft text-accent-fg' : 'bg-surface-2 text-text-2',
                )}
              >
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
