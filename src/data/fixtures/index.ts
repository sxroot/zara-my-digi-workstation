import type { DemoState, Task } from '../../types';
import {
  agents,
  assignments,
  dependencies,
  evidence,
  phases,
  projectSeeds,
  tasks,
  validationRuns,
} from './core';
import { approvals, integrations, knowledge, workflowRuns, workflowVersions, workflows } from './ops';
import { blockers, briefing, events, handoffs, messages, rooms, settings } from './feed';

/**
 * Build the deterministic demo state once. Derived counts keep the project
 * registry consistent with the task, approval, and blocker records.
 */
export function createInitialState(): DemoState {
  const projects = projectSeeds.map((seed) => {
    const projectTasks = tasks.filter((task) => task.projectId === seed.id);
    const taskCounts = {
      backlog: 0,
      ready: 0,
      in_progress: 0,
      in_review: 0,
      blocked: 0,
      done: 0,
    } as Record<Task['status'], number>;

    projectTasks.forEach((task) => {
      taskCounts[task.status] += 1;
    });

    const agentIds = new Set<string>();
    projectTasks.forEach((task) => {
      if (task.assigneeAgentId) agentIds.add(task.assigneeAgentId);
    });
    agents.forEach((agent) => {
      agent.memberships.forEach((membership) => {
        if (membership.projectId === seed.id) agentIds.add(agent.id);
      });
    });

    const openApprovalIds = approvals
      .filter(
        (approval) =>
          approval.projectId === seed.id &&
          (approval.status === 'pending' || approval.status === 'changes_requested'),
      )
      .map((approval) => approval.id);

    const blockerCount = blockers.filter(
      (blocker) => blocker.projectId === seed.id && blocker.status === 'open',
    ).length;

    return {
      ...seed,
      taskCounts,
      agentIds: [...agentIds],
      openApprovalIds,
      blockerCount,
    };
  });

  const enrichedRooms = rooms.map((room) => {
    const roomMessages = messages.filter((message) => message.roomId === room.id);
    return {
      ...room,
      messageCount: roomMessages.length,
      unreadCount: roomMessages.filter((message) => !message.read).length,
      lastMessageAt: roomMessages.length
        ? roomMessages.reduce((latest, message) =>
            new Date(message.createdAt) > new Date(latest) ? message.createdAt : latest,
          room.lastMessageAt)
        : room.lastMessageAt,
    };
  });

  return {
    projects,
    phases,
    tasks,
    dependencies,
    agents,
    assignments,
    messages,
    rooms: enrichedRooms,
    handoffs,
    blockers,
    approvals,
    workflows,
    workflowVersions,
    workflowRuns,
    integrations,
    knowledge,
    events,
    briefing,
    settings,
    validationRuns,
    evidence,
  };
}

export const initialState: DemoState = createInitialState();
