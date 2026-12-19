/**
 * Control-plane API routes. Every response uses the same envelope the UI
 * consumes: { data, meta: { stale, source, updatedAt } }.
 *
 * Mutations are validated, executed against the domain logic, written through
 * to the active store driver, and recorded as audit events with the caller's
 * identity. Gated actions (assignments, publishing, provider changes) remain
 * proposals/records — they never dispatch anything by themselves.
 */
import { Router, type Request, type Response, type NextFunction } from 'express';
import type { DemoState } from '../src/types';
import { DomainError, type Ctx } from './logic';
import * as logic from './logic';
import type { Store } from './store';
import type { AuthContext } from './auth';
import { registerWebhookRoutes } from './webhooks';
import { ok, updated } from './http';

export interface RequestEnv {
  store: Store;
  state: DemoState;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
    ctx?: Ctx;
  }
}

export { ok };

function ctxOf(req: Request): Ctx {
  if (!req.ctx) throw new DomainError(500, 'internal', 'Request context missing.');
  return req.ctx;
}

const param = (req: Request, name: string): string => {
  const value = (req.params as Record<string, string | string[]>)[name];
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
};

const str = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : Array.isArray(value) && typeof value[0] === 'string' ? value[0] : undefined;
const bool = (value: unknown) => (typeof value === 'boolean' ? value : undefined);

export function createApiRouter(env: RequestEnv): Router {
  const router = Router();
  const actor = (req: Request) => req.auth?.actor ?? 'system';

  const begin = (req: Request) => {
    req.ctx = { state: env.state, touched: new Set<string>() };
  };

  const persistIfMutated = async (req: Request) => {
    if (req.ctx && req.ctx.touched.size > 0) {
      await env.store.persist(env.state, req.ctx.touched);
    }
  };

  const wrap = (handler: (req: Request, res: Response) => Promise<void> | void, mutating = false) =>
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        begin(req);
        if (mutating && req.auth?.role !== 'founder') {
          throw new DomainError(403, 'forbidden', 'This action requires the Founder role.');
        }
        await handler(req, res);
        if (mutating) await persistIfMutated(req);
      } catch (error) {
        next(error);
      }
    };

  /* ---------------------------------------------------------------- dashboard */

  router.get('/dashboard', wrap(async (req, res) => ok(res, logic.getDashboard(ctxOf(req)))));
  router.get('/events', wrap(async (req, res) => ok(res, logic.listEvents(ctxOf(req)))));

  /* ---------------------------------------------------------------- projects */

  router.get('/projects', wrap(async (req, res) =>
    ok(res, logic.listProjects(ctxOf(req), {
      query: str(req.query.query),
      status: str(req.query.status),
      health: str(req.query.health),
      sort: str(req.query.sort),
    })),
  ));

  router.post('/projects', wrap(async (req, res) => {
    ok(res, logic.createProject(ctxOf(req), req.body ?? {}, actor(req)), 201);
  }, true));

  router.get('/projects/:id', wrap(async (req, res) => ok(res, logic.getProject(ctxOf(req), param(req, 'id')))));

  router.patch('/projects/:id', wrap(async (req, res) => {
    ok(res, logic.updateProject(ctxOf(req), param(req, 'id'), req.body ?? {}, actor(req)));
  }, true));

  router.get('/projects/:id/tasks', wrap(async (req, res) => ok(res, logic.projectTasks(ctxOf(req), param(req, 'id')))));
  router.get('/projects/:id/phases', wrap(async (req, res) => ok(res, logic.projectPhases(ctxOf(req), param(req, 'id')))));
  router.get('/projects/:id/dependencies', wrap(async (req, res) => ok(res, logic.projectDependencies(ctxOf(req), param(req, 'id')))));
  router.get('/projects/:id/agents', wrap(async (req, res) => ok(res, logic.projectAgents(ctxOf(req), param(req, 'id')))));
  router.get('/projects/:id/evidence', wrap(async (req, res) => ok(res, logic.projectEvidence(ctxOf(req), param(req, 'id')))));
  router.get('/projects/:id/validation-runs', wrap(async (req, res) => ok(res, logic.projectValidationRuns(ctxOf(req), param(req, 'id')))));
  router.get('/projects/:id/connectors', wrap(async (req, res) => ok(res, logic.projectConnectors(ctxOf(req), param(req, 'id')))));
  router.get('/projects/:id/timeline', wrap(async (req, res) => ok(res, logic.projectTimeline(ctxOf(req), param(req, 'id')))));

  router.post('/projects/:id/connectors/:connectorId/refresh', wrap(async (req, res) => {
    ok(res, logic.refreshConnector(ctxOf(req), param(req, 'id'), param(req, 'connectorId'), actor(req)));
  }, true));

  router.post('/projects/:id/tasks', wrap(async (req, res) => {
    ok(res, logic.createTask(ctxOf(req), { ...(req.body ?? {}), projectId: param(req, 'id') }, actor(req)), 201);
  }, true));

  /* ------------------------------------------------------------ tasks/flat */

  router.get('/tasks', wrap(async (req, res) => ok(res, logic.allTasks(ctxOf(req)))));
  router.get('/validation-runs', wrap(async (req, res) => ok(res, logic.allRuns(ctxOf(req)))));
  router.get('/dependencies', wrap(async (req, res) => ok(res, logic.allDependencies(ctxOf(req)))));

  router.patch('/tasks/:id', wrap(async (req, res) => {
    const body = req.body ?? {};
    if (!body.status) throw new DomainError(422, 'validation_failed', 'status is required.');
    ok(res, logic.updateTaskStatus(ctxOf(req), param(req, 'id'), body.status, actor(req)));
  }, true));

  /* ----------------------------------------------------------------- agents */

  router.get('/agents', wrap(async (req, res) =>
    ok(res, logic.listAgents(ctxOf(req), {
      projectId: str(req.query.projectId),
      role: str(req.query.role),
      status: str(req.query.status),
      host: str(req.query.host),
      query: str(req.query.query),
    })),
  ));

  router.get('/agents/:id', wrap(async (req, res) => ok(res, logic.getAgent(ctxOf(req), param(req, 'id')))));
  router.get('/agents/:id/memberships', wrap(async (req, res) => ok(res, logic.getAgent(ctxOf(req), param(req, 'id')).memberships)));
  router.get('/agents/:id/activity', wrap(async (req, res) => ok(res, logic.agentActivity(ctxOf(req), param(req, 'id')))));

  /* ------------------------------------------------------------ assignments */

  router.get('/assignments', wrap(async (req, res) => ok(res, logic.listAssignments(ctxOf(req)))));

  router.post('/assignments', wrap(async (req, res) => {
    ok(res, logic.createAssignment(ctxOf(req), req.body ?? {}, actor(req)), 201);
  }, true));

  router.patch('/assignments/:id', wrap(async (req, res) => {
    const body = req.body ?? {};
    if (!body.status) throw new DomainError(422, 'validation_failed', 'status is required.');
    ok(res, logic.updateAssignmentStatus(ctxOf(req), param(req, 'id'), body.status));
  }, true));

  /* ------------------------------------------------------------------ inbox */

  router.get('/messages', wrap(async (req, res) =>
    ok(res, logic.listMessages(ctxOf(req), {
      tab: str(req.query.tab),
      q: str(req.query.q),
      projectId: str(req.query.projectId),
      unreadOnly: bool(req.query.unreadOnly === 'true' || req.query.unreadOnly === '1'),
    })),
  ));

  router.get('/messages/:id', wrap(async (req, res) => ok(res, logic.getMessage(ctxOf(req), param(req, 'id')))));
  router.post('/messages/:id/read', wrap(async (req, res) => {
    ok(res, logic.markMessageRead(ctxOf(req), param(req, 'id')));
  }, true));
  router.post('/messages/:id/acknowledge', wrap(async (req, res) => {
    ok(res, logic.acknowledgeMessage(ctxOf(req), param(req, 'id')));
  }, true));
  router.post('/messages/:id/replies', wrap(async (req, res) => {
    ok(res, logic.replyToMessage(ctxOf(req), param(req, 'id'), str(req.body?.body) ?? '', actor(req)), 201);
  }, true));

  router.post('/messages', wrap(async (req, res) => {
    ok(res, logic.createMessage(ctxOf(req), req.body ?? {}, actor(req)), 201);
  }, true));

  router.get('/rooms', wrap(async (req, res) => ok(res, logic.listRooms(ctxOf(req)))));
  router.get('/rooms/:id', wrap(async (req, res) => ok(res, logic.getRoom(ctxOf(req), param(req, 'id')))));
  router.get('/rooms/:id/messages', wrap(async (req, res) => ok(res, logic.listRoomMessages(ctxOf(req), param(req, 'id')))));
  router.post('/rooms/:id/read', wrap(async (req, res) => {
    ok(res, logic.markRoomRead(ctxOf(req), param(req, 'id')));
  }, true));

  router.get('/handoffs', wrap(async (req, res) => ok(res, logic.listHandoffs(ctxOf(req)))));
  router.get('/blockers', wrap(async (req, res) => ok(res, logic.listBlockers(ctxOf(req)))));
  router.post('/blockers/:id/resolve', wrap(async (req, res) => {
    ok(res, logic.resolveBlocker(ctxOf(req), param(req, 'id'), actor(req)));
  }, true));

  /* -------------------------------------------------------------- approvals */

  router.get('/approvals', wrap(async (req, res) =>
    ok(res, logic.listApprovals(ctxOf(req), {
      status: str(req.query.status),
      kind: str(req.query.kind),
      risk: str(req.query.risk),
      query: str(req.query.query),
    })),
  ));

  router.get('/approvals/:id', wrap(async (req, res) => ok(res, logic.getApproval(ctxOf(req), param(req, 'id')))));

  router.post('/approvals/:id/decisions', wrap(async (req, res) => {
    const body = req.body ?? {};
    const decision = str(body.decision);
    const allowed: logic.ApprovalDecision[] = ['approved', 'rejected', 'changes_requested', 'deferred'];
    if (!decision || !allowed.includes(decision as logic.ApprovalDecision)) {
      throw new DomainError(422, 'validation_failed', 'decision must be approved, rejected, changes_requested or deferred.');
    }
    ok(res, logic.decideApproval(ctxOf(req), param(req, 'id'), decision as logic.ApprovalDecision, str(body.note), actor(req)));
  }, true));

  /* -------------------------------------------------------------- workflows */

  router.get('/workflows', wrap(async (req, res) => ok(res, logic.listWorkflows(ctxOf(req)))));
  router.post('/workflows', wrap(async (req, res) => {
    ok(res, logic.createWorkflow(ctxOf(req), req.body ?? {}, actor(req)), 201);
  }, true));
  router.get('/workflows/:id', wrap(async (req, res) => ok(res, logic.getWorkflow(ctxOf(req), param(req, 'id')))));
  router.patch('/workflows/:id', wrap(async (req, res) => {
    ok(res, logic.saveWorkflow(ctxOf(req), param(req, 'id'), req.body ?? {}, actor(req)));
  }, true));
  router.post('/workflows/:id/validate', wrap(async (req, res) => ok(res, logic.validateWorkflow(ctxOf(req), param(req, 'id')))));
  router.post('/workflows/:id/dry-run', wrap(async (req, res) => ok(res, logic.dryRunWorkflow(ctxOf(req), param(req, 'id')))));
  router.post('/workflows/:id/publish', wrap(async (req, res) => {
    ok(res, logic.publishWorkflow(ctxOf(req), param(req, 'id'), actor(req)));
  }, true));
  router.post('/workflows/:id/enabled', wrap(async (req, res) => {
    const body = req.body ?? {};
    if (typeof body.enabled !== 'boolean') {
      throw new DomainError(422, 'validation_failed', 'enabled (boolean) is required.');
    }
    ok(res, logic.setWorkflowEnabled(ctxOf(req), param(req, 'id'), body.enabled, actor(req)));
  }, true));
  router.get('/workflows/:id/versions', wrap(async (req, res) => ok(res, logic.workflowVersions(ctxOf(req), param(req, 'id')))));
  router.get('/workflows/:id/runs', wrap(async (req, res) => ok(res, logic.workflowRuns(ctxOf(req), param(req, 'id')))));

  /* ----------------------------------------------------------- integrations */

  router.get('/integrations', wrap(async (req, res) =>
    ok(res, logic.listIntegrations(ctxOf(req), {
      category: str(req.query.category),
      status: str(req.query.status),
      query: str(req.query.query),
    })),
  ));

  router.get('/integrations/:id', wrap(async (req, res) => ok(res, logic.getIntegration(ctxOf(req), param(req, 'id')))));
  router.post('/integrations/:id/connect', wrap(async (req, res) => {
    const body = req.body ?? {};
    const scopes = Array.isArray(body.scopes) ? (body.scopes as unknown[]).filter((s): s is string => typeof s === 'string') : [];
    ok(res, logic.connectIntegration(ctxOf(req), param(req, 'id'), str(body.account) ?? '', scopes, actor(req)));
  }, true));
  router.post('/integrations/:id/disconnect', wrap(async (req, res) => {
    ok(res, logic.disconnectIntegration(ctxOf(req), param(req, 'id'), actor(req)));
  }, true));
  router.post('/integrations/:id/reauthorize', wrap(async (req, res) => {
    ok(res, logic.reauthorizeIntegration(ctxOf(req), param(req, 'id'), actor(req)));
  }, true));

  /* -------------------------------------------------------------- knowledge */

  router.get('/knowledge/facets', wrap(async (req, res) => ok(res, logic.knowledgeFacets(ctxOf(req)))));
  router.get('/knowledge', wrap(async (req, res) =>
    ok(res, logic.searchKnowledge(ctxOf(req), {
      q: str(req.query.q),
      type: str(req.query.type),
      projectId: str(req.query.projectId),
      source: str(req.query.source),
      agent: str(req.query.agent),
      topic: str(req.query.topic),
      dateFrom: str(req.query.dateFrom),
      dateTo: str(req.query.dateTo),
    })),
  ));
  router.get('/knowledge/:id', wrap(async (req, res) => ok(res, logic.getKnowledge(ctxOf(req), param(req, 'id')))));

  /* --------------------------------------------------------------- briefing */

  router.get('/briefing', wrap(async (req, res) => {
    const scope = str(req.query.scope) === 'weekly' ? 'weekly' : 'daily';
    ok(res, logic.getBriefing(ctxOf(req), scope, str(req.query.date) ?? new Date().toISOString().slice(0, 10)));
  }));
  router.post('/briefing/regenerate', wrap(async (req, res) => {
    ok(res, logic.regenerateBriefing(ctxOf(req)));
  }, true));

  /* --------------------------------------------------------------- settings */

  router.get('/settings', wrap(async (req, res) => ok(res, logic.getSettings(ctxOf(req)))));
  router.patch('/settings', wrap(async (req, res) => {
    ok(res, logic.updateSettings(ctxOf(req), req.body ?? {}));
  }, true));
  router.post('/settings/backup', wrap(async (req, res) => {
    ok(res, logic.runBackup(ctxOf(req), actor(req)));
  }, true));

  /* ------------------------------------------------------------ config JSON */

  router.get('/config/export', wrap(async (req, res) => ok(res, logic.exportConfig(ctxOf(req)))));
  router.get('/config/sample-schema', wrap(async (_req, res) => {
    ok(res, {
      json: JSON.stringify(
        {
          schemaVersion: 'zmd.config.v1',
          exportedAt: updated(),
          app: 'Zara My Digi',
          projects: [],
          agents: [],
          workflows: [],
          integrations: [],
        },
        null,
        2,
      ),
    });
  }));
  router.post('/config/preview-import', wrap(async (req, res) => ok(res, logic.previewImport(str(req.body?.json) ?? ''))));
  router.post('/config/apply-import', wrap(async (req, res) => {
    ok(res, logic.applyImport(ctxOf(req), str(req.body?.json) ?? '', actor(req)));
  }, true));

  /* --------------------------------------------------- webhooks + engine */

  registerWebhookRoutes(router, env, wrap);

  return router;
}
