/* Domain models for Zara My Digi.
 * These are client-facing view models, not database rows (Blueprint ch. 12.3).
 * Exact fields are finalized through schema/API design; the mock adapter and a
 * future live adapter must satisfy the same interfaces.
 */

export type Id = string;

export type Theme = 'light' | 'dark';
export type DemoRole = 'founder' | 'viewer';

/* ---------------------------------------------------------------- projects */

export type ProjectStatus = 'on_track' | 'at_risk' | 'blocked' | 'paused' | 'complete';
export type HealthBand = 'good' | 'watch' | 'critical';
export type TaskStatus = 'backlog' | 'ready' | 'in_progress' | 'in_review' | 'blocked' | 'done';
export type PhaseStatus = 'planned' | 'active' | 'complete' | 'at_risk';

export interface RepoRef {
  provider: 'github' | 'gitlab' | 'bitbucket';
  url: string;
  defaultBranch: string;
  lastCommit: string;
  lastCommitAt: string;
}

export interface EnvironmentRef {
  name: string;
  kind: 'staging' | 'production' | 'preview';
  url: string;
  status: 'healthy' | 'degraded' | 'down' | 'not_deployed';
  lastDeployAt: string;
}

export interface ConnectorHealth {
  connectorId: string;
  provider: string;
  status: 'healthy' | 'degraded' | 'stale' | 'offline' | 'not_connected';
  lastSyncAt: string;
  freshnessMinutes: number;
  requiredAction?: string;
}

export interface Project {
  id: Id;
  name: string;
  slug: string;
  summary: string;
  status: ProjectStatus;
  health: HealthBand;
  healthScore: number;
  owner: string;
  cadence: 'daily' | 'weekly' | 'on_demand';
  repo: RepoRef;
  environment: EnvironmentRef;
  connectors: ConnectorHealth[];
  phaseProgress: number; // 0-100
  taskCounts: Record<TaskStatus, number>;
  agentIds: Id[];
  openApprovalIds: Id[];
  blockerCount: number;
  updatedAt: string;
  createdAt: string;
  tags: string[];
}

export interface Phase {
  id: Id;
  projectId: Id;
  name: string;
  objective: string;
  status: PhaseStatus;
  startAt: string;
  endAt: string;
  taskIds: Id[];
}

export interface Task {
  id: Id;
  projectId: Id;
  title: string;
  detail: string;
  status: TaskStatus;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assigneeAgentId?: Id;
  phaseId?: Id;
  dependencyIds: Id[];
  evidenceIds: Id[];
  dueAt: string;
  updatedAt: string;
}

export interface Dependency {
  id: Id;
  projectId: Id;
  fromTaskId: Id;
  toTaskId: Id;
  status: 'satisfied' | 'blocked' | 'open';
  note: string;
  updatedAt: string;
}

export interface EvidenceItem {
  id: Id;
  projectId: Id;
  title: string;
  kind: 'validation' | 'commit' | 'document' | 'test' | 'manual';
  source: string;
  url?: string;
  createdAt: string;
  summary: string;
  taskIds: Id[];
}

export interface ValidationRun {
  id: Id;
  projectId: Id;
  taskId?: Id;
  type: 'build' | 'test' | 'lint' | 'deploy' | 'security';
  status: 'passed' | 'failed' | 'running' | 'skipped';
  startedAt: string;
  durationSeconds: number;
  summary: string;
  agentId?: Id;
}

/* ------------------------------------------------------------------- agents */

export type AgentStatus = 'ACTIVE' | 'IDLE' | 'BLOCKED' | 'WAITING' | 'OFFLINE' | 'UNKNOWN';
export type AgentRole = 'developer' | 'reviewer' | 'manager' | 'content' | 'automation';
export type AgentHost =
  | 'Local CLI bridge'
  | 'GitHub webhook'
  | 'MCP server'
  | 'Desktop extension'
  | 'Manual handoff';

export type AgentCapability =
  | 'status_reporting'
  | 'inbox_polling'
  | 'assignment_delivery'
  | 'progress_streaming'
  | 'cancellation'
  | 'artifact_links'
  | 'verification_evidence';

export interface AgentCapabilityState {
  capability: AgentCapability;
  state: 'supported' | 'unsupported';
  note?: string;
}

export interface AgentMembership {
  projectId: Id;
  role: AgentRole | 'manager';
  scope: string;
  canWrite: boolean;
  writeScopes: string[];
  forbiddenScopes: string[];
}

export interface Agent {
  id: Id;
  name: string;
  handle: string;
  role: AgentRole;
  host: AgentHost;
  status: AgentStatus;
  statusReason?: string;
  heartbeatAt: string;
  heartbeatExpectedMinutes: number;
  currentTaskId?: Id;
  currentAssignment?: string;
  memberships: AgentMembership[];
  capabilities: AgentCapabilityState[];
  allowedWriteScopes: string[];
  forbiddenWriteScopes: string[];
  lastMessageAt?: string;
  createdAt: string;
  sessionRef: string;
  notes: string;
}

export interface AssignmentDraft {
  id: Id;
  projectId: Id;
  agentId: Id;
  taskId: Id;
  title: string;
  rationale: string;
  status: 'draft' | 'proposed' | 'review' | 'approved_local' | 'rejected_local';
  createdAt: string;
  createdBy: string;
  note: string;
}

/* ------------------------------------------------------------------- inbox */

export type MessageCategory = 'message' | 'handoff' | 'blocker' | 'notification' | 'guest_room';

export interface Message {
  id: Id;
  roomId: Id;
  senderId: Id;
  recipientId: Id;
  senderName: string;
  recipientName: string;
  projectId?: Id;
  taskId?: Id;
  category: MessageCategory;
  subject: string;
  body: string;
  createdAt: string;
  read: boolean;
  acknowledged: boolean;
  evidenceIds: Id[];
  replyToId?: Id;
  isAssignment: boolean;
}

export interface GuestRoom {
  id: Id;
  projectId: Id;
  name: string;
  purpose: string;
  participants: Id[];
  messageCount: number;
  lastMessageAt: string;
  unreadCount: number;
}

export interface Handoff {
  id: Id;
  projectId: Id;
  fromAgentId: Id;
  toAgentId: Id;
  taskId: Id;
  summary: string;
  artifacts: string[];
  createdAt: string;
  status: 'open' | 'accepted' | 'closed';
}

export interface Blocker {
  id: Id;
  projectId: Id;
  title: string;
  detail: string;
  raisedBy: Id;
  taskId?: Id;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
}

/* ---------------------------------------------------------------- approvals */

export type ApprovalStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'changes_requested'
  | 'expired'
  | 'cancelled';

export type ApprovalKind =
  | 'assignment'
  | 'scope_change'
  | 'integration_action'
  | 'sensitive_operation'
  | 'workflow_publish'
  | 'data_import';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface ApprovalEvidence {
  id: Id;
  label: string;
  kind: 'document' | 'log' | 'diff' | 'metric' | 'note';
  summary: string;
  createdAt: string;
}

export interface Approval {
  id: Id;
  kind: ApprovalKind;
  title: string;
  exactAction: string;
  requesterId: Id;
  requesterName: string;
  requesterRole: string;
  projectId?: Id;
  targetAgentId?: Id;
  targetIntegrationId?: Id;
  targetEnvironment?: string;
  scope: string[];
  affectedRecords: string[];
  risk: RiskLevel;
  reversibility: 'fully_reversible' | 'partially_reversible' | 'irreversible';
  expectedOutcome: string;
  impact: string;
  evidence: ApprovalEvidence[];
  status: ApprovalStatus;
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
  decidedBy?: string;
  expiresAt: string;
  audit: AuditEntry[];
}

export interface AuditEntry {
  id: Id;
  at: string;
  actor: string;
  action: string;
  detail: string;
}

/* ---------------------------------------------------------------- workflows */

export type WorkflowStatus = 'draft' | 'published' | 'disabled';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type NodeType = 'trigger' | 'action' | 'condition' | 'integration';
export type RunStatus = 'success' | 'failed' | 'running' | 'skipped';

export interface WorkflowField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'boolean' | 'select' | 'json';
  required?: boolean;
  options?: string[];
  help?: string;
}

export interface WorkflowNode {
  id: string;
  type: NodeType;
  label: string;
  config: Record<string, unknown>;
  position: { x: number; y: number };
}

export interface WorkflowEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface Workflow {
  id: Id;
  name: string;
  description: string;
  status: WorkflowStatus;
  trigger: { type: 'webhook' | 'schedule' | 'manual'; method?: HttpMethod; path?: string; cron?: string };
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  inputs: WorkflowField[];
  outputs: WorkflowField[];
  conditions: string[];
  timeoutSeconds: number;
  retry: { attempts: number; backoffSeconds: number; onFailure: 'notify' | 'stop' };
  credentialRef?: string;
  version: number;
  lastRunAt?: string;
  lastRunStatus?: RunStatus;
  runCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowVersion {
  id: Id;
  workflowId: Id;
  version: number;
  note: string;
  createdAt: string;
  author: string;
}

export interface WorkflowRun {
  id: Id;
  workflowId: Id;
  status: RunStatus;
  startedAt: string;
  finishedAt?: string;
  trigger: string;
  correlationId: string;
  summary: string;
  nodeResults: { nodeId: string; status: 'success' | 'failed' | 'skipped'; detail: string }[];
}

/* ---------------------------------------------------------------- integrations */

export type IntegrationStatus = 'connected' | 'needs_attention' | 'disconnected' | 'unavailable';
export type CapabilityMode = 'available' | 'read_only' | 'unavailable';

export interface IntegrationCapability {
  action: string;
  mode: CapabilityMode;
  note?: string;
}

export interface Integration {
  id: Id;
  provider: string;
  providerLabel: string;
  category: 'source_control' | 'storage' | 'spreadsheet' | 'automation' | 'hosting' | 'social';
  account: string;
  projectScope: string[];
  scopes: string[];
  capabilities: IntegrationCapability[];
  status: IntegrationStatus;
  health: 'healthy' | 'degraded' | 'down' | 'not_run';
  lastSyncAt?: string;
  requiredAction?: string;
  rateLimit?: string;
  lastError?: string;
  connectedAt?: string;
  isSimulated: boolean;
}

/* ---------------------------------------------------------------- knowledge */

export type KnowledgeType = 'document' | 'note' | 'decision' | 'resource' | 'evidence';
export type KnowledgeSource = 'github' | 'drive' | 'sheets' | 'n8n' | 'manual' | 'agent';

export interface KnowledgeItem {
  id: Id;
  title: string;
  type: KnowledgeType;
  projectId?: Id;
  source: KnowledgeSource;
  sourceLabel: string;
  owner: string;
  topic: string;
  updatedAt: string;
  freshnessMinutes: number;
  summary: string;
  content: string;
  linkedIds: Id[];
  tags: string[];
  url?: string;
}

/* ---------------------------------------------------------------- briefing */

export interface BriefingItem {
  id: Id;
  label: string;
  detail: string;
  kind: 'completed' | 'verified' | 'assignment' | 'blocker' | 'approval' | 'agent_activity' | 'change' | 'failure' | 'integration' | 'priority';
  projectId?: Id;
  agentId?: Id;
  approvalId?: Id;
  taskId?: Id;
  workflowId?: Id;
  integrationId?: Id;
  href?: string;
}

export interface BriefingRecommendation {
  id: Id;
  text: string;
  rationale: string;
  requiresApproval: boolean;
}

export interface Briefing {
  id: string;
  scope: 'daily' | 'weekly';
  date: string;
  generatedAt: string;
  generatedBy: string;
  simulated: boolean;
  facts: BriefingItem[];
  recommendations: BriefingRecommendation[];
  priorities: string[];
}

/* ---------------------------------------------------------------- events/settings */

export type EventCategory = 'project' | 'agent' | 'approval' | 'workflow' | 'integration' | 'system';
export type EventSeverity = 'info' | 'warning' | 'critical';

export interface AuditEvent {
  id: Id;
  at: string;
  category: EventCategory;
  severity: EventSeverity;
  title: string;
  detail: string;
  actor: string;
  projectId?: Id;
  agentId?: Id;
  workflowId?: Id;
  integrationId?: Id;
}

export interface Settings {
  profile: {
    name: string;
    email: string;
    role: DemoRole;
    timezone: string;
    locale: string;
  };
  preferences: {
    theme: Theme;
    compactDensity: boolean;
    showRelativeTimes: boolean;
    emailDigest: 'off' | 'daily' | 'weekly';
    notifyApprovals: boolean;
    notifyAgentStatus: boolean;
    notifyIntegrationAlerts: boolean;
  };
  session: {
    sessionId: string;
    startedAt: string;
    lastActiveAt: string;
    device: string;
    twoFactor: 'enabled' | 'not_enabled';
  };
  backups: {
    lastBackupAt: string;
    lastBackupStatus: 'success' | 'failed' | 'scheduled';
    schedule: string;
    restoreOutOfScope: boolean;
  };
  health: {
    controlPlane: 'healthy' | 'degraded' | 'offline';
    eventInbox: 'healthy' | 'degraded' | 'offline';
    workflowEngine: 'healthy' | 'degraded' | 'offline' | 'not_running';
    n8nRunning: boolean;
  };
}

export interface WebhookEndpoint {
  id: Id;
  name: string;
  direction: 'inbound' | 'outbound';
  method: HttpMethod;
  path?: string;
  url?: string;
  headers?: Record<string, string>;
  bodyTemplate?: string;
  /** Inbound signing secret: generated server-side, never exposed again. */
  secret?: string;
  /** Outbound auth uses credential references only — never a raw secret. */
  credentialRef?: string;
  retry: { attempts: number; backoffSeconds: number };
  enabled: boolean;
  createdAt: string;
  lastDeliveryAt?: string;
  lastDeliveryStatus?: string;
}

export interface WebhookDelivery {
  id: Id;
  webhookId: Id;
  attempt: number;
  at: string;
  url: string;
  method: HttpMethod;
  httpStatus: number | null;
  durationMs: number;
  ok: boolean;
  responseSnippet?: string;
  error?: string;
  idempotencyKey?: string;
  eventId?: string;
}

export interface DemoState {
  /** Configurable webhook endpoints (Workflow Studio + Integration Hub). */
  webhookEndpoints?: WebhookEndpoint[];
  /** Delivery/ingest history for webhooks. */
  webhookDeliveries?: WebhookDelivery[];
  projects: Project[];
  phases: Phase[];
  tasks: Task[];
  dependencies: Dependency[];
  agents: Agent[];
  assignments: AssignmentDraft[];
  messages: Message[];
  rooms: GuestRoom[];
  handoffs: Handoff[];
  blockers: Blocker[];
  approvals: Approval[];
  workflows: Workflow[];
  workflowVersions: WorkflowVersion[];
  workflowRuns: WorkflowRun[];
  integrations: Integration[];
  knowledge: KnowledgeItem[];
  events: AuditEvent[];
  briefing: Briefing;
  settings: Settings;
  validationRuns: ValidationRun[];
  evidence: EvidenceItem[];
}

export interface ImportPreview {
  valid: boolean;
  errors: string[];
  warnings: string[];
  summary: {
    projects: number;
    agents: number;
    tasks: number;
    approvals: number;
    workflows: number;
    integrations: number;
    knowledge: number;
  };
  detectedVersion: string;
}
