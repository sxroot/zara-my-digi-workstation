# Zara My Digi — API documentation (control plane v1.0.0)

Base URL: `http://localhost:8787` (same origin when the server serves the built UI).
All responses use one envelope:

```json
{ "data": { … }, "meta": { "stale": false, "source": "api", "updatedAt": "2026-12-12T09:30:00Z" } }
```

Errors:

```json
{ "error": { "code": "validation_failed", "message": "…", "details": null } }
```

Status codes: `200` ok · `201` created · `204` logout · `400` malformed · `401` unauthorized ·
`403` role required · `404` not found · `409` conflict/state · `422` validation failed ·
`429` rate limited · `500` internal.

Authentication: `POST /api/auth/login` → `{ token, user }`. Send `Authorization: Bearer <token>`.
Tokens are HMAC-SHA256 (12h expiry), signed with `SESSION_SECRET`. Roles: `founder` (full control),
`viewer` (read-only) — **every mutating route requires the founder role and is enforced server-side**.

## Auth

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/auth/login` | `{email, password}` → token + user |
| GET | `/api/auth/me` | session user |
| POST | `/api/auth/logout` | 204 (stateless; client discards token) |
| GET | `/api/health` | public probe `{status, store, version}` |

## Dashboard & events

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/dashboard` | cross-project snapshot (projects, counts, connector warnings, briefing, freshness) |
| GET | `/api/events` | full audit/event feed, newest first |

## Projects, tasks, dependencies

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/projects?query&status&health&sort` | filter + sort registry |
| POST | `/api/projects` | `{name, summary, status?, owner?, cadence?, tags?}` |
| GET / PATCH | `/api/projects/:id` | read / update (PATCH founder-only) |
| GET | `/api/projects/:id/tasks` · `/phases` · `/dependencies` · `/agents` · `/evidence` · `/validation-runs` · `/connectors` · `/timeline` | workspace aggregates |
| POST | `/api/projects/:id/tasks` | `{title, detail?, priority?, status?, assigneeAgentId?, phaseId?, dueAt?}` |
| POST | `/api/projects/:id/connectors/:connectorId/refresh` | re-sync connector (recorded as event) |
| GET | `/api/tasks` · `/api/validation-runs` · `/api/dependencies` | cross-project collections |
| PATCH | `/api/tasks/:id` | `{status}` — emits status-change event |

## Agents & assignments

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/agents?projectId&role&status&host&query` | directory |
| GET | `/api/agents/:id` · `/memberships` · `/activity` | identity, scopes, aggregate activity |
| GET | `/api/assignments` · POST `/api/assignments` | local proposals (`{projectId, agentId, taskId, title, rationale}`) — creation validates project membership (ownership boundary) |
| PATCH | `/api/assignments/:id` | `{status}` local proposal states only |

## Inbox (messages, rooms, handoffs, blockers)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/messages?tab&q&projectId&unreadOnly` | tab: all/messages/rooms/handoffs/blockers/notifications |
| GET | `/api/messages/:id` · POST `…/read` · POST `…/acknowledge` · POST `…/replies` | thread actions; replies are coordination, never assignments |
| POST | `/api/messages` | `{roomId, recipientId, recipientName, subject, body, category?}` |
| GET | `/api/rooms` · `/api/rooms/:id` · `/api/rooms/:id/messages` · POST `/api/rooms/:id/read` | guest rooms |
| GET | `/api/handoffs` · `/api/blockers` · POST `/api/blockers/:id/resolve` | coordination records |

## Approvals

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/approvals?status&kind&risk&query` | queue ordered pending-first |
| GET | `/api/approvals/:id` | exact action, scope, risk, reversibility, evidence, impact, audit |
| POST | `/api/approvals/:id/decisions` | `{decision: approved\|rejected\|changes_requested\|deferred, note?}` — audit entry appended; 409 once decided |

## Workflows

| Method | Path | Notes |
| --- | --- | --- |
| GET / POST | `/api/workflows` | catalogue / create draft |
| GET / PATCH | `/api/workflows/:id` | definition (nodes, edges, config, retry, credential ref) |
| POST | `/api/workflows/:id/validate` · `/dry-run` | server-side checks; dry-run is labelled `simulated: true` |
| POST | `/api/workflows/:id/publish` · `/enabled` | publish bumps version + records version; `{enabled}` toggles |
| GET | `/api/workflows/:id/versions` · `/runs` | history |

## Integrations

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/integrations?category&status&query` · `/api/integrations/:id` | registry with capability availability |
| POST | `/api/integrations/:id/connect` · `/disconnect` · `/reauthorize` | simulated registry state; `409` for n8n (engine not running) and unavailable providers |

## Knowledge & briefing

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/knowledge?q&type&projectId&source&agent&topic&dateFrom&dateTo` · `/api/knowledge/:id` | search + item |
| GET | `/api/knowledge/facets` | `{sources, types}` |
| GET | `/api/briefing?scope=daily\|weekly&date` · POST `/api/briefing/regenerate` | generated from live records |

## Settings & configuration JSON

| Method | Path | Notes |
| --- | --- | --- |
| GET / PATCH | `/api/settings` · POST `/api/settings/backup` | profile/preferences/health/backups (deep-merged sections) |
| GET | `/api/config/export` · `/api/config/sample-schema` | JSON package (`zmd.config.v1`) |
| POST | `/api/config/preview-import` · `/api/config/apply-import` | validation, secret refusal (never imports credentials, never executes code) |

## Webhooks (configurable GET/POST) & n8n

| Method | Path | Notes |
| --- | --- | --- |
| GET / POST | `/api/webhooks` | `{name, direction: inbound\|outbound, method: GET\|POST, path?|url?, headers?, retry?, enabled?}` — inbound endpoints get a server-generated signing secret (never returned again) |
| PATCH / DELETE | `/api/webhooks/:id` | update / remove |
| POST | `/api/webhooks/:id/execute` | **real** outbound delivery with `X-ZMD-Signature: sha256=HMAC(secret, ts.body)` and bounded retries; every attempt recorded |
| GET | `/api/webhooks/:id/deliveries` | delivery history |
| ANY | `/hooks/:path` | **public** inbound endpoint: signature + 5-minute timestamp window verified, `X-ZMD-Idempotency-Key` replays, event recorded and escalated to the Manager inbox on warning/critical |
| GET | `/api/n8n/status` | honest engine state (`configured`, `running`) |
| POST | `/api/n8n/test` | real `GET {N8N_BASE_URL}/healthz`; updates `settings.health` |
| POST | `/api/n8n/dispatch` | hands a **published** workflow to the engine; `409` unless configured and healthy; result recorded as a workflow run |

## Server-side guarantees

- **Ownership boundaries**: assignment creation rejects agents without project membership;
  project/task writes recompute project aggregates and are audit-logged.
- **Approval boundaries**: no route executes a gated action — decisions only flip approval state.
- **Validation**: every mutation checks required fields, lengths, enums and references (422 on
  failure). Unknown routes 404; state conflicts 409.
- **Credential protection**: no secret ever enters or leaves the database; integrations/webhooks
  store credential references only; signing secrets are generated server-side; provider keys are
  environment variables (`N8N_API_KEY`) and are never returned by any endpoint.
- **Essential hardening**: rate limiting (300 req/min/IP), security headers
  (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store`),
  CORS allow-list, 1 MB body limit, scrypt password hashing with timing-safe comparison.
