import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, FolderKanban } from 'lucide-react';
import { PageHeader, Avatar } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { ProjectStatusBadge } from '../components/domain/status';
import { Card, CardHeader, Progress } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState } from '../components/ui/feedback';
import { Modal } from '../components/ui/overlays';
import { Field, Input, Select, Textarea } from '../components/ui/form';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import type { Project, ProjectStatus } from '../types';

const statusOptions: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'on_track', label: 'On track' },
  { value: 'at_risk', label: 'At risk' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'paused', label: 'Paused' },
  { value: 'complete', label: 'Complete' },
];

const healthOptions: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All health' },
  { value: 'good', label: 'Good' },
  { value: 'watch', label: 'Watch' },
  { value: 'critical', label: 'Critical' },
];

const sortOptions: Array<{ value: string; label: string }> = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'health', label: 'Health score' },
  { value: 'name', label: 'Name A–Z' },
];

const emptyForm = {
  name: '',
  summary: '',
  status: 'on_track' as ProjectStatus,
  owner: 'Founder',
  cadence: 'daily' as Project['cadence'],
  tags: '',
};

export function Projects() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [health, setHealth] = useState('all');
  const [sort, setSort] = useState('updated');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const agentsQuery = useDemoQuery(() => api.agents.list(), []);
  const agentNames = new Map((agentsQuery.data ?? []).map((agent) => [agent.id, agent.name]));

  const { data, loading, error, refresh } = useDemoQuery(
    () =>
      api.projects.list({
      query,
      status: status === 'all' ? undefined : status,
      health: health === 'all' ? undefined : health,
      sort: sort as 'updated' | 'health' | 'name',
    }),
    [query, status, health, sort],
  );

  const clearFilters = () => {
    setQuery('');
    setStatus('all');
    setHealth('all');
    setSort('updated');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Enter a project name (at least 2 characters).';
    if (form.summary.trim().length < 10) nextErrors.summary = 'Add a short summary (at least 10 characters).';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      await api.projects.create({
        name: form.name,
        summary: form.summary,
        status: form.status,
        owner: form.owner,
        cadence: form.cadence,
        tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      });
      toast({
        title: 'Local project created',
        description: 'The project was added to the local demo registry. No server or repository was contacted.',
        variant: 'success',
      });
      setCreateOpen(false);
      setForm(emptyForm);
      setErrors({});
    } catch (caught) {
      toast({
        title: 'Could not create the project',
        description: caught instanceof Error ? caught.message : 'Unknown error.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Work · Registry"
        title="Projects"
        description="Search and filter the registered project portfolio. Open a project for its workspace, phases, tasks, dependencies, agents, evidence, timeline, and connectors."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New project
          </Button>
        }
      />

      <Card>
        <div className="grid gap-2 border-b border-border p-3 md:grid-cols-[1fr_180px_160px_180px_auto] md:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search projects, tags, summaries…"
              aria-label="Search projects"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Select value={health} onChange={(event) => setHealth(event.target.value)} aria-label="Filter by health">
            {healthOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort projects">
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Button variant="ghost" size="sm" onClick={clearFilters} className="justify-center md:justify-start">
            Clear filters
          </Button>
        </div>

        <div className="border-b border-border px-4 py-2 text-[11px] text-muted">
          {loading ? 'Loading projects…' : `${data?.length ?? 0} project(s) match the current filters.`}
        </div>

        {loading ? (
          <LoadingState rows={4} label="Loading project registry" />
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState
              title="Projects could not load"
              description={error ?? 'The project service returned no data.'}
              onRetry={refresh}
              onReset={() => window.location.reload()}
            />
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={<FolderKanban className="h-4 w-4" />}
            title="No projects match these filters"
            description="Try a different search term or clear the filters to see the full registry."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border bg-surface-2/40 text-[10px] uppercase tracking-[0.1em] text-muted">
                    <th className="px-4 py-2 font-medium">Project</th>
                    <th className="px-4 py-2 font-medium">Status / health</th>
                    <th className="px-4 py-2 font-medium">Progress</th>
                    <th className="px-4 py-2 font-medium">Tasks</th>
                    <th className="px-4 py-2 font-medium">Agents</th>
                    <th className="px-4 py-2 font-medium">Approvals</th>
                    <th className="px-4 py-2 font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.map((project: Project) => (
                    <tr
                      key={project.id}
                      tabIndex={0}
                      onClick={() => navigate(`/projects/${project.id}`)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          navigate(`/projects/${project.id}`);
                        }
                      }}
                      className="cursor-pointer hover:bg-surface-2/50 focus-visible:outline-none"
                    >
                      <td className="max-w-xs px-4 py-3">
                        <p className="truncate text-sm font-medium text-text">{project.name}</p>
                        <p className="truncate text-[11px] text-muted">{project.summary}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <ProjectStatusBadge status={project.status} />
                          <Badge tone={project.health === 'good' ? 'success' : project.health === 'watch' ? 'warn' : 'danger'}>
                            {project.health}
                          </Badge>
                        </div>
                        <p className="mt-1 text-[10px] text-muted">Score {project.healthScore}</p>
                      </td>
                      <td className="w-32 px-4 py-3">
                        <Progress value={project.phaseProgress} />
                        <p className="mt-1 text-[10px] text-muted">{project.phaseProgress}% phase</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-text-2">
                        {project.taskCounts.in_progress + project.taskCounts.in_review + project.taskCounts.blocked} open
                        <span className="block text-[10px] text-muted">
                          {project.taskCounts.done} done · {project.taskCounts.backlog + project.taskCounts.ready} queued
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex -space-x-1">
                          {project.agentIds.slice(0, 4).map((agentId) => (
                            <Avatar key={agentId} name={agentNames.get(agentId) ?? agentId} />
                          ))}
                        </div>
                        <p className="mt-1 text-[10px] text-muted">{project.agentIds.length} agent(s)</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-text-2">
                        {project.openApprovalIds.length || project.blockerCount ? (
                          <>
                            {project.openApprovalIds.length > 0 ? (
                              <Badge tone="warn" className="mr-1">
                                {project.openApprovalIds.length} appr.
                              </Badge>
                            ) : null}
                            {project.blockerCount > 0 ? <Badge tone="danger">{project.blockerCount} blocker(s)</Badge> : null}
                          </>
                        ) : (
                          <span className="text-muted">None</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[11px] text-muted">{timeAgo(project.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2 p-3 md:hidden">
              {data.map((project: Project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => navigate(`/projects/${project.id}`)}
                  className="w-full rounded-lg border border-border p-3 text-left transition-colors hover:border-border-strong hover:bg-surface-2/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-text">{project.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{project.summary}</p>
                    </div>
                    <ProjectStatusBadge status={project.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone={project.health === 'good' ? 'success' : project.health === 'watch' ? 'warn' : 'danger'}>
                      {project.health} · {project.healthScore}
                    </Badge>
                    <Badge tone="neutral">{project.phaseProgress}% phase</Badge>
                  </div>
                  <div className="mt-2">
                    <Progress value={project.phaseProgress} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
                    <span>{project.taskCounts.in_progress + project.taskCounts.in_review + project.taskCounts.blocked} open</span>
                    <span>{project.agentIds.length} agents</span>
                    <span>{project.openApprovalIds.length} approvals</span>
                    <span>{project.blockerCount} blockers</span>
                    <span>{timeAgo(project.updatedAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </Card>

      <p className="mt-3 text-[11px] text-muted">
        Demo note: projects, tasks, and agents are deterministic local fixtures. Creating a project writes only to this
        browser’s local demo store.
      </p>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New project"
        description="Adds a local demo project. No repository, database, or provider is contacted."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={submit} loading={submitting}>
              Create local project
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={submit}>
          <Field label="Project name" htmlFor="project-name" error={errors.name} required>
            <Input
              id="project-name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="e.g. Northwind"
              autoFocus
            />
          </Field>
          <Field label="Summary" htmlFor="project-summary" error={errors.summary} required>
            <Textarea
              id="project-summary"
              value={form.summary}
              onChange={(event) => setForm({ ...form, summary: event.target.value })}
              placeholder="What is this project for, and what is the current constraint?"
              rows={3}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Status" htmlFor="project-status">
              <Select
                id="project-status"
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value as ProjectStatus })}
              >
                <option value="on_track">On track</option>
                <option value="at_risk">At risk</option>
                <option value="blocked">Blocked</option>
                <option value="paused">Paused</option>
                <option value="complete">Complete</option>
              </Select>
            </Field>
            <Field label="Owner" htmlFor="project-owner">
              <Input
                id="project-owner"
                value={form.owner}
                onChange={(event) => setForm({ ...form, owner: event.target.value })}
              />
            </Field>
            <Field label="Cadence" htmlFor="project-cadence">
              <Select
                id="project-cadence"
                value={form.cadence}
                onChange={(event) => setForm({ ...form, cadence: event.target.value as Project['cadence'] })}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="on_demand">On demand</option>
              </Select>
            </Field>
            <Field label="Tags" htmlFor="project-tags" hint="Comma-separated.">
              <Input
                id="project-tags"
                value={form.tags}
                onChange={(event) => setForm({ ...form, tags: event.target.value })}
                placeholder="firmware, hardware"
              />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
