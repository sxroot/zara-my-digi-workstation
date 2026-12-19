import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Search } from 'lucide-react';
import { PageHeader } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge, ApprovalStatusBadge, RiskBadge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState, Banner } from '../components/ui/feedback';
import { Select } from '../components/ui/form';
import { Tabs } from '../components/ui/tabs';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo } from '../lib/utils';
import type { ApprovalStatus } from '../types';

const kindLabels: Record<string, string> = {
  assignment: 'Assignment',
  scope_change: 'Scope change',
  integration_action: 'Integration action',
  sensitive_operation: 'Sensitive operation',
  workflow_publish: 'Workflow publish',
  data_import: 'Data import',
};

const statusTabs: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'changes_requested', label: 'Changes requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' },
];

export function Approvals() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('all');
  const [kind, setKind] = useState('all');
  const [risk, setRisk] = useState('all');
  const [query, setQuery] = useState('');

  const { data, loading, error, refresh } = useDemoQuery(
    () =>
      api.approvals.list({
        status: status === 'all' ? undefined : status,
        kind: kind === 'all' ? undefined : kind,
        risk: risk === 'all' ? undefined : risk,
        query,
      }),
    [status, kind, risk, query],
  );

  const allQuery = useDemoQuery(() => api.approvals.list(), []);
  const counts = ((allQuery.data ?? []) as Array<{ status: ApprovalStatus }>).reduce<Record<string, number>>((acc, approval) => {
    acc[approval.status] = (acc[approval.status] ?? 0) + 1;
    acc.all = (acc.all ?? 0) + 1;
    return acc;
  }, {});

  const clearFilters = () => {
    setStatus('all');
    setKind('all');
    setRisk('all');
    setQuery('');
  };

  return (
    <div>
      <PageHeader
        eyebrow="Control · Decisions"
        title="Approval Center"
        description="Founder decisions on proposed assignments, scope changes, integration actions, sensitive operations, workflow publications, and data imports. Every decision is bound to one exact action."
      />

      <Banner variant="info" title="Demo decisions only" className="mb-4">
        Approve, reject, request changes, and defer write to the local demo store. No external system, agent, or provider
        is contacted.
      </Banner>

      <Tabs
        value={status}
        onChange={setStatus}
        ariaLabel="Approval status"
        items={statusTabs.map((item) => ({
          value: item.value,
          label: item.label,
          badge: counts[item.value] ?? 0,
        }))}
      />

      <Card className="mt-4">
        <div className="grid gap-2 border-b border-border p-3 md:grid-cols-[1fr_190px_150px_auto] md:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search approvals, requesters, actions…"
              aria-label="Search approvals"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>
          <Select value={kind} onChange={(event) => setKind(event.target.value)} aria-label="Filter by kind">
            <option value="all">All kinds</option>
            {Object.entries(kindLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select value={risk} onChange={(event) => setRisk(event.target.value)} aria-label="Filter by risk">
            <option value="all">All risk</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </Select>
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>

        <div className="border-b border-border px-4 py-2 text-[11px] text-muted">
          {loading ? 'Loading approvals…' : `${data?.length ?? 0} approval(s) match the filters.`}
        </div>

        {loading ? (
          <LoadingState rows={4} label="Loading approval queue" />
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState
              title="Approvals could not load"
              description={error ?? 'The approval service returned no data.'}
              onRetry={refresh}
              onReset={() => window.location.reload()}
            />
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-4 w-4" />}
            title="No approvals match these filters"
            description="Try a different status, kind, or search term."
            action={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-border">
            {data.map((approval) => (
              <button
                key={approval.id}
                type="button"
                onClick={() => navigate(`/approvals/${approval.id}`)}
                className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-surface-2/50"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <ApprovalStatusBadge status={approval.status} />
                  <span className="text-sm font-medium text-text">{approval.title}</span>
                  <RiskBadge level={approval.risk} />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  <Badge tone="neutral">{kindLabels[approval.kind] ?? approval.kind}</Badge>
                  <span>{approval.requesterName}</span>
                  {approval.projectId ? <span>Project {approval.projectId.replace('prj_', '')}</span> : null}
                  <span>{approval.evidence.length} evidence</span>
                  <span>Created {timeAgo(approval.createdAt)}</span>
                  {approval.decidedAt ? <span>Decided {timeAgo(approval.decidedAt)}</span> : null}
                </div>
                <p className="line-clamp-2 text-[11px] text-muted">{approval.exactAction}</p>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
