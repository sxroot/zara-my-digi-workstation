# Chapter 03 — System Architecture

## 3.1 Architecture objective

Create a private, modular control plane that coordinates multiple independent projects, agent runtimes, Managers, workflow engines, and external services without taking ownership of their application data or source repositories.

## 3.2 Proposed high-level architecture

1. **Web and mobile clients** — the Founder’s interface and Zara assistant experience.
2. **Application API / backend** — authentication, authorization, domain services, validation, approvals, and data access.
3. **Central control-plane database** — global project registry, integration registry, global approvals, event index, and cross-project read models.
4. **Project connectors** — authenticated adapters to each project's management database, API, GitHub repository, or local agent bridge.
5. **Agent adapters** — supported paths for agent tools to report state and receive assignments.
6. **Event intake and delivery** — webhook endpoints, event validation, idempotency, outbox, retry, and subscriptions.
7. **Automation engine** — n8n initially as the preferred candidate for configurable external workflow execution.
8. **Provider adapters** — GitHub, Google, social platforms, hosting, domains, and other approved services.
9. **Knowledge and reporting services** — document indexing, evidence retrieval, summaries, and exports.
10. **Observability and recovery** — audit records, health checks, backups, and delivery monitoring.

## 3.3 Control plane and project plane

### Zara My Digi control plane

Owns:
- Founder profile and application preferences.
- Project registry and connector registry.
- Global agent/Manager catalogue and project memberships.
- Global permission policies and integration identities.
- Founder approval records.
- Automation definitions and provider references.
- Cross-project event index and status projections.
- Global search index and daily briefing records.
- Audit and security events.

### Project plane

Each project retains:
- Application database and production data.
- Source code, branches, commits, issues, and deployment configuration.
- Project-specific management records such as tasks, phases, dependencies, guest rooms, agent assignments, validation runs, and evidence.
- Project-specific agents and Managers.
- Local project rules and approved LMADF-compatible state.

Zara My Digi connects to project data through an explicit project connector. It should not silently replace or migrate an existing project database.

## 3.4 Recommended initial deployment shape

**PROPOSED:** Start with a modular monolith backend and a separate worker/event-processing process, not a fleet of microservices.

Suggested logical modules:
- Identity and access.
- Project registry and project connectors.
- Agents and Manager coordination.
- Tasks, phases, dependencies, and messages.
- Approval and audit.
- Webhook/event intake.
- Workflow and integration registry.
- Knowledge and reporting.
- Configuration import/export.

These may initially deploy as one backend application plus worker process while retaining module boundaries.

## 3.5 Event-driven coordination

The core event flow should be:

1. An agent or project tool changes an authorized project record.
2. The project management layer commits the state change and records an event in the same transaction where possible.
3. A project connector or outbox worker delivers the event to Zara My Digi.
4. Zara verifies source identity, signature, schema, project membership, timestamp, and idempotency key.
5. Zara stores the event and updates its cross-project projection.
6. The Manager inbox receives a new event or task signal.
7. Manager reads the latest authoritative project state before deciding what the event means.
8. Manager creates a proposed plan, message, review, or assignment.
9. Founder approval is requested where policy requires it.
10. An approved action is delivered through the relevant agent adapter or automation connector.
11. Delivery and execution results are recorded.

A webhook notification is a signal to inspect current state, not proof that every detail in its payload is current.

## 3.6 Data authority and freshness

Every data source must be registered with:
- Owner and system name.
- Project scope.
- Read/write capability.
- Authentication method.
- Last successful sync.
- Data freshness expectation.
- Authoritative fields.
- Failure and recovery behavior.

If a project connector is unavailable, show the last-known value and its timestamp. Do not display stale data as live.

## 3.7 Agent runtime adapters

Different coding tools expose different capabilities. Zara My Digi should use an adapter interface rather than assume one universal remote-control API.

Potential adapter types:
- Local CLI or desktop bridge.
- Repository event or GitHub webhook.
- MCP server/client integration.
- Agent-host-specific API or extension.
- Project-local command/CLI.
- Manual copy/paste handoff fallback.

Each adapter declares supported capabilities: status reporting, inbox polling, assignment delivery, progress streaming, cancellation, artifact links, and verification evidence. Unsupported capabilities must be visible.

## 3.8 Reliability patterns

- Durable event inbox and transactional outbox.
- Idempotency keys for duplicate webhook deliveries.
- Bounded retries with backoff.
- Dead-letter or failed-delivery queue.
- Periodic reconciliation against project source of truth.
- Event sequence or cursor tracking.
- Correlation IDs across Manager, agent, workflow, and provider actions.
- Explicit timeout and cancellation states.
- Manual recovery for actions that cannot be safely retried.

## 3.9 Real-time UI updates

Use server-sent events or WebSockets for relevant live UI changes after the backend is available. The transport is an implementation choice. The durable database remains the source for current state; a live connection is only a delivery mechanism.

## 3.10 Avoid premature complexity

Do not introduce Kafka, Kubernetes, multi-region deployment, service mesh, or distributed databases for the first personal release without measured need. A modular backend, MariaDB, a worker, and an automation engine may be sufficient initially.

## 3.11 Related chapters

- Chapter 04 — Data and database design
- Chapter 05 — Backend, APIs, and event contracts
- Chapter 06 — Agent governance and LMADF
- Chapter 07 — Automation and Workflow Studio
- Chapter 15 — Operations and recovery
