import type { ReactNode } from 'react';
import { IconTile } from '../ui/data';
import { cx } from '../../lib/utils';

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
  onClick,
  badge,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: 'neutral' | 'accent' | 'warn' | 'danger' | 'success';
  onClick?: () => void;
  badge?: ReactNode;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={cx(
        'w-full rounded-xl border border-border bg-surface p-4 text-left shadow-sm transition-colors',
        onClick && 'hover:border-border-strong hover:shadow-md',
        !onClick && 'cursor-default',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-text">{value}</p>
          {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
        </div>
        <div className="flex items-center gap-1.5">
          {badge}
          {icon ? <IconTile tone={tone}>{icon}</IconTile> : null}
        </div>
      </div>
    </Tag>
  );
}
