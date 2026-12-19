import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sun, Download, RefreshCw, FileJson, FileSpreadsheet } from 'lucide-react';
import { PageHeader } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { LoadingState, ErrorState, Banner, EmptyState } from '../components/ui/feedback';
import { ConfirmDialog } from '../components/ui/overlays';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { todayIso, download, timeAgo } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import type { BriefingItem } from '../types';

const factKinds: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All facts' },
  { value: 'completed', label: 'Completed' },
  { value: 'verified', label: 'Verified' },
  { value: 'assignment', label: 'Assignments' },
  { value: 'blocker', label: 'Blockers' },
  { value: 'approval', label: 'Approvals' },
  { value: 'agent_activity', label: 'Agent activity' },
  { value: 'failure', label: 'Workflow failures' },
  { value: 'integration', label: 'Integration health' },
  { value: 'priority', label: 'Priorities' },
];

const kindTone: Record<string, 'success' | 'warn' | 'danger' | 'info' | 'accent' | 'neutral'> = {
  completed: 'success',
  verified: 'success',
  assignment: 'accent',
  blocker: 'danger',
  approval: 'warn',
  agent_activity: 'info',
  change: 'info',
  failure: 'danger',
  integration: 'warn',
  priority: 'accent',
};

export function Briefing() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [scope, setScope] = useState<'daily' | 'weekly'>('daily');
  const [date, setDate] = useState(todayIso());
  const [kind, setKind] = useState('all');
  const [regenOpen, setRegenOpen] = useState(false);

  const briefingQuery = useDemoQuery(() => api.briefing.get(scope, date), [scope, date]);
  const integrationsQuery = useDemoQuery(() => api.integrations.list(), []);
  const workflowsQuery = useDemoQuery(() => api.workflows.list(), []);
  const agentsQuery = useDemoQuery(() => api.agents.list(), []);

  const loading = briefingQuery.loading || integrationsQuery.loading || workflowsQuery.loading || agentsQuery.loading;
  const error = briefingQuery.error ?? integrationsQuery.error ?? workflowsQuery.error ?? agentsQuery.error;

  const facts = useMemo(() => {
    const all = briefingQuery.data?.facts ?? [];
    return kind === 'all' ? all : all.filter((fact) => fact.kind === kind);
  }, [briefingQuery.data, kind]);

  if (loading) return <LoadingState label="Generating briefing" rows={6} />;
  if (error || !briefingQuery.data) {
    return (
      <ErrorState
        title="Briefing could not load"
        description={error ?? 'The reporting service returned no data.'}
        onRetry={() => window.location.reload()}
        onReset={() => navigate('/')}
      />
    );
  }

  const briefing = briefingQuery.data;
  const integrations = integrationsQuery.data ?? [];
  const workflows = workflowsQuery.data ?? [];
  const agents = agentsQuery.data ?? [];
  const failingWorkflows = workflows.filter((workflow) => workflow.lastRunStatus === 'failed');
  const attentionIntegrations = integrations.filter((integration) => integration.status !== 'connected');

  const exportJson = () => {
    download(
      `zmd-briefing-${briefing.scope}-${date}.json`,
      JSON.stringify({ ...briefing, simulated: true, exportedAt: new Date().toISOString() }, null, 2),
    );
    toast({ title: 'Simulated export', description: 'A local JSON file was downloaded. Nothing was sent to Drive or Sheets.', variant: 'info' });
  };

  const exportCsv = () => {
    const rows = [
      ['kind', 'label', 'detail', 'projectId', 'agentId'],
      ...briefing.facts.map((fact: BriefingItem) => [
        fact.kind,
        fact.label,
        fact.detail.replace(/"/g, "'"),
        fact.projectId ?? '',
        fact.agentId ?? '',
      ]),
    ];
    download(
      `zmd-briefing-${briefing.scope}-${date}.csv`,
      rows.map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n'),
      'text/csv',
    );
    toast({ title: 'Simulated CSV export', description: 'A local CSV file was downloaded. No Sheets row was written.', variant: 'info' });
  };

  const regenerate = async () => {
    try {
      await api.briefing.regenerate();
      toast({ title: 'Briefing regenerated (simulated)', description: 'The local timestamp was refreshed. No model or provider ran.', variant: 'success' });
      setRegenOpen(false);
      briefingQuery.refresh();
    } catch (caught) {
      toast({ title: 'Regeneration failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  const openTarget = (fact: BriefingItem) => {
    if (fact.href) navigate(fact.href);
    else if (fact.projectId) navigate(`/projects/${fact.projectId}`);
    else if (fact.agentId) navigate(`/agents/${fact.agentId}`);
    else if (fact.approvalId) navigate(`/approvals/${fact.approvalId}`);
    else if (fact.workflowId) navigate(`/workflows/${fact.workflowId}`);
    else if (fact.integrationId) navigate('/integrations');
    else toast({ title: 'No linked record', description: 'This briefing item has no direct link in the demo data.', variant: 'info' });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Overview · Reporting"
        title={scope === 'daily' ? 'Daily briefing' : 'Weekly rollup'}
        description={`Generated ${timeAgo(briefing.generatedAt)} by ${briefing.generatedBy} for ${date}. Observed facts and recommendations are separated, and every simulated export is labelled.`}
        actions={
          <>
            <div className="flex overflow-hidden rounded-lg border border-border">
              {(['daily', 'weekly'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setScope(option)}
                  aria-pressed={scope === option}
                  className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    scope === option ? 'bg-accent text-on-accent' : 'bg-surface text-text-2 hover:bg-surface-2'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
            <label className="text-[11px] text-muted">
              <span className="sr-only">Briefing date</span>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value || todayIso())}
                className="h-9 rounded-lg border border-border bg-surface px-2.5 text-sm"
              />
            </label>
            <Button variant="secondary" onClick={() => setRegenOpen(true)}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              Regenerate
            </Button>
            <Button variant="secondary" onClick={exportJson}>
              <FileJson className="h-3.5 w-3.5" aria-hidden />
              JSON
            </Button>
            <Button variant="secondary" onClick={exportCsv}>
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden />
              CSV
            </Button>
          </>
        }
      />

      <Banner variant="info" title="Demo briefing" className="mb-4">
        Facts come from the local demo store with links to their records. Exports are simulated: no Drive upload, Sheets
        write, or email delivery happens. Demo data is fixed to 12 December 2026, so a different selected date shows the
        same content.
      </Banner>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Observed facts"
            description="Each item links to the demo record that produced it."
            icon={<Sun className="h-4 w-4" />}
            actions={<Badge tone="neutral">{facts.length} item(s)</Badge>}
          />
          <CardBody>
            <div className="mb-3 flex flex-wrap gap-1">
              {factKinds.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setKind(option.value)}
                  aria-pressed={kind === option.value}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    kind === option.value
                      ? 'border-accent bg-accent-soft text-accent-fg'
                      : 'border-border bg-surface text-muted hover:bg-surface-2 hover:text-text'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {facts.length === 0 ? (
              <EmptyState compact title="No facts in this category" description="Switch the filter to see other briefing items." />
            ) : (
              <ul className="space-y-2">
                {facts.map((fact) => (
                  <li key={fact.id}>
                    <button
                      type="button"
                      onClick={() => openTarget(fact)}
                      className="flex w-full items-start gap-2.5 rounded-lg border border-border p-2.5 text-left transition-colors hover:border-border-strong hover:bg-surface-2/50"
                    >
                      <Badge tone={kindTone[fact.kind] ?? 'neutral'} dot>
                        {fact.kind.replace(/_/g, ' ')}
                      </Badge>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-medium text-text">{fact.label}</span>
                        <span className="mt-0.5 block text-[10px] leading-relaxed text-muted">{fact.detail}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Recommendations" description="Not executed automatically." actions={<Badge tone="warn">Needs review</Badge>} />
            <CardBody>
              <ul className="space-y-2">
                {(briefing.recommendations ?? []).map((recommendation) => (
                  <li key={recommendation.id} className="rounded-lg border border-warn/25 bg-warn-soft/40 p-2.5">
                    <p className="text-[11px] font-medium text-warn-fg">{recommendation.text}</p>
                    <p className="mt-1 text-[10px] leading-relaxed text-warn-fg/80">{recommendation.rationale}</p>
                    {recommendation.requiresApproval ? (
                      <Button size="sm" variant="secondary" className="mt-2" onClick={() => navigate('/approvals')}>
                        Review in Approval Center
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Priorities" description="What the Founder should decide today." />
            <CardBody>
              <ol className="space-y-1.5 text-[11px] text-text-2">
                {briefing.priorities.map((priority, index) => (
                  <li key={priority} className="flex gap-2">
                    <span className="tabular-nums text-muted">{index + 1}.</span>
                    <span>{priority}</span>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Agent activity" description="Presence across all agents." />
            <CardBody>
              <div className="flex flex-wrap gap-1.5">
                {(['ACTIVE', 'WAITING', 'BLOCKED', 'IDLE', 'UNKNOWN', 'OFFLINE'] as const).map((status) => {
                  const count = agents.filter((agent) => agent.status === status).length;
                  if (!count) return null;
                  return (
                    <Badge key={status} tone={status === 'ACTIVE' ? 'success' : status === 'BLOCKED' ? 'danger' : status === 'WAITING' ? 'warn' : status === 'UNKNOWN' ? 'purple' : 'neutral'} dot>
                      {count} {status.toLowerCase()}
                    </Badge>
                  );
                })}
              </div>
              <p className="mt-2 text-[10px] text-muted">Missing heartbeat is reported as Unknown, never Idle.</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Workflow failures" description="Workflows whose last run failed." actions={<Badge tone={failingWorkflows.length ? 'danger' : 'success'}>{failingWorkflows.length}</Badge>} />
            <CardBody>
              {failingWorkflows.length === 0 ? (
                <EmptyState compact title="No recent failures" />
              ) : (
                <ul className="space-y-1.5">
                  {failingWorkflows.map((workflow) => (
                    <li key={workflow.id}>
                      <button type="button" onClick={() => navigate(`/workflows/${workflow.id}`)} className="w-full rounded-lg border border-border p-2 text-left hover:bg-surface-2/50">
                        <p className="text-[11px] font-medium text-text">{workflow.name}</p>
                        <p className="text-[10px] text-muted">Last run {timeAgo(workflow.lastRunAt ?? '')} · {workflow.lastRunStatus}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Integration health" description="Providers that need attention." actions={<Badge tone={attentionIntegrations.length ? 'warn' : 'success'}>{attentionIntegrations.length}</Badge>} />
            <CardBody>
              {attentionIntegrations.length === 0 ? (
                <EmptyState compact title="All providers healthy" />
              ) : (
                <ul className="space-y-1.5">
                  {attentionIntegrations.map((integration) => (
                    <li key={integration.id}>
                      <button type="button" onClick={() => navigate('/integrations')} className="w-full rounded-lg border border-border p-2 text-left hover:bg-surface-2/50">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-medium text-text">{integration.providerLabel}</p>
                          <Badge tone={integration.status === 'needs_attention' ? 'warn' : 'neutral'} dot>
                            {integration.status.replace(/_/g, ' ')}
                          </Badge>
                        </div>
                        <p className="text-[10px] text-muted">{integration.requiredAction ?? integration.account}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
        <Download className="h-3.5 w-3.5" aria-hidden />
        Simulated exports are labelled in the file content and never delivered externally.
      </p>

      <ConfirmDialog
        open={regenOpen}
        onClose={() => setRegenOpen(false)}
        onConfirm={regenerate}
        title="Regenerate the briefing?"
        description="Simulated locally: the generation timestamp refreshes. No model, provider, or delivery channel is used."
        confirmLabel="Regenerate (simulated)"
      />
    </div>
  );
}
