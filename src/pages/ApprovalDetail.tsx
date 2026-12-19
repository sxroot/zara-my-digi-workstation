import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, CheckCheck, XCircle, MessageSquareWarning, Clock } from 'lucide-react';
import { Avatar, Kbd } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge, ApprovalStatusBadge, RiskBadge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { LoadingState, ErrorState, Banner, PermissionDenied } from '../components/ui/feedback';
import { Modal } from '../components/ui/overlays';
import { Field, Textarea } from '../components/ui/form';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { fullDate, timeAgo } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import { useDemoPrefs } from '../lib/demo';
import type { ApprovalDecision } from '../services/approvals';

interface DecisionState {
  action: ApprovalDecision;
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'primary' | 'danger';
}

const reversibilityLabels: Record<string, string> = {
  fully_reversible: 'Fully reversible',
  partially_reversible: 'Partially reversible',
  irreversible: 'Irreversible',
};

const kindLabels: Record<string, string> = {
  assignment: 'Assignment',
  scope_change: 'Scope change',
  integration_action: 'Integration action',
  sensitive_operation: 'Sensitive operation',
  workflow_publish: 'Workflow publish',
  data_import: 'Data import',
};

export function ApprovalDetail() {
  const { approvalId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const prefs = useDemoPrefs();
  const [decision, setDecision] = useState<DecisionState | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: approval, loading, error, refresh } = useDemoQuery(() => api.approvals.get(approvalId), [approvalId]);

  if (loading) return <LoadingState label="Loading approval" rows={6} />;
  if (error || !approval) {
    return (
      <ErrorState
        title="Approval could not load"
        description={error ?? 'The approval was not found in the local demo data.'}
        onRetry={refresh}
        onReset={() => navigate('/approvals')}
      />
    );
  }

  const isPending = approval.status === 'pending';
  const canDecide = isPending && prefs.role === 'founder';

  const submitDecision = async () => {
    if (!decision) return;
    setSubmitting(true);
    try {
      await api.approvals.decide(approval.id, decision.action, note);
      toast({
        title:
          decision.action === 'deferred'
            ? 'Decision deferred (local)'
            : `Approval ${decision.action.replace(/_/g, ' ')} (local)`,
        description:
          decision.action === 'deferred'
            ? 'The approval stays pending with your note recorded.'
            : 'The decision was recorded in the local demo audit trail.',
        variant: 'success',
      });
      setDecision(null);
      setNote('');
      refresh();
    } catch (caught) {
      toast({
        title: 'Decision failed',
        description: caught instanceof Error ? caught.message : 'Unknown error.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Link to="/approvals" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Approval Center
      </Link>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-text lg:text-[26px]">{approval.title}</h1>
            <ApprovalStatusBadge status={approval.status} />
            <RiskBadge level={approval.risk} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {kindLabels[approval.kind] ?? approval.kind} · requested by {approval.requesterName} ({approval.requesterRole}) ·{' '}
            {timeAgo(approval.createdAt)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted">{approval.id}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canDecide ? (
            <>
              <Button
                onClick={() =>
                  setDecision({
                    action: 'approved',
                    title: 'Approve this action?',
                    description: 'The exact action below will be recorded as approved in the local demo audit trail. No external system is contacted.',
                    confirmLabel: 'Approve',
                    variant: 'primary',
                  })
                }
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden />
                Approve
              </Button>
              <Button
                variant="danger"
                onClick={() =>
                  setDecision({
                    action: 'rejected',
                    title: 'Reject this action?',
                    description: 'The request will be recorded as rejected. Nothing is executed.',
                    confirmLabel: 'Reject',
                    variant: 'danger',
                  })
                }
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden />
                Reject
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  setDecision({
                    action: 'changes_requested',
                    title: 'Request changes?',
                    description: 'The requester will be asked to revise the proposal. The approval returns to the queue afterwards.',
                    confirmLabel: 'Request changes',
                    variant: 'primary',
                  })
                }
              >
                <MessageSquareWarning className="h-3.5 w-3.5" aria-hidden />
                Request changes
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  setDecision({
                    action: 'deferred',
                    title: 'Defer this decision?',
                    description: 'The approval stays pending and your note is recorded in the audit trail.',
                    confirmLabel: 'Defer',
                    variant: 'primary',
                  })
                }
              >
                <Clock className="h-3.5 w-3.5" aria-hidden />
                Defer
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => navigate('/approvals')}>
              Back to queue
            </Button>
          )}
        </div>
      </div>

      {!isPending ? (
        <Banner variant="info" title={`This approval is ${approval.status.replace(/_/g, ' ')}`} className="mt-4">
          {approval.decisionNote
            ? `Decision note: ${approval.decisionNote}`
            : 'No decision note was recorded.'}{' '}
          Recorded {approval.decidedAt ? timeAgo(approval.decidedAt) : '—'} by {approval.decidedBy ?? 'System'}.
        </Banner>
      ) : null}

      {isPending && prefs.role === 'viewer' ? (
        <div className="mt-4">
          <PermissionDenied description="Only the Founder role can decide approvals. Switch the demo role in the command palette (⌘K)." />
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Exact action" description="The precise operation this decision covers." icon={<ShieldCheck className="h-4 w-4" />} />
            <CardBody>
              <p className="rounded-lg bg-surface-2 p-3 text-[12px] leading-relaxed text-text">{approval.exactAction}</p>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Target</dt>
                  <dd className="mt-1 text-[11px] text-text-2">
                    {approval.targetAgentId ?? approval.targetIntegrationId ?? approval.projectId ?? 'No specific target'}
                    {approval.targetEnvironment ? ` · ${approval.targetEnvironment}` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Requester</dt>
                  <dd className="mt-1 flex items-center gap-2 text-[11px] text-text-2">
                    <Avatar name={approval.requesterName} />
                    {approval.requesterName} · {approval.requesterRole}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Risk</dt>
                  <dd className="mt-1">
                    <RiskBadge level={approval.risk} />
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Reversibility</dt>
                  <dd className="mt-1 text-[11px] text-text-2">
                    {reversibilityLabels[approval.reversibility] ?? approval.reversibility}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Created</dt>
                  <dd className="mt-1 text-[11px] text-text-2">{fullDate(approval.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Decision window</dt>
                  <dd className="mt-1 text-[11px] text-text-2">
                    Expires {timeAgo(approval.expiresAt)}
                    {approval.status === 'expired' ? ' (elapsed)' : ''}
                  </dd>
                </div>
              </dl>
              <div className="mt-3">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Scope</dt>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {approval.scope.map((scope) => (
                    <Badge key={scope} tone="neutral">
                      <span className="font-mono">{scope}</span>
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="mt-3">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Affected records</dt>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {approval.affectedRecords.map((record) => (
                    <Badge key={record} tone="accent">
                      <span className="font-mono">{record}</span>
                    </Badge>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Impact and expected outcome" description="What would happen if this were executed." />
            <CardBody>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Expected outcome</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-text-2">{approval.expectedOutcome}</p>
                </div>
                <div className="rounded-lg border border-border p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Impact</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-text-2">{approval.impact}</p>
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Evidence" description="Records supporting this request." />
            <CardBody>
              {approval.evidence.length === 0 ? (
                <p className="text-[11px] text-muted">No evidence was attached to this request.</p>
              ) : (
                <ul className="space-y-2">
                  {approval.evidence.map((item) => (
                    <li key={item.id} className="rounded-lg border border-border p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="accent">{item.kind}</Badge>
                        <span className="text-[11px] font-medium text-text">{item.label}</span>
                        <span className="text-[10px] text-muted">{timeAgo(item.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted">{item.summary}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Decision" description="Demo-only decision controls." />
            <CardBody>
              {canDecide ? (
                <div className="space-y-2">
                  <p className="text-[11px] leading-relaxed text-muted">
                    Read the exact action, scope, and reversibility before deciding. Request changes when evidence is
                    incomplete; defer only when the decision must wait for a named input.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      onClick={() =>
                        setDecision({
                          action: 'approved',
                          title: 'Approve this action?',
                          description: 'The exact action will be recorded as approved locally. Nothing is executed.',
                          confirmLabel: 'Approve',
                          variant: 'primary',
                        })
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() =>
                        setDecision({
                          action: 'rejected',
                          title: 'Reject this action?',
                          description: 'The request will be recorded as rejected. Nothing is executed.',
                          confirmLabel: 'Reject',
                          variant: 'danger',
                        })
                      }
                    >
                      Reject
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setDecision({
                          action: 'changes_requested',
                          title: 'Request changes?',
                          description: 'The approval returns to the queue after your note is recorded.',
                          confirmLabel: 'Request changes',
                          variant: 'primary',
                        })
                      }
                    >
                      Request changes
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setDecision({
                          action: 'deferred',
                          title: 'Defer this decision?',
                          description: 'The approval stays pending with your note recorded.',
                          confirmLabel: 'Defer',
                          variant: 'primary',
                        })
                      }
                    >
                      Defer
                    </Button>
                  </div>
                  <p className="text-[10px] text-muted">
                    <Kbd>⌘K</Kbd> opens the palette with simulation controls.
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-muted">
                  {approval.status === 'pending'
                    ? 'Only the Founder role can decide approvals.'
                    : 'This approval has already been decided.'}
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Audit history" description="Local demo audit trail." />
            <CardBody>
              <ol className="relative space-y-3 border-l border-border pl-3">
                {approval.audit.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[15px] top-1 h-2 w-2 rounded-full bg-accent" aria-hidden />
                    <p className="text-[11px] font-medium text-text">{entry.action}</p>
                    <p className="text-[10px] text-muted">
                      {entry.actor} · {timeAgo(entry.at)}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{entry.detail}</p>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
      </div>

      <Modal
        open={Boolean(decision)}
        onClose={() => setDecision(null)}
        title={decision?.title ?? 'Confirm decision'}
        description="Local demo action"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDecision(null)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              variant={decision?.variant === 'danger' ? 'danger' : 'primary'}
              onClick={submitDecision}
              loading={submitting}
            >
              {decision?.confirmLabel ?? 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-text-2">{decision?.description}</p>
          <Field label="Decision note" hint="Recorded in the local audit trail.">
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="Optional context for this decision" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
