import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  CheckCheck,
  Play,
  Upload,
  Power,
  Trash2,
  Plus,
  Zap,
  Filter,
  Workflow as WorkflowIcon,
  Link2,
  X,
  MousePointerClick,
  History,
  ListChecks,
} from 'lucide-react';
import { Button, IconButton } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Card, CardHeader, CardBody } from '../components/ui/card';
import { LoadingState, ErrorState, Banner, EmptyState } from '../components/ui/feedback';
import { ConfirmDialog } from '../components/ui/overlays';
import { Field, Input, Select, Textarea } from '../components/ui/form';
import { Tabs } from '../components/ui/tabs';
import { useDemoQuery } from '../services/useDemoQuery';
import { api } from '../services';
import { timeAgo, fullDate } from '../lib/utils';
import { useToast } from '../components/ui/toast';
import { useDemoPrefs } from '../lib/demo';
import type { HttpMethod, NodeType, ValidationRun, Workflow, WorkflowEdge, WorkflowField, WorkflowNode, WorkflowRun } from '../types';

interface Draft {
  name: string;
  description: string;
  trigger: Workflow['trigger'];
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  inputs: WorkflowField[];
  outputs: WorkflowField[];
  conditions: string[];
  timeoutSeconds: number;
  retry: Workflow['retry'];
  credentialRef: string;
}

const toDraft = (workflow: Workflow): Draft => ({
  name: workflow.name,
  description: workflow.description,
  trigger: { ...workflow.trigger },
  nodes: workflow.nodes.map((node) => ({ ...node, config: { ...node.config }, position: { ...node.position } })),
  edges: workflow.edges.map((edge) => ({ ...edge })),
  inputs: workflow.inputs.map((field) => ({ ...field })),
  outputs: workflow.outputs.map((field) => ({ ...field })),
  conditions: [...workflow.conditions],
  timeoutSeconds: workflow.timeoutSeconds,
  retry: { ...workflow.retry },
  credentialRef: workflow.credentialRef ?? '',
});

const NODE_W = 190;
const NODE_H = 68;

const nodeIcon: Record<NodeType, typeof Zap> = {
  trigger: Zap,
  action: Play,
  condition: Filter,
  integration: WorkflowIcon,
};

const emptyNode = (type: NodeType, index: number): WorkflowNode => ({
  id: `n_${Date.now().toString(36)}_${index}`,
  type,
  label:
    type === 'trigger'
      ? 'Manual trigger'
      : type === 'condition'
        ? 'New condition'
        : type === 'integration'
          ? 'New HTTP request'
          : 'New action',
  config: {},
  position: { x: 60 + (index % 4) * 230, y: 90 + Math.floor(index / 4) * 130 },
});

export function WorkflowEditor() {
  const { workflowId = '' } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const prefs = useDemoPrefs();

  const workflowQuery = useDemoQuery(() => api.workflows.get(workflowId), [workflowId]);
  const versionsQuery = useDemoQuery(() => api.workflows.listVersions(workflowId), [workflowId]);
  const runsQuery = useDemoQuery(() => api.workflows.listRuns(workflowId), [workflowId]);

  const workflow = workflowQuery.data;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  const [panelTab, setPanelTab] = useState('node');
  const [validation, setValidation] = useState<{ valid: boolean; checks: Array<{ id: string; label: string; state: string; detail: string }>; summary: string } | null>(null);
  const [dryRun, setDryRun] = useState<{ status: string; summary: string; correlationId: string; nodeResults: Array<{ nodeId: string; status: string; detail: string }> } | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number; startX: number; startY: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (workflow && loadedId !== workflow.id) {
      setDraft(toDraft(workflow));
      setLoadedId(workflow.id);
      setDirty(false);
      setSelectedNodeId(workflow.nodes[0]?.id ?? null);
    }
  }, [workflow, loadedId]);

  const update = (patch: Partial<Draft>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setDirty(true);
  };

  const saveDraft = async (options: { silent?: boolean } = {}) => {
    if (!draft) return true;
    try {
      await api.workflows.saveDraft(workflowId, { ...draft, credentialRef: draft.credentialRef || undefined });
      setDirty(false);
      if (!options.silent) {
        toast({ title: 'Saved locally', description: 'The workflow definition was stored in this browser only.', variant: 'success' });
      }
      workflowQuery.refresh();
      return true;
    } catch (caught) {
      toast({ title: 'Save failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
      return false;
    }
  };

  const runValidation = async () => {
    if (!draft) return;
    setBusy('validate');
    const saved = await saveDraft({ silent: true });
    if (!saved) {
      setBusy(null);
      return;
    }
    try {
      const result = await api.workflows.validate(workflowId);
      setValidation(result.data);
      setPanelTab('validation');
      toast({
        title: result.data.valid ? 'Validation passed (simulated)' : 'Validation found issues',
        description: result.data.summary,
        variant: result.data.valid ? 'success' : 'warning',
      });
    } catch (caught) {
      toast({ title: 'Validation failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const runDryRun = async () => {
    if (!draft) return;
    setBusy('dry');
    const saved = await saveDraft({ silent: true });
    if (!saved) {
      setBusy(null);
      return;
    }
    try {
      const result = await api.workflows.dryRun(workflowId);
      setDryRun(result.data);
      setPanelTab('validation');
      toast({
        title: 'Dry run simulated',
        description: `${result.data.summary} No n8n execution occurred.`,
        variant: result.data.status === 'success' ? 'success' : 'warning',
      });
    } catch (caught) {
      toast({ title: 'Dry run failed', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    setBusy('publish');
    const saved = await saveDraft({ silent: true });
    if (!saved) {
      setBusy(null);
      setPublishOpen(false);
      return;
    }
    try {
      const updated = await api.workflows.publish(workflowId);
      toast({
        title: 'Workflow published (local)',
        description: `${updated.data.name} v${updated.data.version} recorded locally. No engine is running, so nothing executes.`,
        variant: 'success',
      });
      setPublishOpen(false);
      workflowQuery.refresh();
      versionsQuery.refresh();
    } catch (caught) {
      toast({ title: 'Publish blocked', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const toggleEnabled = async () => {
    if (!workflow) return;
    setBusy('toggle');
    try {
      const updated = await api.workflows.setEnabled(workflowId, workflow.status !== 'published');
      toast({
        title: updated.data.status === 'published' ? 'Workflow enabled (local)' : 'Workflow disabled (local)',
        description: `${updated.data.name} is now ${updated.data.status}.`,
        variant: 'success',
      });
      workflowQuery.refresh();
    } catch (caught) {
      toast({ title: 'Could not change state', description: caught instanceof Error ? caught.message : 'Unknown error.', variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const loading = workflowQuery.loading || versionsQuery.loading || runsQuery.loading;
  const error = workflowQuery.error ?? versionsQuery.error ?? runsQuery.error;

  if (loading || (!workflow && !error)) return <LoadingState label="Loading workflow editor" rows={6} />;
  if (error || !workflow || !draft) {
    return (
      <ErrorState
        title="Workflow could not load"
        description={error ?? 'The workflow was not found in the local demo data.'}
        onRetry={() => window.location.reload()}
        onReset={() => navigate('/workflows')}
      />
    );
  }

  const selectedNode = draft.nodes.find((node) => node.id === selectedNodeId) ?? null;

  const bounds = draft.nodes.reduce(
    (acc, node) => ({
      width: Math.max(acc.width, node.position.x + NODE_W + 120),
      height: Math.max(acc.height, node.position.y + NODE_H + 90),
    }),
    { width: 1000, height: 520 },
  );

  const edgePath = (edge: WorkflowEdge) => {
    const from = draft.nodes.find((node) => node.id === edge.from);
    const to = draft.nodes.find((node) => node.id === edge.to);
    if (!from || !to) return null;
    const x1 = from.position.x + NODE_W;
    const y1 = from.position.y + NODE_H / 2;
    const x2 = to.position.x;
    const y2 = to.position.y + NODE_H / 2;
    const mid = Math.max(40, Math.abs(x2 - x1) / 2);
    return { d: `M ${x1} ${y1} C ${x1 + mid} ${y1}, ${x2 - mid} ${y2}, ${x2} ${y2}`, midX: (x1 + x2) / 2, midY: (y1 + y2) / 2, id: edge.id, label: edge.label };
  };

  const addNode = (type: NodeType) => {
    const node = emptyNode(type, draft.nodes.length);
    update({ nodes: [...draft.nodes, node] });
    setSelectedNodeId(node.id);
    setPanelTab('node');
  };

  const deleteSelected = () => {
    if (!selectedNodeId) return;
    update({
      nodes: draft.nodes.filter((node) => node.id !== selectedNodeId),
      edges: draft.edges.filter((edge) => edge.from !== selectedNodeId && edge.to !== selectedNodeId),
    });
    setSelectedNodeId(null);
    toast({ title: 'Node removed', description: 'Unsaved. Save locally to keep this change.', variant: 'info' });
  };

  const connectTo = (targetId: string) => {
    if (!selectedNodeId || targetId === selectedNodeId) return;
    if (draft.edges.some((edge) => edge.from === selectedNodeId && edge.to === targetId)) {
      toast({ title: 'Already connected', description: 'These nodes are already linked.', variant: 'info' });
      return;
    }
    update({ edges: [...draft.edges, { id: `e_${Date.now().toString(36)}`, from: selectedNodeId, to: targetId }] });
    toast({ title: 'Nodes connected', description: 'Save locally to keep the connection.', variant: 'info' });
  };

  const removeEdge = (edgeId: string) => {
    update({ edges: draft.edges.filter((edge) => edge.id !== edgeId) });
  };

  const updateNode = (nodeId: string, patch: Partial<WorkflowNode>) => {
    update({ nodes: draft.nodes.map((node) => (node.id === nodeId ? { ...node, ...patch } : node)) });
  };

  const updateNodeConfig = (nodeId: string, key: string, value: string) => {
    const node = draft.nodes.find((entry) => entry.id === nodeId);
    if (!node) return;
    updateNode(nodeId, { config: { ...node.config, [key]: value } });
  };

  return (
    <div>
      <Link to="/workflows" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Workflow Studio
      </Link>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-text lg:text-[26px]">{draft.name}</h1>
            <Badge tone={workflow.status === 'published' ? 'success' : workflow.status === 'disabled' ? 'warn' : 'neutral'} dot>
              {workflow.status}
            </Badge>
            <Badge tone="neutral">v{workflow.version}</Badge>
            {dirty ? <Badge tone="warn">Unsaved changes</Badge> : null}
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted">{draft.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void saveDraft()} loading={busy === 'save'}>
            <Save className="h-3.5 w-3.5" aria-hidden />
            Save locally
          </Button>
          <Button variant="secondary" onClick={runValidation} loading={busy === 'validate'}>
            <CheckCheck className="h-3.5 w-3.5" aria-hidden />
            Validate
          </Button>
          <Button variant="secondary" onClick={runDryRun} loading={busy === 'dry'}>
            <Play className="h-3.5 w-3.5" aria-hidden />
            Dry run
          </Button>
          <Button
            disabled={workflow.status === 'published' || prefs.role === 'viewer'}
            onClick={() => setPublishOpen(true)}
            title={workflow.status === 'published' ? 'Already published' : prefs.role === 'viewer' ? 'Founder role required' : undefined}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden />
            Publish
          </Button>
          <Button variant="ghost" onClick={toggleEnabled} loading={busy === 'toggle'}>
            <Power className="h-3.5 w-3.5" aria-hidden />
            {workflow.status === 'published' ? 'Disable' : 'Enable'}
          </Button>
        </div>
      </div>

      <Banner variant="warning" title="n8n is not running" className="mt-4">
        The canvas, validation, dry runs, versions, and run history are local simulations. Publishing records a version
        here; no engine or provider is contacted.
      </Banner>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['trigger', 'action', 'condition', 'integration'] as NodeType[]).map((type) => (
                <Button key={type} size="sm" variant="secondary" onClick={() => addNode(type)}>
                  <Plus className="h-3 w-3" aria-hidden />
                  {type}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant={connectingFrom ? 'primary' : 'ghost'}
                onClick={() => setConnectingFrom(connectingFrom ? null : selectedNodeId)}
                disabled={!selectedNodeId}
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden />
                {connectingFrom ? 'Click a target node…' : 'Connect from selected'}
              </Button>
              <IconButton label="Delete selected node" onClick={deleteSelected} disabled={!selectedNodeId}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </IconButton>
            </div>
          </div>
          <div
            ref={canvasRef}
            className="relative overflow-auto bg-surface-2/40"
            style={{ height: 470 }}
            onPointerMove={(event) => {
              const drag = dragRef.current;
              if (!drag) return;
              const rect = canvasRef.current?.getBoundingClientRect();
              if (!rect) return;
              const x = Math.max(8, event.clientX - rect.left - drag.dx);
              const y = Math.max(8, event.clientY - rect.top - drag.dy);
              if (Math.abs(event.clientX - drag.startX) > 4 || Math.abs(event.clientY - drag.startY) > 4) drag.moved = true;
              setDraft((current) =>
                current
                  ? {
                      ...current,
                      nodes: current.nodes.map((node) =>
                        node.id === drag.id ? { ...node, position: { x, y } } : node,
                      ),
                    }
                  : current,
              );
              setDirty(true);
            }}
            onPointerUp={(event) => {
              const drag = dragRef.current;
              dragRef.current = null;
              if (!drag) return;
              if (!drag.moved && connectingFrom && drag.id !== connectingFrom) {
                connectTo(drag.id);
                setConnectingFrom(null);
              } else if (!drag.moved) {
                setSelectedNodeId(drag.id);
              }
              void event;
            }}
          >
            <div className="relative" style={{ width: bounds.width, height: bounds.height }}>
              <svg className="absolute inset-0 h-full w-full" aria-hidden>
                {draft.edges.map((edge) => {
                  const path = edgePath(edge);
                  if (!path) return null;
                  return (
                    <g key={edge.id}>
                      <path d={path.d} fill="none" stroke="var(--border-strong)" strokeWidth="2" />
                      <circle cx={path.midX} cy={path.midY} r="3" fill="var(--accent)" />
                      {path.label ? (
                        <text x={path.midX + 8} y={path.midY - 6} className="fill-[var(--muted)] text-[10px]">
                          {path.label}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </svg>
              {draft.nodes.map((node) => {
                const Icon = nodeIcon[node.type];
                const selected = node.id === selectedNodeId;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onPointerDown={(event) => {
                      const rect = canvasRef.current?.getBoundingClientRect();
                      if (!rect) return;
                      dragRef.current = {
                        id: node.id,
                        dx: event.clientX - rect.left - node.position.x,
                        dy: event.clientY - rect.top - node.position.y,
                        startX: event.clientX,
                        startY: event.clientY,
                        moved: false,
                      };
                    }}
                    className={`absolute cursor-grab rounded-lg border-2 bg-surface p-2 text-left shadow-sm transition-colors active:cursor-grabbing ${
                      selected ? 'border-accent ring-2 ring-accent/20' : 'border-border hover:border-border-strong'
                    }`}
                    style={{ left: node.position.x, top: node.position.y, width: NODE_W, height: NODE_H }}
                    aria-pressed={selected}
                  >
                    <span className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 text-muted" aria-hidden />
                      <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{node.type}</span>
                    </span>
                    <span className="mt-1 line-clamp-2 block text-[11px] font-medium leading-tight text-text">{node.label}</span>
                  </button>
                );
              })}
              {draft.nodes.length === 0 ? (
                <div className="absolute inset-0 grid place-items-center">
                  <EmptyState compact title="No nodes yet" description="Add a trigger, action, condition, or integration node above." />
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-surface-2/50 px-3 py-2 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1">
              <MousePointerClick className="h-3 w-3" aria-hidden /> Click to select
            </span>
            <span>Drag to move</span>
            <span>Connect from selected → click a target</span>
            <span>Delete removes the selected node</span>
            <span>{draft.nodes.length} node(s) · {draft.edges.length} connection(s)</span>
          </div>
        </Card>

        <Card className="flex flex-col">
          <Tabs
            value={panelTab}
            onChange={setPanelTab}
            ariaLabel="Editor panels"
            className="px-2"
            items={[
              { value: 'node', label: 'Node' },
              { value: 'workflow', label: 'Workflow' },
              { value: 'validation', label: 'Checks' },
              { value: 'versions', label: 'Versions' },
              { value: 'runs', label: 'Runs' },
            ]}
          />
          <div className="min-h-0 flex-1 overflow-y-auto p-3" style={{ maxHeight: 520 }}>
            {panelTab === 'node' ? (
              selectedNode ? (
                <NodeEditor
                  node={selectedNode}
                  nodes={draft.nodes}
                  edges={draft.edges}
                  onLabel={(label) => updateNode(selectedNode.id, { label })}
                  onConfig={(key, value) => updateNodeConfig(selectedNode.id, key, value)}
                  onConnect={connectTo}
                  onRemoveEdge={removeEdge}
                  onDelete={deleteSelected}
                />
              ) : (
                <EmptyState compact title="No node selected" description="Click a node on the canvas to edit it." icon={<MousePointerClick className="h-4 w-4" />} />
              )
            ) : null}

            {panelTab === 'workflow' ? (
              <div className="space-y-3">
                <Field label="Name">
                  <Input value={draft.name} onChange={(event) => update({ name: event.target.value })} />
                </Field>
                <Field label="Description">
                  <Textarea value={draft.description} onChange={(event) => update({ description: event.target.value })} rows={3} />
                </Field>
                <Field label="Trigger type">
                  <Select
                    value={draft.trigger.type}
                    onChange={(event) =>
                      update({ trigger: { ...draft.trigger, type: event.target.value as Workflow['trigger']['type'] } })
                    }
                  >
                    <option value="manual">Manual</option>
                    <option value="webhook">Webhook</option>
                    <option value="schedule">Schedule</option>
                  </Select>
                </Field>
                {draft.trigger.type === 'webhook' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Method">
                      <Select
                        value={draft.trigger.method ?? 'POST'}
                        onChange={(event) => update({ trigger: { ...draft.trigger, method: event.target.value as HttpMethod } })}
                      >
                        {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as HttpMethod[]).map((method) => (
                          <option key={method} value={method}>
                            {method}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Path">
                      <Input
                        value={draft.trigger.path ?? ''}
                        onChange={(event) => update({ trigger: { ...draft.trigger, path: event.target.value } })}
                        placeholder="/hooks/my-event"
                      />
                    </Field>
                  </div>
                ) : null}
                {draft.trigger.type === 'schedule' ? (
                  <Field label="Cron expression" hint="e.g. 0 7 * * *">
                    <Input
                      value={draft.trigger.cron ?? ''}
                      onChange={(event) => update({ trigger: { ...draft.trigger, cron: event.target.value } })}
                    />
                  </Field>
                ) : null}

                <div className="border-t border-border pt-3">
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Inputs</p>
                  {draft.inputs.map((field, index) => (
                    <div key={`${field.key}-${index}`} className="mb-1.5 flex items-center gap-1.5">
                      <Input
                        className="h-8 flex-1"
                        value={field.key}
                        aria-label="Input key"
                        onChange={(event) =>
                          update({ inputs: draft.inputs.map((item, i) => (i === index ? { ...item, key: event.target.value } : item)) })
                        }
                      />
                      <Input
                        className="h-8 flex-1"
                        value={field.label}
                        aria-label="Input label"
                        onChange={(event) =>
                          update({ inputs: draft.inputs.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)) })
                        }
                      />
                      <IconButton label="Remove input" onClick={() => update({ inputs: draft.inputs.filter((_, i) => i !== index) })}>
                        <X className="h-3.5 w-3.5" aria-hidden />
                      </IconButton>
                    </div>
                  ))}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => update({ inputs: [...draft.inputs, { key: `field_${draft.inputs.length + 1}`, label: 'New input', type: 'text' }] })}
                  >
                    <Plus className="h-3 w-3" aria-hidden />
                    Add input
                  </Button>
                </div>

                <div className="border-t border-border pt-3">
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Outputs</p>
                  {draft.outputs.map((field, index) => (
                    <div key={`${field.key}-${index}`} className="mb-1.5 flex items-center gap-1.5">
                      <Input
                        className="h-8 flex-1"
                        value={field.key}
                        aria-label="Output key"
                        onChange={(event) =>
                          update({ outputs: draft.outputs.map((item, i) => (i === index ? { ...item, key: event.target.value } : item)) })
                        }
                      />
                      <Input
                        className="h-8 flex-1"
                        value={field.label}
                        aria-label="Output label"
                        onChange={(event) =>
                          update({ outputs: draft.outputs.map((item, i) => (i === index ? { ...item, label: event.target.value } : item)) })
                        }
                      />
                      <IconButton label="Remove output" onClick={() => update({ outputs: draft.outputs.filter((_, i) => i !== index) })}>
                        <X className="h-3.5 w-3.5" aria-hidden />
                      </IconButton>
                    </div>
                  ))}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => update({ outputs: [...draft.outputs, { key: `out_${draft.outputs.length + 1}`, label: 'New output', type: 'text' }] })}
                  >
                    <Plus className="h-3 w-3" aria-hidden />
                    Add output
                  </Button>
                </div>

                <div className="border-t border-border pt-3">
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Conditions</p>
                  {draft.conditions.map((condition, index) => (
                    <div key={`${condition}-${index}`} className="mb-1.5 flex items-center gap-1.5">
                      <Input
                        className="h-8 flex-1 font-mono text-[11px]"
                        value={condition}
                        aria-label="Condition"
                        onChange={(event) =>
                          update({ conditions: draft.conditions.map((item, i) => (i === index ? event.target.value : item)) })
                        }
                      />
                      <IconButton label="Remove condition" onClick={() => update({ conditions: draft.conditions.filter((_, i) => i !== index) })}>
                        <X className="h-3.5 w-3.5" aria-hidden />
                      </IconButton>
                    </div>
                  ))}
                  <Button size="sm" variant="secondary" onClick={() => update({ conditions: [...draft.conditions, 'field == value'] })}>
                    <Plus className="h-3 w-3" aria-hidden />
                    Add condition
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
                  <Field label="Timeout (s)">
                    <Input
                      type="number"
                      min={1}
                      max={300}
                      value={draft.timeoutSeconds}
                      onChange={(event) => update({ timeoutSeconds: Number(event.target.value) || 0 })}
                    />
                  </Field>
                  <Field label="Retry attempts">
                    <Input
                      type="number"
                      min={0}
                      max={5}
                      value={draft.retry.attempts}
                      onChange={(event) => update({ retry: { ...draft.retry, attempts: Number(event.target.value) || 0 } })}
                    />
                  </Field>
                  <Field label="Backoff (s)">
                    <Input
                      type="number"
                      min={0}
                      value={draft.retry.backoffSeconds}
                      onChange={(event) => update({ retry: { ...draft.retry, backoffSeconds: Number(event.target.value) || 0 } })}
                    />
                  </Field>
                  <Field label="On failure">
                    <Select
                      value={draft.retry.onFailure}
                      onChange={(event) => update({ retry: { ...draft.retry, onFailure: event.target.value as 'notify' | 'stop' } })}
                    >
                      <option value="notify">Notify</option>
                      <option value="stop">Stop</option>
                    </Select>
                  </Field>
                </div>

                <Field label="Credential reference" hint="Reference only. Secrets are never stored or displayed.">
                  <Input
                    value={draft.credentialRef}
                    onChange={(event) => update({ credentialRef: event.target.value })}
                    placeholder="cred_github_token"
                  />
                </Field>
              </div>
            ) : null}

            {panelTab === 'validation' ? (
              <div className="space-y-3">
                {!validation ? (
                  <EmptyState compact title="Not validated yet" description="Run Validate to check trigger, nodes, schema, timeout, and retry." icon={<ListChecks className="h-4 w-4" />} />
                ) : (
                  <>
                    <Banner variant={validation.valid ? 'success' : 'danger'} title={validation.summary} />
                    <ul className="space-y-1.5">
                      {validation.checks.map((check) => (
                        <li key={check.id} className="flex items-start justify-between gap-2 rounded-lg border border-border px-2.5 py-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-text">{check.label}</p>
                            <p className="text-[10px] text-muted">{check.detail}</p>
                          </div>
                          <Badge tone={check.state === 'pass' ? 'success' : check.state === 'fail' ? 'danger' : 'warn'} dot>
                            {check.state}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {dryRun ? (
                  <div className="border-t border-border pt-3">
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Simulated dry run</p>
                    <Banner variant={dryRun.status === 'success' ? 'success' : 'warning'} title={dryRun.summary}>
                      Correlation {dryRun.correlationId}
                    </Banner>
                    <ul className="mt-2 space-y-1.5">
                      {dryRun.nodeResults.map((result) => (
                        <li key={result.nodeId} className="flex items-start justify-between gap-2 rounded-lg border border-border px-2.5 py-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-text">{draft.nodes.find((node) => node.id === result.nodeId)?.label ?? result.nodeId}</p>
                            <p className="text-[10px] text-muted">{result.detail}</p>
                          </div>
                          <Badge tone={result.status === 'success' ? 'success' : result.status === 'failed' ? 'danger' : 'neutral'} dot>
                            {result.status}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}

            {panelTab === 'versions' ? (
              <div className="space-y-2">
                {(versionsQuery.data ?? []).length === 0 ? (
                  <EmptyState compact title="No versions yet" description="Publishing records a version locally." icon={<History className="h-4 w-4" />} />
                ) : (
                  (versionsQuery.data ?? []).map((version) => (
                    <div key={version.id} className="rounded-lg border border-border p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="neutral">v{version.version}</Badge>
                        <span className="text-[10px] text-muted">{fullDate(version.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-text-2">{version.note}</p>
                      <p className="text-[10px] text-muted">{version.author}</p>
                    </div>
                  ))
                )}
              </div>
            ) : null}

            {panelTab === 'runs' ? (
              <div className="space-y-2">
                {(runsQuery.data ?? []).length === 0 ? (
                  <EmptyState compact title="No runs recorded" description="Runs appear here once a real engine adapter is connected." />
                ) : (
                  (runsQuery.data ?? []).map((run: WorkflowRun) => (
                    <div key={run.id} className="rounded-lg border border-border p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={run.status === 'success' ? 'success' : run.status === 'failed' ? 'danger' : run.status === 'running' ? 'warn' : 'neutral'} dot>
                          {run.status}
                        </Badge>
                        <span className="font-mono text-[10px] text-muted">{run.correlationId}</span>
                        <span className="text-[10px] text-muted">{timeAgo(run.startedAt)}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-text-2">{run.summary}</p>
                      <ul className="mt-1.5 space-y-1">
                        {run.nodeResults.map((result) => (
                          <li key={result.nodeId} className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="truncate text-muted">{draft.nodes.find((node) => node.id === result.nodeId)?.label ?? result.nodeId}</span>
                            <Badge tone={result.status === 'success' ? 'success' : result.status === 'failed' ? 'danger' : 'neutral'}>
                              {result.status}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1.5 text-[10px] text-muted">Trigger {run.trigger}</p>
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        onConfirm={publish}
        title="Publish this workflow?"
        description="Publishing records a new local version. n8n is not running, so nothing is executed and no provider is contacted."
        confirmLabel="Publish locally"
        busy={busy === 'publish'}
      />
    </div>
  );
}

function NodeEditor({
  node,
  nodes,
  edges,
  onLabel,
  onConfig,
  onConnect,
  onRemoveEdge,
  onDelete,
}: {
  node: WorkflowNode;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  onLabel: (label: string) => void;
  onConfig: (key: string, value: string) => void;
  onConnect: (targetId: string) => void;
  onRemoveEdge: (edgeId: string) => void;
  onDelete: () => void;
}) {
  const stringConfig = useMemo(() => {
    const entries: Record<string, string> = {};
    Object.entries(node.config).forEach(([key, value]) => {
      entries[key] = typeof value === 'string' ? value : JSON.stringify(value);
    });
    return entries;
  }, [node.config]);

  const configKeys = Object.keys(stringConfig);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Badge tone="accent">{node.type}</Badge>
        <Button size="sm" variant="ghost" onClick={onDelete}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden />
          Delete node
        </Button>
      </div>

      <Field label="Label">
        <Input value={node.label} onChange={(event) => onLabel(event.target.value)} />
      </Field>

      {node.type === 'trigger' ? (
        <>
          <Field label="Provider">
            <Input value={stringConfig.provider ?? ''} onChange={(event) => onConfig('provider', event.target.value)} placeholder="github" />
          </Field>
          <Field label="Secret reference" hint="Reference only; never paste a secret value.">
            <Input value={stringConfig.secretRef ?? ''} onChange={(event) => onConfig('secretRef', event.target.value)} placeholder="cred_github_webhook" />
          </Field>
        </>
      ) : null}

      {node.type === 'condition' ? (
        <>
          <Field label="Field">
            <Input value={stringConfig.field ?? ''} onChange={(event) => onConfig('field', event.target.value)} placeholder="branch" />
          </Field>
          <Field label="Operator">
            <Select value={stringConfig.operator ?? 'equals'} onChange={(event) => onConfig('operator', event.target.value)}>
              <option value="equals">equals</option>
              <option value="contains">contains</option>
              <option value="not_equals">not equals</option>
              <option value="exists">exists</option>
            </Select>
          </Field>
          <Field label="Value">
            <Input value={stringConfig.value ?? ''} onChange={(event) => onConfig('value', event.target.value)} placeholder="main" />
          </Field>
        </>
      ) : null}

      {node.type === 'integration' ? (
        <>
          <div className="grid grid-cols-[110px_1fr] gap-2">
            <Field label="Method">
              <Select value={stringConfig.method ?? 'GET'} onChange={(event) => onConfig('method', event.target.value)}>
                {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as HttpMethod[]).map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="URL">
              <Input value={stringConfig.url ?? ''} onChange={(event) => onConfig('url', event.target.value)} placeholder="https://api.example.com/…" />
            </Field>
          </div>
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Query parameters</p>
            {configKeys.length === 0 || !configKeys.includes('query') ? null : null}
            <div className="flex items-center gap-1.5">
              <Input className="h-8 w-28" placeholder="per_page" aria-label="Query key" value="" onChange={() => undefined} disabled />
              <span className="text-muted">=</span>
              <Input className="h-8 flex-1" placeholder="100" aria-label="Query value" value={stringConfig.query ?? ''} onChange={(event) => onConfig('query', event.target.value)} />
            </div>
            <p className="mt-1 text-[10px] text-muted">Stored as a single query string, e.g. per_page=100&amp;page=1.</p>
          </div>
          <Field label="Headers" hint="Use credential references such as {{credentials:github_token}}.">
            <Textarea
              className="font-mono text-[11px]"
              rows={2}
              value={stringConfig.headers ?? ''}
              onChange={(event) => onConfig('headers', event.target.value)}
              placeholder='{"Authorization": "Bearer {{credentials:github_token}}"}'
            />
          </Field>
          <Field label="Body" hint="Optional request body.">
            <Textarea className="font-mono text-[11px]" rows={3} value={stringConfig.body ?? ''} onChange={(event) => onConfig('body', event.target.value)} />
          </Field>
          <Field label="Response schema">
            <Textarea className="font-mono text-[11px]" rows={3} value={stringConfig.schema ?? ''} onChange={(event) => onConfig('schema', event.target.value)} />
          </Field>
          <Field label="Timeout (s)">
            <Input type="number" min={1} max={120} value={stringConfig.timeoutSeconds ?? '15'} onChange={(event) => onConfig('timeoutSeconds', event.target.value)} />
          </Field>
        </>
      ) : null}

      {node.type === 'action' ? (
        <>
          <Field label="Mapping / detail">
            <Input value={stringConfig.mapping ?? ''} onChange={(event) => onConfig('mapping', event.target.value)} placeholder="checks → evidence summary" />
          </Field>
          <Field label="Target record (optional)">
            <Input value={stringConfig.taskId ?? ''} onChange={(event) => onConfig('taskId', event.target.value)} placeholder="t_gazi_102" />
          </Field>
          <Field label="Reason (optional)">
            <Input value={stringConfig.reason ?? ''} onChange={(event) => onConfig('reason', event.target.value)} />
          </Field>
        </>
      ) : null}

      <div className="rounded-lg border border-border p-2.5">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Configuration keys</p>
        {configKeys.length === 0 ? (
          <p className="text-[10px] text-muted">No configuration keys yet. Fields above add keys automatically.</p>
        ) : (
          <ul className="space-y-1">
            {configKeys.map((key) => (
              <li key={key} className="flex items-center justify-between gap-2 text-[10px]">
                <span className="truncate font-mono text-muted">{key}</span>
                <span className="truncate text-text-2">{stringConfig[key]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-border p-2.5">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Connections</p>
        {edges.filter((edge) => edge.from === node.id || edge.to === node.id).length === 0 ? (
          <p className="text-[10px] text-muted">No connections yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {edges
              .filter((edge) => edge.from === node.id || edge.to === node.id)
              .map((edge) => {
                const otherId = edge.from === node.id ? edge.to : edge.from;
                const other = nodes.find((entry) => entry.id === otherId);
                return (
                  <li key={edge.id} className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="truncate text-text-2">
                      {edge.from === node.id ? '→ ' : '← '}
                      {other?.label ?? otherId}
                    </span>
                    <IconButton label="Remove connection" onClick={() => onRemoveEdge(edge.id)}>
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </IconButton>
                  </li>
                );
              })}
          </ul>
        )}
        <Select
          className="mt-2"
          value=""
          onChange={(event) => {
            if (event.target.value) onConnect(event.target.value);
          }}
          aria-label="Connect this node to another node"
        >
          <option value="">Connect to another node…</option>
          {nodes
            .filter((entry) => entry.id !== node.id)
            .map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
        </Select>
      </div>
    </div>
  );
}
