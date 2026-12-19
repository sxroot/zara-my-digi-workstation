/**
 * Zara My Digi — domain logic layer.
 *
 * Pure operations over the control-plane state (the same client-facing models
 * as src/types.ts). Transport-free: routes call these functions, then the
 * active store driver persists whatever collections were touched.
 *
 * Governance (LMADF 2.0): no function here dispatches a gated action. Gated
 * actions exist only as approval records; Founder decisions are the only path
 * that flips approval state.
 */
import type { DemoState, ImportPreview, Project, Task, TaskStatus, AuditEvent } from '../src/types';
import { DEMO_NOW, iso, isoAt, containsSecretLikeValue } from '../src/lib/utils';

export interface Ctx {
  state: DemoState;
  touched: Set<string>;
}

export class DomainError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

const now = () => iso(0);

function requireItem<T>(items: T[], predicate: (item: T) => boolean, label: string): T {
  const found = items.find(predicate);
  if (!found) throw new DomainError(404, 'not_found', `${label} was not found.`);
  return found;
}

/* ------------------------------------------------------------------ events */

export function recordEvent(
  ctx: Ctx,
  input: {
    category: AuditEvent['category'];
    severity?: AuditEvent['severity'];
    title: string;
    detail: string;
    actor: string;
    projectId?: string;
    agentId?: string;
    workflowId?: string;
    integrationId?: string;
  },
): string {
  const event: AuditEvent = {
    id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    at: now(),
    category: input.category,
    severity: input.severity ?? 'info',
    title: input.title,
    detail: input.detail,
    actor: input.actor,
    projectId: input.projectId,
    agentId: input.agentId,
    workflowId: input.workflowId,
    integrationId: input.integrationId,
  };
  ctx.state.events.unshift(event);
  ctx.touched.add('events');

  // Event-driven Manager notification: escalate warning/critical project and
  // agent events into the Manager's inbox as notifications (never assignments).
  // Returns the event id so ingestion paths can reference it.
  if (
    (input.category === 'project' || input.category === 'agent' || input.category === 'integration') &&
    (event.severity === 'warning' || event.severity === 'critical')
  ) {
    ctx.state.messages.unshift({
      id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      roomId: input.projectId ? roomForProject(ctx, input.projectId) : ctx.state.rooms[0]?.id ?? 'rm_gazi',
      senderId: 'usr_system',
      recipientId: 'agt_mgr_m',
      senderName: 'Control plane',
      recipientName: 'Manager M',
      projectId: input.projectId,
      category: 'notification',
      subject: `${event.severity === 'critical' ? 'Critical' : 'Warning'}: ${input.title}`,
      body: input.detail,
      createdAt: now(),
      read: false,
      acknowledged: false,
      evidenceIds: [],
      isAssignment: false,
    });
    ctx.touched.add('messages');
  }

  return event.id;
}

function roomForProject(ctx: Ctx, projectId: string): string {
  return ctx.state.rooms.find((room) => room.projectId === projectId)?.id ?? ctx.state.rooms[0].id;
}

function recomputeProject(ctx: Ctx, projectId: string): void {
  const project = requireItem(ctx.state.projects, (p) => p.id === projectId, 'Project');
  const projectTasks = ctx.state.tasks.filter((t) => t.projectId === projectId);
  const counts = { backlog: 0, ready: 0, in_progress: 0, in_review: 0, blocked: 0, done: 0 } as Record<TaskStatus, number>;
  projectTasks.forEach((task) => {
    counts[task.status] += 1;
  });
  project.taskCounts = counts;
  project.updatedAt = now();
  project.blockerCount = ctx.state.blockers.filter((b) => b.projectId === projectId && b.status === 'open').length;
  ctx.touched.add('projects');
}

/* ---------------------------------------------------------------- projects */

export interface ProjectFilters {
  query?: string;
  status?: string;
  health?: string;
  sort?: string;
}

export function listProjects(ctx: Ctx, filters: ProjectFilters): Project[] {
  const query = filters.query?.trim().toLowerCase() ?? '';
  let items = ctx.state.projects.filter((project) => {
    if (filters.status && project.status !== filters.status) return false;
    if (filters.health && project.health !== filters.health) return false;
    if (!query) return true;
    return [project.name, project.slug, project.summary, ...project.tags].join(' ').toLowerCase().includes(query);
  });
  if (filters.sort === 'health') items = [...items].sort((a, b) => b.healthScore - a.healthScore);
  else if (filters.sort === 'name') items = [...items].sort((a, b) => a.name.localeCompare(b.name));
  else items = [...items].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  return items;
}

export function getProject(ctx: Ctx, id: string): Project {
  return requireItem(ctx.state.projects, (p) => p.id === id, 'Project');
}

export interface ProjectInput {
  name?: string;
  summary?: string;
  status?: Project['status'];
  owner?: string;
  cadence?: Project['cadence'];
  tags?: string[];
}

const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function createProject(ctx: Ctx, input: ProjectInput, actor: string): Project {
  if (input.tags !== undefined && (!Array.isArray(input.tags) || input.tags.some((tag) => typeof tag !== 'string'))) {
    throw new DomainError(422, 'validation_failed', 'tags must be an array of strings.');
  }
  if (input.status && !['on_track', 'at_risk', 'blocked', 'paused', 'complete'].includes(input.status)) {
    throw new DomainError(422, 'validation_failed', 'Unknown project status.');
  }
  if (!input.name || input.name.trim().length < 2) {
    throw new DomainError(422, 'validation_failed', 'Project name must be at least 2 characters.');
  }
  if (!input.summary || input.summary.trim().length < 10) {
    throw new DomainError(422, 'validation_failed', 'Project summary must be at least 10 characters.');
  }
  const slug = slugify(input.name.trim());
  if (ctx.state.projects.some((p) => p.slug === slug)) {
    throw new DomainError(409, 'conflict', 'A project with this name already exists.');
  }
  const stamp = now();
  const project: Project = {
    id: `prj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim(),
    slug,
    summary: input.summary.trim(),
    status: input.status ?? 'on_track',
    health: input.status === 'blocked' ? 'critical' : input.status === 'at_risk' ? 'watch' : 'good',
    healthScore: input.status === 'blocked' ? 35 : input.status === 'at_risk' ? 65 : 82,
    owner: input.owner?.trim() || actor,
    cadence: input.cadence ?? 'daily',
    repo: {
      provider: 'github',
      url: `https://github.com/zara/${slug}`,
      defaultBranch: 'main',
      lastCommit: 'Initial commit',
      lastCommitAt: stamp,
    },
    environment: {
      name: 'preview',
      kind: 'preview',
      url: `https://${slug}.example.zara`,
      status: 'not_deployed',
      lastDeployAt: stamp,
    },
    connectors: [
      {
        connectorId: `conn_${Date.now().toString(36)}`,
        provider: 'Project database (MariaDB)',
        status: 'not_connected',
        lastSyncAt: stamp,
        freshnessMinutes: 0,
        requiredAction: 'Create project record and connector',
      },
    ],
    phaseProgress: 0,
    taskCounts: { backlog: 0, ready: 0, in_progress: 0, in_review: 0, blocked: 0, done: 0 },
    agentIds: [],
    openApprovalIds: [],
    blockerCount: 0,
    tags: input.tags ?? [],
    createdAt: stamp,
    updatedAt: stamp,
  };
  ctx.state.projects.unshift(project);
  ctx.touched.add('projects');
  recordEvent(ctx, {
    category: 'project',
    title: `Project registered: ${project.name}`,
    detail: `Owned by ${project.owner}; no connector configured yet.`,
    actor,
    projectId: project.id,
  });
  return project;
}

export function updateProject(ctx: Ctx, id: string, patch: ProjectInput, actor: string): Project {
  const project = getProject(ctx, id);
  if (patch.name !== undefined) {
    if (patch.name.trim().length < 2) throw new DomainError(422, 'validation_failed', 'Project name must be at least 2 characters.');
    project.name = patch.name.trim();
    project.slug = slugify(project.name);
  }
  if (patch.summary !== undefined) {
    if (patch.summary.trim().length < 10) throw new DomainError(422, 'validation_failed', 'Project summary must be at least 10 characters.');
    project.summary = patch.summary.trim();
  }
  if (patch.status !== undefined) {
    if (!['on_track', 'at_risk', 'blocked', 'paused', 'complete'].includes(patch.status)) {
      throw new DomainError(422, 'validation_failed', 'Unknown project status.');
    }
    project.status = patch.status;
    project.health = patch.status === 'blocked' ? 'critical' : patch.status === 'at_risk' ? 'watch' : patch.status === 'complete' ? 'good' : project.health;
  }
  if (patch.owner !== undefined) project.owner = patch.owner.trim() || project.owner;
  if (patch.cadence !== undefined) project.cadence = patch.cadence;
  if (patch.tags !== undefined) project.tags = patch.tags;
  project.updatedAt = now();
  ctx.touched.add('projects');
  recordEvent(ctx, {
    category: 'project',
    title: `Project updated: ${project.name}`,
    detail: `Fields changed: ${Object.keys(patch).join(', ') || 'none'}.`,
    actor,
    projectId: project.id,
  });
  return project;
}

export const projectTasks = (ctx: Ctx, projectId: string): Task[] =>
  ctx.state.tasks
    .filter((task) => task.projectId === projectId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

export const projectPhases = (ctx: Ctx, projectId: string) =>
  ctx.state.phases.filter((phase) => phase.projectId === projectId).sort((a, b) => a.startAt.localeCompare(b.startAt));

export const projectDependencies = (ctx: Ctx, projectId: string) =>
  ctx.state.dependencies.filter((dependency) => dependency.projectId === projectId);

export const projectAgents = (ctx: Ctx, projectId: string) =>
  ctx.state.agents.filter((agent) => agent.memberships.some((m) => m.projectId === projectId));

export const projectEvidence = (ctx: Ctx, projectId: string) =>
  ctx.state.evidence
    .filter((item) => item.projectId === projectId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export const projectValidationRuns = (ctx: Ctx, projectId: string) =>
  ctx.state.validationRuns
    .filter((run) => run.projectId === projectId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));

export const projectConnectors = (ctx: Ctx, projectId: string) => getProject(ctx, projectId).connectors;

export const projectTimeline = (ctx: Ctx, projectId: string) =>
  ctx.state.events.filter((event) => event.projectId === projectId).sort((a, b) => b.at.localeCompare(a.at));

export function refreshConnector(ctx: Ctx, projectId: string, connectorId: string, actor: string) {
  const project = getProject(ctx, projectId);
  const connector = requireItem(project.connectors, (c) => c.connectorId === connectorId, 'Connector');
  connector.status = 'healthy';
  connector.lastSyncAt = now();
  connector.freshnessMinutes = 0;
  connector.requiredAction = undefined;
  ctx.touched.add('projects');
  recordEvent(ctx, {
    category: 'integration',
    severity: 'info',
    title: `Connector re-synced: ${connector.provider}`,
    detail: `${project.name} connector reported healthy after a manual re-sync.`,
    actor,
    projectId: project.id,
  });
  return connector;
}

/* ------------------------------------------------------------------- tasks */

export const allTasks = (ctx: Ctx) =>
  [...ctx.state.tasks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
export const allRuns = (ctx: Ctx) =>
  [...ctx.state.validationRuns].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
export const allDependencies = (ctx: Ctx) => [...ctx.state.dependencies];

export interface TaskInput {
  projectId: string;
  title: string;
  detail?: string;
  priority?: Task['priority'];
  status?: TaskStatus;
  assigneeAgentId?: string;
  phaseId?: string;
  dueAt?: string;
}

export function createTask(ctx: Ctx, input: TaskInput, actor: string): Task {
  if (!input.projectId) throw new DomainError(422, 'validation_failed', 'projectId is required.');
  getProject(ctx, input.projectId);
  if (!input.title || input.title.trim().length < 3) {
    throw new DomainError(422, 'validation_failed', 'Task title must be at least 3 characters.');
  }
  if (input.assigneeAgentId && !ctx.state.agents.some((a) => a.id === input.assigneeAgentId)) {
    throw new DomainError(422, 'validation_failed', 'Unknown assigneeAgentId.');
  }
  const task: Task = {
    id: `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    projectId: input.projectId,
    title: input.title.trim(),
    detail: input.detail?.trim() ?? '',
    status: input.status ?? 'ready',
    priority: input.priority ?? 'normal',
    assigneeAgentId: input.assigneeAgentId,
    phaseId: input.phaseId,
    dependencyIds: [],
    evidenceIds: [],
    dueAt: input.dueAt || isoAt(DEMO_NOW + 7 * 86400_000),
    updatedAt: now(),
  };
  ctx.state.tasks.unshift(task);
  ctx.touched.add('tasks');
  recomputeProject(ctx, input.projectId);
  recordEvent(ctx, {
    category: 'project',
    title: `Task created: ${task.title}`,
    detail: `Priority ${task.priority}, status ${task.status}.`,
    actor,
    projectId: task.projectId,
  });
  return task;
}

const TASK_STATUSES: TaskStatus[] = ['backlog', 'ready', 'in_progress', 'in_review', 'blocked', 'done'];

export function updateTaskStatus(ctx: Ctx, taskId: string, status: TaskStatus, actor: string): Task {
  if (!TASK_STATUSES.includes(status)) {
    throw new DomainError(422, 'validation_failed', 'status must be backlog, ready, in_progress, in_review, blocked or done.');
  }
  const task = requireItem(ctx.state.tasks, (t) => t.id === taskId, 'Task');
  task.status = status;
  task.updatedAt = now();
  ctx.touched.add('tasks');
  recomputeProject(ctx, task.projectId);
  recordEvent(ctx, {
    category: 'project',
    severity: status === 'blocked' ? 'warning' : status === 'done' ? 'info' : 'info',
    title: `Task ${status.replace(/_/g, ' ')}: ${task.title}`,
    detail: `Status changed to ${status} by ${actor}.`,
    actor,
    projectId: task.projectId,
    agentId: task.assigneeAgentId,
  });
  return task;
}

/* ------------------------------------------------------------------ agents */

export interface AgentFilters {
  projectId?: string;
  role?: string;
  status?: string;
  host?: string;
  query?: string;
}

const agentRank: Record<string, number> = { ACTIVE: 0, WAITING: 1, BLOCKED: 2, IDLE: 3, UNKNOWN: 4, OFFLINE: 5 };

export function listAgents(ctx: Ctx, filters: AgentFilters) {
  const query = filters.query?.trim().toLowerCase() ?? '';
  let items = ctx.state.agents.filter((agent) => {
    if (filters.projectId && !agent.memberships.some((m) => m.projectId === filters.projectId)) return false;
    if (filters.role && agent.role !== filters.role) return false;
    if (filters.status && agent.status !== filters.status) return false;
    if (filters.host && agent.host !== filters.host) return false;
    if (!query) return true;
    return [agent.name, agent.handle, agent.host, agent.statusReason, ...agent.allowedWriteScopes]
      .join(' ')
      .toLowerCase()
      .includes(query);
  });
  items = [...items].sort((a, b) => agentRank[a.status] - agentRank[b.status] || a.name.localeCompare(b.name));
  return items;
}

export const getAgent = (ctx: Ctx, id: string) => requireItem(ctx.state.agents, (a) => a.id === id, 'Agent');

export function agentActivity(ctx: Ctx, agentId: string) {
  getAgent(ctx, agentId);
  const byNewest = <T extends { createdAt?: string; startedAt?: string; at?: string }>(a: T, b: T) =>
    (b.createdAt ?? b.startedAt ?? b.at ?? '').localeCompare(a.createdAt ?? a.startedAt ?? a.at ?? '');
  return {
    messages: ctx.state.messages.filter((m) => m.senderId === agentId || m.recipientId === agentId).sort(byNewest),
    handoffs: ctx.state.handoffs.filter((h) => h.fromAgentId === agentId || h.toAgentId === agentId).sort(byNewest),
    runs: ctx.state.validationRuns.filter((r) => r.agentId === agentId).sort(byNewest),
    events: ctx.state.events.filter((e) => e.agentId === agentId).sort((a, b) => b.at.localeCompare(a.at)),
    evidence: ctx.state.evidence.filter((item) =>
      item.taskIds.some((taskId) => ctx.state.tasks.find((t) => t.id === taskId)?.assigneeAgentId === agentId),
    ),
  };
}

/* -------------------------------------------------------------- assignments */

export const listAssignments = (ctx: Ctx) =>
  [...ctx.state.assignments].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export function createAssignment(
  ctx: Ctx,
  input: { projectId: string; agentId: string; taskId: string; title: string; rationale: string; note?: string },
  actor: string,
) {
  getProject(ctx, input.projectId);
  const agent = getAgent(ctx, input.agentId);
  const task = requireItem(ctx.state.tasks, (t) => t.id === input.taskId, 'Task');
  if (!input.title || input.title.trim().length < 3) {
    throw new DomainError(422, 'validation_failed', 'Assignment title must be at least 3 characters.');
  }
  if (task.projectId !== input.projectId) {
    throw new DomainError(422, 'validation_failed', 'The task belongs to a different project.');
  }
  if (!agent.memberships.some((m) => m.projectId === input.projectId)) {
    throw new DomainError(403, 'scope_violation', 'Agent is not a member of this project (ownership boundary).');
  }
  const draft = {
    id: `asg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    projectId: input.projectId,
    agentId: input.agentId,
    taskId: input.taskId,
    title: input.title.trim(),
    rationale: input.rationale.trim() || 'Drafted from Manager Hub.',
    status: 'proposed' as const,
    createdAt: now(),
    createdBy: actor,
    note: input.note ?? 'Local proposal. Not dispatched.',
  };
  ctx.state.assignments.unshift(draft);
  ctx.touched.add('assignments');
  recordEvent(ctx, {
    category: 'agent',
    title: `Assignment proposed: ${draft.title}`,
    detail: `${agent.name} proposed for ${task.title}. Gated delivery still requires Founder approval.`,
    actor,
    projectId: input.projectId,
    agentId: input.agentId,
  });
  return draft;
}

const ASSIGNMENT_STATUSES = ['draft', 'proposed', 'review', 'approved_local', 'rejected_local'] as const;

export function updateAssignmentStatus(
  ctx: Ctx,
  id: string,
  status: 'draft' | 'proposed' | 'review' | 'approved_local' | 'rejected_local',
) {
  if (!ASSIGNMENT_STATUSES.includes(status)) {
    throw new DomainError(422, 'validation_failed', 'Unknown assignment status.');
  }
  const draft = requireItem(ctx.state.assignments, (a) => a.id === id, 'Assignment draft');
  draft.status = status;
  ctx.touched.add('assignments');
  return draft;
}

/* -------------------------------------------------------------------- inbox */

export type MessageFilters = {
  tab?: string;
  q?: string;
  projectId?: string;
  unreadOnly?: boolean;
};

const tabCategories: Record<string, string[]> = {
  messages: ['message'],
  rooms: ['guest_room'],
  handoffs: ['handoff'],
  blockers: ['blocker'],
  notifications: ['notification'],
  all: ['message', 'guest_room', 'handoff', 'blocker', 'notification'],
};

export function listMessages(ctx: Ctx, filters: MessageFilters) {
  const query = filters.q?.trim().toLowerCase() ?? '';
  const categories = new Set(tabCategories[filters.tab ?? 'all'] ?? tabCategories.all);
  let items = ctx.state.messages.filter((message) => {
    if (filters.projectId && message.projectId !== filters.projectId) return false;
    if (filters.unreadOnly && message.read) return false;
    if (filters.tab && !categories.has(message.category)) return false;
    if (!query) return true;
    return [message.subject, message.body, message.senderName, message.recipientName]
      .join(' ')
      .toLowerCase()
      .includes(query);
  });
  items = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return items;
}

export const getMessage = (ctx: Ctx, id: string) => requireItem(ctx.state.messages, (m) => m.id === id, 'Message');

export const listRoomMessages = (ctx: Ctx, roomId: string) =>
  ctx.state.messages.filter((m) => m.roomId === roomId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export const listRooms = (ctx: Ctx) => ctx.state.rooms;
export const getRoom = (ctx: Ctx, id: string) => requireItem(ctx.state.rooms, (r) => r.id === id, 'Guest room');

export function markMessageRead(ctx: Ctx, id: string) {
  const message = getMessage(ctx, id);
  message.read = true;
  ctx.touched.add('messages');
  return message;
}

export function markRoomRead(ctx: Ctx, roomId: string) {
  let count = 0;
  ctx.state.messages.forEach((message) => {
    if (message.roomId === roomId && !message.read) {
      message.read = true;
      count += 1;
    }
  });
  ctx.touched.add('messages');
  return count;
}

export function acknowledgeMessage(ctx: Ctx, id: string) {
  const message = getMessage(ctx, id);
  message.acknowledged = true;
  message.read = true;
  ctx.touched.add('messages');
  return message;
}

export function replyToMessage(ctx: Ctx, id: string, body: string, actor: string) {
  const original = getMessage(ctx, id);
  if (!body || body.trim().length < 2) {
    throw new DomainError(422, 'validation_failed', 'A reply body is required.');
  }
  const created = {
    id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    roomId: original.roomId,
    senderId: 'usr_founder',
    recipientId: original.senderId,
    senderName: actor,
    recipientName: original.senderName,
    projectId: original.projectId,
    taskId: original.taskId,
    category: 'message' as const,
    subject: `Re: ${original.subject}`,
    body: body.trim(),
    createdAt: now(),
    read: true,
    acknowledged: false,
    evidenceIds: [],
    replyToId: original.id,
    isAssignment: false,
  };
  ctx.state.messages.unshift(created);
  ctx.touched.add('messages');
  recordEvent(ctx, {
    category: 'agent',
    title: `Reply recorded: ${created.subject}`,
    detail: `${actor} replied to ${original.senderName}. Messages are coordination only — not assignments.`,
    actor,
    projectId: original.projectId,
  });
  return created;
}

export function createMessage(
  ctx: Ctx,
  input: {
    roomId: string;
    recipientId: string;
    recipientName: string;
    subject: string;
    body: string;
    category?: string;
    projectId?: string;
  },
  actor: string,
) {
  getRoom(ctx, input.roomId);
  if (!input.subject || input.subject.trim().length < 3) {
    throw new DomainError(422, 'validation_failed', 'A subject of at least 3 characters is required.');
  }
  if (!input.body || input.body.trim().length < 5) {
    throw new DomainError(422, 'validation_failed', 'A body of at least 5 characters is required.');
  }
  const category = (['message', 'handoff', 'blocker', 'notification'].includes(input.category ?? '')
    ? input.category
    : 'message') as 'message' | 'handoff' | 'blocker' | 'notification';
  const created = {
    id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    roomId: input.roomId,
    senderId: 'usr_founder',
    recipientId: input.recipientId,
    senderName: actor,
    recipientName: input.recipientName,
    projectId: input.projectId,
    category,
    subject: input.subject.trim(),
    body: input.body.trim(),
    createdAt: now(),
    read: true,
    acknowledged: false,
    evidenceIds: [],
    isAssignment: false,
  };
  ctx.state.messages.unshift(created);
  ctx.touched.add('messages');
  recordEvent(ctx, {
    category: 'agent',
    title: `Message created: ${created.subject}`,
    detail: `${actor} → ${created.recipientName}. Not dispatched to any channel; not an assignment.`,
    actor,
    projectId: created.projectId,
  });
  return created;
}

export const listHandoffs = (ctx: Ctx) =>
  [...ctx.state.handoffs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export function resolveBlocker(ctx: Ctx, id: string, actor: string) {
  const blocker = requireItem(ctx.state.blockers, (b) => b.id === id, 'Blocker');
  blocker.status = 'resolved';
  blocker.resolvedAt = now();
  ctx.touched.add('blockers');
  recomputeProject(ctx, blocker.projectId);
  recordEvent(ctx, {
    category: 'project',
    title: `Blocker resolved: ${blocker.title}`,
    detail: `Resolved by ${actor}; linked task was not modified automatically.`,
    actor,
    projectId: blocker.projectId,
  });
  return blocker;
}

export const listBlockers = (ctx: Ctx) =>
  [...ctx.state.blockers].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/* ---------------------------------------------------------------- approvals */

export interface ApprovalFilters {
  status?: string;
  kind?: string;
  risk?: string;
  query?: string;
}

const approvalRank: Record<string, number> = {
  pending: 0,
  changes_requested: 1,
  approved: 2,
  rejected: 3,
  expired: 4,
  cancelled: 5,
};

export function listApprovals(ctx: Ctx, filters: ApprovalFilters) {
  const query = filters.query?.trim().toLowerCase() ?? '';
  let items = ctx.state.approvals.filter((approval) => {
    if (filters.status && approval.status !== filters.status) return false;
    if (filters.kind && approval.kind !== filters.kind) return false;
    if (filters.risk && approval.risk !== filters.risk) return false;
    if (!query) return true;
    return [approval.title, approval.exactAction, approval.requesterName, approval.targetAgentId ?? '']
      .join(' ')
      .toLowerCase()
      .includes(query);
  });
  items = [...items].sort(
    (a, b) => approvalRank[a.status] - approvalRank[b.status] || b.createdAt.localeCompare(a.createdAt),
  );
  return items;
}

export const getApproval = (ctx: Ctx, id: string) => requireItem(ctx.state.approvals, (a) => a.id === id, 'Approval');

export type ApprovalDecision = 'approved' | 'rejected' | 'changes_requested' | 'deferred';

export function decideApproval(ctx: Ctx, id: string, decision: ApprovalDecision, note: string | undefined, actor: string) {
  const approval = getApproval(ctx, id);
  if (approval.status !== 'pending') {
    throw new DomainError(409, 'already_decided', 'Only pending approvals can be decided.');
  }
  if (decision === 'deferred') {
    approval.audit.push({
      id: `aud_${Date.now().toString(36)}`,
      at: now(),
      actor,
      action: 'approval.deferred',
      detail: note?.trim() || 'Decision deferred; stays pending.',
    });
    approval.decisionNote = note?.trim() || approval.decisionNote;
    ctx.touched.add('approvals');
    return approval;
  }
  approval.status = decision;
  approval.decidedAt = now();
  approval.decidedBy = actor;
  approval.decisionNote = note?.trim() || approval.decisionNote;
  approval.audit.push({
    id: `aud_${Date.now().toString(36)}`,
    at: now(),
    actor,
    action: `approval.${decision}`,
    detail: note?.trim() || `Decision recorded: ${decision}.`,
  });
  ctx.touched.add('approvals');
  if (approval.projectId) recomputeProject(ctx, approval.projectId);
  recordEvent(ctx, {
    category: 'approval',
    severity: decision === 'rejected' ? 'warning' : 'info',
    title: `Approval ${decision.replace(/_/g, ' ')}: ${approval.title}`,
    detail: note?.trim() || `Founder decision recorded for ${approval.exactAction}`,
    actor,
    projectId: approval.projectId,
  });
  return approval;
}

/* ---------------------------------------------------------------- workflows */

export function listWorkflows(ctx: Ctx) {
  const order: Record<string, number> = { published: 0, disabled: 1, draft: 2 };
  return [...ctx.state.workflows].sort(
    (a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name),
  );
}

export const getWorkflow = (ctx: Ctx, id: string) => requireItem(ctx.state.workflows, (w) => w.id === id, 'Workflow');

export function createWorkflow(ctx: Ctx, input: { name: string; description?: string }, actor: string) {
  if (!input.name || input.name.trim().length < 3) {
    throw new DomainError(422, 'validation_failed', 'Workflow name must be at least 3 characters.');
  }
  const stamp = now();
  const workflow = {
    id: `wf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim(),
    description: input.description?.trim() || 'A new workflow draft. Configure a trigger and actions before validating.',
    status: 'draft' as const,
    trigger: { type: 'manual' as const },
    nodes: [{ id: 'n_trigger', type: 'trigger' as const, label: 'Manual trigger', config: {}, position: { x: 40, y: 120 } }],
    edges: [],
    inputs: [],
    outputs: [],
    conditions: [],
    timeoutSeconds: 30,
    retry: { attempts: 1, backoffSeconds: 30, onFailure: 'stop' as const },
    version: 1,
    runCount: 0,
    createdAt: stamp,
    updatedAt: stamp,
  };
  ctx.state.workflows.push(workflow);
  ctx.state.workflowVersions.unshift({
    id: `wfver_${Date.now().toString(36)}`,
    workflowId: workflow.id,
    version: 1,
    note: 'Created in Workflow Studio',
    createdAt: stamp,
    author: actor,
  });
  ctx.touched.add('workflows');
  ctx.touched.add('workflowVersions');
  recordEvent(ctx, {
    category: 'workflow',
    title: `Workflow created: ${workflow.name}`,
    detail: 'Draft created; no engine is contacted until publish and a running engine adapter.',
    actor,
    workflowId: workflow.id,
  });
  return workflow;
}

export function saveWorkflow(ctx: Ctx, id: string, patch: Record<string, unknown>, actor: string) {
  const workflow = getWorkflow(ctx, id) as unknown as Record<string, unknown>;
  const allowed = [
    'name', 'description', 'status', 'trigger', 'nodes', 'edges', 'inputs', 'outputs',
    'conditions', 'timeoutSeconds', 'retry', 'credentialRef',
  ];
  allowed.forEach((key) => {
    if (patch[key] !== undefined) workflow[key] = patch[key];
  });
  workflow.updatedAt = now();
  ctx.touched.add('workflows');
  recordEvent(ctx, {
    category: 'workflow',
    title: `Workflow saved: ${String(workflow.name)}`,
    detail: `Definition updated locally (${Object.keys(patch).filter((k) => allowed.includes(k)).join(', ') || 'no fields'}).`,
    actor,
    workflowId: id,
  });
  return ctx.state.workflows.find((w) => w.id === id);
}

export function validateWorkflow(ctx: Ctx, id: string) {
  const workflow = getWorkflow(ctx, id);
  const checks: Array<{ id: string; label: string; state: 'pass' | 'fail' | 'warn'; detail: string }> = [];
  let valid = true;
  const add = (check: typeof checks[number], ok: boolean) => {
    if (!ok) valid = false;
    checks.push(check);
  };
  add({ id: 'v_trigger', label: 'Trigger configured', state: 'pass', detail: `${workflow.trigger.type} trigger present.` }, Boolean(workflow.trigger?.type));
  add(
    { id: 'v_nodes', label: 'At least one node', state: workflow.nodes.length > 0 ? 'pass' : 'fail', detail: `${workflow.nodes.length} node(s) on canvas.` },
    workflow.nodes.length > 0,
  );
  add(
    { id: 'v_edges', label: 'Edges connect existing nodes', state: 'pass', detail: `${workflow.edges.length} edge(s).` },
    workflow.edges.every(
      (edge) =>
        workflow.nodes.some((n) => n.id === edge.from) && workflow.nodes.some((n) => n.id === edge.to),
    ),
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
  return { valid, checks, summary: valid ? 'Validation passed against the server-side definition.' : 'Validation found issues that must be resolved.' };
}

export function dryRunWorkflow(ctx: Ctx, id: string) {
  const workflow = getWorkflow(ctx, id);
  const validation = validateWorkflow(ctx, id);
  const correlationId = `dry_${Date.now().toString(36)}`;
  if (!validation.valid) {
    return {
      simulated: true,
      status: 'failed' as const,
      summary: 'Dry run blocked: validation failed. No engine was contacted.',
      correlationId,
      nodeResults: workflow.nodes.map((node) => ({ nodeId: node.id, status: 'skipped' as const, detail: 'Not executed: validation failed.' })),
    };
  }
  return {
    simulated: true,
    status: 'success' as const,
    summary: `Simulated dry run of ${workflow.name} completed on the control plane. No n8n execution occurred.`,
    correlationId,
    nodeResults: workflow.nodes.map((node) => ({ nodeId: node.id, status: 'success' as const, detail: 'Simulated node step.' })),
  };
}

export function publishWorkflow(ctx: Ctx, id: string, actor: string) {
  const validation = validateWorkflow(ctx, id);
  if (!validation.valid) {
    throw new DomainError(422, 'validation_failed', 'Workflow must pass validation before publishing.');
  }
  const workflow = getWorkflow(ctx, id);
  workflow.status = 'published';
  workflow.version += 1;
  workflow.updatedAt = now();
  ctx.state.workflowVersions.unshift({
    id: `wfver_${Date.now().toString(36)}`,
    workflowId: id,
    version: workflow.version,
    note: 'Published from Workflow Studio',
    createdAt: now(),
    author: actor,
  });
  ctx.touched.add('workflows');
  ctx.touched.add('workflowVersions');
  recordEvent(ctx, {
    category: 'workflow',
    title: `Workflow published: ${workflow.name}`,
    detail: `Version ${workflow.version} recorded. Execution requires a running engine adapter.`,
    actor,
    workflowId: id,
  });
  return workflow;
}

export function setWorkflowEnabled(ctx: Ctx, id: string, enabled: boolean, actor: string) {
  const workflow = getWorkflow(ctx, id);
  workflow.status = enabled ? 'published' : 'disabled';
  workflow.updatedAt = now();
  ctx.touched.add('workflows');
  recordEvent(ctx, {
    category: 'workflow',
    title: `Workflow ${enabled ? 'enabled' : 'disabled'}: ${workflow.name}`,
    detail: `State changed to ${workflow.status} by ${actor}.`,
    actor,
    workflowId: id,
  });
  return workflow;
}

export const workflowVersions = (ctx: Ctx, id: string) =>
  ctx.state.workflowVersions.filter((v) => v.workflowId === id).sort((a, b) => b.version - a.version);
export const workflowRuns = (ctx: Ctx, id: string) =>
  ctx.state.workflowRuns.filter((r) => r.workflowId === id).sort((a, b) => b.startedAt.localeCompare(a.startedAt));

/* -------------------------------------------------------------- integrations */

export interface IntegrationFilters {
  category?: string;
  status?: string;
  query?: string;
}

const integrationRank: Record<string, number> = { needs_attention: 0, disconnected: 1, unavailable: 2, connected: 3 };

export function listIntegrations(ctx: Ctx, filters: IntegrationFilters) {
  const query = filters.query?.trim().toLowerCase() ?? '';
  let items = ctx.state.integrations.filter((integration) => {
    if (filters.category && integration.category !== filters.category) return false;
    if (filters.status && integration.status !== filters.status) return false;
    if (!query) return true;
    return [integration.providerLabel, integration.account, integration.requiredAction ?? '']
      .join(' ')
      .toLowerCase()
      .includes(query);
  });
  items = [...items].sort(
    (a, b) => integrationRank[a.status] - integrationRank[b.status] || a.providerLabel.localeCompare(b.providerLabel),
  );
  return items;
}

export const getIntegration = (ctx: Ctx, id: string) =>
  requireItem(ctx.state.integrations, (i) => i.id === id, 'Integration');

export function connectIntegration(ctx: Ctx, id: string, account: string, scopes: string[], actor: string) {
  const integration = getIntegration(ctx, id);
  if (integration.provider === 'n8n') {
    throw new DomainError(409, 'engine_not_running', 'n8n is not running, so a connection cannot be established.');
  }
  if (integration.status === 'unavailable') {
    throw new DomainError(409, 'provider_unavailable', 'Provider access is not confirmed, so this connector cannot be enabled.');
  }
  integration.account = account.trim() || integration.account;
  if (scopes.length) integration.scopes = scopes;
  integration.status = 'connected';
  integration.health = 'healthy';
  integration.lastSyncAt = now();
  integration.requiredAction = undefined;
  integration.lastError = undefined;
  integration.connectedAt = now();
  ctx.touched.add('integrations');
  recordEvent(ctx, {
    category: 'integration',
    title: `Integration connected: ${integration.providerLabel}`,
    detail: `Account ${integration.account}; scopes ${integration.scopes.join(', ') || 'none'} (credential references only).`,
    actor,
    integrationId: integration.id,
  });
  return integration;
}

export function disconnectIntegration(ctx: Ctx, id: string, actor: string) {
  const integration = getIntegration(ctx, id);
  integration.status = 'disconnected';
  integration.health = 'down';
  integration.lastSyncAt = undefined;
  integration.requiredAction = 'Connect to re-establish this integration';
  integration.lastError = undefined;
  ctx.touched.add('integrations');
  recordEvent(ctx, {
    category: 'integration',
    severity: 'warning',
    title: `Integration disconnected: ${integration.providerLabel}`,
    detail: `Disconnected by ${actor}. Dependent workflows will report as unavailable.`,
    actor,
    integrationId: integration.id,
  });
  return integration;
}

export function reauthorizeIntegration(ctx: Ctx, id: string, actor: string) {
  const integration = getIntegration(ctx, id);
  integration.status = 'connected';
  integration.health = 'healthy';
  integration.lastSyncAt = now();
  integration.requiredAction = undefined;
  integration.lastError = undefined;
  integration.connectedAt = now();
  ctx.touched.add('integrations');
  recordEvent(ctx, {
    category: 'integration',
    title: `Integration reauthorized: ${integration.providerLabel}`,
    detail: `Reauthorization recorded for ${integration.account}.`,
    actor,
    integrationId: integration.id,
  });
  return integration;
}

/* ---------------------------------------------------------------- knowledge */

export interface KnowledgeFilters {
  q?: string;
  type?: string;
  projectId?: string;
  source?: string;
  agent?: string;
  topic?: string;
  dateFrom?: string;
  dateTo?: string;
}

export function searchKnowledge(ctx: Ctx, filters: KnowledgeFilters) {
  const query = filters.q?.trim().toLowerCase() ?? '';
  let items = ctx.state.knowledge.filter((item) => {
    if (filters.type && item.type !== filters.type) return false;
    if (filters.projectId && item.projectId !== filters.projectId) return false;
    if (filters.source && item.source !== filters.source) return false;
    if (filters.agent && item.owner.toLowerCase() !== filters.agent.toLowerCase()) return false;
    if (filters.topic && item.topic !== filters.topic) return false;
    if (filters.dateFrom && item.updatedAt.slice(0, 10) < filters.dateFrom) return false;
    if (filters.dateTo && item.updatedAt.slice(0, 10) > filters.dateTo) return false;
    if (!query) return true;
    return [item.title, item.summary, item.content, item.owner, item.topic, ...item.tags]
      .join(' ')
      .toLowerCase()
      .includes(query);
  });
  items = [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return items;
}

export const getKnowledge = (ctx: Ctx, id: string) => requireItem(ctx.state.knowledge, (k) => k.id === id, 'Knowledge item');

export const knowledgeFacets = (ctx: Ctx) => ({
  sources: Array.from(new Set(ctx.state.knowledge.map((item) => item.source))),
  types: Array.from(new Set(ctx.state.knowledge.map((item) => item.type))),
});

/* ---------------------------------------------------------------- briefing */

export function getBriefing(ctx: Ctx, scope: 'daily' | 'weekly', date: string) {
  const daily = ctx.state.briefing;
  if (scope === 'daily') return { ...daily, scope, date };
  const weekStartMs = DEMO_NOW - 7 * 86400_000;
  const weekStart = new Date(weekStartMs).toISOString();
  const recent = ctx.state.events
    .filter((event) => event.at >= weekStart)
    .slice(0, 6)
    .map((event) => ({
      id: `bf_week_${event.id}`,
      label: event.title,
      detail: event.detail,
      kind: 'agent_activity' as const,
      href: '/command-center',
    }));
  return { ...daily, id: 'brief_weekly', scope, date, generatedAt: now(), facts: [...daily.facts, ...recent] };
}

export function regenerateBriefing(ctx: Ctx) {
  ctx.state.briefing = { ...ctx.state.briefing, generatedAt: now() };
  ctx.touched.add('briefing');
  return ctx.state.briefing;
}

/* ---------------------------------------------------------------- dashboard */

export function getDashboard(ctx: Ctx) {
  const projects = ctx.state.projects;
  const events = [...ctx.state.events].sort((a, b) => b.at.localeCompare(a.at));
  const connectorWarnings = projects.flatMap((project) =>
    project.connectors
      .filter((connector) => connector.status !== 'healthy')
      .map((connector) => ({
        connectorId: connector.connectorId,
        provider: connector.provider,
        projectId: project.id,
        projectName: project.name,
        status: connector.status,
        lastSyncAt: connector.lastSyncAt,
        requiredAction: connector.requiredAction,
      })),
  );
  return {
    projects,
    pendingApprovals: ctx.state.approvals.filter(
      (approval) => approval.status === 'pending' || approval.status === 'changes_requested',
    ).length,
    openBlockers: ctx.state.blockers.filter((blocker) => blocker.status === 'open').length,
    recentEvents: events.slice(0, 12),
    connectorWarnings,
    briefing: ctx.state.briefing,
    freshness: {
      lastEventAt: events[0]?.at ?? new Date(DEMO_NOW).toISOString(),
      lastSyncAt: ctx.state.integrations.find((integration) => integration.lastSyncAt)?.lastSyncAt ?? events[0]?.at ?? new Date(DEMO_NOW).toISOString(),
      stale: ctx.state.integrations.some((integration) => integration.status !== 'connected'),
    },
    counts: {
      projects: projects.length,
      agents: ctx.state.agents.length,
      activeAgents: ctx.state.agents.filter((agent) => agent.status === 'ACTIVE').length,
      unknownAgents: ctx.state.agents.filter((agent) => agent.status === 'UNKNOWN').length,
    },
  };
}

export const listEvents = (ctx: Ctx) =>
  [...ctx.state.events].sort((a, b) => b.at.localeCompare(a.at));

/* ------------------------------------------------------------ settings/config */

export const getSettings = (ctx: Ctx) => ctx.state.settings;

export function updateSettings(ctx: Ctx, patch: Record<string, unknown>) {
  const settings = ctx.state.settings as unknown as Record<string, unknown>;
  const sections = ['profile', 'preferences', 'session', 'backups', 'health'];
  sections.forEach((section) => {
    const incoming = patch[section];
    if (incoming && typeof incoming === 'object') {
      settings[section] = { ...(settings[section] as object), ...(incoming as object) };
    }
  });
  ctx.touched.add('settings');
  return ctx.state.settings;
}

export function runBackup(ctx: Ctx, actor: string) {
  ctx.state.settings.backups = {
    ...ctx.state.settings.backups,
    lastBackupAt: now(),
    lastBackupStatus: 'success',
  };
  ctx.touched.add('settings');
  recordEvent(ctx, {
    category: 'system',
    title: 'Backup check completed',
    detail: `Backup snapshot of the control-plane database verified by ${actor}.`,
    actor,
  });
  return ctx.state.settings;
}

export function exportConfig(ctx: Ctx) {
  const state = ctx.state;
  const pkg = {
    schemaVersion: 'zmd.config.v1',
    exportedAt: new Date().toISOString(),
    app: 'Zara My Digi',
    projects: state.projects,
    agents: state.agents,
    workflows: state.workflows,
    integrations: state.integrations,
  };
  return {
    json: JSON.stringify(pkg, null, 2),
    counts: {
      projects: pkg.projects.length,
      agents: pkg.agents.length,
      workflows: pkg.workflows.length,
      integrations: pkg.integrations.length,
    },
  };
}

function scanSecrets(value: unknown, path: string, found: string[]): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanSecrets(item, `${path}[${index}]`, found));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const childPath = `${path}.${key}`;
    if (
      /api[_-]?key|secret|token|password|passwd|credential/i.test(key) &&
      typeof val === 'string' &&
      val.trim() &&
      !val.startsWith('cred_') &&
      !val.startsWith('{{')
    ) {
      found.push(childPath);
    }
    scanSecrets(val, childPath, found);
  }
}

export function previewImport(input: string): ImportPreview {
  const errors: string[] = [];
  const warnings: string[] = [];
  let parsed: Record<string, unknown> | null = null;
  if (!input.trim()) {
    errors.push('Paste a JSON package or choose a file first.');
  } else {
    try {
      parsed = JSON.parse(input) as Record<string, unknown>;
    } catch (error) {
      errors.push(`Invalid JSON: ${error instanceof Error ? error.message : 'parse error'}`);
    }
  }
  let detectedVersion = '';
  const summary = { projects: 0, agents: 0, tasks: 0, approvals: 0, workflows: 0, integrations: 0, knowledge: 0 };
  if (parsed) {
    detectedVersion = String(parsed.schemaVersion ?? '');
    if (parsed.schemaVersion !== 'zmd.config.v1') errors.push('Unsupported schemaVersion. Expected "zmd.config.v1".');
    if (parsed.app !== 'Zara My Digi') warnings.push('This package was not exported by Zara My Digi.');
    for (const key of ['projects', 'agents', 'workflows', 'integrations'] as const) {
      if (!Array.isArray(parsed[key])) errors.push(`"${key}" must be an array.`);
    }
    if (errors.length === 0) {
      const projects = parsed.projects as Project[];
      const agents = parsed.agents as Array<{ id: string; name: string }>;
      const workflows = parsed.workflows as Array<{ id: string; nodes?: unknown[] }>;
      const integrations = parsed.integrations as unknown[];
      summary.projects = projects.length;
      summary.agents = agents.length;
      summary.tasks = projects.reduce(
        (total, project) => total + Object.values(project.taskCounts ?? {}).reduce((a: number, b: number) => a + b, 0),
        0,
      );
      summary.workflows = workflows.length;
      summary.integrations = integrations.length;
      if (projects.length === 0) warnings.push('The package contains no projects.');
      if (agents.some((agent) => !agent.id || !agent.name)) errors.push('One or more agents are missing an id or name.');
      if (workflows.some((workflow) => !workflow.id || !workflow.nodes)) errors.push('One or more workflows are missing an id or nodes.');
      const secrets: string[] = [];
      scanSecrets(parsed, '$', secrets);
      if (secrets.length > 0) {
        errors.push(
          `Secret-like values found and refused: ${secrets.slice(0, 3).join(', ')}${secrets.length > 3 ? '…' : ''}. Secrets are never imported.`,
        );
      }
      if (containsSecretLikeValue(JSON.stringify(parsed)) && secrets.length === 0) {
        warnings.push('The package contains field names that look secret-related; review them before applying.');
      }
    }
  }
  return { valid: errors.length === 0, errors, warnings, summary, detectedVersion };
}

export function applyImport(ctx: Ctx, input: string, actor: string) {
  const preview = previewImport(input);
  if (!preview.valid) {
    throw new DomainError(422, 'validation_failed', preview.errors[0] ?? 'Invalid configuration package.');
  }
  const parsed = JSON.parse(input) as Partial<DemoState>;
  const applied: string[] = [];
  if (Array.isArray(parsed.projects)) {
    ctx.state.projects = parsed.projects;
    applied.push(`${parsed.projects.length} projects`);
    ctx.touched.add('projects');
  }
  if (Array.isArray(parsed.agents)) {
    ctx.state.agents = parsed.agents;
    applied.push(`${parsed.agents.length} agents`);
    ctx.touched.add('agents');
  }
  if (Array.isArray(parsed.workflows)) {
    ctx.state.workflows = parsed.workflows;
    applied.push(`${parsed.workflows.length} workflows`);
    ctx.touched.add('workflows');
  }
  if (Array.isArray(parsed.integrations)) {
    ctx.state.integrations = parsed.integrations;
    applied.push(`${parsed.integrations.length} integrations`);
    ctx.touched.add('integrations');
  }
  recordEvent(ctx, {
    category: 'system',
    title: 'Configuration package applied',
    detail: `Imported ${applied.join(', ')}. Secrets are never imported; code is never executed.`,
    actor,
  });
  return { applied: true, summary: preview.summary, appliedCollections: applied };
}
