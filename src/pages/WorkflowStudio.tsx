import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Workflow as WorkflowIcon, Play, Power, Clock, AlertTriangle } from 'lucide-react';
import { PageHeader } from '../components/ui/data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { EmptyState, LoadingState, ErrorState, Banner } from '../components/ui/feedback';
import { Modal, ConfirmDialog } from '../components/ui/overlays';
import { Field, Input, Select, Textarea } from '../components/ui/form';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo } from '../lib/utils';
import { WebhooksPanel } from '../components/domain/WebhooksPanel';
import { useToast } from '../components/ui/toast';
import type { Workflow } from '../types';

const statusTone: Record<Workflow['status'], 'success' | 'warn' | 'neutral'> = {
  published: 'success',
  disabled: 'warn',
  draft: 'neutral',
};

export function WorkflowStudio() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<Workflow | null>(null);

  const { data, loading, error, refresh } = useDemoQuery(
    () =>
      api.workflows.list().then((result) => ({
        ...result,
        data: result.data.filter((workflow) => {
          if (status !== 'all' && workflow.status !== status) return false;
          if (query.trim() && !`${workflow.name} ${workflow.description}`.toLowerCase().includes(query.toLowerCase())) return false;
          return true;
        }),
      })),
    [query, status],
  );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (form.name.trim().length < 3) nextErrors.name = 'Enter a workflow name (at least 3 characters).';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSubmitting(true);
    try {
      const created = await api.workflows.create({ name: form.name, description: form.description });
      toast({ title: 'Local workflow draft created', description: 'Nothing was published. Configure it in the editor.', variant: 'success' });
      setCreateOpen(false);
      setForm({ name: '', description: '' });
      navigate(`/workflows/${created.data.id}`);
    } catch (caught) {
      toast({ title: 'Could not create workflow', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleEnabled = async () => {
    if (!toggleTarget) return;
    try {
      const updated = await api.workflows.setEnabled(toggleTarget.id, toggleTarget.status !== 'published');
      toast({
        title: toggleTarget.status === 'published' ? 'Workflow disabled (local)' : 'Workflow enabled (local)',
        description: `${updated.data.name} is now ${updated.data.status}. No engine was contacted.`,
        variant: 'success',
      });
      setToggleTarget(null);
      refresh();
    } catch (caught) {
      toast({ title: 'Could not change state', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Control · Automation"
        title="Workflow Studio"
        description="Catalogue and editor for workflows, triggers, actions, conditions, and HTTP/webhook configuration. Definitions stay local until a real engine is connected."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New workflow
          </Button>
        }
      />

      <Banner variant="warning" title="n8n is not running" className="mb-4">
        Validation and dry runs are simulated locally. Publishing records a local version only — no automation executes
        and no provider is contacted.
      </Banner>

      <Card>
        <div className="grid gap-2 border-b border-border p-3 md:grid-cols-[1fr_180px_auto] md:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search workflows, triggers, actions…"
              aria-label="Search workflows"
              className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
          </div>
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="disabled">Disabled</option>
            <option value="draft">Draft</option>
          </Select>
          <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setStatus('all'); }}>
            Clear filters
          </Button>
        </div>

        {loading ? (
          <LoadingState rows={4} label="Loading workflow catalogue" />
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState title="Workflows could not load" description={error ?? 'The workflow service returned no data.'} onRetry={refresh} onReset={() => window.location.reload()} />
          </div>
        ) : data.length === 0 ? (
          <EmptyState
            icon={<WorkflowIcon className="h-4 w-4" />}
            title="No workflows match these filters"
            description="Adjust the filters or create a new workflow draft."
            action={
              <Button variant="secondary" size="sm" onClick={() => setCreateOpen(true)}>
                New workflow
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
            {data.map((workflow) => (
              <Card key={workflow.id} className="flex flex-col">
                <CardHeader
                  title={workflow.name}
                  description={workflow.trigger.type === 'webhook' ? `${workflow.trigger.method} ${workflow.trigger.path}` : workflow.trigger.type === 'schedule' ? `Schedule · ${workflow.trigger.cron}` : 'Manual trigger'}
                  actions={<Badge tone={statusTone[workflow.status]} dot>{workflow.status}</Badge>}
                />
                <CardBody className="flex-1">
                  <p className="line-clamp-2 text-[11px] leading-relaxed text-muted">{workflow.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                    <Badge tone="neutral">v{workflow.version}</Badge>
                    <Badge tone="neutral">{workflow.nodes.length} node(s)</Badge>
                    <Badge tone={workflow.lastRunStatus === 'failed' ? 'danger' : workflow.lastRunStatus === 'success' ? 'success' : 'neutral'}>
                      {workflow.lastRunStatus ? `Last run ${workflow.lastRunStatus}` : 'No runs yet'}
                    </Badge>
                    {workflow.lastRunAt ? <span>{timeAgo(workflow.lastRunAt)}</span> : null}
                    <span>{workflow.runCount} run(s)</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {workflow.conditions.slice(0, 2).map((condition) => (
                      <Badge key={condition} tone="info">
                        {condition}
                      </Badge>
                    ))}
                  </div>
                </CardBody>
                <div className="flex items-center gap-2 border-t border-border bg-surface-2/50 px-3 py-2.5">
                  <Button size="sm" onClick={() => navigate(`/workflows/${workflow.id}`)}>
                    Open editor
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setToggleTarget(workflow)}>
                    <Power className="h-3.5 w-3.5" aria-hidden />
                    {workflow.status === 'published' ? 'Disable' : 'Enable'}
                  </Button>
                  <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted">
                    <Clock className="h-3 w-3" aria-hidden />
                    {timeAgo(workflow.updatedAt)}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <WebhooksPanel />

      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
        Workflows are configuration records. Publishing does not execute anything until a real engine adapter is connected.
      </p>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New workflow"
        description="Creates a local draft with a manual trigger."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={submit} loading={submitting}>
              Create draft
            </Button>
          </>
        }
      >
        <form className="space-y-3" onSubmit={submit}>
          <Field label="Workflow name" error={errors.name} required>
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Nightly backup check" autoFocus />
          </Field>
          <Field label="Description" hint="What this workflow is for.">
            <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={toggleEnabled}
        title={toggleTarget?.status === 'published' ? `Disable “${toggleTarget?.name}”?` : `Enable “${toggleTarget?.name}”?`}
        description="Local demo action. The workflow state changes in the local catalogue; no engine is contacted."
        confirmLabel={toggleTarget?.status === 'published' ? 'Disable' : 'Enable'}
      />
    </div>
  );
}
