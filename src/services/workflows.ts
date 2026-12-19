import type { ApiResult } from './types';
import type {
  Workflow,
  WorkflowRun,
  WorkflowVersion,
  RunStatus,
  WorkflowNode,
  WorkflowEdge,
  WorkflowField,
  HttpMethod,
} from '../types';
import { apiResult, commit, findOrThrow, newId } from './http';
import { store } from '../store';
import { iso } from '../lib/utils';

export interface WorkflowPatch {
  name?: string;
  description?: string;
  status?: Workflow['status'];
  trigger?: Workflow['trigger'];
  nodes?: WorkflowNode[];
  edges?: WorkflowEdge[];
  inputs?: WorkflowField[];
  outputs?: WorkflowField[];
  conditions?: string[];
  timeoutSeconds?: number;
  retry?: Workflow['retry'];
  credentialRef?: string;
}

export interface ValidationResult {
  valid: boolean;
  checks: { id: string; label: string; state: 'pass' | 'fail' | 'warn'; detail: string }[];
  summary: string;
}

export interface DryRunResult {
  simulated: boolean;
  status: 'success' | 'failed';
  summary: string;
  correlationId: string;
  nodeResults: { nodeId: string; status: 'success' | 'failed' | 'skipped'; detail: string }[];
}

export const workflowService = {
  async list(): Promise<ApiResult<Workflow[]>> {
    const items = [...store.state.workflows].sort((a, b) => {
      const order: Record<Workflow['status'], number> = { published: 0, disabled: 1, draft: 2 };
      return order[a.status] - order[b.status] || a.name.localeCompare(b.name);
    });
    return apiResult(items);
  },

  async get(id: string): Promise<ApiResult<Workflow>> {
    const workflow = findOrThrow(store.state.workflows, (item) => item.id === id, 'Workflow');
    return apiResult(workflow);
  },

  async create(input: { name: string; description?: string }): Promise<ApiResult<Workflow>> {
    const now = iso(0);
    const workflow: Workflow = {
      id: newId('wf'),
      name: input.name.trim() || 'Untitled workflow',
      description: input.description?.trim() ?? 'A new workflow draft. Configure a trigger and actions before validating.',
      status: 'draft',
      trigger: { type: 'manual' },
      nodes: [
        {
          id: 'n_trigger',
          type: 'trigger',
          label: 'Manual trigger',
          config: {},
          position: { x: 40, y: 120 },
        },
      ],
      edges: [],
      inputs: [],
      outputs: [],
      conditions: [],
      timeoutSeconds: 30,
      retry: { attempts: 1, backoffSeconds: 30, onFailure: 'stop' },
      version: 1,
      runCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    commit((draft) => {
      draft.workflows.push(workflow);
    });
    return apiResult(workflow);
  },

  async saveDraft(id: string, patch: WorkflowPatch): Promise<ApiResult<Workflow>> {
    let updated: Workflow | undefined;
    commit((draft) => {
      const index = draft.workflows.findIndex((workflow) => workflow.id === id);
      if (index === -1) throw new Error('Workflow not found.');
      updated = { ...draft.workflows[index], ...patch, updatedAt: iso(0) };
      draft.workflows[index] = updated;
    });
    return apiResult(updated as Workflow);
  },

  async validate(id: string): Promise<ApiResult<ValidationResult>> {
    const workflow = findOrThrow(store.state.workflows, (item) => item.id === id, 'Workflow');
    const checks: ValidationResult['checks'] = [];
    let valid = true;

    const add = (check: ValidationResult['checks'][number], ok: boolean) => {
      if (!ok) valid = false;
      checks.push(check);
    };

    add(
      { id: 'v_trigger', label: 'Trigger configured', state: 'pass', detail: `${workflow.trigger.type} trigger present.` },
      Boolean(workflow.trigger?.type),
    );
    add(
      { id: 'v_nodes', label: 'At least one node', state: workflow.nodes.length > 0 ? 'pass' : 'fail', detail: `${workflow.nodes.length} node(s) on canvas.` },
      workflow.nodes.length > 0,
    );
    add(
      { id: 'v_edges', label: 'Edges connect existing nodes', state: 'pass', detail: `${workflow.edges.length} edge(s).` },
      workflow.edges.every((edge) => workflow.nodes.some((node) => node.id === edge.from) && workflow.nodes.some((node) => node.id === edge.to)),
    );
    add(
      { id: 'v_timeout', label: 'Timeout within limit', state: workflow.timeoutSeconds > 0 && workflow.timeoutSeconds <= 300 ? 'pass' : 'fail', detail: `${workflow.timeoutSeconds}s timeout.` },
      workflow.timeoutSeconds > 0 && workflow.timeoutSeconds <= 300,
    );
    add(
      { id: 'v_retry', label: 'Retry policy set', state: 'pass', detail: `${workflow.retry.attempts} attempt(s), ${workflow.retry.backoffSeconds}s backoff.` },
      workflow.retry.attempts >= 0,
    );
    add(
      { id: 'v_schema', label: 'Input/output schema present', state: workflow.inputs.length || workflow.outputs.length ? 'pass' : 'warn', detail: workflow.inputs.length || workflow.outputs.length ? 'Schema fields defined.' : 'No schema fields; the workflow may still run with raw payloads.' },
      Boolean(workflow.inputs.length || workflow.outputs.length),
    );

    if (workflow.status === 'draft') {
      checks.push({ id: 'v_draft', label: 'Draft state', state: 'warn', detail: 'Draft workflows cannot run until published.' });
    }
    if (workflow.trigger?.type === 'webhook' && !workflow.trigger.path) {
      valid = false;
      checks.push({ id: 'v_path', label: 'Webhook path present', state: 'fail', detail: 'A webhook trigger needs a path.' });
    }

    return apiResult({ valid, checks, summary: valid ? 'Local validation passed. No engine was contacted.' : 'Local validation found issues that must be resolved.' });
  },

  async dryRun(id: string): Promise<ApiResult<DryRunResult>> {
    const workflow = findOrThrow(store.state.workflows, (item) => item.id === id, 'Workflow');
    const validation = await workflowService.validate(id);
    const correlationId = `dry_${newId('corr').slice(0, 10)}`;
    if (!validation.data.valid) {
      return apiResult({
        simulated: true,
        status: 'failed',
        summary: 'Dry run blocked: validation failed. No engine was contacted.',
        correlationId,
        nodeResults: workflow.nodes.map((node) => ({ nodeId: node.id, status: 'skipped', detail: 'Not executed: validation failed.' })),
      });
    }
    return apiResult({
      simulated: true,
      status: 'success',
      summary: `Simulated dry run of ${workflow.name} completed locally. No n8n execution occurred.`,
      correlationId,
      nodeResults: workflow.nodes.map((node) => ({ nodeId: node.id, status: 'success', detail: 'Simulated node step.' })),
    });
  },

  async publish(id: string): Promise<ApiResult<Workflow>> {
    const validation = await workflowService.validate(id);
    if (!validation.data.valid) throw new Error('Workflow must pass validation before publishing.');
    let updated: Workflow | undefined;
    commit((draft) => {
      const index = draft.workflows.findIndex((workflow) => workflow.id === id);
      if (index === -1) throw new Error('Workflow not found.');
      updated = {
        ...draft.workflows[index],
        status: 'published',
        version: draft.workflows[index].version + 1,
        updatedAt: iso(0),
      };
      draft.workflows[index] = updated;
      draft.workflowVersions.unshift({
        id: newId('wfver'),
        workflowId: id,
        version: updated.version,
        note: 'Published from Workflow Studio',
        createdAt: iso(0),
        author: 'Founder',
      });
    });
    return apiResult(updated as Workflow);
  },

  async setEnabled(id: string, enabled: boolean): Promise<ApiResult<Workflow>> {
    let updated: Workflow | undefined;
    commit((draft) => {
      const index = draft.workflows.findIndex((workflow) => workflow.id === id);
      if (index === -1) throw new Error('Workflow not found.');
      updated = {
        ...draft.workflows[index],
        status: enabled ? 'published' : 'disabled',
        updatedAt: iso(0),
      };
      draft.workflows[index] = updated;
    });
    return apiResult(updated as Workflow);
  },

  async listVersions(id: string): Promise<ApiResult<WorkflowVersion[]>> {
    const items = store.state.workflowVersions
      .filter((version) => version.workflowId === id)
      .sort((a, b) => b.version - a.version);
    return apiResult(items);
  },

  async listRuns(id: string): Promise<ApiResult<WorkflowRun[]>> {
    const items = store.state.workflowRuns
      .filter((run) => run.workflowId === id)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    return apiResult(items);
  },
};
