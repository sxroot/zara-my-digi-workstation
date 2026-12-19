import { useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Pencil,
  GitFork,
  Bot,
  Code2,
  FileCheck2,
  Clock,
  Plug,
  Map as MapIcon,
  ListTodo,
  LayoutDashboard,
  Download,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { Avatar } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardBody, Progress } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState } from '../components/ui/feedback';
import { Modal } from '../components/ui/overlays';
import { Drawer } from '../components/ui/overlays';
import { Field, Input, Select, Textarea } from '../components/ui/form';
import { Tabs } from '../components/ui/tabs';
import { AgentStatusBadge } from '../components/ui/badge';
import { ProjectStatusBadge, Freshness } from '../components/domain/status';
import { HealthBadge } from '../components/ui/badge';
import { EventTimeline } from '../components/domain/EventTimeline';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo, download } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import type { Dependency, Project, Task, TaskStatus, ValidationRun } from '../types';

const tabs = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'phases', label: 'Phases', icon: MapIcon },
  { value: 'tasks', label: 'Tasks', icon: ListTodo },
  { value: 'dependencies', label: 'Dependencies', icon: GitFork },
  { value: 'agents', label: 'Agents', icon: Bot },
  { value: 'repo', label: 'Repo & Environment', icon: Code2 },
  { value: 'evidence', label: 'Evidence', icon: FileCheck2 },
  { value: 'timeline', label: 'Timeline', icon: Clock },
  { value: 'connectors', label: 'Connectors', icon: Plug },
];

const taskStatusStyle: Record<TaskStatus, { tone: 'success' | 'accent' | 'info' | 'warn' | 'danger' | 'neutral'; label: string }> = {
  backlog: { tone: 'neutral', label: 'Backlog' },
  ready: { tone: 'warn', label: 'Ready' },
  in_progress: { tone: 'accent', label: 'In progress' },
  in_review: { tone: 'info', label: 'In review' },
  blocked: { tone: 'danger', label: 'Blocked' },
  done: { tone: 'success', label: 'Done' },
};

function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const style = taskStatusStyle[status] ?? taskStatusStyle.backlog;
  return (
    <Badge tone={style.tone} dot>
      {style.label}
    </Badge>
  );
}

function validationTone(status: ValidationRun['status']): 'success' | 'danger' | 'warn' | 'neutral' {
  if (status === 'passed') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'running') return 'warn';
  return 'neutral';
}

export function ProjectDetail() {
  const { projectId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    summary: '',
    status: 'on_track' as Project['status'],
    owner: 'Founder',
    cadence: 'daily' as Project['cadence'],
    tags: '',
  });
  const [taskForm, setTaskForm] = useState({
    title: '',
    detail: '',
    priority: 'normal' as Task['priority'],
    status: 'ready' as TaskStatus,
    assigneeAgentId: '',
    phaseId: '',
    dueAt: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const projectQuery = useDemoQuery(() => api.projects.get(projectId), [projectId]);
  const tasksQuery = useDemoQuery(() => api.tasks.list(projectId), [projectId]);
  const phasesQuery = useDemoQuery(() => api.projects.phases(projectId), [projectId]);
  const depsQuery = useDemoQuery(() => api.projects.dependencies(projectId), [projectId]);
  const agentsQuery = useDemoQuery(() => api.projects.agents(projectId), [projectId]);
  const evidenceQuery = useDemoQuery(() => api.projects.evidence(projectId), [projectId]);
  const runsQuery = useDemoQuery(() => api.projects.validationRuns(projectId), [projectId]);
  const connectorsQuery = useDemoQuery(() => api.projects.connectors(projectId), [projectId]);
  const timelineQuery = useDemoQuery(() => api.projects.timeline(projectId), [projectId]);

  const loading = [
    projectQuery,
    tasksQuery,
    phasesQuery,
    depsQuery,
    agentsQuery,
    evidenceQuery,
    runsQuery,
    connectorsQuery,
    timelineQuery,
  ].some((query) => query.loading);
  const error = [projectQuery, tasksQuery, phasesQuery, depsQuery, agentsQuery, evidenceQuery, runsQuery, connectorsQuery, timelineQuery].find(
    (query) => query.error,
  )?.error;

  const project = projectQuery.data;
  const tasks = tasksQuery.data ?? [];
  const phases = phasesQuery.data ?? [];
  const dependencies = depsQuery.data ?? [];
  const agents = agentsQuery.data ?? [];
  const evidence = evidenceQuery.data ?? [];
  const runs = runsQuery.data ?? [];
  const connectors = connectorsQuery.data ?? [];
  const events = timelineQuery.data ?? [];

  const taskById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const agentById = useMemo(() => new Map(agents.map((agent) => [agent.id, agent])), [agents]);
  const evidenceById = useMemo(() => new Map(evidence.map((item) => [item.id, item])), [evidence]);
  const selectedTask = selectedTaskId ? tasks.find((task) => task.id === selectedTaskId) : undefined;

  if (loading) return <LoadingState label={`Loading ${projectId ?? 'project'} workspace`} rows={8} />;
  if (error || !project) {
    return (
      <ErrorState
        title="Project workspace could not load"
        description={error ?? 'The project was not found in the local demo data.'}
        onRetry={() => window.location.reload()}
        onReset={() => navigate('/projects')}
      />
    );
  }


  const openTasks = tasks.filter(
    (task) => task.status !== 'done' && task.status !== 'backlog',
  ).length;
  const blockedTasks = tasks.filter((task) => task.status === 'blocked').length;
  const unhealthyConnectors = connectors.filter((connector) => connector.status !== 'healthy');

  const refreshAll = () => {
    projectQuery.refresh();
    tasksQuery.refresh();
    phasesQuery.refresh();
    depsQuery.refresh();
    agentsQuery.refresh();
    evidenceQuery.refresh();
    runsQuery.refresh();
    connectorsQuery.refresh();
    timelineQuery.refresh();
  };

  const openEdit = () => {
    setForm({
      name: project.name,
      summary: project.summary,
      status: project.status,
      owner: project.owner,
      cadence: project.cadence,
      tags: project.tags.join(', '),
    });
    setErrors({});
    setEditOpen(true);
  };

  const submitEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Enter a project name (at least 2 characters).';
    if (form.summary.trim().length < 10) nextErrors.summary = 'Add a summary (at least 10 characters).';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      await api.projects.update(project.id, {
        name: form.name,
        summary: form.summary,
        status: form.status,
        owner: form.owner,
        cadence: form.cadence,
        tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
      });
      toast({ title: 'Local project updated', description: 'Changes were saved to the local demo store.', variant: 'success' });
      setEditOpen(false);
      refreshAll();
    } catch (caught) {
      toast({ title: 'Update failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const submitTask = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (taskForm.title.trim().length < 3) nextErrors.title = 'Enter a task title (at least 3 characters).';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      await api.tasks.create({
        projectId: project.id,
        title: taskForm.title,
        detail: taskForm.detail,
        priority: taskForm.priority,
        status: taskForm.status,
        assigneeAgentId: taskForm.assigneeAgentId || undefined,
        phaseId: taskForm.phaseId || undefined,
        dueAt: taskForm.dueAt || undefined,
      });
      toast({ title: 'Local task created', description: 'The task was added to this project’s local demo data.', variant: 'success' });
      setTaskOpen(false);
      setTaskForm({
        title: '',
        detail: '',
        priority: 'normal',
        status: 'ready',
        assigneeAgentId: '',
        phaseId: '',
        dueAt: '',
      });
      setErrors({});
      refreshAll();
    } catch (caught) {
      toast({ title: 'Could not create task', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const updateTaskStatus = async (task: Task, status: TaskStatus) => {
    try {
      await api.tasks.updateStatus(task.id, { status });
      toast({ title: 'Local task status updated', description: `${task.title} → ${status.replace(/_/g, ' ')}.`, variant: 'success' });
      refreshAll();
    } catch (caught) {
      toast({ title: 'Status update failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const refreshConnector = async (connectorId: string) => {
    try {
      await api.projectConnectors.refreshConnector(project.id, connectorId);
      toast({ title: 'Connector re-synced (simulated)', description: 'Last-known values were refreshed locally. No provider API was called.', variant: 'success' });
      connectorsQuery.refresh();
    } catch (caught) {
      toast({ title: 'Re-sync failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const exportTimeline = () => {
    download(
      `zmd-timeline-${project.slug}.json`,
      JSON.stringify({ exportedAt: new Date().toISOString(), simulated: true, project: project.id, events: events }, null, 2),
    );
    toast({ title: 'Simulated event export', description: 'A local JSON file was downloaded. Nothing was sent to a provider.', variant: 'info' });
  };

  const agentName = (id?: string) => agentById.get(id ?? '')?.name ?? 'Unassigned';

  return (
    <div>
      <Link to="/projects" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        All projects
      </Link>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-text lg:text-[26px]">{project.name}</h1>
            <ProjectStatusBadge status={project.status} />
            <HealthBadge band={project.health} score={project.healthScore} />
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted">{project.summary}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
            <span>Owner {project.owner}</span>
            <span>Cadence {project.cadence.replace(/_/g, ' ')}</span>
            <span>Updated {timeAgo(project.updatedAt)}</span>
            <Freshness lastSyncAt={project.updatedAt} expectedMinutes={120} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={openEdit}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit project
          </Button>
          <Button onClick={() => setTaskOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add task
          </Button>
        </div>
      </div>

      <div className="mt-4 no-print">
        <Tabs
          value={tab}
          onChange={setTab}
          items={tabs.map((item) => ({
            value: item.value,
            label: item.label,
            icon: <item.icon className="h-3.5 w-3.5" aria-hidden />,
            badge: item.value === 'tasks' ? openTasks : undefined,
          }))}
        />
      </div>

      <div className="mt-4">
        {tab === 'overview' ? (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Project snapshot" description="Health, scope, and recent activity for this project." />
              <CardBody>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Phase progress</p>
                    <div className="mt-1 flex items-end justify-between text-sm">
                      <span className="tabular-nums text-xl font-semibold text-text">{project.phaseProgress}%</span>
                      <span className="text-[11px] text-muted">{project.phaseProgress}% complete</span>
                    </div>
                    <Progress value={project.phaseProgress} className="mt-2" />
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-lg border border-border p-2">
                        <p className="text-muted">Open tasks</p>
                        <p className="text-base font-semibold text-text">{openTasks}</p>
                      </div>
                      <div className="rounded-lg border border-border p-2">
                        <p className="text-muted">Blocked</p>
                        <p className="text-base font-semibold text-text">{blockedTasks}</p>
                      </div>
                      <div className="rounded-lg border border-border p-2">
                        <p className="text-muted">Agents</p>
                        <p className="text-base font-semibold text-text">{project.agentIds.length}</p>
                      </div>
                      <div className="rounded-lg border border-border p-2">
                        <p className="text-muted">Open approvals</p>
                        <p className="text-base font-semibold text-text">{project.openApprovalIds.length}</p>
                      </div>
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">References</p>
                    <dl className="mt-2 space-y-1.5 text-[11px]">
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Repository</dt>
                        <dd className="text-right">
                          <a href={project.repo.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-fg hover:underline">
                            {project.repo.provider} <ExternalLink className="h-3 w-3" aria-hidden />
                          </a>
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Branch</dt>
                        <dd className="font-mono text-text-2">{project.repo.defaultBranch}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Environment</dt>
                        <dd className="text-text-2">{project.environment.name}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Last commit</dt>
                        <dd className="text-right text-text-2">{timeAgo(project.repo.lastCommitAt)}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Last deploy</dt>
                        <dd className="text-right text-text-2">{timeAgo(project.environment.lastDeployAt)}</dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-2 text-xs font-semibold text-text">Recent activity</p>
                  <EventTimeline events={events.slice(0, 6)} emptyTitle="No project events yet" />
                </div>
              </CardBody>
            </Card>

            <div className="space-y-4">
              <Card>
                <CardHeader title="At a glance" description="Counts derived from local demo records." />
                <CardBody>
                  <dl className="space-y-2 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Done tasks</dt>
                      <dd className="tabular-nums text-text">{tasks.filter((task) => task.status === 'done').length}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">In review</dt>
                      <dd className="tabular-nums text-text">{tasks.filter((task) => task.status === 'in_review').length}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Ready / backlog</dt>
                      <dd className="tabular-nums text-text">
                        {tasks.filter((task) => task.status === 'ready' || task.status === 'backlog').length}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Evidence items</dt>
                      <dd className="tabular-nums text-text">{evidence.length}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Validation runs</dt>
                      <dd className="tabular-nums text-text">{runs.length}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Dependencies</dt>
                      <dd className="tabular-nums text-text">{dependencies.length}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Unhealthy connectors</dt>
                      <dd className="tabular-nums text-text">{unhealthyConnectors.length}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => setTab('tasks')}>
                      Tasks
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setTab('agents')}>
                      Agents
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setTab('evidence')}>
                      Evidence
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setTab('connectors')}>
                      Connectors
                    </Button>
                  </div>
                </CardBody>
              </Card>

              <Card>
                <CardHeader title="Linked records" description="Jump to a workspace section." />
                <CardBody>
                  <ul className="space-y-1 text-[11px]">
                    <li>
                      <button type="button" onClick={() => setTab('phases')} className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left hover:bg-surface-2">
                        <span className="text-text-2">Phases</span>
                        <span className="text-muted">{phases.length}</span>
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setTab('tasks')} className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left hover:bg-surface-2">
                        <span className="text-text-2">Tasks</span>
                        <span className="text-muted">{tasks.length}</span>
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setTab('dependencies')} className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left hover:bg-surface-2">
                        <span className="text-text-2">Dependencies</span>
                        <span className="text-muted">{dependencies.length}</span>
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setTab('agents')} className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left hover:bg-surface-2">
                        <span className="text-text-2">Agents & Manager</span>
                        <span className="text-muted">{agents.length}</span>
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setTab('evidence')} className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left hover:bg-surface-2">
                        <span className="text-text-2">Evidence & validation</span>
                        <span className="text-muted">{evidence.length + runs.length}</span>
                      </button>
                    </li>
                    <li>
                      <button type="button" onClick={() => setTab('timeline')} className="flex w-full items-center justify-between rounded px-1.5 py-1 text-left hover:bg-surface-2">
                        <span className="text-text-2">Timeline</span>
                        <span className="text-muted">{events.length}</span>
                      </button>
                    </li>
                  </ul>
                </CardBody>
              </Card>
            </div>
          </div>
        ) : null}

        {tab === 'phases' ? (
          <div className="space-y-3">
            {phases.length === 0 ? (
              <Card>
                <EmptyState title="No phases yet" description="Phases will appear here once the project plan is defined." />
              </Card>
            ) : (
              phases.map((phase) => {
                const phaseTasks = tasks.filter((task) => phase.taskIds.includes(task.id));
                const done = phaseTasks.filter((task) => task.status === 'done').length;
                const progress = phaseTasks.length ? Math.round((done / phaseTasks.length) * 100) : 0;
                return (
                  <Card key={phase.id}>
                    <CardHeader
                      title={phase.name}
                      description={phase.objective}
                      actions={
                        <div className="flex items-center gap-2">
                          <Badge tone={phase.status === 'complete' ? 'success' : phase.status === 'at_risk' ? 'warn' : phase.status === 'active' ? 'accent' : 'neutral'} dot>
                            {phase.status.replace(/_/g, ' ')}
                          </Badge>
                          <span className="text-[11px] text-muted">{timeAgo(phase.startAt)} → {timeAgo(phase.endAt)}</span>
                        </div>
                      }
                    />
                    <CardBody>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                        <span>{phaseTasks.length} task(s)</span>
                        <span>{done} done</span>
                        <span className="min-w-32 flex-1">
                          <Progress value={progress} />
                        </span>
                        <span className="tabular-nums text-text-2">{progress}%</span>
                      </div>
                    </CardBody>
                  </Card>
                );
              })
            )}
          </div>
        ) : null}

        {tab === 'tasks' ? (
          <TasksSection
            tasks={tasks}
            agents={agents}
            phases={phases}
            onCreate={() => setTaskOpen(true)}
            onSelect={(id) => setSelectedTaskId(id)}
            onStatus={updateTaskStatus}
            refresh={refreshAll}
          />
        ) : null}

        {tab === 'dependencies' ? (
          <DependenciesSection dependencies={dependencies} taskById={taskById} />
        ) : null}

        {tab === 'agents' ? (
          <AgentsSection agents={agents} />
        ) : null}

        {tab === 'repo' ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Repository" description="Read-only reference. No credentials are stored in the UI." icon={<Code2 className="h-4 w-4" />} />
              <CardBody>
                <dl className="space-y-2 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Provider</dt>
                    <dd className="text-text-2">{project.repo.provider}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">URL</dt>
                    <dd>
                      <a href={project.repo.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-accent-fg hover:underline">
                        {project.repo.url.replace('https://', '')} <ExternalLink className="h-3 w-3" aria-hidden />
                      </a>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Default branch</dt>
                    <dd className="font-mono text-text-2">{project.repo.defaultBranch}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Last commit</dt>
                    <dd className="text-right text-text-2">{project.repo.lastCommit}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Committed</dt>
                    <dd className="text-text-2">{timeAgo(project.repo.lastCommitAt)}</dd>
                  </div>
                </dl>
                <div className="mt-3 rounded-lg bg-surface-2 p-2.5 text-[10px] text-muted">
                  Demo reference only. The UI does not clone, write, or call GitHub.
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Environment" description="Deployment target and status." icon={<ServerIcon />} />
              <CardBody>
                <dl className="space-y-2 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Name / kind</dt>
                    <dd className="text-text-2">
                      {project.environment.name} · {project.environment.kind}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Status</dt>
                    <dd>
                      <Badge
                        tone={
                          project.environment.status === 'healthy'
                            ? 'success'
                            : project.environment.status === 'degraded'
                              ? 'warn'
                              : project.environment.status === 'down'
                                ? 'danger'
                                : 'neutral'
                        }
                        dot
                      >
                        {project.environment.status.replace(/_/g, ' ')}
                      </Badge>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">URL</dt>
                    <dd>
                      <a href={project.environment.url} target="_blank" rel="noreferrer" className="font-medium text-accent-fg hover:underline">
                        {project.environment.url.replace('https://', '')}
                      </a>
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Last deploy</dt>
                    <dd className="text-text-2">{timeAgo(project.environment.lastDeployAt)}</dd>
                  </div>
                </dl>
                <div className="mt-3 rounded-lg bg-surface-2 p-2.5 text-[10px] text-muted">
                  Deployment actions are out of scope for this UI-only build.
                </div>
              </CardBody>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Credentials & secrets" description="How this UI handles secrets." />
              <CardBody>
                <p className="max-w-3xl text-[11px] leading-relaxed text-muted">
                  Zara My Digi never requests, stores, or renders real credentials or secrets. Integrations use credential
                  references only. Import refuses secret-like values, and no OAuth or provider API call is made from the
                  browser.
                </p>
              </CardBody>
            </Card>
          </div>
        ) : null}

        {tab === 'evidence' ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Evidence" description="Artifacts linked to tasks and work." icon={<FileCheck2 className="h-4 w-4" />} />
              <CardBody>
                {evidence.length === 0 ? (
                  <EmptyState compact title="No evidence yet" description="Evidence is attached when a task records validation, commits, or documents." />
                ) : (
                  <ul className="space-y-2">
                    {evidence.map((item) => (
                      <li key={item.id} className="rounded-lg border border-border p-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="accent">{item.kind}</Badge>
                          <span className="text-[11px] font-medium text-text">{item.title}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {item.source} · {timeAgo(item.createdAt)}
                        </p>
                        <p className="mt-1 text-[10px] leading-relaxed text-muted">{item.summary}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Validation runs" description="Builds, tests, deploys, and checks." icon={<CheckCircle2Icon />} />
              <CardBody>
                {runs.length === 0 ? (
                  <EmptyState compact title="No validation runs" description="Runs will appear when agents or automation execute checks." />
                ) : (
                  <ul className="space-y-2">
                    {runs.map((run) => (
                      <li key={run.id} className="rounded-lg border border-border p-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={validationTone(run.status)} dot>
                            {run.status}
                          </Badge>
                          <span className="text-[11px] font-medium text-text">{run.type}</span>
                          <span className="text-[10px] text-muted">{run.durationSeconds}s</span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {run.agentId ? `${agentName(run.agentId)} · ` : ''}
                          {timeAgo(run.startedAt)}
                        </p>
                        <p className="mt-1 text-[10px] leading-relaxed text-muted">{run.summary}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>
        ) : null}

        {tab === 'timeline' ? (
          <Card>
            <CardHeader
              title="Project timeline"
              description="Structured events for this project."
              actions={
                <Button variant="secondary" size="sm" onClick={exportTimeline}>
                  <Download className="h-3.5 w-3.5" aria-hidden />
                  Export event log (simulated)
                </Button>
              }
            />
            <CardBody>
              <EventTimeline events={events} emptyTitle="No events for this project yet" />
            </CardBody>
          </Card>
        ) : null}

        {tab === 'connectors' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-muted">
                Connector health for this project. Re-sync is simulated locally and never calls a provider.
              </p>
              <Button variant="secondary" size="sm" onClick={refreshAll}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                Refresh all
              </Button>
            </div>
            {connectors.length === 0 ? (
              <Card>
                <EmptyState title="No connectors registered" description="Connectors appear when a project registry entry is created." />
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {connectors.map((connector) => (
                  <Card key={connector.connectorId}>
                    <CardHeader title={connector.provider} description={connector.connectorId} />
                    <CardBody>
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={
                            connector.status === 'healthy'
                              ? 'success'
                              : connector.status === 'degraded' || connector.status === 'stale'
                                ? 'warn'
                                : 'danger'
                          }
                          dot
                        >
                          {connector.status.replace(/_/g, ' ')}
                        </Badge>
                        <span className="text-[10px] text-muted">{connector.freshnessMinutes}m stale</span>
                      </div>
                      <p className="mt-2 text-[10px] text-muted">Last sync {timeAgo(connector.lastSyncAt)}</p>
                      {connector.requiredAction ? (
                        <p className="mt-2 rounded-lg bg-warn-soft/60 p-2 text-[10px] text-warn-fg">{connector.requiredAction}</p>
                      ) : null}
                      <Button
                        variant="secondary"
                        size="sm"
                        className="mt-3 w-full"
                        onClick={() => refreshConnector(connector.connectorId)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                        Re-sync (simulated)
                      </Button>
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit project"
        description="Updates the local demo project record. No server or provider is contacted."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={submitEdit} loading={submitting}>
              Save changes
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={submitEdit}>
          <Field label="Project name" error={errors.name} required>
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          </Field>
          <Field label="Summary" error={errors.summary} required>
            <Textarea value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} rows={3} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Status">
              <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as typeof form.status })}>
                <option value="on_track">On track</option>
                <option value="at_risk">At risk</option>
                <option value="blocked">Blocked</option>
                <option value="paused">Paused</option>
                <option value="complete">Complete</option>
              </Select>
            </Field>
            <Field label="Owner">
              <Input value={form.owner} onChange={(event) => setForm({ ...form, owner: event.target.value })} />
            </Field>
            <Field label="Cadence">
              <Select value={form.cadence} onChange={(event) => setForm({ ...form, cadence: event.target.value as typeof form.cadence })}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="on_demand">On demand</option>
              </Select>
            </Field>
            <Field label="Tags" hint="Comma-separated.">
              <Input value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={taskOpen}
        onClose={() => setTaskOpen(false)}
        title="Add task"
        description="Creates a local task in this project. No backend or agent is notified."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTaskOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={submitTask} loading={submitting}>
              Create task
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={submitTask}>
          <Field label="Title" error={errors.title} required>
            <Input value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} placeholder="What needs to happen?" />
          </Field>
          <Field label="Detail" hint="Optional context and acceptance notes.">
            <Textarea value={taskForm.detail} onChange={(event) => setTaskForm({ ...taskForm, detail: event.target.value })} rows={3} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Priority">
              <Select value={taskForm.priority} onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value as Task['priority'] })}>
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </Field>
            <Field label="Status">
              <Select value={taskForm.status} onChange={(event) => setTaskForm({ ...taskForm, status: event.target.value as TaskStatus })}>
                <option value="backlog">Backlog</option>
                <option value="ready">Ready</option>
                <option value="in_progress">In progress</option>
                <option value="in_review">In review</option>
                <option value="blocked">Blocked</option>
                <option value="done">Done</option>
              </Select>
            </Field>
            <Field label="Assignee">
              <Select value={taskForm.assigneeAgentId} onChange={(event) => setTaskForm({ ...taskForm, assigneeAgentId: event.target.value })}>
                <option value="">Unassigned</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name} · {agent.role}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Phase">
              <Select value={taskForm.phaseId} onChange={(event) => setTaskForm({ ...taskForm, phaseId: event.target.value })}>
                <option value="">No phase</option>
                {phases.map((phase) => (
                  <option key={phase.id} value={phase.id}>
                    {phase.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Due date">
              <Input type="date" value={taskForm.dueAt} onChange={(event) => setTaskForm({ ...taskForm, dueAt: event.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>

      <Drawer
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTaskId(null)}
        title={selectedTask?.title ?? 'Task'}
        description={selectedTask ? `${selectedTask.status.replace(/_/g, ' ')} · ${selectedTask.priority} priority` : undefined}
        footer={
          selectedTask ? (
            <div className="flex flex-wrap items-center gap-2">
              <Select
                className="w-44"
                value={selectedTask.status}
                onChange={(event) => void updateTaskStatus(selectedTask, event.target.value as TaskStatus)}
                aria-label="Update task status"
              >
                <option value="backlog">Backlog</option>
                <option value="ready">Ready</option>
                <option value="in_progress">In progress</option>
                <option value="in_review">In review</option>
                <option value="blocked">Blocked</option>
                <option value="done">Done</option>
              </Select>
              <Button size="sm" onClick={() => selectedTask && void updateTaskStatus(selectedTask, selectedTask.status)}>
                Update status
              </Button>
            </div>
          ) : null
        }
      >
        {selectedTask ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <TaskStatusBadge status={selectedTask.status} />
              <Badge tone="neutral">{selectedTask.priority} priority</Badge>
              <Badge tone="neutral">Due {timeAgo(selectedTask.dueAt)}</Badge>
            </div>
            <p className="text-[11px] leading-relaxed text-muted">{selectedTask.detail}</p>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-border p-2">
                <p className="text-muted">Assignee</p>
                <p className="font-medium text-text">{agentName(selectedTask.assigneeAgentId)}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-muted">Phase</p>
                <p className="font-medium text-text">{phases.find((phase) => phase.id === selectedTask.phaseId)?.name ?? 'No phase'}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-muted">Updated</p>
                <p className="font-medium text-text">{timeAgo(selectedTask.updatedAt)}</p>
              </div>
              <div className="rounded-lg border border-border p-2">
                <p className="text-muted">Dependencies</p>
                <p className="font-medium text-text">{selectedTask.dependencyIds.length}</p>
              </div>
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold text-text">Dependencies</p>
              {selectedTask.dependencyIds.length === 0 ? (
                <p className="text-[11px] text-muted">No dependencies.</p>
              ) : (
                <ul className="space-y-1">
                  {selectedTask.dependencyIds.map((id) => {
                    const dep = dependencies.find((item) => item.toTaskId === id || item.fromTaskId === id);
                    const dependencyTask = taskById.get(id);
                    return (
                      <li key={id} className="rounded-lg border border-border px-2 py-1.5 text-[11px]">
                        <span className="text-text-2">{dependencyTask?.title ?? id}</span>
                        {dep ? <span className="ml-1.5 text-muted">· {dep.status}</span> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold text-text">Evidence</p>
              {selectedTask.evidenceIds.length === 0 ? (
                <p className="text-[11px] text-muted">No evidence linked.</p>
              ) : (
                <ul className="space-y-1">
                  {selectedTask.evidenceIds.map((id) => {
                    const item = evidenceById.get(id);
                    return (
                      <li key={id} className="rounded-lg border border-border px-2 py-1.5 text-[11px]">
                        <span className="font-medium text-text">{item?.title ?? id}</span>
                        <span className="ml-1.5 text-muted">· {item?.source}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold text-text">Validation runs</p>
              {runs.filter((run) => run.taskId === selectedTask.id).length === 0 ? (
                <p className="text-[11px] text-muted">No validation runs for this task.</p>
              ) : (
                <ul className="space-y-1">
                  {runs
                    .filter((run) => run.taskId === selectedTask.id)
                    .map((run) => (
                      <li key={run.id} className="rounded-lg border border-border px-2 py-1.5 text-[11px]">
                        <Badge tone={validationTone(run.status)} className="mr-1.5">
                          {run.status}
                        </Badge>
                        <span className="text-text-2">{run.summary}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>

            <p className="rounded-lg bg-surface-2 p-2 text-[10px] text-muted">
              Status changes are written to the local demo store only. No agent, server, or provider is notified.
            </p>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}

function TasksSection({
  tasks,
  agents,
  phases,
  onCreate,
  onSelect,
  onStatus,
  refresh,
}: {
  tasks: Task[];
  agents: import('../types').Agent[];
  phases: import('../types').Phase[];
  onCreate: () => void;
  onSelect: (id: string) => void;
  onStatus: (task: Task, status: TaskStatus) => void;
  refresh: () => void;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('updated');

  const visible = tasks.filter((task) => {
    if (status !== 'all' && task.status !== status) return false;
    if (query.trim() && !`${task.title} ${task.detail}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  });

  const sorted = [...visible].sort((a, b) => {
    if (sort === 'priority') {
      const rank = { urgent: 0, high: 1, normal: 2, low: 3 };
      return rank[a.priority] - rank[b.priority];
    }
    if (sort === 'title') return a.title.localeCompare(b.title);
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  return (
    <Card>
      <div className="flex flex-col gap-2 border-b border-border p-3 md:flex-row md:items-center">
        <div className="relative md:flex-1">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tasks…"
            aria-label="Search tasks"
            className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
          <span className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted">⌕</span>
        </div>
        <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter tasks by status" className="md:w-44">
          <option value="all">All statuses</option>
          <option value="backlog">Backlog</option>
          <option value="ready">Ready</option>
          <option value="in_progress">In progress</option>
          <option value="in_review">In review</option>
          <option value="blocked">Blocked</option>
          <option value="done">Done</option>
        </Select>
        <Select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort tasks" className="md:w-44">
          <option value="updated">Recently updated</option>
          <option value="priority">Priority</option>
          <option value="title">Title A–Z</option>
        </Select>
        <Button onClick={onCreate}>
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add task
        </Button>
      </div>

      <div className="border-b border-border px-4 py-2 text-[11px] text-muted">
        {sorted.length} of {tasks.length} task(s) · {tasks.filter((task) => task.status === 'blocked').length} blocked ·{' '}
        <button type="button" className="font-medium text-accent-fg underline underline-offset-2" onClick={refresh}>
          refresh
        </button>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          title="No tasks match these filters"
          description="Adjust the search or status filter, or create a new task."
          action={
            <Button variant="secondary" size="sm" onClick={onCreate}>
              Add task
            </Button>
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border bg-surface-2/40 text-[10px] uppercase tracking-[0.1em] text-muted">
                  <th className="px-4 py-2 font-medium">Task</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Assignee</th>
                  <th className="px-4 py-2 font-medium">Priority</th>
                  <th className="px-4 py-2 font-medium">Due</th>
                  <th className="px-4 py-2 font-medium">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sorted.map((task) => (
                  <tr
                    key={task.id}
                    tabIndex={0}
                    onClick={() => onSelect(task.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onSelect(task.id);
                      }
                    }}
                    className="cursor-pointer hover:bg-surface-2/50 focus-visible:outline-none"
                  >
                    <td className="max-w-xs px-4 py-2.5">
                      <p className="truncate text-sm font-medium text-text">{task.title}</p>
                      <p className="truncate text-[11px] text-muted">{task.detail}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <TaskStatusBadge status={task.status} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Avatar name={agents.find((agent) => agent.id === task.assigneeAgentId)?.name ?? 'Unassigned'} />
                        <span className="text-xs text-text-2">
                          {agents.find((agent) => agent.id === task.assigneeAgentId)?.name ?? 'Unassigned'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs capitalize text-text-2">{task.priority}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-muted">{timeAgo(task.dueAt)}</td>
                    <td className="px-4 py-2.5 text-[11px] text-muted">
                      {task.dependencyIds.length > 0 ? `${task.dependencyIds.length} dep(s)` : '—'}
                      {task.evidenceIds.length > 0 ? ` · ${task.evidenceIds.length} ev.` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-2 p-3 md:hidden">
            {sorted.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => onSelect(task.id)}
                className="w-full rounded-lg border border-border p-3 text-left hover:border-border-strong hover:bg-surface-2/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-text">{task.title}</p>
                  <TaskStatusBadge status={task.status} />
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] text-muted">{task.detail}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
                  <span>{agents.find((agent) => agent.id === task.assigneeAgentId)?.name ?? 'Unassigned'}</span>
                  <span>{task.priority}</span>
                  <span>Due {timeAgo(task.dueAt)}</span>
                  <span>{task.dependencyIds.length} deps</span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="border-t border-border px-4 py-2 text-[10px] text-muted">
        Status changes are local demo updates. Use a task row to open evidence, dependencies, and validation runs.
      </div>
    </Card>
  );
}

function DependenciesSection({
  dependencies,
  taskById,
}: {
  dependencies: Dependency[];
  taskById: Map<string, Task>;
}) {
  const blocked = dependencies.filter((dependency) => dependency.status === 'blocked');
  const satisfied = dependencies.filter((dependency) => dependency.status === 'satisfied');
  const open = dependencies.filter((dependency) => dependency.status === 'open');

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader title="Dependency summary" />
        <CardBody>
          <dl className="space-y-2 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Total</dt>
              <dd className="tabular-nums text-text">{dependencies.length}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Blocked</dt>
              <dd className="tabular-nums text-danger-fg">{blocked.length}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Open</dt>
              <dd className="tabular-nums text-text">{open.length}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Satisfied</dt>
              <dd className="tabular-nums text-success-fg">{satisfied.length}</dd>
            </div>
          </dl>
          <div className="mt-3 space-y-1.5">
            <Progress value={dependencies.length ? (satisfied.length / dependencies.length) * 100 : 0} />
            <p className="text-[10px] text-muted">{satisfied.length} of {dependencies.length} satisfied</p>
          </div>
        </CardBody>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader title="Dependency links" description="A dependency is a hard prerequisite between tasks." />
        <CardBody>
          {dependencies.length === 0 ? (
            <EmptyState compact title="No dependencies" description="Tasks in this project do not declare prerequisites yet." />
          ) : (
            <ul className="space-y-2">
              {dependencies.map((dependency) => {
                const from = taskById.get(dependency.fromTaskId);
                const to = taskById.get(dependency.toTaskId);
                return (
                  <li key={dependency.id} className="rounded-lg border border-border p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        tone={
                          dependency.status === 'blocked'
                            ? 'danger'
                            : dependency.status === 'satisfied'
                              ? 'success'
                              : 'warn'
                        }
                        dot
                      >
                        {dependency.status}
                      </Badge>
                      <span className="text-[11px] font-medium text-text">{from?.title ?? dependency.fromTaskId}</span>
                      <span className="text-muted">→</span>
                      <span className="text-[11px] font-medium text-text">{to?.title ?? dependency.toTaskId}</span>
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-muted">{dependency.note}</p>
                    <p className="mt-0.5 text-[10px] text-muted">Updated {timeAgo(dependency.updatedAt)}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function AgentsSection({ agents }: { agents: import('../types').Agent[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {agents.length === 0 ? (
        <Card>
          <EmptyState title="No agents on this project" description="Project-specific agents and managers appear here when memberships exist." />
        </Card>
      ) : (
        agents.map((agent) => (
          <Card key={agent.id}>
            <CardHeader
              title={agent.name}
              description={`${agent.role} · ${agent.host}`}
              actions={<AgentStatusBadge status={agent.status} />}
            />
            <CardBody>
              <div className="flex items-center gap-2">
                <Avatar name={agent.name} showStatus status={agent.status} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-medium text-text">{agent.handle}</p>
                  <p className="text-[10px] text-muted">Heartbeat {agent.heartbeatAt ? new Date(agent.heartbeatAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">{agent.currentAssignment ?? 'No current assignment'}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <Badge tone="neutral">{agent.memberships[0]?.scope ?? 'No scope'}</Badge>
                <Badge tone={agent.memberships[0]?.canWrite ? 'success' : 'neutral'}>
                  {agent.memberships[0]?.canWrite ? 'Can write' : 'Read-only'}
                </Badge>
              </div>
              <div className="mt-2 rounded-lg bg-surface-2 p-2 text-[10px] text-muted">
                <p className="font-medium text-text-2">Allowed write scopes</p>
                <p>{agent.allowedWriteScopes.join(', ') || 'None'}</p>
                <p className="mt-1 font-medium text-text-2">Forbidden</p>
                <p>{agent.forbiddenWriteScopes.join(', ') || 'None'}</p>
              </div>
            </CardBody>
          </Card>
        ))
      )}
    </div>
  );
}

function ServerIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden>
      <rect x="3" y="4" width="18" height="7" rx="1.5" />
      <rect x="3" y="13" width="18" height="7" rx="1.5" />
      <path d="M7 7.5h.01M7 16.5h.01" strokeLinecap="round" />
    </svg>
  );
}

function CheckCircle2Icon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 2.5 2.5L16 9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
