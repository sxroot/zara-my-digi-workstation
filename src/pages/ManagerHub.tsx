import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, GitFork, Inbox as InboxIcon, Radio, ShieldCheck, Users, Plus, AlertTriangle } from 'lucide-react';
import { PageHeader, Avatar } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge, AgentStatusBadge } from '../components/ui/badge';
import { Card, CardHeader, CardBody, Progress } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState, Banner, PermissionDenied } from '../components/ui/feedback';
import { Modal } from '../components/ui/overlays';
import { Field, Input, Select, Textarea } from '../components/ui/form';
import { Tabs } from '../components/ui/tabs';
import { EventTimeline } from '../components/domain/EventTimeline';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo, todayIso } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import { useDemoPrefs } from '../lib/demo';
import type { Blocker, Dependency, Task, ValidationRun } from '../types';

const tabs = [
  { value: 'events', label: 'Events', icon: <Radio className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'blockers', label: 'Blockers', icon: <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'dependencies', label: 'Dependencies', icon: <GitFork className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'plans', label: 'Plans & drafts', icon: <ClipboardList className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'reviews', label: 'Reviews & verification', icon: <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> },
  { value: 'dispatch', label: 'Agent Dispatch', icon: <Users className="h-3.5 w-3.5" aria-hidden /> },
];

const draftStatusTone: Record<string, 'neutral' | 'warn' | 'info' | 'success' | 'danger'> = {
  draft: 'neutral',
  proposed: 'warn',
  review: 'info',
  approved_local: 'success',
  rejected_local: 'danger',
};

export function ManagerHub() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const prefs = useDemoPrefs();
  const [tab, setTab] = useState('events');
  const [confirmResolve, setConfirmResolve] = useState<Blocker | null>(null);
  const [confirmApprove, setConfirmApprove] = useState<string | null>(null);
  const [draftOpen, setDraftOpen] = useState(false);
  const [draftForm, setDraftForm] = useState({ projectId: '', agentId: '', taskId: '', title: '', rationale: '' });
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const eventsQuery = useDemoQuery(() => api.dashboard.events(), []);
  const blockersQuery = useDemoQuery(() => api.blockers.list(), []);
  const assignmentsQuery = useDemoQuery(() => api.assignments.list(), []);
  const agentsQuery = useDemoQuery(() => api.agents.list(), []);
  const projectsQuery = useDemoQuery(() => api.projects.list(), []);
  const tasksQuery = useDemoQuery(() => api.projectTasks.allTasks(), []);
  const depsQuery = useDemoQuery(() => api.projectTasks.allDependencies(), []);
  const runsQuery = useDemoQuery(() => api.projectTasks.allRuns(), []);
  const briefingQuery = useDemoQuery(() => api.briefing.get('daily', todayIso()), []);
  const approvalsQuery = useDemoQuery(() => api.approvals.list(), []);

  const loading =
    eventsQuery.loading ||
    blockersQuery.loading ||
    assignmentsQuery.loading ||
    agentsQuery.loading ||
    projectsQuery.loading ||
    tasksQuery.loading ||
    depsQuery.loading ||
    runsQuery.loading ||
    briefingQuery.loading ||
    approvalsQuery.loading;
  const error =
    eventsQuery.error ??
    blockersQuery.error ??
    assignmentsQuery.error ??
    agentsQuery.error ??
    projectsQuery.error ??
    tasksQuery.error ??
    depsQuery.error ??
    runsQuery.error ??
    briefingQuery.error ??
    approvalsQuery.error;

  const projectNames = useMemo(
    () => new Map((projectsQuery.data ?? []).map((project) => [project.id, project.name])),
    [projectsQuery.data],
  );
  const taskById = useMemo(() => new Map((tasksQuery.data ?? []).map((task) => [task.id, task])), [tasksQuery.data]);
  const agentById = useMemo(() => new Map((agentsQuery.data ?? []).map((agent) => [agent.id, agent])), [agentsQuery.data]);

  if (loading) return <LoadingState label="Loading Manager Hub" rows={6} />;
  if (error) {
    return <ErrorState title="Manager Hub could not load" description={error} onRetry={() => window.location.reload()} onReset={() => navigate('/')} />;
  }

  const events = eventsQuery.data ?? [];
  const blockers = blockersQuery.data ?? [];
  const assignments = assignmentsQuery.data ?? [];
  const agents = agentsQuery.data ?? [];
  const tasks = tasksQuery.data ?? [];
  const dependencies = depsQuery.data ?? [];
  const runs = runsQuery.data ?? [];
  const briefing = briefingQuery.data;
  const approvals = approvalsQuery.data ?? [];

  const openBlockers = blockers.filter((blocker) => blocker.status === 'open');
  const blockedDependencies = dependencies.filter((dependency) => dependency.status === 'blocked');
  const reviewTasks = tasks.filter((task) => task.status === 'in_review');
  const failingRuns = runs.filter((run) => run.status === 'failed' || run.status === 'running');
  const pendingApprovals = approvals.filter(
    (approval) => approval.status === 'pending' || approval.status === 'changes_requested',
  );
  const drafts = assignments;

  const refreshAll = () => {
    eventsQuery.refresh();
    blockersQuery.refresh();
    assignmentsQuery.refresh();
    tasksQuery.refresh();
    depsQuery.refresh();
    runsQuery.refresh();
  };

  const resolveBlocker = async () => {
    if (!confirmResolve) return;
    try {
      await api.blockers.resolve(confirmResolve.id);
      toast({ title: 'Blocker resolved (local)', description: `${confirmResolve.title} was marked resolved in the demo store.`, variant: 'success' });
      setConfirmResolve(null);
      blockersQuery.refresh();
    } catch (caught) {
      toast({ title: 'Could not resolve blocker', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const setDraftStatus = async (id: string, status: 'approved_local' | 'rejected_local' | 'review') => {
    try {
      await api.assignments.setLocalStatus(id, status);
      toast({
        title: 'Local proposal updated',
        description: 'This changes the proposal record only. No agent was dispatched.',
        variant: 'success',
      });
      assignmentsQuery.refresh();
    } catch (caught) {
      toast({ title: 'Update failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const submitDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!draftForm.projectId) nextErrors.projectId = 'Choose a project.';
    if (!draftForm.agentId) nextErrors.agentId = 'Choose an agent.';
    if (!draftForm.taskId) nextErrors.taskId = 'Choose a task.';
    if (draftForm.title.trim().length < 3) nextErrors.title = 'Add a short assignment title.';
    setDraftErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      await api.assignments.create({
        projectId: draftForm.projectId,
        agentId: draftForm.agentId,
        taskId: draftForm.taskId,
        title: draftForm.title,
        rationale: draftForm.rationale || 'Drafted from Manager Hub.',
        note: 'Local proposal. Not dispatched.',
      });
      toast({ title: 'Local draft created', description: 'The proposal stays in Manager Hub until you approve it locally.', variant: 'success' });
      setDraftOpen(false);
      setDraftForm({ projectId: '', agentId: '', taskId: '', title: '', rationale: '' });
      setDraftErrors({});
      assignmentsQuery.refresh();
    } catch (caught) {
      toast({ title: 'Could not create draft', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const projectTasks = (projectId: string) => tasks.filter((task) => task.projectId === projectId);
  const projectAgents = (projectId: string) =>
    agents.filter((agent) => agent.memberships.some((membership) => membership.projectId === projectId));

  const nextActionFor = (agentId: string) => {
    const agent = agentById.get(agentId);
    if (!agent) return '—';
    if (agent.status === 'BLOCKED') return 'Wait for the blocker to clear, then resume.';
    if (agent.status === 'WAITING') return 'Awaiting Founder decision or review input.';
    if (agent.status === 'IDLE') return 'Ready for a scoped assignment.';
    if (agent.status === 'UNKNOWN') return 'Confirm heartbeat and adapter health.';
    if (agent.status === 'OFFLINE') return 'Reconnect the agent host.';
    return agent.currentAssignment ?? 'Continue the current assignment.';
  };

  const blockerFor = (agentId: string) => {
    const agent = agentById.get(agentId);
    if (!agent) return undefined;
    return openBlockers.find((blocker) =>
      agent.memberships.some((membership) => membership.projectId === blocker.projectId),
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Work · Coordination"
        title="Manager Hub"
        description="Incoming events, blockers, dependencies, proposed plans, assignment drafts, reviews, verification, and Agent Dispatch. All agents stay visible here."
        actions={
          <Button onClick={() => setDraftOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New assignment draft
          </Button>
        }
      />

      <Banner variant="warning" title="Simulated coordination view" className="mb-4">
        Assignments are local proposals. Nothing is dispatched, no agent is notified, and no external action occurs in
        this UI-only build. Gated actions still require Founder approval.
      </Banner>

      <Tabs
        value={tab}
        onChange={setTab}
        ariaLabel="Manager Hub sections"
        items={tabs.map((item) => ({
          ...item,
          badge:
            item.value === 'blockers'
              ? openBlockers.length
              : item.value === 'dependencies'
                ? blockedDependencies.length
                : item.value === 'plans'
                  ? drafts.length
                  : item.value === 'reviews'
                    ? reviewTasks.length
                    : undefined,
        }))}
      />

      <div className="mt-4">
        {tab === 'events' ? (
          <Card>
            <CardHeader title="Incoming project events" description="Structured events across all projects." icon={<InboxIcon className="h-4 w-4" />} />
            <CardBody>
              <EventTimeline events={events} emptyTitle="No events yet" />
            </CardBody>
          </Card>
        ) : null}

        {tab === 'blockers' ? (
          <Card>
            <CardHeader
              title="Blockers"
              description="Open blockers raised by agents or the Manager."
              actions={
                <div className="flex gap-1.5">
                  <Badge tone="danger">{openBlockers.filter((b) => b.severity === 'critical').length} critical</Badge>
                  <Badge tone="warn">{openBlockers.length} open</Badge>
                </div>
              }
            />
            <CardBody>
              {blockers.length === 0 ? (
                <EmptyState compact title="No blockers recorded" />
              ) : (
                <ul className="space-y-2">
                  {blockers.map((blocker) => (
                    <li
                      key={blocker.id}
                      className={`rounded-lg border p-2.5 ${blocker.status === 'open' ? 'border-border' : 'border-border bg-surface-2/40 opacity-80'}`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={blocker.severity === 'critical' ? 'danger' : blocker.severity === 'high' ? 'warn' : 'neutral'} dot>
                          {blocker.severity}
                        </Badge>
                        <Badge tone={blocker.status === 'open' ? 'warn' : 'success'} dot>
                          {blocker.status}
                        </Badge>
                        <span className="text-xs font-medium text-text">{blocker.title}</span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted">{blocker.detail}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
                        <span>{projectNames.get(blocker.projectId) ?? blocker.projectId}</span>
                        <span>{taskById.get(blocker.taskId ?? '')?.title ?? 'No linked task'}</span>
                        <span>Raised by {agentById.get(blocker.raisedBy)?.name ?? blocker.raisedBy}</span>
                        <span>{timeAgo(blocker.createdAt)}</span>
                      </div>
                      {blocker.status === 'open' ? (
                        <div className="mt-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={prefs.role === 'viewer'}
                            onClick={() => setConfirmResolve(blocker)}
                          >
                            Mark resolved (local)
                          </Button>
                          {prefs.role === 'viewer' ? <span className="ml-2 text-[10px] text-muted">Founder role required.</span> : null}
                        </div>
                      ) : (
                        <p className="mt-1.5 text-[10px] text-muted">Resolved {blocker.resolvedAt ? timeAgo(blocker.resolvedAt) : ''}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        ) : null}

        {tab === 'dependencies' ? (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader title="Dependency readiness" description="Across every registered project." />
              <CardBody>
                <dl className="space-y-2 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Total links</dt>
                    <dd className="tabular-nums text-text">{dependencies.length}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Blocked</dt>
                    <dd className="tabular-nums text-danger-fg">{blockedDependencies.length}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Satisfied</dt>
                    <dd className="tabular-nums text-success-fg">
                      {dependencies.filter((dependency) => dependency.status === 'satisfied').length}
                    </dd>
                  </div>
                </dl>
                <Progress
                  className="mt-3"
                  value={dependencies.length ? (dependencies.filter((d) => d.status === 'satisfied').length / dependencies.length) * 100 : 0}
                />
                <p className="mt-1 text-[10px] text-muted">Manager cannot dispatch work past an unsatisfied dependency.</p>
              </CardBody>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Dependency links" description="Blocked links are shown first." />
              <CardBody>
                {dependencies.length === 0 ? (
                  <EmptyState compact title="No dependencies recorded" />
                ) : (
                  <ul className="space-y-2">
                    {[...blockedDependencies, ...dependencies.filter((d) => d.status !== 'blocked')].map((dependency) => (
                      <DependencyRow key={dependency.id} dependency={dependency} taskById={taskById} projectNames={projectNames} />
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>
        ) : null}

        {tab === 'plans' ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Proposed plans"
                description="Manager recommendations derived from the daily briefing."
                actions={<Badge tone="info">Not executed</Badge>}
              />
              <CardBody>
                <ul className="space-y-2">
                  {(briefing?.recommendations ?? []).map((recommendation) => (
                    <li key={recommendation.id} className="rounded-lg border border-border p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[11px] font-medium text-text">{recommendation.text}</p>
                        {recommendation.requiresApproval ? <Badge tone="warn">Needs approval</Badge> : null}
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted">{recommendation.rationale}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[10px] text-muted">
                  Recommendations never become approvals automatically. Approve them in the Approval Center.
                </p>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Assignment drafts"
                description="Local proposals only."
                actions={
                  <Button size="sm" onClick={() => setDraftOpen(true)}>
                    <Plus className="h-3 w-3" aria-hidden />
                    New draft
                  </Button>
                }
              />
              <CardBody>
                {drafts.length === 0 ? (
                  <EmptyState compact title="No assignment drafts" description="Create a draft to propose work for an agent." />
                ) : (
                  <ul className="space-y-2">
                    {drafts.map((draft) => (
                      <li key={draft.id} className="rounded-lg border border-border p-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={draftStatusTone[draft.status] ?? 'neutral'} dot>
                            {draft.status.replace(/_/g, ' ')}
                          </Badge>
                          <span className="text-[11px] font-medium text-text">{draft.title}</span>
                        </div>
                        <p className="mt-1 text-[10px] text-muted">
                          {agentById.get(draft.agentId)?.name ?? draft.agentId} ·{' '}
                          {taskById.get(draft.taskId)?.title ?? draft.taskId} ·{' '}
                          {projectNames.get(draft.projectId) ?? draft.projectId} · {timeAgo(draft.createdAt)}
                        </p>
                        <p className="mt-1 text-[10px] leading-relaxed text-muted">{draft.rationale}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <Button size="sm" variant="secondary" onClick={() => void setDraftStatus(draft.id, 'review')}>
                            Send for review
                          </Button>
                          <Button
                            size="sm"
                            disabled={prefs.role === 'viewer'}
                            onClick={() => setConfirmApprove(draft.id)}
                          >
                            Approve locally
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => void setDraftStatus(draft.id, 'rejected_local')}>
                            Reject locally
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-[10px] text-muted">
                  Local approval changes the proposal record only. Gated delivery still requires an Approval Center
                  decision.
                </p>
              </CardBody>
            </Card>
          </div>
        ) : null}

        {tab === 'reviews' ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Reviews waiting"
                description="Tasks currently in review."
                actions={<Badge tone="info">{reviewTasks.length}</Badge>}
              />
              <CardBody>
                {reviewTasks.length === 0 ? (
                  <EmptyState compact title="Nothing in review" description="No task is waiting for review right now." />
                ) : (
                  <ul className="space-y-2">
                    {reviewTasks.map((task) => (
                      <li key={task.id} className="rounded-lg border border-border p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <p className="text-[11px] font-medium text-text">{task.title}</p>
                          <Badge tone="info" dot>
                            in review
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {projectNames.get(task.projectId) ?? task.projectId} ·{' '}
                          {agentById.get(task.assigneeAgentId ?? '')?.name ?? 'Unassigned'} · {timeAgo(task.updatedAt)}
                        </p>
                        <div className="mt-2 flex gap-1.5">
                          <Button size="sm" variant="secondary" onClick={() => navigate(`/projects/${task.projectId}?tab=tasks`)}>
                            Open workspace
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={prefs.role === 'viewer'}
                            onClick={async () => {
                              await api.tasks.updateStatus(task.id, { status: 'in_progress' });
                              toast({ title: 'Returned to in progress (local)', description: task.title, variant: 'success' });
                              tasksQuery.refresh();
                            }}
                          >
                            Return to in progress
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Verification queue"
                description="Failing or running validation runs."
                actions={<Badge tone="danger">{failingRuns.length}</Badge>}
              />
              <CardBody>
                {failingRuns.length === 0 ? (
                  <EmptyState compact title="Verification queue is clear" />
                ) : (
                  <ul className="space-y-2">
                    {failingRuns.map((run) => (
                      <li key={run.id} className="rounded-lg border border-border p-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={run.status === 'failed' ? 'danger' : 'warn'} dot>
                            {run.status}
                          </Badge>
                          <span className="text-[11px] font-medium text-text">{run.type}</span>
                          <span className="text-[10px] text-muted">{timeAgo(run.startedAt)}</span>
                        </div>
                        <p className="mt-1 text-[10px] text-muted">
                          {projectNames.get(run.projectId) ?? run.projectId} ·{' '}
                          {agentById.get(run.agentId ?? '')?.name ?? 'No agent'}
                        </p>
                        <p className="mt-1 text-[10px] leading-relaxed text-muted">{run.summary}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 rounded-lg border border-border p-2.5">
                  <p className="text-[11px] font-medium text-text">Founder decisions pending</p>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {pendingApprovals.length} approval(s) waiting. Gated actions cannot proceed without a decision.
                  </p>
                  <Button size="sm" variant="secondary" className="mt-2" onClick={() => navigate('/approvals')}>
                    Open Approval Center
                  </Button>
                </div>
              </CardBody>
            </Card>
          </div>
        ) : null}

        {tab === 'dispatch' ? (
          <div className="space-y-3">
            <Banner variant="info" title="Dispatch preview only">
              Every agent stays visible. “Propose” creates a local draft; it does not send anything to an agent or host.
            </Banner>
            <Card>
              <CardHeader title="Agent Dispatch" description="Agent, role, assignment, status, next action, blocker, and owner." />
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left">
                  <thead>
                    <tr className="border-b border-border bg-surface-2/40 text-[10px] uppercase tracking-[0.1em] text-muted">
                      <th className="px-4 py-2 font-medium">Agent / role</th>
                      <th className="px-4 py-2 font-medium">Assignment</th>
                      <th className="px-4 py-2 font-medium">Status</th>
                      <th className="px-4 py-2 font-medium">Next action</th>
                      <th className="px-4 py-2 font-medium">Blocker</th>
                      <th className="px-4 py-2 font-medium">Owner</th>
                      <th className="px-4 py-2 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {agents.map((agent) => {
                      const blocker = blockerFor(agent.id);
                      return (
                        <tr key={agent.id} className="hover:bg-surface-2/40">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <Avatar name={agent.name} showStatus status={agent.status} />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium text-text">{agent.name}</p>
                                <p className="truncate text-[10px] text-muted">{agent.role}</p>
                              </div>
                            </div>
                          </td>
                          <td className="max-w-[220px] px-4 py-2.5">
                            <p className="truncate text-[11px] text-text-2">{agent.currentAssignment ?? 'No assignment'}</p>
                            <p className="truncate text-[10px] text-muted">{agent.host}</p>
                          </td>
                          <td className="px-4 py-2.5">
                            <AgentStatusBadge status={agent.status} />
                          </td>
                          <td className="max-w-[220px] px-4 py-2.5 text-[11px] text-text-2">{nextActionFor(agent.id)}</td>
                          <td className="max-w-[180px] px-4 py-2.5 text-[11px]">
                            {blocker ? (
                              <span className="text-danger-fg">{blocker.title}</span>
                            ) : (
                              <span className="text-muted">None</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-[11px] text-text-2">
                            {agent.role === 'manager' ? 'Founder' : 'Manager M'}
                          </td>
                          <td className="px-4 py-2.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={prefs.role === 'viewer'}
                              onClick={() => {
                                const membership = agent.memberships[0];
                                setDraftForm({
                                  projectId: membership?.projectId ?? '',
                                  agentId: agent.id,
                                  taskId: '',
                                  title: `Assign ${agent.name} to the next scoped task`,
                                  rationale: `Proposed from Agent Dispatch. Host: ${agent.host}.`,
                                });
                                setDraftErrors({});
                                setDraftOpen(true);
                              }}
                            >
                              Propose
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
            {prefs.role === 'viewer' ? (
              <PermissionDenied description="Proposing assignments requires the Founder role. Switch roles in the command palette." />
            ) : null}
          </div>
        ) : null}
      </div>

      <Modal
        open={Boolean(confirmResolve)}
        onClose={() => setConfirmResolve(null)}
        title="Resolve this blocker?"
        description="Local demo action"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmResolve(null)}>
              Cancel
            </Button>
            <Button onClick={resolveBlocker}>Mark resolved</Button>
          </>
        }
      >
        <p className="text-sm text-text-2">
          “{confirmResolve?.title}” will be marked resolved in the local demo store. The linked task is not changed and
          no agent is notified.
        </p>
      </Modal>

      <Modal
        open={Boolean(confirmApprove)}
        onClose={() => setConfirmApprove(null)}
        title="Approve this proposal locally?"
        description="Local demo action"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmApprove(null)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (confirmApprove) await setDraftStatus(confirmApprove, 'approved_local');
                setConfirmApprove(null);
              }}
            >
              Approve locally
            </Button>
          </>
        }
      >
        <p className="text-sm text-text-2">
          This marks the proposal as approved in the local demo record. It does not dispatch an assignment; gated
          delivery still requires an Approval Center decision.
        </p>
      </Modal>

      <Modal
        open={draftOpen}
        onClose={() => setDraftOpen(false)}
        title="New assignment draft"
        description="Creates a local proposal in Manager Hub. Nothing is dispatched."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDraftOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={submitDraft} loading={submitting}>
              Create draft
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={submitDraft}>
          <Field label="Project" error={draftErrors.projectId} required>
            <Select
              value={draftForm.projectId}
              onChange={(event) => setDraftForm({ ...draftForm, projectId: event.target.value, taskId: '', agentId: '' })}
            >
              <option value="">Choose a project</option>
              {(projectsQuery.data ?? []).map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Agent" error={draftErrors.agentId} required>
            <Select value={draftForm.agentId} onChange={(event) => setDraftForm({ ...draftForm, agentId: event.target.value })}>
              <option value="">Choose an agent</option>
              {(draftForm.projectId ? projectAgents(draftForm.projectId) : agents).map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name} · {agent.role}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Task" error={draftErrors.taskId} required>
            <Select value={draftForm.taskId} onChange={(event) => setDraftForm({ ...draftForm, taskId: event.target.value })}>
              <option value="">Choose a task</option>
              {(draftForm.projectId ? projectTasks(draftForm.projectId) : tasks).map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Assignment title" error={draftErrors.title} required>
            <Input value={draftForm.title} onChange={(event) => setDraftForm({ ...draftForm, title: event.target.value })} />
          </Field>
          <Field label="Rationale" hint="Why this agent, and why now.">
            <Textarea value={draftForm.rationale} onChange={(event) => setDraftForm({ ...draftForm, rationale: event.target.value })} rows={3} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}

function DependencyRow({
  dependency,
  taskById,
  projectNames,
}: {
  dependency: Dependency;
  taskById: Map<string, Task>;
  projectNames: Map<string, string>;
}) {
  const from = taskById.get(dependency.fromTaskId);
  const to = taskById.get(dependency.toTaskId);
  return (
    <li className="rounded-lg border border-border p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={dependency.status === 'blocked' ? 'danger' : dependency.status === 'satisfied' ? 'success' : 'warn'} dot>
          {dependency.status}
        </Badge>
        <span className="text-[11px] font-medium text-text">{from?.title ?? dependency.fromTaskId}</span>
        <span className="text-muted">→</span>
        <span className="text-[11px] font-medium text-text">{to?.title ?? dependency.toTaskId}</span>
        <span className="text-[10px] text-muted">· {projectNames.get(dependency.projectId) ?? dependency.projectId}</span>
      </div>
      <p className="mt-1 text-[10px] leading-relaxed text-muted">{dependency.note}</p>
    </li>
  );
}
