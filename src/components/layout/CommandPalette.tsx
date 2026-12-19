import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  Bot,
  BookOpen,
  Check,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Workflow as WorkflowIcon,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Modal } from '../ui/overlays';
import { EmptyState } from '../ui/feedback';
import { useToast } from '../ui/toast';
import { api } from '../../services';
import type { Agent, Approval, Project, Workflow } from '../../types';
import { demo, useDemoPrefs, version } from '../../lib/demo';
import { store } from '../../store';
import { cx } from '../../lib/utils';

interface PageItem {
  to: string;
  label: string;
  icon: LucideIcon;
  keywords: string;
}

const pages: PageItem[] = [
  { to: '/', label: 'Command Center', icon: LayoutDashboard, keywords: 'dashboard home overview' },
  { to: '/briefing', label: 'Daily Briefing', icon: Sun, keywords: 'daily weekly summary report' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, keywords: 'portfolio workspace repository' },
  { to: '/agents', label: 'Agent Hub', icon: Bot, keywords: 'agents presence heartbeat roles' },
  { to: '/manager', label: 'Manager Hub', icon: WorkflowIcon, keywords: 'manager plans dispatch blockers' },
  { to: '/inbox', label: 'Inbox', icon: Inbox, keywords: 'messages rooms handoffs blockers' },
  { to: '/approvals', label: 'Approval Center', icon: ShieldCheck, keywords: 'approve reject decisions risk' },
  { to: '/workflows', label: 'Workflow Studio', icon: WorkflowIcon, keywords: 'n8n automation runs webhook' },
  { to: '/integrations', label: 'Integration Hub', icon: Archive, keywords: 'github google social hosting' },
  { to: '/knowledge', label: 'Knowledge Center', icon: BookOpen, keywords: 'documents notes decisions evidence' },
  { to: '/settings', label: 'Settings', icon: Settings, keywords: 'profile theme json import backups' },
];

interface Command {
  key: string;
  label: string;
  sublabel?: string;
  icon: LucideIcon;
  to?: string;
  run?: () => void;
  group: string;
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-text-2">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative h-5 w-9 shrink-0 rounded-full transition-colors',
          checked ? 'bg-accent' : 'border border-border bg-surface-3',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 h-4 w-4 rounded-full bg-surface shadow-sm transition-transform',
            checked ? 'translate-x-4' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  );
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const prefs = useDemoPrefs();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [data, setData] = useState<{ projects: Project[]; agents: Agent[]; approvals: Approval[]; workflows: Workflow[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    setLoading(true);
    Promise.all([api.projects.list(), api.agents.list(), api.approvals.list(), api.workflows.list()])
      .then(([projects, agents, approvals, workflows]) =>
        setData({
          projects: projects.data,
          agents: agents.data,
          approvals: approvals.data,
          workflows: workflows.data,
        }),
      )
      .catch(() => setData(null))
      .finally(() => setLoading(false));
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const q = query.trim().toLowerCase();
    const list: Command[] = [];

    pages.forEach((page) => {
      if (!q || `${page.label} ${page.keywords}`.toLowerCase().includes(q)) {
        list.push({ key: `page-${page.to}`, label: page.label, icon: page.icon, to: page.to, group: 'Pages' });
      }
    });

    if (q && data) {
      data.projects.forEach((project) => {
        if (`${project.name} ${project.slug} ${project.summary}`.toLowerCase().includes(q)) {
          list.push({
            key: `project-${project.id}`,
            label: project.name,
            sublabel: `Project · ${project.status}`,
            icon: FolderKanban,
            to: `/projects/${project.id}`,
            group: 'Projects',
          });
        }
      });
      data.agents.forEach((agent) => {
        if (`${agent.name} ${agent.handle} ${agent.status}`.toLowerCase().includes(q)) {
          list.push({
            key: `agent-${agent.id}`,
            label: agent.name,
            sublabel: `Agent · ${agent.status}`,
            icon: Bot,
            to: `/agents/${agent.id}`,
            group: 'Agents',
          });
        }
      });
      data.approvals.forEach((approval) => {
        if (`${approval.title} ${approval.exactAction}`.toLowerCase().includes(q)) {
          list.push({
            key: `approval-${approval.id}`,
            label: approval.title,
            sublabel: `Approval · ${approval.status}`,
            icon: ShieldCheck,
            to: `/approvals/${approval.id}`,
            group: 'Approvals',
          });
        }
      });
      data.workflows.forEach((workflow) => {
        if (`${workflow.name} ${workflow.description}`.toLowerCase().includes(q)) {
          list.push({
            key: `workflow-${workflow.id}`,
            label: workflow.name,
            sublabel: `Workflow · ${workflow.status}`,
            icon: WorkflowIcon,
            to: `/workflows/${workflow.id}`,
            group: 'Workflows',
          });
        }
      });
    }

    return list;
  }, [query, data]);

  const run = (command: Command) => {
    if (command.to) navigate(command.to);
    if (command.run) command.run();
    onClose();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => Math.max(0, Math.min(commands.length - 1, index + 1)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const command = commands[active];
      if (command) run(command);
    }
  };

  const groups = Array.from(new Set(commands.map((command) => command.group)));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Command palette"
      description="Search pages and demo records, or change the simulation state."
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
          <span>
            <kbd className="rounded border border-border bg-surface px-1">↑</kbd>{' '}
            <kbd className="rounded border border-border bg-surface px-1">↓</kbd> to navigate ·{' '}
            <kbd className="rounded border border-border bg-surface px-1">↵</kbd> to open
          </span>
          <span>Mock data · local only</span>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search pages, projects, agents, approvals…"
            className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-9 text-sm text-text placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            aria-label="Search the platform"
            autoComplete="off"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-text"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : null}
        </div>

        {loading ? (
          <div className="space-y-2">
            <div className="h-8 w-full animate-pulse rounded-lg bg-surface-3/60" />
            <div className="h-8 w-5/6 animate-pulse rounded-lg bg-surface-3/60" />
            <div className="h-8 w-2/3 animate-pulse rounded-lg bg-surface-3/60" />
          </div>
        ) : commands.length === 0 ? (
          <EmptyState title="No matching demo records" description="Try a project, agent, approval, or workflow name." compact />
        ) : (
          <div className="max-h-[42vh] overflow-y-auto rounded-lg border border-border">
            {groups.map((group) => (
              <div key={group}>
                <p className="sticky top-0 z-10 bg-surface-2/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                  {group}
                </p>
                {commands
                  .filter((command) => command.group === group)
                  .map((command, index) => {
                    const globalIndex = commands.indexOf(command);
                    const isActive = globalIndex === active;
                    return (
                      <button
                        key={command.key}
                        type="button"
                        onClick={() => run(command)}
                        className={cx(
                          'flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-sm',
                          isActive ? 'bg-surface-2' : 'hover:bg-surface-2/70',
                        )}
                        onMouseEnter={() => setActive(globalIndex)}
                      >
                        <command.icon className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                        <span className="min-w-0 flex-1 truncate text-text">{command.label}</span>
                        {command.sublabel ? <span className="shrink-0 text-[11px] text-muted">{command.sublabel}</span> : null}
                        {isActive ? <Check className="h-3.5 w-3.5 shrink-0 text-accent-fg" aria-hidden /> : null}
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2 rounded-lg border border-border bg-surface-2/40 p-3">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            <SlidersHorizontal className="h-3 w-3" aria-hidden />
            Demo simulation
          </p>
          <ToggleRow label="Offline mode" checked={prefs.offline} onChange={demo.setOffline} />
          <ToggleRow label="Stale data" checked={prefs.stale} onChange={demo.setStale} />
          <ToggleRow label="Simulate API error" checked={prefs.simulateError} onChange={demo.setSimulateError} />
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs text-text-2">Demo role</span>
            <div className="flex gap-1">
              {(['founder', 'viewer'] as const).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => demo.setRole(role)}
                  aria-pressed={prefs.role === role}
                  className={cx(
                    'rounded-md border px-2 py-1 text-[11px] font-medium capitalize',
                    prefs.role === role
                      ? 'border-accent bg-accent-soft text-accent-fg'
                      : 'border-border bg-surface text-text-2',
                  )}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              demo.reset();
              store.reset();
              version.bump();
              toast({ title: 'Local demo data reset', description: 'Preferences and stored demo records were cleared.', variant: 'success' });
              onClose();
            }}
            className="w-full rounded-md border border-danger/25 bg-danger-soft/60 px-2 py-1.5 text-[11px] font-medium text-danger-fg hover:brightness-[0.99]"
          >
            Reset all local demo data
          </button>
        </div>
      </div>
    </Modal>
  );
}
