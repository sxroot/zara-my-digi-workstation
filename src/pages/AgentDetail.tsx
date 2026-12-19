import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bot, ShieldCheck, MessageSquare, GitPullRequestArrow, ClipboardCheck, FileText } from 'lucide-react';
import { Avatar } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge, AgentStatusBadge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState } from '../components/ui/feedback';
import { ProjectStatusBadge, Freshness } from '../components/domain/status';
import { EventTimeline } from '../components/domain/EventTimeline';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo } from '../lib/utils';
import { useNavigate } from 'react-router-dom';
import type { ApiResult } from '../services/types';
import type { Task } from '../types';

export function AgentDetail() {
  const { agentId = '' } = useParams();
  const navigate = useNavigate();

  const agentQuery = useDemoQuery(() => api.agents.get(agentId), [agentId]);
  const activityQuery = useDemoQuery(() => api.agents.activity(agentId), [agentId]);
  const projectsQuery = useDemoQuery(() => api.projects.list(), []);
  const agent = agentQuery.data;
  const membershipIds = agent?.memberships.map((membership) => membership.projectId) ?? [];

  const tasksQuery = useDemoQuery<Task[]>(
    async () => {
      const results = await Promise.all(membershipIds.map((projectId) => api.projects.tasks(projectId)));
      return {
        data: results.flatMap((result) => result.data),
        meta: {
          stale: results.some((result) => result.meta.stale),
          source: 'mock' as const,
          updatedAt: new Date().toISOString(),
        },
      };
    },
    [agentId],
  );

  const loading = agentQuery.loading || activityQuery.loading || projectsQuery.loading || tasksQuery.loading;
  const error = agentQuery.error ?? activityQuery.error ?? projectsQuery.error ?? tasksQuery.error;

  if (loading) return <LoadingState label="Loading agent profile" rows={6} />;
  if (error || !agent) {
    return (
      <ErrorState
        title="Agent profile could not load"
        description={error ?? 'The agent was not found in the local demo data.'}
        onRetry={() => window.location.reload()}
        onReset={() => navigate('/agents')}
      />
    );
  }

  const projectNames = new Map((projectsQuery.data ?? []).map((project) => [project.id, project.name]));
  const taskById = new Map((tasksQuery.data ?? []).map((task) => [task.id, task]));
  const activity = activityQuery.data;
  const currentTask = agent.currentTaskId ? taskById.get(agent.currentTaskId) : undefined;

  const capabilityRows = agent.capabilities.map((capability) => ({
    label: capability.capability.replace(/_/g, ' '),
    state: capability.state,
    note: capability.note,
  }));

  return (
    <div>
      <Link to="/agents" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Agent Hub
      </Link>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Avatar name={agent.name} showStatus status={agent.status} className="h-10 w-10" />
            <h1 className="text-2xl font-semibold tracking-tight text-text lg:text-[26px]">{agent.name}</h1>
            <AgentStatusBadge status={agent.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {agent.role} · {agent.host} · <span className="font-mono text-[11px]">{agent.id}</span>
          </p>
          {agent.statusReason ? <p className="mt-1 max-w-3xl text-[11px] text-text-2">{agent.statusReason}</p> : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
            <span>Heartbeat {timeAgo(agent.heartbeatAt)}</span>
            <span>Expected within {agent.heartbeatExpectedMinutes}m</span>
            <span>Session {agent.sessionRef}</span>
            <Freshness lastSyncAt={agent.heartbeatAt} expectedMinutes={agent.heartbeatExpectedMinutes} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {agent.currentTaskId ? (
            <Button variant="secondary" onClick={() => navigate(`/projects/${agent.memberships[0]?.projectId ?? ''}?tab=tasks`)}>
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden />
              Open project tasks
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => navigate('/manager')}>
            Manager Hub
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Identity" description="Stable agent identity and runtime host." icon={<Bot className="h-4 w-4" />} />
          <CardBody>
            <dl className="space-y-2 text-[11px]">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Agent ID</dt>
                <dd className="font-mono text-text-2">{agent.id}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Handle</dt>
                <dd className="text-text-2">{agent.handle}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Role</dt>
                <dd className="capitalize text-text-2">{agent.role}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Host / adapter</dt>
                <dd className="text-text-2">{agent.host}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Status</dt>
                <dd>
                  <AgentStatusBadge status={agent.status} />
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Registered</dt>
                <dd className="text-text-2">{timeAgo(agent.createdAt)}</dd>
              </div>
            </dl>
            <p className="mt-3 rounded-lg bg-surface-2 p-2 text-[10px] leading-relaxed text-muted">{agent.notes}</p>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Scope and memberships" description="Write scopes are explicit and project-local." icon={<ShieldCheck className="h-4 w-4" />} />
          <CardBody>
            <div className="grid gap-3 md:grid-cols-2">
              {agent.memberships.map((membership) => (
                <div key={membership.projectId} className="rounded-lg border border-border p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-text">{projectNames.get(membership.projectId) ?? membership.projectId}</p>
                    <Badge tone={membership.canWrite ? 'success' : 'neutral'} dot>
                      {membership.canWrite ? 'Can write' : 'Read-only'}
                    </Badge>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-muted">{membership.scope}</p>
                  <p className="mt-1.5 text-[10px] text-muted">Allowed: {membership.writeScopes.join(', ') || 'None'}</p>
                  <p className="text-[10px] text-muted">Forbidden: {membership.forbiddenScopes.join(', ') || 'None'}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-surface-2 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Allowed write scopes</p>
                <p className="mt-1 text-[11px] text-text-2">{agent.allowedWriteScopes.join(', ') || 'None'}</p>
              </div>
              <div className="rounded-lg bg-surface-2 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Forbidden write scopes</p>
                <p className="mt-1 text-[11px] text-text-2">{agent.forbiddenWriteScopes.join(', ') || 'None'}</p>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Capabilities" description="What this agent's adapter supports today." />
          <CardBody>
            <ul className="grid gap-2 sm:grid-cols-2">
              {capabilityRows.map((row) => (
                <li key={row.label} className="flex items-start justify-between gap-2 rounded-lg border border-border px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium capitalize text-text">{row.label}</p>
                    {row.note ? <p className="mt-0.5 text-[10px] text-muted">{row.note}</p> : null}
                  </div>
                  <Badge tone={row.state === 'supported' ? 'success' : 'neutral'} dot>
                    {row.state}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Current assignment" description="What the agent is working on right now." />
          <CardBody>
            {agent.currentAssignment ? (
              <p className="text-[11px] leading-relaxed text-text-2">{agent.currentAssignment}</p>
            ) : (
              <EmptyState compact title="No current assignment" description="This agent has no active assignment." />
            )}
            {currentTask ? (
              <div className="mt-2 rounded-lg border border-border p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-text">{currentTask.title}</p>
                  <Badge tone={currentTask.status === 'done' ? 'success' : currentTask.status === 'blocked' ? 'danger' : 'accent'} dot>
                    {currentTask.status.replace(/_/g, ' ')}
                  </Badge>
                </div>
                <p className="mt-1 text-[10px] text-muted">
                  {projectNames.get(currentTask.projectId) ?? currentTask.projectId} · due {timeAgo(currentTask.dueAt)}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-2 w-full"
                  onClick={() => navigate(`/projects/${currentTask.projectId}?tab=tasks`)}
                >
                  Open project workspace
                </Button>
              </div>
            ) : (
              <p className="mt-2 text-[10px] text-muted">No linked task record.</p>
            )}
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Messages"
            description="Recent inbox traffic involving this agent."
            icon={<MessageSquare className="h-4 w-4" />}
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate('/inbox')}>
                Open inbox
              </Button>
            }
          />
          <CardBody>
            {activity && activity.messages.length > 0 ? (
              <ul className="space-y-2">
                {activity.messages.slice(0, 5).map((message) => (
                  <li key={message.id} className="rounded-lg border border-border p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!message.read ? <Badge tone="warn">Unread</Badge> : null}
                      <span className="text-[11px] font-medium text-text">{message.subject}</span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {message.senderName} → {message.recipientName} ·{' '}
                      {message.projectId ? (projectNames.get(message.projectId) ?? '') : 'No project'} · {timeAgo(message.createdAt)}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[10px] text-muted">{message.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title="No messages" description="This agent has no inbox traffic yet." />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Handoffs" description="Work handed to or from this agent." icon={<GitPullRequestArrow className="h-4 w-4" />} />
          <CardBody>
            {activity && activity.handoffs.length > 0 ? (
              <ul className="space-y-2">
                {activity.handoffs.map((handoff) => (
                  <li key={handoff.id} className="rounded-lg border border-border p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium text-text">
                        {taskById.get(handoff.taskId)?.title ?? handoff.taskId}
                      </p>
                      <Badge tone={handoff.status === 'accepted' ? 'success' : handoff.status === 'closed' ? 'neutral' : 'warn'} dot>
                        {handoff.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[10px] text-muted">{timeAgo(handoff.createdAt)}</p>
                    <p className="mt-1 text-[10px] leading-relaxed text-muted">{handoff.summary}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title="No handoffs" description="No work has been handed to this agent." />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Validation runs" description="Checks executed by this agent." icon={<ClipboardCheck className="h-4 w-4" />} />
          <CardBody>
            {activity && activity.runs.length > 0 ? (
              <ul className="space-y-2">
                {activity.runs.map((run) => (
                  <li key={run.id} className="rounded-lg border border-border p-2.5">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={run.status === 'passed' ? 'success' : run.status === 'failed' ? 'danger' : 'neutral'} dot>
                        {run.status}
                      </Badge>
                      <span className="text-[11px] font-medium text-text">{run.type}</span>
                      <span className="text-[10px] text-muted">{run.durationSeconds}s · {timeAgo(run.startedAt)}</span>
                    </div>
                    <p className="mt-1 text-[10px] text-muted">{run.summary}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title="No validation runs" description="This agent has not executed checks yet." icon={<FileText className="h-4 w-4" />} />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Evidence" description="Artifacts linked to this agent's work." icon={<FileText className="h-4 w-4" />} />
          <CardBody>
            {activity && activity.evidence.length > 0 ? (
              <ul className="space-y-2">
                {activity.evidence.map((item) => (
                  <li key={item.id} className="rounded-lg border border-border p-2.5">
                    <p className="text-[11px] font-medium text-text">{item.title}</p>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {item.source} · {timeAgo(item.createdAt)}
                    </p>
                    <p className="mt-1 text-[10px] leading-relaxed text-muted">{item.summary}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact title="No evidence" description="Evidence appears when tasks record artifacts." />
            )}
          </CardBody>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader title="History" description="Structured events for this agent." />
          <CardBody>
            <EventTimeline
              events={activity?.events ?? []}
              emptyTitle="No agent events yet"
              emptyDescription="Heartbeats, status changes, and assignment events will appear here."
            />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
