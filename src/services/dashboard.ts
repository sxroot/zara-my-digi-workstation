import type { AuditEvent, Briefing, Project } from '../types';
import type { ApiResult } from './types';
import { apiResult } from './http';
import { store } from '../store';
import { DEMO_NOW } from '../lib/utils';

export interface ConnectorWarning {
  connectorId: string;
  provider: string;
  projectId: string;
  projectName: string;
  status: string;
  lastSyncAt: string;
  requiredAction?: string;
}

export interface DashboardData {
  projects: Project[];
  pendingApprovals: number;
  openBlockers: number;
  recentEvents: AuditEvent[];
  connectorWarnings: ConnectorWarning[];
  briefing: Briefing;
  freshness: {
    lastEventAt: string;
    lastSyncAt: string;
    stale: boolean;
  };
  counts: {
    projects: number;
    agents: number;
    activeAgents: number;
    unknownAgents: number;
  };
}

export const dashboardService = {
  async get(): Promise<ApiResult<DashboardData>> {
    const projects = store.state.projects;
    const pendingApprovals = store.state.approvals.filter(
      (approval) => approval.status === 'pending' || approval.status === 'changes_requested',
    ).length;
    const openBlockers = store.state.blockers.filter((blocker) => blocker.status === 'open').length;
    const recentEvents = [...store.state.events]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 12);
    const connectorWarnings: ConnectorWarning[] = store.state.projects.flatMap((project) =>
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
    const lastEventAt = store.state.events[0]?.at ?? store.state.events.at(-1)?.at ?? new Date(DEMO_NOW).toISOString();
    const lastSyncAt = store.state.integrations.find((integration) => integration.lastSyncAt)?.lastSyncAt ?? lastEventAt;

    return apiResult({
      projects,
      pendingApprovals,
      openBlockers,
      recentEvents,
      connectorWarnings,
      briefing: store.state.briefing,
      freshness: {
        lastEventAt,
        lastSyncAt,
        stale: store.state.integrations.some((integration) => integration.status !== 'connected'),
      },
      counts: {
        projects: projects.length,
        agents: store.state.agents.length,
        activeAgents: store.state.agents.filter((agent) => agent.status === 'ACTIVE').length,
        unknownAgents: store.state.agents.filter((agent) => agent.status === 'UNKNOWN').length,
      },
    });
  },

  /** Full local event feed, newest first. */
  async events(): Promise<ApiResult<AuditEvent[]>> {
    const items = [...store.state.events].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return apiResult(items);
  },
};
