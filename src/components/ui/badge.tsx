import type { ReactNode } from 'react';
import type { AgentStatus, ApprovalStatus, HealthBand, RiskLevel } from '../../types';
import { cx } from '../../lib/utils';

const tones = {
  neutral: 'bg-surface-2 text-text-2 border-border',
  success: 'bg-success-soft text-success-fg border-success/25',
  warn: 'bg-warn-soft text-warn-fg border-warn/25',
  danger: 'bg-danger-soft text-danger-fg border-danger/25',
  info: 'bg-info-soft text-info-fg border-info/25',
  accent: 'bg-accent-soft text-accent-fg border-accent/25',
  purple: 'bg-purple-soft text-purple-fg border-purple/25',
};

export type BadgeTone = keyof typeof tones;

export function Badge({
  children,
  tone = 'neutral',
  className,
  dot = false,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden /> : null}
      {children}
    </span>
  );
}

const agentStyles: Record<AgentStatus, { tone: BadgeTone; label: string }> = {
  ACTIVE: { tone: 'success', label: 'Active' },
  IDLE: { tone: 'neutral', label: 'Idle' },
  BLOCKED: { tone: 'danger', label: 'Blocked' },
  WAITING: { tone: 'warn', label: 'Waiting' },
  OFFLINE: { tone: 'neutral', label: 'Offline' },
  UNKNOWN: { tone: 'purple', label: 'Unknown' },
};

export function AgentStatusBadge({ status, className }: { status: AgentStatus; className?: string }) {
  const style = agentStyles[status] ?? agentStyles.UNKNOWN;
  return (
    <Badge tone={style.tone} className={className} dot>
      {style.label}
    </Badge>
  );
}

const approvalStyles: Record<ApprovalStatus, { tone: BadgeTone; label: string }> = {
  pending: { tone: 'warn', label: 'Pending' },
  approved: { tone: 'success', label: 'Approved' },
  rejected: { tone: 'danger', label: 'Rejected' },
  changes_requested: { tone: 'info', label: 'Changes requested' },
  expired: { tone: 'neutral', label: 'Expired' },
  cancelled: { tone: 'neutral', label: 'Cancelled' },
};

export function ApprovalStatusBadge({ status, className }: { status: ApprovalStatus; className?: string }) {
  const style = approvalStyles[status] ?? approvalStyles.pending;
  return (
    <Badge tone={style.tone} className={className} dot>
      {style.label}
    </Badge>
  );
}

const riskStyles: Record<RiskLevel, BadgeTone> = {
  low: 'success',
  medium: 'warn',
  high: 'danger',
  critical: 'danger',
};

export function RiskBadge({ level, className }: { level: RiskLevel; className?: string }) {
  return (
    <Badge tone={riskStyles[level] ?? 'warn'} className={className} dot>
      {level.charAt(0).toUpperCase() + level.slice(1)}
    </Badge>
  );
}

const healthStyles: Record<HealthBand, BadgeTone> = {
  good: 'success',
  watch: 'warn',
  critical: 'danger',
};

export function HealthBadge({ band, score, className }: { band: HealthBand; score?: number; className?: string }) {
  return (
    <Badge tone={healthStyles[band] ?? 'neutral'} className={className} dot>
      {band === 'good' ? 'Healthy' : band === 'watch' ? 'Watch' : 'At risk'}
      {typeof score === 'number' ? `· ${score}` : ''}
    </Badge>
  );
}

export function StatusDot({ status, className }: { status: string; className?: string }) {
  const color =
    status === 'ACTIVE' || status === 'healthy' || status === 'success' || status === 'satisfied'
      ? 'bg-success'
      : status === 'BLOCKED' || status === 'critical' || status === 'failed' || status === 'offline'
        ? 'bg-danger'
        : status === 'WAITING' || status === 'degraded' || status === 'stale' || status === 'at_risk'
          ? 'bg-warn'
          : status === 'UNKNOWN'
            ? 'bg-purple'
            : 'bg-muted';
  return <span className={cx('h-1.5 w-1.5 rounded-full', color, className)} aria-hidden />;
}

export function Muted({ children }: { children: ReactNode }) {
  return <span className="text-muted">{children}</span>;
}
