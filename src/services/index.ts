import { dashboardService, projectService, taskService, projectConnectors, projectTasks } from './gateway';
import { agentService, assignmentService } from './gateway';
import { messageService, roomService, handoffService, blockerService } from './gateway';
import { approvalService } from './gateway';
import { workflowService } from './gateway';
import { integrationService } from './gateway';
import { knowledgeService } from './gateway';
import { briefingService } from './gateway';
import { settingsService } from './gateway';
import { configService, webhookService, engineService } from './gateway';

/**
 * Single adapter surface. Components call these namespaces; the gateway routes
 * each call to the control-plane API when reachable and falls back to the
 * local adapter otherwise. A future live client can implement the same
 * methods without changing the UI.
 */
export const api = {
  dashboard: dashboardService,
  projects: projectService,
  tasks: taskService,
  projectConnectors,
  projectTasks,
  agents: agentService,
  assignments: assignmentService,
  messages: messageService,
  rooms: roomService,
  handoffs: handoffService,
  blockers: blockerService,
  approvals: approvalService,
  workflows: workflowService,
  integrations: integrationService,
  knowledge: knowledgeService,
  briefing: briefingService,
  settings: settingsService,
  config: configService,
  webhooks: webhookService,
  engine: engineService,
};

export * from './types';
