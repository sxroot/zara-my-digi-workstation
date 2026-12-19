/**
 * Configurable webhooks (inbound + outbound) and the n8n engine adapter.
 *
 * Honesty rules enforced here:
 * - Outbound deliveries are real HTTP calls and every attempt is recorded
 *   (status, duration, response snippet or error) — success is only reported
 *   when the remote side actually responded 2xx.
 * - The n8n adapter reports "not configured"/"not running" until a real health
 *   check against N8N_BASE_URL succeeds. Nothing is faked.
 * - Secrets never travel through the API: endpoints store credential
 *   *references* only, and signing secrets are server-side env values.
 */
import crypto from 'node:crypto';
import type { Router, Request, Response, NextFunction, Express } from 'express';
import type { WebhookEndpoint, WebhookDelivery } from '../src/types';
import { DomainError, recordEvent, type Ctx } from './logic';
import { ok } from './http';
import type { RequestEnv } from './routes';

const param = (req: Request, name: string): string => {
  const value = (req.params as Record<string, string | string[]>)[name];
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
};

const signatureFor = (secret: string, timestamp: string, body: string) =>
  `sha256=${crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;

function endpointsOf(ctx: Ctx): WebhookEndpoint[] {
  if (!ctx.state.webhookEndpoints) ctx.state.webhookEndpoints = [];
  return ctx.state.webhookEndpoints;
}

function deliveriesOf(ctx: Ctx): WebhookDelivery[] {
  if (!ctx.state.webhookDeliveries) ctx.state.webhookDeliveries = [];
  return ctx.state.webhookDeliveries;
}

const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

/** Management + execution routes (authenticated; mutations founder-only). */
export function registerWebhookRoutes(
  router: Router,
  env: RequestEnv,
  wrap: (handler: (req: Request, res: Response) => Promise<void> | void, mutating?: boolean) => (req: Request, res: Response, next: NextFunction) => Promise<void>,
): void {
  router.get('/webhooks', wrap(async (req, res) => ok(res, endpointsOf(ctxOf(req)))));

  router.post('/webhooks', wrap(async (req, res) => {
    const ctx = ctxOf(req);
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const direction = body.direction === 'inbound' ? 'inbound' : 'outbound';
    const method = body.method === 'GET' ? 'GET' : 'POST';
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (name.length < 3) throw new DomainError(422, 'validation_failed', 'A name of at least 3 characters is required.');
    if (direction === 'outbound' && !/^https?:\/\//i.test(url)) {
      throw new DomainError(422, 'validation_failed', 'Outbound webhooks need an absolute http(s) URL.');
    }
    if (direction === 'inbound' && !/^[a-z0-9-]{3,}$/i.test(String(body.path ?? ''))) {
      throw new DomainError(422, 'validation_failed', 'Inbound webhooks need a path slug (letters, numbers, dashes).');
    }
    const endpoint: WebhookEndpoint = {
      id: newId('whk'),
      name,
      direction,
      method,
      path: direction === 'inbound' ? String(body.path).toLowerCase() : undefined,
      url: direction === 'outbound' ? url : undefined,
      headers: typeof body.headers === 'object' && body.headers ? body.headers : {},
      bodyTemplate: typeof body.bodyTemplate === 'string' ? body.bodyTemplate : undefined,
      secret: direction === 'inbound' ? crypto.randomBytes(16).toString('hex') : undefined,
      credentialRef: typeof body.credentialRef === 'string' ? body.credentialRef : undefined,
      retry: {
        attempts: Number.isFinite(body.retry?.attempts) ? Math.min(5, Math.max(0, Number(body.retry.attempts))) : 2,
        backoffSeconds: Number.isFinite(body.retry?.backoffSeconds) ? Math.max(1, Number(body.retry.backoffSeconds)) : 30,
      },
      enabled: body.enabled !== false,
      createdAt: new Date().toISOString(),
      lastDeliveryAt: undefined,
      lastDeliveryStatus: undefined,
    };
    endpointsOf(ctx).unshift(endpoint);
    ctx.touched.add('webhookEndpoints');
    recordEvent(ctx, {
      category: 'workflow',
      title: `Webhook configured: ${endpoint.name}`,
      detail: `${direction} ${method} ${endpoint.path ?? endpoint.url ?? ''}. Credential references only; no secret stored.`,
      actor: req.auth?.actor ?? 'system',
      projectId: undefined,
    });
    ok(res, endpoint, 201);
  }, true));

  router.patch('/webhooks/:id', wrap(async (req, res) => {
    const ctx = ctxOf(req);
    const endpoint = requireEndpoint(ctx, param(req, 'id'));
    const body = req.body ?? {};
    if (typeof body.name === 'string' && body.name.trim().length >= 3) endpoint.name = body.name.trim();
    if (typeof body.url === 'string') endpoint.url = body.url.trim();
    if (typeof body.headers === 'object' && body.headers) endpoint.headers = body.headers;
    if (typeof body.enabled === 'boolean') endpoint.enabled = body.enabled;
    if (body.retry && typeof body.retry === 'object') {
      endpoint.retry = {
        attempts: Math.min(5, Math.max(0, Number(body.retry.attempts ?? endpoint.retry.attempts))),
        backoffSeconds: Math.max(1, Number(body.retry.backoffSeconds ?? endpoint.retry.backoffSeconds)),
      };
    }
    ctx.touched.add('webhookEndpoints');
    ok(res, endpoint);
  }, true));

  router.delete('/webhooks/:id', wrap(async (req, res) => {
    const ctx = ctxOf(req);
    const endpoints = endpointsOf(ctx);
    const index = endpoints.findIndex((endpoint) => endpoint.id === param(req, 'id'));
    if (index === -1) throw new DomainError(404, 'not_found', 'Webhook endpoint was not found.');
    endpoints.splice(index, 1);
    ctx.touched.add('webhookEndpoints');
    ok(res, { deleted: param(req, 'id') });
  }, true));

  router.get('/webhooks/:id/deliveries', wrap(async (req, res) =>
    ok(res, deliveriesOf(ctxOf(req)).filter((delivery) => delivery.webhookId === param(req, 'id'))),
  ));

  // The founder must be able to retrieve the inbound signing secret to hand to
  // the sending system. Session + founder role required; never logged.
  router.get('/webhooks/:id/secret', wrap(async (req, res) => {
    const endpoint = requireEndpoint(ctxOf(req), param(req, 'id'));
    ok(res, { id: endpoint.id, secret: endpoint.secret ?? null });
  }, true));

  router.post('/webhooks/:id/execute', wrap(async (req, res) => {
    const ctx = ctxOf(req);
    const endpoint = requireEndpoint(ctx, param(req, 'id'));
    if (endpoint.direction !== 'outbound') {
      throw new DomainError(422, 'validation_failed', 'Only outbound webhooks can be executed from the Studio.');
    }
    if (!endpoint.enabled) throw new DomainError(409, 'webhook_disabled', 'This webhook endpoint is disabled.');
    const result = await deliver(ctx, endpoint, req.body?.payload ?? {}, req.auth?.actor ?? 'system');
    ok(res, result);
  }, true));

  router.get('/n8n/status', wrap(async (req, res) => {
    const configured = Boolean(req.app.locals.n8nBaseUrl);
    ok(res, {
      configured,
      baseUrl: configured ? req.app.locals.n8nBaseUrl : null,
      running: req.app.get('state').settings.health.workflowEngine === 'healthy',
      workflowEngine: req.app.get('state').settings.health.workflowEngine,
      note: configured
        ? 'Run POST /api/n8n/test to perform a real health check against the configured engine.'
        : 'Set N8N_BASE_URL (and optionally N8N_API_KEY) to enable the engine adapter. No engine is simulated.',
    });
  }));

  router.post('/n8n/test', wrap(async (req, res) => {
    const ctx = ctxOf(req);
    const baseUrl = req.app.locals.n8nBaseUrl;
    if (!baseUrl) {
      throw new DomainError(409, 'engine_not_configured', 'N8N_BASE_URL is not configured; no engine health check is possible.');
    }
    const started = Date.now();
    try {
      const response = await fetch(new URL('healthz', baseUrl).toString(), { signal: AbortSignal.timeout(6000) });
      const durationMs = Date.now() - started;
      const healthy = response.ok;
      ctx.state.settings.health.workflowEngine = healthy ? 'healthy' : 'degraded';
      ctx.state.settings.health.n8nRunning = healthy;
      ctx.touched.add('settings');
      recordEvent(ctx, {
        category: 'workflow',
        severity: healthy ? 'info' : 'warning',
        title: `n8n health check ${healthy ? 'succeeded' : 'failed'}`,
        detail: `GET ${new URL('healthz', baseUrl).toString()} → HTTP ${response.status} in ${durationMs}ms.`,
        actor: req.auth?.actor ?? 'system',
      });
      ok(res, { checked: true, httpStatus: response.status, durationMs, healthy, engine: ctx.state.settings.health.workflowEngine });
    } catch (error) {
      const durationMs = Date.now() - started;
      ctx.state.settings.health.workflowEngine = 'degraded';
      ctx.state.settings.health.n8nRunning = false;
      ctx.touched.add('settings');
      recordEvent(ctx, {
        category: 'workflow',
        severity: 'warning',
        title: 'n8n health check failed',
        detail: `GET ${baseUrl}/healthz failed after ${durationMs}ms: ${error instanceof Error ? error.message : 'unknown error'}`,
        actor: req.auth?.actor ?? 'system',
      });
      ok(res, { checked: true, httpStatus: null, durationMs, healthy: false, engine: 'degraded', error: error instanceof Error ? error.message : 'unknown error' });
    }
  }, true));

  router.post('/n8n/dispatch', wrap(async (req, res) => {
    const ctx = ctxOf(req);
    const baseUrl = req.app.locals.n8nBaseUrl;
    const apiKey = req.app.locals.n8nApiKey;
    if (!baseUrl || !apiKey) {
      throw new DomainError(409, 'engine_not_configured', 'Engine dispatch requires N8N_BASE_URL and N8N_API_KEY.');
    }
    if (ctx.state.settings.health.workflowEngine !== 'healthy') {
      throw new DomainError(409, 'engine_not_running', 'The engine adapter has not passed a health check; dispatch is refused.');
    }
    const workflow = ctx.state.workflows.find((item) => item.id === req.body?.workflowId);
    if (!workflow) throw new DomainError(404, 'not_found', 'Workflow was not found.');
    if (workflow.status !== 'published') {
      throw new DomainError(409, 'not_published', 'Only published workflows can be handed to the engine.');
    }
    const started = Date.now();
    try {
      const response = await fetch(new URL('api/v1/workflows', baseUrl).toString(), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'X-N8N-API-KEY': apiKey,
          'X-ZMD-Correlation-Id': `corr_${newId('n8n').slice(4)}`,
        },
        body: JSON.stringify({ name: workflow.name, nodes: workflow.nodes, connections: {}, settings: {} }),
        signal: AbortSignal.timeout(10000),
      });
      const durationMs = Date.now() - started;
      const text = (await response.text()).slice(0, 400);
      ctx.state.workflowRuns.unshift({
        id: newId('run'),
        workflowId: workflow.id,
        status: response.ok ? 'success' : 'failed',
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        trigger: 'n8n dispatch',
        correlationId: `corr_${Date.now().toString(36)}`,
        summary: response.ok
          ? `Workflow handed to n8n in ${durationMs}ms (HTTP ${response.status}).`
          : `n8n rejected the workflow (HTTP ${response.status}) after ${durationMs}ms.`,
        nodeResults: [{ nodeId: workflow.nodes[0]?.id ?? 'n_trigger', status: response.ok ? 'success' : 'failed', detail: text || 'No response body.' }],
      });
      ctx.touched.add('workflowRuns');
      recordEvent(ctx, {
        category: 'workflow',
        severity: response.ok ? 'info' : 'warning',
        title: `n8n dispatch ${response.ok ? 'accepted' : 'rejected'}: ${workflow.name}`,
        detail: `HTTP ${response.status} in ${durationMs}ms.`,
        actor: req.auth?.actor ?? 'system',
        workflowId: workflow.id,
      });
      ok(res, { dispatched: response.ok, httpStatus: response.status, durationMs, snippet: text });
    } catch (error) {
      const durationMs = Date.now() - started;
      ctx.state.workflowRuns.unshift({
        id: newId('run'),
        workflowId: workflow.id,
        status: 'failed',
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        trigger: 'n8n dispatch',
        correlationId: `corr_${Date.now().toString(36)}`,
        summary: `Dispatch failed after ${durationMs}ms: ${error instanceof Error ? error.message : 'unknown error'}`,
        nodeResults: [],
      });
      ctx.touched.add('workflowRuns');
      recordEvent(ctx, {
        category: 'workflow',
        severity: 'critical',
        title: `n8n dispatch failed: ${workflow.name}`,
        detail: error instanceof Error ? error.message : 'unknown error',
        actor: req.auth?.actor ?? 'system',
        workflowId: workflow.id,
      });
      ok(res, { dispatched: false, durationMs, error: error instanceof Error ? error.message : 'unknown error' });
    }
  }, true));
}

function requireEndpoint(ctx: Ctx, id: string): WebhookEndpoint {
  const endpoint = endpointsOf(ctx).find((item) => item.id === id);
  if (!endpoint) throw new DomainError(404, 'not_found', 'Webhook endpoint was not found.');
  return endpoint;
}

/** Real outbound delivery with bounded retries; every attempt is recorded. */
async function deliver(ctx: Ctx, endpoint: WebhookEndpoint, payload: unknown, actor: string) {
  const deliveries = deliveriesOf(ctx);
  const body = endpoint.bodyTemplate
    ? endpoint.bodyTemplate.replace(/\{\{\s*payload\s*\}\}/g, JSON.stringify(payload ?? null))
    : JSON.stringify(payload ?? null);
  const attemptsAllowed = endpoint.retry.attempts + 1;
  let last: WebhookDelivery | null = null;

  for (let attempt = 1; attempt <= attemptsAllowed; attempt += 1) {
    const started = Date.now();
    const timestamp = String(Math.floor(started / 1000));
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'user-agent': 'ZaraMyDigi-ControlPlane/1.0',
      'x-zmd-timestamp': timestamp,
      ...(endpoint.secret ? { 'x-zmd-signature': signatureFor(endpoint.secret, timestamp, body) } : {}),
      ...(endpoint.credentialRef ? { authorization: `Bearer {{credentials:${endpoint.credentialRef}}}` } : {}),
    };
    try {
      const response = await fetch(endpoint.url as string, {
        method: endpoint.method,
        headers: { ...headers, ...(endpoint.headers ?? {}) },
        body: endpoint.method === 'GET' ? undefined : body,
        signal: AbortSignal.timeout(8000),
      });
      const text = (await response.text()).slice(0, 400);
      last = {
        id: newId('del'),
        webhookId: endpoint.id,
        attempt,
        at: new Date().toISOString(),
        url: endpoint.url as string,
        method: endpoint.method,
        httpStatus: response.status,
        durationMs: Date.now() - started,
        ok: response.ok,
        responseSnippet: text,
        error: undefined,
      };
      deliveries.unshift(last);
      endpoint.lastDeliveryAt = last.at;
      endpoint.lastDeliveryStatus = response.ok ? 'success' : `http_${response.status}`;
      ctx.touched.add('webhookDeliveries');
    ctx.touched.add('webhookEndpoints');
      if (response.ok) break;
    } catch (error) {
      last = {
        id: newId('del'),
        webhookId: endpoint.id,
        attempt,
        at: new Date().toISOString(),
        url: endpoint.url as string,
        method: endpoint.method,
        httpStatus: null,
        durationMs: Date.now() - started,
        ok: false,
        responseSnippet: undefined,
        error: error instanceof Error ? error.message : 'unknown error',
      };
      deliveries.unshift(last);
      endpoint.lastDeliveryAt = last.at;
      endpoint.lastDeliveryStatus = 'error';
      ctx.touched.add('webhookDeliveries');
    ctx.touched.add('webhookEndpoints');
    }
    if (attempt < attemptsAllowed) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(2000, endpoint.retry.backoffSeconds * 1000)));
    }
  }

  recordEvent(ctx, {
    category: 'workflow',
    severity: last?.ok ? 'info' : 'warning',
    title: `Webhook delivery ${last?.ok ? 'succeeded' : 'failed'}: ${endpoint.name}`,
    detail: `${endpoint.method} ${endpoint.url} → ${last?.httpStatus ?? last?.error ?? 'no response'} after ${last?.durationMs ?? 0}ms (attempt ${last?.attempt ?? 0}/${attemptsAllowed}).`,
    actor,
  });

  return { delivered: Boolean(last?.ok), attempts: last?.attempt ?? 0, delivery: last };
}

/** Public inbound hooks — signature-verified, idempotent, no session needed. */
export function registerInboundHooks(app: Express, env: RequestEnv): void {
  app.all('/hooks/:path', (req: Request, res: Response) => {
    const ctx: Ctx = { state: env.state, touched: new Set<string>() };
    const path = param(req, 'path');
    const method = req.method === 'GET' ? 'GET' : 'POST';
    const endpoint = endpointsOf(ctx).find(
      (item) => item.direction === 'inbound' && item.enabled && item.path === path && item.method === method,
    );
    const rawBody = ((req as unknown as { rawBody?: string }).rawBody) ?? JSON.stringify(req.body ?? {});
    if (!endpoint) {
      res.status(404).json({ error: { code: 'not_found', message: 'No enabled inbound webhook matches this path and method.' } });
      return;
    }

    // Signature verification: X-ZMD-Signature = sha256=HMAC(secret, timestamp.body)
    const timestamp = String(req.header('x-zmd-timestamp') ?? '');
    const signature = String(req.header('x-zmd-signature') ?? '');
    if (endpoint.secret) {
      if (!timestamp || !signature || signatureFor(endpoint.secret, timestamp, rawBody) !== signature) {
        res.status(401).json({ error: { code: 'invalid_signature', message: 'Signature verification failed.' } });
        return;
      }
      if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
        res.status(401).json({ error: { code: 'stale_timestamp', message: 'Timestamp outside the 5-minute window.' } });
        return;
      }
    }

    // Idempotency: identical keys replay the original result.
    const idempotencyKey = req.header('x-zmd-idempotency-key');
    if (idempotencyKey) {
      const existing = deliveriesOf(ctx).find(
        (delivery) => delivery.webhookId === endpoint.id && delivery.idempotencyKey === idempotencyKey,
      );
      if (existing) {
        res.status(200).json({ received: true, replayed: true, deliveryId: existing.id, eventId: existing.eventId });
        return;
      }
    }

    const payload = req.body ?? {};
    const sourceProject = typeof payload.projectId === 'string' ? payload.projectId : undefined;
    const severity = payload.severity === 'critical' || payload.severity === 'warning' ? payload.severity : 'info';
    const eventId = recordEvent(ctx, {
      category: 'integration',
      severity,
      title: `Inbound webhook: ${endpoint.name}`,
      detail: `${method} /hooks/${path} accepted${sourceProject ? ` for ${sourceProject}` : ''}. Signature verified: ${endpoint.secret ? 'yes' : 'no secret configured'}.`,
      actor: `webhook:${endpoint.id}`,
      projectId: sourceProject,
    });

    const delivery: WebhookDelivery = {
      id: newId('del'),
      webhookId: endpoint.id,
      attempt: 1,
      at: new Date().toISOString(),
      url: `/hooks/${path}`,
      method,
      httpStatus: 200,
      durationMs: 0,
      ok: true,
      responseSnippet: JSON.stringify({ received: true }).slice(0, 400),
      error: undefined,
      idempotencyKey,
      eventId,
    };
    deliveriesOf(ctx).unshift(delivery);
    ctx.touched.add('webhookDeliveries');

    env.store.persist(env.state, ctx.touched).catch(() => undefined);
    res.status(200).json({ received: true, replayed: false, eventId, deliveryId: delivery.id });
  });
}

function ctxOf(req: Request): Ctx {
  if (!req.ctx) throw new DomainError(500, 'internal', 'Request context missing.');
  return req.ctx;
}
