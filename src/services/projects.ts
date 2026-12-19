import type {
  ApiResult,
} from './types';
import { apiResult, commit, findOrThrow, newId } from './http';
import { store } from '../store';
import type {
  AssignmentDraft,
  ConnectorHealth,
  Dependency,
  Phase,
  Project,
  Task,
  TaskStatus,
  ValidationRun,
} from '../types';
import { iso, isoAt } from '../lib/utils';

export interface ProjectFilters {
  query?: string;
  status?: string;
  health?: string;
  sort?: 'updated' | 'health' | 'name';
}

export interface ProjectInput {
  name: string;
  summary: string;
  status: Project['status'];
  owner: string;
  cadence: Project['cadence'];
  tags?: string[];
}

export interface TaskUpdateInput {
  status: TaskStatus;
  note?: string;
}

export interface AssignmentInput {
  projectId: string;
  agentId: string;
  taskId: string;
  title: string;
  rationale: string;
  note?: string;
}

const emptyCounts = () => ({ backlog: 0, ready: 0, in_progress: 0, in_review: 0, blocked: 0, done: 0 }) as Record<TaskStatus, number>;

export const projectService = {
  async list(filters: ProjectFilters = {}): Promise<ApiResult<Project[]>> {
    const query = filters.query?.trim().toLowerCase() ?? '';
    let items = store.state.projects.filter((project) => {
      if (filters.status && project.status !== filters.status) return false;
      if (filters.health && project.health !== filters.health) return false;
      if (!query) return true;
      return [project.name, project.slug, project.summary, ...project.tags]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });

    if (filters.sort === 'health') items = [...items].sort((a, b) => b.healthScore - a.healthScore);
    else if (filters.sort === 'name') items = [...items].sort((a, b) => a.name.localeCompare(b.name));
    else items = [...items].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    return apiResult(items);
  },

  async get(id: string): Promise<ApiResult<Project>> {
    await apiResult(null);
    const project = findOrThrow(store.state.projects, (item) => item.id === id, 'Project');
    return apiResult(project);
  },

  async create(input: ProjectInput): Promise<ApiResult<Project>> {
    const now = iso(0);
    const project: Project = {
      id: newId('prj'),
      name: input.name.trim(),
      slug: input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      summary: input.summary.trim(),
      status: input.status,
      health: input.status === 'blocked' ? 'critical' : input.status === 'at_risk' ? 'watch' : 'good',
      healthScore: input.status === 'blocked' ? 35 : input.status === 'at_risk' ? 65 : 82,
      owner: input.owner.trim() || 'Founder',
      cadence: input.cadence,
      repo: {
        provider: 'github',
        url: `https://github.com/zara/${projectSlug(input.name)}`,
        defaultBranch: 'main',
        lastCommit: 'Initial commit',
        lastCommitAt: now,
      },
      environment: {
        name: 'preview',
        kind: 'preview',
        url: `https://${projectSlug(input.name)}.example.zara`,
        status: 'not_deployed',
        lastDeployAt: now,
      },
      connectors: [
        {
          connectorId: newId('conn'),
          provider: 'Project database (MariaDB)',
          status: 'not_connected',
          lastSyncAt: now,
          freshnessMinutes: 0,
          requiredAction: 'Create project record and connector',
        },
      ],
      phaseProgress: 0,
      taskCounts: emptyCounts(),
      agentIds: [],
      openApprovalIds: [],
      blockerCount: 0,
      tags: input.tags ?? [],
      createdAt: now,
      updatedAt: now,
    };
    commit((draft) => {
      draft.projects.unshift(project);
    });
    return apiResult(project);
  },

  async update(id: string, patch: Partial<ProjectInput> & { healthScore?: number; phaseProgress?: number }): Promise<ApiResult<Project>> {
    let updated: Project | undefined;
    commit((draft) => {
      const index = draft.projects.findIndex((project) => project.id === id);
      if (index === -1) throw new Error('Project not found.');
      updated = {
        ...draft.projects[index],
        ...patch,
        updatedAt: iso(0),
        health:
          patch.status === 'blocked'
            ? 'critical'
            : patch.status === 'at_risk'
              ? 'watch'
              : patch.status === 'complete'
                ? 'good'
                : draft.projects[index].health,
      };
      draft.projects[index] = updated;
    });
    return apiResult(updated as Project);
  },

  async tasks(projectId: string): Promise<ApiResult<Task[]>> {
    const items = store.state.tasks
      .filter((task) => task.projectId === projectId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return apiResult(items);
  },

  async phases(projectId: string): Promise<ApiResult<Phase[]>> {
    const items = store.state.phases
      .filter((phase) => phase.projectId === projectId)
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    return apiResult(items);
  },

  async dependencies(projectId: string): Promise<ApiResult<Dependency[]>> {
    const items = store.state.dependencies
      .filter((dependency) => dependency.projectId === projectId)
      .sort((a, b) => a.id.localeCompare(b.id));
    return apiResult(items);
  },

  async agents(projectId: string): Promise<ApiResult<import('../types').Agent[]>> {
    const items = store.state.agents.filter((agent) =>
      agent.memberships.some((membership) => membership.projectId === projectId),
    );
    return apiResult(items);
  },

  async evidence(projectId: string): Promise<ApiResult<import('../types').EvidenceItem[]>> {
    const items = store.state.evidence
      .filter((item) => item.projectId === projectId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return apiResult(items);
  },

  async validationRuns(projectId: string): Promise<ApiResult<ValidationRun[]>> {
    const items = store.state.validationRuns
      .filter((run) => run.projectId === projectId)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    return apiResult(items);
  },

  async connectors(projectId: string): Promise<ApiResult<ConnectorHealth[]>> {
    const project = findOrThrow(store.state.projects, (item) => item.id === projectId, 'Project');
    return apiResult(project.connectors);
  },

  async timeline(projectId: string): Promise<ApiResult<import('../types').AuditEvent[]>> {
    const items = store.state.events
      .filter((event) => event.projectId === projectId)
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return apiResult(items);
  },
};

export const projectServiceExtra = {
  async refreshConnector(projectId: string, connectorId: string): Promise<ApiResult<ConnectorHealth>> {
    let updated: ConnectorHealth | undefined;
    commit((draft) => {
      const project = draft.projects.find((item) => item.id === projectId);
      if (!project) throw new Error('Project not found.');
      const index = project.connectors.findIndex((connector) => connector.connectorId === connectorId);
      if (index === -1) throw new Error('Connector not found.');
      updated = {
        ...project.connectors[index],
        status: 'healthy',
        lastSyncAt: iso(0),
        freshnessMinutes: 0,
        requiredAction: undefined,
      };
      project.connectors[index] = updated;
    });
    return apiResult(updated as ConnectorHealth);
  },
};

export const projectServiceExtras = {
  /** All tasks across projects, newest first. */
  async allTasks(): Promise<ApiResult<Task[]>> {
    const items = [...store.state.tasks].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return apiResult(items);
  },

  /** All validation runs across projects, newest first. */
  async allRuns(): Promise<ApiResult<ValidationRun[]>> {
    const items = [...store.state.validationRuns].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    return apiResult(items);
  },

  /** All dependencies across projects. */
  async allDependencies(): Promise<ApiResult<Dependency[]>> {
    return apiResult([...store.state.dependencies]);
  },
};

export const taskService = {
  async list(projectId: string): Promise<ApiResult<Task[]>> {
    return projectService.tasks(projectId);
  },

  async updateStatus(taskId: string, input: TaskUpdateInput): Promise<ApiResult<Task>> {
    let updated: Task | undefined;
    commit((draft) => {
      const index = draft.tasks.findIndex((task) => task.id === taskId);
      if (index === -1) throw new Error('Task not found.');
      updated = {
        ...draft.tasks[index],
        status: input.status,
        updatedAt: iso(0),
      };
      draft.tasks[index] = updated;
    });
    return apiResult(updated as Task);
  },

  async create(input: {
    projectId: string;
    title: string;
    detail: string;
    priority: Task['priority'];
    status: TaskStatus;
    assigneeAgentId?: string;
    phaseId?: string;
    dueAt?: string;
  }): Promise<ApiResult<Task>> {
    const now = iso(0);
    const task: Task = {
      id: newId('t'),
      projectId: input.projectId,
      title: input.title.trim(),
      detail: input.detail.trim(),
      status: input.status,
      priority: input.priority,
      assigneeAgentId: input.assigneeAgentId,
      phaseId: input.phaseId,
      dependencyIds: [],
      evidenceIds: [],
      dueAt: input.dueAt || isoAt(Date.parse('2026-12-20T12:00:00Z')),
      updatedAt: now,
    };
    commit((draft) => {
      draft.tasks.unshift(task);
    });
    return apiResult(task);
  },

  async proposeAssignment(input: AssignmentInput): Promise<ApiResult<AssignmentDraft>> {
    const draft: AssignmentDraft = {
      id: newId('asg'),
      projectId: input.projectId,
      agentId: input.agentId,
      taskId: input.taskId,
      title: input.title.trim(),
      rationale: input.rationale.trim(),
      status: 'proposed',
      createdAt: iso(0),
      createdBy: 'Manager M',
      note: input.note ?? 'Local proposal. Not dispatched.',
    };
    commit((state) => {
      state.assignments.unshift(draft);
    });
    return apiResult(draft);
  },
};

function projectSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
