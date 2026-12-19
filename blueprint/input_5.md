# Chapter 13 — UI-First Delivery Roadmap

## 13.1 Delivery philosophy

Build the complete user experience first, then connect real data and execution capabilities in controlled phases. Do not start by implementing every integration or migrating every project database.

Each phase must have an owner, approved scope, dependencies, acceptance criteria, and evidence. Use the LMADF 2.0 governance model.

## 13.2 Phase 0 — Blueprint and decisions

**Goal:** Make the planning book coherent and identify material open decisions.

Deliverables:
- Product vision and scope.
- Screen inventory and navigation.
- Architecture and data boundaries.
- UI-to-backend integration map.
- Open-source resource register.
- Decision and risk register.
- First implementation phase brief.

Exit criteria:
- Founder approves product scope and initial UI direction.
- Web/mobile strategy is selected for the first implementation.
- No unresolved ambiguity blocks UI structure.

## 13.3 Phase 1 — Full UI shell and design system

**Goal:** Create a complete responsive UI with mock data.

Deliverables:
- App shell and navigation.
- Design tokens and reusable components.
- Command Center.
- Project workspace.
- Agent Hub and agent details.
- Manager Hub.
- Inbox and guest rooms.
- Approval Center.
- Workflow Studio UI.
- Integration Hub.
- Knowledge Center and Daily Briefing.
- Settings and JSON import/export screens.
- Responsive desktop/mobile states.

Exit criteria:
- All agreed screens exist and are navigable.
- Core interactions work with deterministic mock adapters.
- No dead controls or false success states.
- Desktop and mobile acceptance evidence is recorded.

## 13.4 Phase 2 — Domain contracts and central backend

**Goal:** Implement the minimal control-plane API and central MariaDB schema.

Deliverables:
- Founder authentication.
- Project registry.
- Agent and membership registry.
- Task/message/approval domain contracts.
- Audit and event storage.
- OpenAPI contract.
- Mock-to-live adapter switch.

Exit criteria:
- UI uses real API for the selected core screens.
- Authorization is tested server-side.
- Database migration and backup procedures are verified in a non-production environment.

## 13.5 Phase 3 — Project-local management connectors

**Goal:** Connect one pilot project end-to-end without replacing its source of truth.

Deliverables:
- Project connector contract.
- One project-local agent/status update endpoint or bridge.
- Event outbox and central ingestion.
- Manager inbox event handling.
- Cross-project status projection.
- Reconciliation and failure handling.

Exit criteria:
- Agent status changes appear in Zara without manual copying.
- Duplicate and out-of-order events are handled.
- Stale/offline states are visible.
- Project-local ownership is enforced.

## 13.6 Phase 4 — Manager planning and Founder approvals

**Goal:** Make Manager proposals actionable with controlled approval.

Deliverables:
- Dependency inspection.
- Plan/task proposal records.
- Approval queue and audit.
- Approved assignment dispatch adapter for one supported host.
- Manual handoff fallback.
- Dispatch acknowledgement and failure states.

Exit criteria:
- Manager cannot silently execute a gated action.
- Founder approval is bound to an exact proposed action.
- Delivery success is confirmed by the adapter.

## 13.7 Phase 5 — n8n and webhook integration

**Goal:** Connect the Workflow Studio to an actual automation engine.

Deliverables:
- n8n connection and health.
- Workflow catalogue and version references.
- Webhook registry.
- Trigger/action configuration.
- Execution history and correlation IDs.
- Safe test, publish, pause, and disable controls.

Exit criteria:
- One approved workflow runs end-to-end.
- Signature/idempotency/retry behavior is tested.
- Workflow failure and replay behavior are understood.

## 13.8 Phase 6 — External providers and reporting

**Goal:** Add useful integrations incrementally.

Potential order:
1. GitHub read visibility and webhooks.
2. Google Drive reports/documents.
3. Google Sheets summaries.
4. Additional project connectors.
5. Hosting/domain health inventory.
6. Social platform idea/draft workflows.
7. Publishing and analytics only after official API access is confirmed.

Exit criteria for each provider:
- Actual permissions and scopes are recorded.
- Read/write capabilities are tested separately.
- Rate limits and failure states are handled.
- Sensitive actions require approval.

## 13.9 Phase 7 — Zara assistant and knowledge

**Goal:** Answer cross-project questions from authorized, cited evidence.

Deliverables:
- Search across approved sources.
- Project and time filters.
- Source freshness.
- Daily briefing.
- Action preview and approval routing.
- Retrieval permission checks.

Exit criteria:
- Answers link to source records.
- Stale/missing data is disclosed.
- No unauthorized project data appears in results.
- Actions are confirmed only after provider success.

## 13.10 Phase 8 — Mobile and advanced capabilities

Depending on the first UI choice:
- Native packaging or React Native app.
- Push notifications.
- Offline read/cache for selected non-sensitive views.
- Secure deep links.
- Background sync.
- Expanded agent host adapters.
- More workflow templates and integrations.

## 13.11 Pilot strategy

Start with one project that has a reliable management state store and an accessible event/connector path. Gazi Tech or another active project may be a candidate, but the Founder should choose after source and database readiness are checked.

Do not connect all projects at once. Prove identity, scope, event delivery, Manager review, approval, and dispatch in one pilot first.

## 13.12 Change control

A new feature or integration must identify:
- Product outcome.
- UI section.
- Data ownership.
- API/event contract.
- Agent or automation permissions.
- Approval requirements.
- Dependencies and rollback.
- Acceptance evidence.

## 13.13 Related chapters

- Chapter 02 — UI
- Chapter 03 — Architecture
- Chapter 06 — LMADF
- Chapter 12 — Integration map
- Chapter 16 — Decisions and risks
