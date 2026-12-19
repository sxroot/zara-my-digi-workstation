# BACKEND-HANDOFF-REPORT.md
## Zara My Digi — Backend & API integration (Phase 2)

**Basis:** the completed UI-first build (Phase 1) + blueprint chapters 01, 02, 03, 12, 13.
**Scope of this phase:** convert the simulated frontend into a full-stack application — real
control-plane API, designed MariaDB schema with migrations, real auth/authorization, real webhook
execution, and every existing screen/control backed by persistent server-side data.

Status legend: `IMPLEMENTED` (built + exercised) · `VERIFIED` (exercised through the running stack,
automated checks recorded) · `SIMULATED` (intentionally local, labelled in the UI) ·
`NOT VERIFIED HERE` (implemented but cannot be executed in this environment) ·
`NOT IMPLEMENTED` (later phase).

---

## 1. Summary

The frontend now runs in two modes against the same interface:

- **Full-stack mode (default when the control plane is reachable):** the gateway
  (`src/services/gateway.ts`) routes every service call to the API. A session is required
  (login screen, server-verified), roles are enforced server-side, and all writes persist through
  the store driver.
- **Local demo mode (static preview / plane unreachable):** the original deterministic adapters take
  over transparently, so no screen breaks and the offline/stale states stay honest. The UI never
  claims API data when the plane is down.

Verified in this environment: API contract smoke (25 checks), full-stack browser sweep (login →
Command Center, Manager Hub dispatch, approval decision via API, projects, inbox, knowledge,
briefing, settings, integrations, workflow editor) with **zero console errors**, and persistence
across a server restart.

## 2. Architecture

```
React UI (Vite, dist/)  →  src/services/gateway.ts  →  fetch /api/*  →  Express control plane
                                                                          │
                                                           ┌──────────────┴──────────────┐
                                                     embedded driver                MariaDB driver
                                                  (JSON file, default)          (mysql2 pool,
                                                  server/.data/state.json       migrations/*.sql)
```

- `server/index.ts` — bootstrap, security headers, CORS allow-list, rate limit, auth routes,
  static UI serving, SPA fallback, error handler, graceful shutdown.
- `server/auth.ts` — scrypt password hashing (per-user salt, timing-safe compare), HMAC-SHA256
  session tokens (12h), seeded Founder + read-only viewer, role middleware.
- `server/logic.ts` — domain logic over the control-plane state (projects, tasks, agents,
  assignments, inbox, approvals, workflows, integrations, knowledge, briefing, dashboard, settings,
  config import/export, event recording + Manager escalation).
- `server/store.ts` — `EmbeddedStore` (file-backed, default) and `MariadbStore` (mysql2 pool,
  applies migrations on boot, seeds when empty, write-through persistence per touched collection).
- `server/routes.ts` — all `/api` routes with the `{data, meta}` envelope, validation, role checks.
- `server/webhooks.ts` — configurable inbound/outbound webhooks (signature, idempotency, retries,
  delivery history) and the n8n adapter (real health check + dispatch).
- `migrations/001_init.sql` — full relational schema (26 tables, FKs, indexes).

Run: `npm run server` (serves API + built UI on `:8787`) · `npm run dev:server` (watch) ·
`npm run db:migrate` (one-shot migration runner).

## 3. Database structure (migrations/001_init.sql)

| Table | Purpose |
| --- | --- |
| `users` | control-plane accounts (scrypt hash + salt; role founder/viewer) |
| `projects` | registry, status/health/owner/cadence, connectors aggregate, tags |
| `phases` | project phases (FK project) |
| `tasks` | tasks with status/priority/assignee/phase (FK project) |
| `task_dependencies` | prerequisite links between tasks (FKs both sides) |
| `agents` | agent identities, role, host, presence/heartbeat |
| `agent_memberships` | project membership + write scope (ownership boundary) |
| `assignment_drafts` | Manager proposals (FK project/agent/task) |
| `guest_rooms`, `room_participants` | guest rooms per project + participants |
| `messages` | room messages (category, read/acknowledged flags, FK room) |
| `handoffs`, `blockers` | work handoffs; blocker records with severity/status |
| `approvals`, `approval_evidence`, `approval_audit` | approval records, evidence, append-only audit |
| `workflows`, `workflow_versions`, `workflow_runs` | definitions, versions, execution history |
| `integrations` | provider connections, scopes, capability availability, sync health |
| `knowledge_items`, `evidence`, `validation_runs` | knowledge/evidence/test records (FK project) |
| `events` | audit/activity event stream (category, severity, actor, project/agent) |
| `webhook_endpoints`, `webhook_deliveries` | configurable webhooks + delivery history |
| `settings`, `briefings` | single-row aggregate documents |

Design rule: columns that the API filters/sorts (`project_id`, `agent_id`, `status`, timestamps) are
materialized with indexes; the full client-facing view model is stored per row in `payload` JSON so
the API returns the exact models the UI consumes without per-field joins. `schema_migrations`
tracks applied files.

## 4. Endpoints

See **API.md** — 60+ endpoints across auth, dashboard/events, projects/tasks/dependencies, agents/
assignments, inbox, approvals, workflows, integrations, knowledge, briefing, settings/config JSON,
webhooks and n8n. All mutations are founder-only and audit-logged; the envelope is
`{data, meta}` / `{error:{code,message}}`.

## 5. UI ↔ API integration mapping

Every frontend service keeps its Phase-1 signature; `src/services/gateway.ts` maps each method to an
endpoint and falls back to the local adapter when the plane is unreachable:

| Service (UI) | API |
| --- | --- |
| `api.projects.*` | `/api/projects…` (+ sub-resources) |
| `api.tasks.*` · `api.projectTasks.*` | `/api/tasks`, `/api/projects/:id/tasks`, `/api/validation-runs`, `/api/dependencies`, `/api/assignments` |
| `api.projectConnectors.refreshConnector` | `/api/projects/:id/connectors/:cid/refresh` |
| `api.agents.*` | `/api/agents…`, `/api/agents/:id/activity` |
| `api.assignments.*` | `/api/assignments…` |
| `api.messages.*` · `api.rooms.*` · `api.handoffs.*` · `api.blockers.*` | `/api/messages…`, `/api/rooms…`, `/api/handoffs`, `/api/blockers…` |
| `api.approvals.*` | `/api/approvals…` (+ `/decisions`) |
| `api.workflows.*` | `/api/workflows…` (+ validate/dry-run/publish/enabled/versions/runs) |
| `api.integrations.*` | `/api/integrations…` (+ connect/disconnect/reauthorize) |
| `api.knowledge.*` | `/api/knowledge…` (+ facets) |
| `api.briefing.*` | `/api/briefing…` |
| `api.dashboard.*` | `/api/dashboard`, `/api/events` |
| `api.settings.*` · `api.config.*` | `/api/settings…`, `/api/config…` |

Auth wiring: `src/auth/AuthGate.tsx` probes `/api/health`; reachable → session required (login view,
seeded credentials, server-side role enforcement); unreachable → local demo mode. `src/services/
remote.ts` stores the token, attaches `Authorization`, translates API errors into the UI's error
states, and bumps the global query bus after every successful mutation so all mounted screens
refetch.

## 6. Event-driven coordination (implemented)

- Every mutation records a structured **event** (category, severity, actor, project/agent refs).
- Warning/critical project, agent, and integration events (including signed **inbound webhooks**)
  automatically create a **notification message addressed to Manager M** — escalation only, never an
  assignment.
- Manager proposals are local records; gated delivery requires an Approval Center decision
  (LMADF 2.0 boundary preserved in code and in the API).

## 7. Test results (recorded in this environment)

**Exhaustive endpoint audit (`scripts/api_audit.py`):** **115/115 checks pass**, covering every
public endpoint, every authenticated read, every mutation, and the security surface — 401 without/
with tampered token, viewer role 403 on seven different mutations, enum validation (task/assignment
status, project tags/status), 409 conflicts (duplicate slug, decided approval, n8n connect),
CORS preflight, security headers, SPA deep-link fallback, JSON 404 for unknown API routes, real
outbound webhook delivery, signed inbound hook (+ tampered signature and idempotency replay),
founder-only signing-secret reveal, and honest engine refusal. Failures found by the audit were
fixed (enum validation gaps, JSON 404 for unknown API routes, founder-only signing-secret reveal)
and the audit re-run to green. Persisted-state side effects (duplicate slug 409 on re-runs) are
proof of write-through persistence, not defects.

**Earlier API smoke (25 checks):** 25/25 after corrections (workflow lifecycle create → configure →
validate → publish, n8n honest 409, secret refusal on import, signed inbound hook → event → Manager
notification, persistence across restart).

**Full-stack browser sweep (Playwright, server serving dist):** login → Command Center live from
API, Manager Hub dispatch tab, approval decision executed via API (status + audit updated),
projects, inbox, knowledge, briefing, settings, integrations, workflow editor — **0 console errors,
0 page errors**. Screenshot: `qa/screens/fullstack-command-center.png`.

**Not verified here:** the MariaDB driver (no MariaDB server available in this sandbox) and real
n8n/provider deliveries (no credentials/hosts available). Both are implemented and return honest
failures instead of fabricated success.

## 8. Limitations & remaining work

- **MariaDB driver** is code-complete (migrations, seeding, write-through) but must be exercised
  against a real MariaDB instance before production (`ZMD_STORE=mariadb` + `MARIADB_*`).
- **In-memory read model**: the MariaDB driver loads state at boot and writes through per request —
  correct for the single-node personal control plane (Blueprint 3.4), not for multi-instance
  deployment. A read-replica/query-service split is the next step.
- **Design system v2 (this pass)**: self-hosted **Geist Sans/Geist Mono** (SIL OFL, © Vercel) as the
  product typeface, **Lucide** icons normalized to a 1.75 stroke with a shared `IconTile` treatment
  for every tinted icon container, and an **Untitled-UI-style enterprise palette** (cool-gray
  neutrals + paired status soft/foreground scales) in light and dark. Ship notes: font files are
  self-hosted in `public/fonts` (no CDN dependency); the sidebar source chip now reflects the real
  mode ("Control plane · connected" vs "Mock data · local demo").
- **Advanced security** (refresh tokens, CSRF for cookie flows, per-field RBAC, audit export,
  secrets vault) is the declared next phase; essential auth/validation/rate-limit/headers are done.
- **Webhook UI**: `IMPLEMENTED` — Workflow Studio carries a "Webhooks & delivery" panel
  (`src/components/domain/WebhooksPanel.tsx`) wired to `/api/webhooks*`: create inbound/outbound
  endpoints, real execute (delivery result surfaced), delete, founder-only signing-secret reveal,
  delivery status per row. It states plainly that the panel needs the control plane in local mode.
- **Engine adapter UI**: `IMPLEMENTED` — Settings → Health & backups has an "Automation engine
  (n8n)" card wired to `/api/n8n/status` and `/api/n8n/test` (real health check; honest result).
- **n8n**: dispatch is real when `N8N_BASE_URL` + `N8N_API_KEY` are configured and the health check
  passes; otherwise it refuses with a clear message. No execution is simulated as success.
- Unit/CI test suite for the server, plus OpenAPI generation, are remaining work; API.md is the
  current contract.
