/**
 * Service gateway: every domain service keeps its exact local signature but is
 * backed by the control-plane API when it is reachable. The original local
 * adapters remain as the documented fallback so no screen ever breaks when the
 * plane is down.
 */
import type { ApiCall } from './remote';
import { remote, queryString } from './remote';
import {
  projectService as localProjectService,
  taskService as localTaskService,
  projectServiceExtra as localProjectConnectors,
  projectServiceExtras as localProjectTasks,
  type ProjectFilters,
  type ProjectInput,
  type TaskUpdateInput,
  type AssignmentInput,
} from './projects';
import {
  agentService as localAgentService,
  assignmentService as localAssignmentService,
  type AgentFilters,
} from './agents';
import {
  messageService as localMessageService,
  roomService as localRoomService,
  handoffService as localHandoffService,
  blockerService as localBlockerService,
  type MessageFilters,
} from './inbox';
import { approvalService as localApprovalService, type ApprovalFilters, type ApprovalDecision } from './approvals';
import { workflowService as localWorkflowService, type WorkflowPatch } from './workflows';
import { integrationService as localIntegrationService, type IntegrationFilters } from './integrations';
import { knowledgeService as localKnowledgeService, type KnowledgeFilters } from './knowledge';
import { briefingService as localBriefingService } from './briefing';
import { configService as localConfigService } from './config';
import { dashboardService as localDashboardService } from './dashboard';
import { settingsService as localSettingsService } from './settings';

/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  apiRequest,
  ApiError,
  version,
  type ApiResult,
} from './remote';

/**
 * Webhook management and engine adapter calls. These have no local fallback:
 * webhooks and the n8n engine are control-plane features, so the UI surfaces
 * an honest "control plane required" note instead of pretending.
 */
export const webhookService = {
  async list(): Promise<ApiResult<import('../types').WebhookEndpoint[]>> {
    return apiRequest('GET', '/webhooks');
  },
  async create(input: {
    name: string;
    direction: 'inbound' | 'outbound';
    method: 'GET' | 'POST';
    path?: string;
    url?: string;
    retry?: { attempts: number; backoffSeconds: number };
    enabled?: boolean;
  }): Promise<ApiResult<import('../types').WebhookEndpoint>> {
    const result = await apiRequest<import('../types').WebhookEndpoint>('POST', '/webhooks', input);
    version.bump();
    return result;
  },
  async remove(id: string): Promise<ApiResult<{ deleted: string }>> {
    const result = await apiRequest<{ deleted: string }>('DELETE', `/webhooks/${id}`);
    version.bump();
    return result;
  },
  async execute(id: string, payload: unknown): Promise<ApiResult<{ delivered: boolean; attempts: number; delivery: import('../types').WebhookDelivery }>> {
    const result = await apiRequest<{ delivered: boolean; attempts: number; delivery: import('../types').WebhookDelivery }>(
      'POST',
      `/webhooks/${id}/execute`,
      { payload },
    );
    version.bump();
    return result;
  },
  async deliveries(id: string): Promise<ApiResult<import('../types').WebhookDelivery[]>> {
    return apiRequest('GET', `/webhooks/${id}/deliveries`);
  },
  async secret(id: string): Promise<ApiResult<{ id: string; secret: string | null }>> {
    return apiRequest('GET', `/webhooks/${id}/secret`);
  },
};

export interface EngineStatus {
  configured: boolean;
  baseUrl: string | null;
  running: boolean;
  workflowEngine: string;
  note: string;
}

export const engineService = {
  async status(): Promise<ApiResult<EngineStatus>> {
    return apiRequest('GET', '/n8n/status');
  },
  async test() {
    return this.testHealth();
  },
  async testHealth(): Promise<ApiResult<{ checked: boolean; httpStatus: number | null; durationMs: number; healthy: boolean; engine?: string; error?: string }>> {
    const result = await apiRequest<{ checked: boolean; httpStatus: number | null; durationMs: number; healthy: boolean; engine?: string; error?: string }>(
      'POST',
      '/n8n/test',
    );
    version.bump();
    return result;
  },
};
function proxied<S extends object>(
  local: S,
  routes: Record<string, ((...args: any[]) => ApiCall | null) | undefined>,
): S {
  const output = { ...local } as S;
  Object.keys(routes).forEach((key) => {
    const routeFn = routes[key];
    if (!routeFn) return;
    const localFn = (local as any)[key];
    (output as any)[key] = async (...args: any[]) => {
      const call = routeFn(args);
      return remote(call, () => localFn(...args));
    };
  });
  return output;
}

const m = (call: ApiCall, options?: { mutating?: boolean }): ApiCall => ({ ...call, mutating: options?.mutating ?? true });

/* ---------------------------------------------------------------- projects */

export const projectService = proxied(localProjectService, {
  list: ([filters]: [ProjectFilters] = [] as unknown as [ProjectFilters]) => ({
    path: `/projects${queryString({
      query: filters?.query,
      status: filters?.status,
      health: filters?.health,
      sort: filters?.sort,
    })}`,
  }),
  get: ([id]: [string] = [] as unknown as [string]) => ({ path: `/projects/${id}` }),
  create: ([input]: [ProjectInput] = [] as unknown as [ProjectInput]) => m({ method: 'POST', path: '/projects', body: input }, { mutating: true }),
  update: ([id, patch]: [string, ProjectInput] = [] as unknown as [string, ProjectInput]) =>
    m({ method: 'PATCH', path: `/projects/${id}`, body: patch }, { mutating: true }),
  tasks: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/tasks` }),
  phases: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/phases` }),
  dependencies: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/dependencies` }),
  agents: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/agents` }),
  evidence: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/evidence` }),
  validationRuns: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/validation-runs` }),
  connectors: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/connectors` }),
  timeline: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/timeline` }),
});

export const taskService = proxied(localTaskService, {
  list: ([projectId]: [string] = [] as unknown as [string]) => ({ path: `/projects/${projectId}/tasks` }),
  create: ([input]: [Parameters<typeof localTaskService.create>[0]] = [] as unknown as [Parameters<typeof localTaskService.create>[0]]) =>
    m({ method: 'POST', path: `/projects/${input.projectId}/tasks`, body: { ...input, projectId: undefined } }, { mutating: true }),
  updateStatus: ([taskId, input]: [string, TaskUpdateInput] = [] as unknown as [string, TaskUpdateInput]) =>
    m({ method: 'PATCH', path: `/tasks/${taskId}`, body: input }, { mutating: true }),
  proposeAssignment: ([input]: [AssignmentInput] = [] as unknown as [AssignmentInput]) =>
    m({ method: 'POST', path: '/assignments', body: input }, { mutating: true }),
});

export const projectConnectors = proxied(localProjectConnectors, {
  refreshConnector: ([projectId, connectorId]: [string, string] = [] as unknown as [string, string]) =>
    m({ method: 'POST', path: `/projects/${projectId}/connectors/${connectorId}/refresh` }, { mutating: true }),
});

export const projectTasks = proxied(localProjectTasks, {
  allTasks: () => ({ path: '/tasks' }),
  allRuns: () => ({ path: '/validation-runs' }),
  allDependencies: () => ({ path: '/dependencies' }),
});

/* ------------------------------------------------------------------ agents */

export const agentService = proxied(localAgentService, {
  list: ([filters]: [AgentFilters] = [] as unknown as [AgentFilters]) => ({
    path: `/agents${queryString({
      projectId: filters?.projectId,
      role: filters?.role,
      status: filters?.status,
      host: filters?.host,
      query: filters?.query,
    })}`,
  }),
  get: ([id]: [string] = [] as unknown as [string]) => ({ path: `/agents/${id}` }),
  memberships: ([id]: [string] = [] as unknown as [string]) => ({ path: `/agents/${id}/memberships` }),
  activity: ([id]: [string] = [] as unknown as [string]) => ({ path: `/agents/${id}/activity` }),
});

export const assignmentService = proxied(localAssignmentService, {
  list: () => ({ path: '/assignments' }),
  create: ([input]: [Parameters<typeof localAssignmentService.create>[0]] = [] as unknown as [Parameters<typeof localAssignmentService.create>[0]]) =>
    m({ method: 'POST', path: '/assignments', body: input }, { mutating: true }),
  setLocalStatus: ([id, status, note]: [string, string, string?] = [] as unknown as [string, string, string?]) =>
    m({ method: 'PATCH', path: `/assignments/${id}`, body: { status, note } }, { mutating: true }),
});

/* ------------------------------------------------------------------- inbox */

export const messageService = proxied(localMessageService, {
  list: ([filters]: [MessageFilters] = [] as unknown as [MessageFilters]) => ({
    path: `/messages${queryString({
      tab: filters?.tab,
      q: filters?.q,
      projectId: filters?.projectId,
      unreadOnly: filters?.unreadOnly ? 'true' : undefined,
    })}`,
  }),
  get: ([id]: [string] = [] as unknown as [string]) => ({ path: `/messages/${id}` }),
  listByRoom: ([roomId]: [string] = [] as unknown as [string]) => ({ path: `/rooms/${roomId}/messages` }),
  markRead: ([id]: [string] = [] as unknown as [string]) => m({ method: 'POST', path: `/messages/${id}/read` }, { mutating: true }),
  markThreadRead: ([roomId]: [string] = [] as unknown as [string]) =>
    m({ method: 'POST', path: `/rooms/${roomId}/read` }, { mutating: true }),
  acknowledge: ([id]: [string] = [] as unknown as [string]) => m({ method: 'POST', path: `/messages/${id}/acknowledge` }, { mutating: true }),
  reply: ([id, body]: [string, string] = [] as unknown as [string, string]) =>
    m({ method: 'POST', path: `/messages/${id}/replies`, body: { body } }, { mutating: true }),
  create: ([input]: [Parameters<typeof localMessageService.create>[0]] = [] as unknown as [Parameters<typeof localMessageService.create>[0]]) =>
    m({ method: 'POST', path: '/messages', body: input }, { mutating: true }),
});

export const roomService = proxied(localRoomService, {
  list: () => ({ path: '/rooms' }),
  get: ([id]: [string] = [] as unknown as [string]) => ({ path: `/rooms/${id}` }),
});

export const handoffService = proxied(localHandoffService, {
  list: () => ({ path: '/handoffs' }),
});

export const blockerService = proxied(localBlockerService, {
  list: () => ({ path: '/blockers' }),
  resolve: ([id]: [string] = [] as unknown as [string]) => m({ method: 'POST', path: `/blockers/${id}/resolve` }, { mutating: true }),
});

/* --------------------------------------------------------------- approvals */

export const approvalService = proxied(localApprovalService, {
  list: ([filters]: [ApprovalFilters] = [] as unknown as [ApprovalFilters]) => ({
    path: `/approvals${queryString({
      status: filters?.status,
      kind: filters?.kind,
      risk: filters?.risk,
      query: filters?.query,
    })}`,
  }),
  get: ([id]: [string] = [] as unknown as [string]) => ({ path: `/approvals/${id}` }),
  decide: ([id, decision, note]: [string, ApprovalDecision, string?] = [] as unknown as [string, ApprovalDecision, string?]) =>
    m({ method: 'POST', path: `/approvals/${id}/decisions`, body: { decision, note } }, { mutating: true }),
});

/* --------------------------------------------------------------- workflows */

export const workflowService = proxied(localWorkflowService, {
  list: () => ({ path: '/workflows' }),
  get: ([id]: [string] = [] as unknown as [string]) => ({ path: `/workflows/${id}` }),
  create: ([input]: [{ name: string; description?: string }] = [] as unknown as [{ name: string; description?: string }]) =>
    m({ method: 'POST', path: '/workflows', body: input }, { mutating: true }),
  saveDraft: ([id, patch]: [string, WorkflowPatch] = [] as unknown as [string, WorkflowPatch]) =>
    m({ method: 'PATCH', path: `/workflows/${id}`, body: patch }, { mutating: true }),
  validate: ([id]: [string] = [] as unknown as [string]) => ({ method: 'POST', path: `/workflows/${id}/validate` }),
  dryRun: ([id]: [string] = [] as unknown as [string]) => ({ method: 'POST', path: `/workflows/${id}/dry-run` }),
  publish: ([id]: [string] = [] as unknown as [string]) => m({ method: 'POST', path: `/workflows/${id}/publish` }, { mutating: true }),
  setEnabled: ([id, enabled]: [string, boolean] = [] as unknown as [string, boolean]) =>
    m({ method: 'POST', path: `/workflows/${id}/enabled`, body: { enabled } }, { mutating: true }),
  listVersions: ([id]: [string] = [] as unknown as [string]) => ({ path: `/workflows/${id}/versions` }),
  listRuns: ([id]: [string] = [] as unknown as [string]) => ({ path: `/workflows/${id}/runs` }),
});

/* ------------------------------------------------------------ integrations */

export const integrationService = proxied(localIntegrationService, {
  list: ([filters]: [IntegrationFilters] = [] as unknown as [IntegrationFilters]) => ({
    path: `/integrations${queryString({
      category: filters?.category,
      status: filters?.status,
      query: filters?.query,
    })}`,
  }),
  get: ([id]: [string] = [] as unknown as [string]) => ({ path: `/integrations/${id}` }),
  connect: ([id, account, scopes]: [string, string, string[]] = [] as unknown as [string, string, string[]]) =>
    m({ method: 'POST', path: `/integrations/${id}/connect`, body: { account, scopes } }, { mutating: true }),
  disconnect: ([id]: [string] = [] as unknown as [string]) => m({ method: 'POST', path: `/integrations/${id}/disconnect` }, { mutating: true }),
  reauthorize: ([id]: [string] = [] as unknown as [string]) => m({ method: 'POST', path: `/integrations/${id}/reauthorize` }, { mutating: true }),
});

/* --------------------------------------------------------------- knowledge */

export const knowledgeService = proxied(localKnowledgeService, {
  search: ([filters]: [KnowledgeFilters] = [] as unknown as [KnowledgeFilters]) => ({
    path: `/knowledge${queryString({
      q: filters?.q,
      type: filters?.type,
      projectId: filters?.projectId,
      source: filters?.source,
      agent: filters?.agent,
      topic: filters?.topic,
      dateFrom: filters?.dateFrom,
      dateTo: filters?.dateTo,
    })}`,
  }),
  get: ([id]: [string] = [] as unknown as [string]) => ({ path: `/knowledge/${id}` }),
  sources: () => ({ path: '/knowledge/facets', select: (data) => (data as { sources: string[] }).sources }),
  types: () => ({ path: '/knowledge/facets', select: (data) => (data as { types: string[] }).types }),
});

/* ---------------------------------------------------------------- briefing */

export const briefingService = proxied(localBriefingService, {
  get: ([scope, date]: ['daily' | 'weekly', string] = [] as unknown as ['daily' | 'weekly', string]) => ({
    path: `/briefing${queryString({ scope, date })}`,
  }),
  regenerate: () => m({ method: 'POST', path: '/briefing/regenerate' }, { mutating: true }),
});

/* ------------------------------------------------------------ settings etc */

export const dashboardService = proxied(localDashboardService, {
  get: () => ({ path: '/dashboard' }),
  events: () => ({ path: '/events' }),
});

export const settingsService = proxied(localSettingsService, {
  get: () => ({ path: '/settings' }),
  update: ([patch]: [Parameters<typeof localSettingsService.update>[0]] = [] as unknown as [Parameters<typeof localSettingsService.update>[0]]) =>
    m({ method: 'PATCH', path: '/settings', body: patch }, { mutating: true }),
  runBackup: () => m({ method: 'POST', path: '/settings/backup' }, { mutating: true }),
});

export const configService = proxied(localConfigService, {
  exportJson: () => ({ path: '/config/export' }),
  previewImport: ([json]: [string] = [] as unknown as [string]) => ({ method: 'POST', path: '/config/preview-import', body: { json } }),
  applyImport: ([json]: [string] = [] as unknown as [string]) =>
    m({ method: 'POST', path: '/config/apply-import', body: { json } }, { mutating: true }),
  // sampleSchema is a static client-side helper; no remote call exists.
});
