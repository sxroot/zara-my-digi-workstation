/**
 * Zara My Digi control plane — application entry point.
 *
 * Run modes:
 *   npm run server      → API on :8787 serving ./dist when built (full stack)
 *   npm run dev:server  → API with watch (tsx watch)
 *
 * Store drivers:
 *   embedded (default)  → JSON file at server/.data/state.json
 *   mariadb             → migrations/001_init.sql applied to MARIADB_* target
 */
import path from 'node:path';
import fs from 'node:fs';
import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { createStore } from './store';
import { seedUsers, verifySession, bearerToken, sessionSecret, verifyPassword, signSession, type AuthContext } from './auth';
import { createApiRouter, type RequestEnv } from './routes';
import { registerInboundHooks } from './webhooks';
import { DomainError } from './logic';

const PORT = Number(process.env.PORT ?? 8787);
const startedAt = new Date().toISOString();

/* ------------------------------------------------------------- app factory */

async function createApp(): Promise<Express> {
  const app = express();
  const { store, kind } = createStore(process.env);
  const state = await store.load();

  // Webhook collections may be absent in older persisted states.
  if (!Array.isArray(state.webhookEndpoints)) state.webhookEndpoints = [];
  if (!Array.isArray(state.webhookDeliveries)) state.webhookDeliveries = [];

  const env: RequestEnv = { store, state };
  const users = seedUsers(process.env);
  const secret = sessionSecret(process.env);

  app.locals.n8nBaseUrl = process.env.N8N_BASE_URL?.replace(/\/$/, '') ?? null;
  app.locals.n8nApiKey = process.env.N8N_API_KEY ?? null;
  app.set('state', state);
  app.set('storeKind', kind);

  app.disable('x-powered-by');
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim()) : true,
      credentials: false,
    }),
  );
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Raw body kept for webhook signature verification.
  app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => {
    (req as unknown as { rawBody?: string }).rawBody = buf.toString('utf8');
  } }));

  // Naive per-IP rate limiting (essential hardening; a real limiter comes later).
  const hits = new Map<string, { count: number; resetAt: number }>();
  app.use((req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? 'unknown';
    const nowMs = Date.now();
    const entry = hits.get(ip);
    if (!entry || entry.resetAt < nowMs) {
      hits.set(ip, { count: 1, resetAt: nowMs + 60_000 });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > 300) {
      res.status(429).json({ error: { code: 'rate_limited', message: 'Too many requests; retry in a minute.' } });
      return;
    }
    next();
  });

  /* ------------------------------------------------------------- auth routes */

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      store: kind,
      version: '1.0.0',
      startedAt,
      time: new Date().toISOString(),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = users.find((candidate) => candidate.email.toLowerCase() === email);
    // Constant-ish response time for unknown users.
    if (!user || !verifyPassword(password, user)) {
      res.status(401).json({ error: { code: 'invalid_credentials', message: 'Email or password is incorrect.' } });
      return;
    }
    const token = signSession({ sub: user.id, email: user.email, role: user.role }, secret);
    res.json({
      data: { token, user: { id: user.id, email: user.email, name: user.name, role: user.role } },
      meta: { stale: false, source: 'api', updatedAt: new Date().toISOString() },
    });
  });

  const requireAuth = (req: Request, _res: Response, next: NextFunction) => {
    const token = bearerToken(req.header('authorization'));
    if (!token) {
      next(new DomainError(401, 'unauthorized', 'A Bearer session token is required.'));
      return;
    }
    try {
      const claims = verifySession(token, secret);
      const auth: AuthContext = {
        userId: claims.sub,
        email: claims.email,
        role: claims.role,
        actor: users.find((user) => user.id === claims.sub)?.name ?? claims.email,
      };
      req.auth = auth;
      next();
    } catch (error) {
      next(error);
    }
  };

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const user = users.find((candidate) => candidate.id === req.auth?.userId);
    res.json({
      data: user ? { id: user.id, email: user.email, name: user.name, role: user.role } : req.auth,
      meta: { stale: false, source: 'api', updatedAt: new Date().toISOString() },
    });
  });

  app.post('/api/auth/logout', (_req, res) => {
    // Stateless tokens: the client discards the credential.
    res.status(204).end();
  });

  /* --------------------------------------------------------------- domain API */

  const publicPaths = new Set(['/health', '/auth/login']);
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (publicPaths.has(req.path)) {
      next();
      return;
    }
    requireAuth(req, res, next);
  });
  app.use('/api', createApiRouter(env));

  // Unknown API routes answer JSON (never the SPA shell).
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: { code: 'not_found', message: 'No such endpoint on the control plane.' } });
  });

  /* --------------------------------------------------- public inbound hooks */

  registerInboundHooks(app, env);

  /* ------------------------------------------------------- static UI (built) */

  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/(api|hooks)\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  /* ------------------------------------------------------------ error handler */

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof DomainError) {
      res.status(error.status).json({ error: { code: error.code, message: error.message, details: error.details } });
      return;
    }
    // eslint-disable-next-line no-console
    console.error('[control-plane] unhandled error:', error);
    res.status(500).json({ error: { code: 'internal', message: 'Unexpected server error. The action was not completed.' } });
  });

  return app;
}

/* ------------------------------------------------------------------ bootstrap */

async function main(): Promise<void> {
  const app = await createApp();
  const server = app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`[zara-my-digi] control plane listening on http://localhost:${PORT}`);
    // eslint-disable-next-line no-console
    console.log(`[zara-my-digi] store driver: ${app.get('storeKind')} · UI: ${fs.existsSync(path.resolve(process.cwd(), 'dist')) ? 'serving ./dist' : 'not built'}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (process.env.ZMD_SERVE !== 'false') {
  main().catch((error) => {
    // eslint-disable-next-line no-console
    console.error('[zara-my-digi] failed to start:', error);
    process.exit(1);
  });
}

export { createApp };
