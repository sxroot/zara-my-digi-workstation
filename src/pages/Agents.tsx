import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, RotateCcw, Search } from 'lucide-react';
import { PageHeader, Avatar } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge, AgentStatusBadge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState } from '../components/ui/feedback';
import { Select } from '../components/ui/form';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo } from '../lib/utils';
import type { AgentStatus } from '../types';

const roles = [
  { value: 'all', label: 'All roles' },
  { value: 'manager', label: 'Manager' },
  { value: 'developer', label: 'Developer' },
  { value: 'reviewer', label: 'Reviewer / QA' },
  { value: 'content', label: 'Content' },
  { value: 'automation', label: 'Automation' },
];

const statuses: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'IDLE', label: 'Idle' },
  { value: 'BLOCKED', label: 'Blocked' },
  { value: 'WAITING', label: 'Waiting' },
  { value: 'OFFLINE', label: 'Offline' },
  { value: 'UNKNOWN', label: 'Unknown' },
];

const hosts = [
  { value: 'all', label: 'All hosts' },
  { value: 'Local CLI bridge', label: 'Local CLI bridge' },
  { value: 'GitHub webhook', label: 'GitHub webhook' },
  { value: 'MCP server', label: 'MCP server' },
  { value: 'Desktop extension', label: 'Desktop extension' },
  { value: 'Manual handoff', label: 'Manual handoff' },
];

export function Agents() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [projectId, setProjectId] = useState('all');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [host, setHost] = useState('all');

  const projectsQuery = useDemoQuery(() => api.projects.list(), []);
  const { data, loading, error, refresh } = useDemoQuery(
    () =>
      api.agents.list({
        projectId: projectId === 'all' ? undefined : projectId,
        role: role === 'all' ? undefined : role,
        status: status === 'all' ? undefined : status,
        host: host === 'all' ? undefined : host,
        query,
      }),
    [query, projectId, role, status, host],
  );

  const projectNames = new Map((projectsQuery.data ?? []).map((project) => [project.id, project.name]));
  const clearFilters = () => {
    setQuery('');
    setProjectId('all');
    setRole('all');
    setStatus('all');
    setHost('all');
  };

  const summary = ((data ?? []) as Array<{ status: AgentStatus }>).reduce<Record<string, number>>((acc, agent) => {
    acc[agent.status] = (acc[agent.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <PageHeader
        eyebrow="Work · Coordination"
        title="Agent Hub"
        description="Directory of agent identities, roles, hosts, capabilities, scopes, and presence. Missing heartbeat is reported as Unknown, never Idle."
        actions={
          <Button variant="secondary" onClick={refresh}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Refresh presence
          </Button>
        }
      />

      <Card>
        <div className="grid gap-2 border-b border-border p-3 md:grid-cols-[1fr_160px_160px_170px_160px_170px_auto] md:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search agents, hosts, scopes…"
              aria-label="Search agents"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>
          <Select value={projectId} onChange={(event) => setProjectId(event.target.value)} aria-label="Filter by project">
            <option value="all">All projects</option>
            {(projectsQuery.data ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </Select>
          <Select value={role} onChange={(event) => setRole(event.target.value)} aria-label="Filter by role">
            {roles.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            {statuses.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Select value={host} onChange={(event) => setHost(event.target.value)} aria-label="Filter by host">
            {hosts.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Button variant="ghost" size="sm" onClick={clearFilters} className="justify-center md:justify-start">
            Clear filters
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2 text-[11px] text-muted">
          {loading ? <span>Loading agents…</span> : <span>{data?.length ?? 0} agent(s) match the filters.</span>}
          {Object.entries(summary).map(([key, count]) => (
            <span key={key} className="inline-flex items-center gap-1">
              <span
                className={
                  key === 'ACTIVE'
                    ? 'h-1.5 w-1.5 rounded-full bg-success'
                    : key === 'BLOCKED'
                      ? 'h-1.5 w-1.5 rounded-full bg-danger'
                      : key === 'WAITING'
                        ? 'h-1.5 w-1.5 rounded-full bg-warn'
                        : key === 'UNKNOWN'
                          ? 'h-1.5 w-1.5 rounded-full bg-purple'
                          : 'h-1.5 w-1.5 rounded-full bg-muted'
                }
                aria-hidden
              />
              {key} {count}
            </span>
          ))}
        </div>

        {loading ? (
          <LoadingState rows={4} label="Loading agent directory" />
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState
              title="Agent directory could not load"
              description={error ?? 'The agent service returned no data.'}
              onRetry={refresh}
              onReset={() => window.location.reload()}
            />
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={<Bot className="h-4 w-4" />}
            title="No agents match these filters"
            description="Adjust the filters to see registered agents."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
            {data.map((agent) => (
              <button
                key={agent.id}
                type="button"
                onClick={() => navigate(`/agents/${agent.id}`)}
                className="rounded-xl border border-border bg-surface p-3 text-left shadow-sm transition-colors hover:border-border-strong hover:shadow-md"
              >
                <div className="flex items-start gap-2.5">
                  <Avatar name={agent.name} showStatus status={agent.status} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-text">{agent.name}</p>
                      <AgentStatusBadge status={agent.status} />
                    </div>
                    <p className="truncate text-[11px] text-muted">
                      {agent.role} · {agent.host}
                    </p>
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-[11px] text-muted">
                  {agent.currentAssignment ?? 'No current assignment'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {agent.memberships.slice(0, 3).map((membership) => (
                    <Badge key={membership.projectId} tone="neutral">
                      {projectNames.get(membership.projectId) ?? membership.scope}
                    </Badge>
                  ))}
                  {agent.memberships.length > 3 ? <Badge tone="neutral">+{agent.memberships.length - 3}</Badge> : null}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
                  <span>Heartbeat {timeAgo(agent.heartbeatAt)}</span>
                  <span>Session {agent.sessionRef}</span>
                </div>
                {agent.statusReason ? (
                  <p className="mt-1.5 rounded-md bg-surface-2 px-2 py-1 text-[10px] text-text-2">{agent.statusReason}</p>
                ) : null}
              </button>
            ))}
          </div>
        )}
      </Card>

      <p className="mt-3 text-[11px] text-muted">
        Presence is derived from heartbeat and status records. A missing heartbeat is shown as Unknown with its reason;
        it is never presented as Idle.
      </p>
    </div>
  );
}
