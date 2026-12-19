import { useMemo, useState } from 'react';
import {
  Bot,
  FolderKanban,
  ShieldCheck,
  SlidersHorizontal,
  Workflow as WorkflowIcon,
  Plug,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import type { AuditEvent, EventCategory } from '../../types';
import { timeAgo } from '../../lib/utils';
import { EmptyState } from '../ui/feedback';
import { cx } from '../../lib/utils';

const icons: Record<EventCategory, LucideIcon> = {
  project: FolderKanban,
  agent: Bot,
  approval: ShieldCheck,
  workflow: WorkflowIcon,
  integration: Plug,
  system: Settings,
};

const filters: Array<{ value: 'all' | EventCategory; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'project', label: 'Projects' },
  { value: 'agent', label: 'Agents' },
  { value: 'approval', label: 'Approvals' },
  { value: 'workflow', label: 'Workflows' },
  { value: 'integration', label: 'Integrations' },
  { value: 'system', label: 'System' },
];

export function EventTimeline({
  events,
  emptyTitle = 'No events yet',
  emptyDescription = 'Structured project, agent, approval, workflow, and integration events will appear here.',
  limit,
}: {
  events: AuditEvent[];
  emptyTitle?: string;
  emptyDescription?: string;
  limit?: number;
}) {
  const [filter, useStateFilter] = useState<'all' | EventCategory>('all');
  const visible = useMemo(() => {
    const filtered = filter === 'all' ? events : events.filter((event) => event.category === filter);
    return limit ? filtered.slice(0, limit) : filtered;
  }, [events, filter, limit]);

  const Icon = filter === 'all' ? SlidersHorizontal : icons[filter];

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1">
        {filters.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => useStateFilter(item.value)}
            aria-pressed={filter === item.value}
            className={cx(
              'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
              filter === item.value
                ? 'border-accent bg-accent-soft text-accent-fg'
                : 'border-border bg-surface text-muted hover:bg-surface-2 hover:text-text',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <EmptyState compact icon={<Icon className="h-4 w-4" />} title={emptyTitle} description={emptyDescription} />
      ) : (
        <ul className="space-y-2.5">
          {visible.map((event) => {
            const EventIcon = icons[event.category];
            return (
              <li key={event.id} className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-2.5">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
                  <EventIcon className="h-3.5 w-3.5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-xs font-medium text-text">{event.title}</p>
                    {event.severity === 'critical' ? (
                      <span className="rounded bg-danger-soft px-1.5 py-0.5 text-[10px] font-medium text-danger-fg">Critical</span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{event.detail}</p>
                  <p className="mt-1 text-[10px] text-muted">
                    {event.actor} · {timeAgo(event.at)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
