import type {
  Agent,
  AgentStatus,
  AssignmentDraft,
  AuditEvent,
  EvidenceItem,
  Handoff,
  Message,
  ValidationRun,
} from '../types';
import type { ApiResult } from './types';
import { apiResult, commit, findOrThrow, newId } from './http';
import { store } from '../store';
import { iso } from '../lib/utils';

export interface AgentFilters {
  projectId?: string;
  role?: string;
  status?: string;
  host?: string;
  query?: string;
}

export const agentService = {
  async list(filters: AgentFilters = {}): Promise<ApiResult<Agent[]>> {
    const query = filters.query?.trim().toLowerCase() ?? '';
    let items = store.state.agents.filter((agent) => {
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

    const rank: Record<AgentStatus, number> = {
      ACTIVE: 0,
      WAITING: 1,
      BLOCKED: 2,
      IDLE: 3,
      UNKNOWN: 4,
      OFFLINE: 5,
    };
    items = [...items].sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name));
    return apiResult(items);
  },

  async get(id: string): Promise<ApiResult<Agent>> {
    const agent = findOrThrow(store.state.agents, (item) => item.id === id, 'Agent');
    return apiResult(agent);
  },

  async memberships(agentId: string): Promise<ApiResult<Agent['memberships']>> {
    const agent = findOrThrow(store.state.agents, (item) => item.id === agentId, 'Agent');
    return apiResult(agent.memberships);
  },

  /** Recent messages, handoffs, validation runs, events, and evidence for one agent. */
  async activity(agentId: string): Promise<ApiResult<AgentActivity>> {
    const state = store.state;
    const messages = state.messages
      .filter((message) => message.senderId === agentId || message.recipientId === agentId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const handoffs = state.handoffs
      .filter((handoff) => handoff.fromAgentId === agentId || handoff.toAgentId === agentId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const runs = state.validationRuns
      .filter((run) => run.agentId === agentId)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    const events = state.events
      .filter((event) => event.agentId === agentId)
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    const evidence = state.evidence.filter((item) =>
      item.taskIds.some((taskId) => {
        const task = state.tasks.find((entry) => entry.id === taskId);
        return task?.assigneeAgentId === agentId;
      }),
    );
    return apiResult({ messages, handoffs, runs, events, evidence });
  },
};

export interface AgentActivity {
  messages: Message[];
  handoffs: Handoff[];
  runs: ValidationRun[];
  events: AuditEvent[];
  evidence: EvidenceItem[];
}

export const assignmentService = {
  async list(): Promise<ApiResult<AssignmentDraft[]>> {
    const items = [...store.state.assignments].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return apiResult(items);
  },

  async create(input: Omit<AssignmentDraft, 'id' | 'createdAt' | 'createdBy' | 'status'>): Promise<ApiResult<AssignmentDraft>> {
    const draft: AssignmentDraft = {
      ...input,
      id: newId('asg'),
      status: 'proposed',
      createdAt: iso(0),
      createdBy: 'Manager M',
    };
    commit((state) => {
      state.assignments.unshift(draft);
    });
    return apiResult(draft);
  },

  async setLocalStatus(id: string, status: AssignmentDraft['status'], note?: string): Promise<ApiResult<AssignmentDraft>> {
    let updated: AssignmentDraft | undefined;
    commit((draft) => {
      const index = draft.assignments.findIndex((item) => item.id === id);
      if (index === -1) throw new Error('Assignment draft not found.');
      updated = { ...draft.assignments[index], status, note: note ?? draft.assignments[index].note };
      draft.assignments[index] = updated;
    });
    return apiResult(updated as AssignmentDraft);
  },
};
