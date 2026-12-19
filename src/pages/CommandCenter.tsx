import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  ClipboardList,
  FolderKanban,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PageHeader, Avatar } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge, AgentStatusBadge } from '../components/ui/badge';
import { Card, CardHeader, CardBody, Progress } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState } from '../components/ui/feedback';
import { StatCard } from '../components/domain/StatCard';
import { ProjectStatusBadge, Freshness } from '../components/domain/status';
import { EventTimeline } from '../components/domain/EventTimeline';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo } from '../lib/utils';

export function CommandCenter() {
  const navigate = useNavigate();
  const dashboard = useDemoQuery(() => api.dashboard.get(), []);
  const agents = useDemoQuery(() => api.agents.list(), []);
  const approvals = useDemoQuery(() => api.approvals.list(), []);
  const blockers = useDemoQuery(() => api.blockers.list(), []);

  const loading = dashboard.loading || agents.loading || approvals.loading || blockers.loading;
  const error = dashboard.error ?? agents.error ?? approvals.error ?? blockers.error;

  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);

  if (loading) return <LoadingState label="Loading cross-project snapshot" rows={6} />;
  if (error || !dashboard.data || !agents.data || !approvals.data || !blockers.data) {
    return (
      <ErrorState
        title="Command Center could not load"
        description={error ?? 'The mock dashboard service returned no data.'}
        onRetry={() => {
          dashboard.refresh();
          agents.refresh();
          approvals.refresh();
          blockers.refresh();
        }}
        onReset={() => window.location.reload()}
      />
    );
  }

  const data = dashboard.data;
  const agentList = agents.data ?? [];
  const approvalList = approvals.data ?? [];
  const blockerList = blockers.data ?? [];
  const pendingApprovals = approvalList.filter(
    (approval) => approval.status === 'pending' || approval.status === 'changes_requested',
  );
  const openBlockers = blockerList.filter((blocker) => blocker.status === 'open');
  const atRisk = data.projects.filter((project) => project.status === 'at_risk' || project.status === 'blocked');

  const askZara = () => {
    const q = prompt.toLowerCase();
    let text = '';
    if (q.includes('agent') || q.includes('heartbeat') || q.includes('presence')) {
      const active = agentList.filter((agent) => agent.status === 'ACTIVE').length;
      const unknown = agentList.filter((agent) => agent.status === 'UNKNOWN').length;
      text = `${active} agent(s) are Active, ${unknown} is Unknown (missing heartbeat, not Idle). See the Agent Hub for heartbeats and scopes.`;
    } else if (q.includes('approval') || q.includes('approve')) {
      text = `${pendingApprovals.length} approval(s) need a Founder decision: ${pendingApprovals
        .slice(0, 3)
        .map((approval) => approval.title)
        .join('; ')}. Open the Approval Center to review exact actions, risk, and evidence.`;
    } else if (q.includes('block') || q.includes('sojix') || q.includes('gazi')) {
      text = `${openBlockers.length} blocker(s) are open. The critical path is the SOJIX vendor schema confirmation; Gazi calibration evidence is captured but review is still open.`;
    } else if (q.includes('brief') || q.includes('summary') || q.includes('today')) {
      text = 'The daily briefing separates observed facts from recommendations. It includes completed work, assignments, blockers, approvals, agent activity, workflow failures, integration health, and priorities.';
    } else if (q.includes('project')) {
      text = `${data.projects.length} projects are registered: ${data.projects
        .map((project) => `${project.name} (${project.status})`)
        .join('; ')}.`;
    } else {
      text = 'I can preview cross-project status. Try "agents", "approvals", "blockers", "projects", or "briefing". This is a simulated preview; no model or backend is connected.';
    }
    setAnswer(text);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Tuesday, 12 December 2026 · Demo snapshot"
        title="Good evening, Founder"
        description="One cross-project view of health, agent presence, approvals, blockers, and the latest evidence. Every value is deterministic mock data from local services."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/briefing')}>
              Open daily briefing
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
            <Button onClick={() => navigate('/approvals')}>
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              Review approvals
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
        <Freshness lastSyncAt={data.freshness.lastSyncAt} expectedMinutes={120} />
        <span>·</span>
        <span>{data.counts.projects} projects · {data.counts.agents} agents · {data.pendingApprovals} pending approvals · {data.openBlockers} open blockers</span>
        <span className="no-print">· <button type="button" className="font-medium text-accent-fg underline underline-offset-2" onClick={() => navigate('/settings')}>Demo controls</button></span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Projects"
          value={data.counts.projects}
          hint={`${atRisk.length} at risk or blocked`}
          icon={<FolderKanban className="h-4 w-4" />}
          tone={atRisk.length ? 'warn' : 'accent'}
          onClick={() => navigate('/projects')}
          badge={<Badge tone="neutral">Registry</Badge>}
        />
        <StatCard
          label="Agents"
          value={data.counts.agents}
          hint={`${data.counts.activeAgents} Active · ${data.counts.unknownAgents} Unknown`}
          icon={<Bot className="h-4 w-4" />}
          onClick={() => navigate('/agents')}
        />
        <StatCard
          label="Approvals"
          value={data.pendingApprovals}
          hint="Awaiting Founder decision"
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="warn"
          onClick={() => navigate('/approvals')}
        />
        <StatCard
          label="Open blockers"
          value={data.openBlockers}
          hint="One critical on SOJIX"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="danger"
          onClick={() => navigate('/manager')}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader
              title="Project health"
              description="Click a project to open its workspace."
              actions={<Button variant="ghost" size="sm" onClick={() => navigate('/projects')}>View all</Button>}
            />
            <div className="divide-y divide-border">
              {data.projects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => navigate(`/projects/${project.id}`)}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-text">{project.name}</p>
                      <ProjectStatusBadge status={project.status} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      <span>Health {project.healthScore}</span>
                      <span className="min-w-24 flex-1 max-w-48">
                        <Progress value={project.phaseProgress} />
                      </span>
                      <span>{project.taskCounts.in_progress + project.taskCounts.in_review + project.taskCounts.blocked} open tasks</span>
                      <span>{project.agentIds.length} agents</span>
                      <span>{project.openApprovalIds.length} approvals</span>
                      <Freshness lastSyncAt={project.updatedAt} expectedMinutes={120} />
                    </div>
                  </div>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden />
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Agent presence"
              description="Missing heartbeat is reported as Unknown, never Idle."
              actions={<Button variant="ghost" size="sm" onClick={() => navigate('/agents')}>Agent Hub</Button>}
            />
            <div className="grid gap-2 px-3 pb-3 sm:grid-cols-2 xl:grid-cols-3">
              {agentList.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => navigate(`/agents/${agent.id}`)}
                  className="rounded-lg border border-border p-2.5 text-left transition-colors hover:border-border-strong hover:bg-surface-2/50"
                >
                  <div className="flex items-center gap-2">
                    <Avatar name={agent.name} showStatus status={agent.status} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-text">{agent.name}</p>
                      <p className="truncate text-[10px] text-muted">
                        {agent.role} · {agent.host}
                      </p>
                    </div>
                    <AgentStatusBadge status={agent.status} />
                  </div>
                  <p className="mt-1.5 truncate text-[11px] text-muted">
                    {agent.currentAssignment ?? 'No current assignment'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted">Heartbeat {timeAgo(agent.heartbeatAt)}</p>
                </button>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Zara quick command" description="Simulated assistant preview." icon={<Sparkles className="h-4 w-4" />} />
            <CardBody>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  askZara();
                }}
                className="space-y-2"
              >
                <label className="sr-only" htmlFor="zara-prompt">
                  Ask Zara
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="zara-prompt"
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    placeholder="Ask about agents, approvals, blockers…"
                    className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface px-2.5 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
                  />
                  <Button type="submit" size="md">
                    Ask
                  </Button>
                </div>
              </form>
              {answer ? (
                <div className="mt-2.5 rounded-lg bg-accent-soft/60 p-2.5 text-[11px] leading-relaxed text-accent-fg">
                  <p className="font-semibold">Zara preview</p>
                  <p className="mt-0.5">{answer}</p>
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-muted">
                  Try “agents”, “approvals”, “blockers”, “projects”, or “briefing”. No model or backend is connected.
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Pending approvals"
              description="Exact actions and evidence."
              actions={
                <Button variant="ghost" size="sm" onClick={() => navigate('/approvals')}>
                  Open
                </Button>
              }
            />
            <div className="divide-y divide-border">
              {pendingApprovals.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-muted">No approvals waiting.</div>
              ) : (
                pendingApprovals.slice(0, 4).map((approval) => (
                  <button
                    key={approval.id}
                    type="button"
                    onClick={() => navigate(`/approvals/${approval.id}`)}
                    className="flex w-full items-start gap-2 px-4 py-2.5 text-left transition-colors hover:bg-surface-2/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-text">{approval.title}</p>
                      <p className="mt-0.5 text-[10px] text-muted">
                        {approval.requesterName} · {approval.risk} · {timeAgo(approval.createdAt)}
                      </p>
                    </div>
                    <Badge tone={approval.risk === 'critical' || approval.risk === 'high' ? 'danger' : 'warn'}>{approval.risk}</Badge>
                  </button>
                ))
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Blockers & priorities" description="Open blockers and the current briefing priorities." icon={<ClipboardList className="h-4 w-4" />} />
            <CardBody>
              <ul className="space-y-2">
                {openBlockers.slice(0, 3).map((blocker) => (
                  <li key={blocker.id} className="rounded-lg border border-border p-2">
                    <div className="flex items-center gap-1.5">
                      <Badge tone={blocker.severity === 'critical' ? 'danger' : blocker.severity === 'high' ? 'warn' : 'neutral'}>
                        {blocker.severity}
                      </Badge>
                      <span className="truncate text-[11px] font-medium text-text">{blocker.title}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-muted">{blocker.detail}</p>
                  </li>
                ))}
                {openBlockers.length === 0 ? <li className="text-[11px] text-muted">No open blockers.</li> : null}
              </ul>
              <div className="mt-2 border-t border-border pt-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Priorities</p>
                <ol className="mt-1 space-y-1 text-[11px] text-text-2">
                  {data.briefing.priorities.slice(0, 3).map((priority, index) => (
                    <li key={priority} className="flex gap-1.5">
                      <span className="text-muted">{index + 1}.</span>
                      <span>{priority}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Connector warnings"
              description="Non-healthy project and integration connectors."
              icon={<Radio className="h-4 w-4" />}
            />
            <div className="px-3 pb-3">
              {data.connectorWarnings.length === 0 ? (
                <EmptyState compact title="No connector warnings" description="All registered connectors are healthy." />
              ) : (
                <ul className="space-y-2">
                  {data.connectorWarnings.slice(0, 5).map((warning) => (
                    <li key={warning.connectorId} className="rounded-lg border border-warn/25 bg-warn-soft/40 p-2">
                      <div className="flex items-center gap-1.5">
                        <Badge tone="warn">{warning.status}</Badge>
                        <span className="truncate text-[11px] font-medium text-text">{warning.projectName}</span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-muted">
                        {warning.provider} · {warning.requiredAction ?? 'Review required'}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Recent events" description="Filtered structured event stream from the local demo store." />
          <div className="px-4 pb-4">
            <EventTimeline events={data.recentEvents} limit={8} />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Briefing preview"
            description="Facts are separated from recommendations."
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate('/briefing')}>
                Open
              </Button>
            }
          />
          <div className="space-y-2.5 px-4 pb-4">
            {data.briefing.facts.slice(0, 4).map((fact) => (
              <div key={fact.id} className="rounded-lg border border-border p-2">
                <p className="text-[11px] font-medium text-text">{fact.label}</p>
                <p className="mt-0.5 line-clamp-2 text-[10px] text-muted">{fact.detail}</p>
              </div>
            ))}
            <div className="rounded-lg bg-warn-soft/60 p-2">
              <p className="text-[10px] font-semibold text-warn-fg">Recommendations</p>
              <ul className="mt-1 space-y-1 text-[10px] text-warn-fg">
                {data.briefing.recommendations.slice(0, 2).map((recommendation) => (
                  <li key={recommendation.id}>· {recommendation.text}</li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
