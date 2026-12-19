import type { ReactNode } from 'react';
import type { ProjectStatus } from '../../types';
import { Badge } from '../ui/badge';
import { cx } from '../../lib/utils';

const styles: Record<ProjectStatus, { tone: 'success' | 'warn' | 'danger' | 'neutral'; label: string }> = {
  on_track: { tone: 'success', label: 'On track' },
  at_risk: { tone: 'warn', label: 'At risk' },
  blocked: { tone: 'danger', label: 'Blocked' },
  paused: { tone: 'neutral', label: 'Paused' },
  complete: { tone: 'success', label: 'Complete' },
};

export function ProjectStatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  const style = styles[status] ?? styles.on_track;
  return (
    <Badge tone={style.tone} className={className} dot>
      {style.label}
    </Badge>
  );
}

export function Freshness({
  lastSyncAt,
  expectedMinutes,
  className,
  offline = false,
}: {
  lastSyncAt: string;
  expectedMinutes?: number;
  className?: string;
  offline?: boolean;
}) {
  const ageMinutes = Math.max(0, (Date.parse(lastSyncAt) - Date.parse('2026-12-12T09:30:00Z')) / 60000);
  const stale = offline || (expectedMinutes !== undefined && ageMinutes > expectedMinutes);
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-[11px] text-muted', className)}>
      <span
        className={cx(
          'h-1.5 w-1.5 rounded-full',
          stale ? 'bg-warn' : 'bg-success',
        )}
        aria-hidden
      />
      {stale ? 'Stale' : 'Fresh'} · {formatRelative(lastSyncAt)}
    </span>
  );
}

export function formatRelative(isoString: string): string {
  const diff = Math.max(0, Date.parse('2026-12-12T09:30:00Z') - Date.parse(isoString));
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function PanelTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-4 pb-2">
      <h2 className="text-sm font-semibold text-text">{children}</h2>
      {action}
    </div>
  );
}
