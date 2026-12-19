# Chapter 12 — UI-to-Backend Integration Map

## 12.1 Purpose

This chapter ensures the complete UI can be built first and later connected to real backend services without redesigning every screen.

Every UI section must have a domain model, service boundary, data requirements, events, permissions, and meaningful mock adapter behavior.

## 12.2 Integration matrix

| UI section | Main domain data | Backend service | Important events | Permission |
|---|---|---|---|---|
| Command Center | Project summaries, agent presence, alerts, briefing | Dashboard/query service | project.updated, agent.status_changed, approval.requested | Founder read |
| Projects | Project, environment, connector, repo references | Project service | project.created, connector.health_changed | Founder manage |
| Agent Hub | Agent, membership, capability, session, scope | Agent service | agent.registered, agent.heartbeat_received | Founder manage; scoped agent self-read |
| Manager Hub | Plans, dependencies, proposals, review | Orchestration service | plan.proposed, task.ready, verification.requested | Manager scoped; Founder approve |
| Inbox | Messages, rooms, handoffs | Messaging service | message.created, message.acknowledged | Room membership |
| Approval Center | Approval request, decision, execution result | Approval service | approval.requested, approval.decided | Founder decide |
| Workflow Studio | Workflow, version, trigger, run | Workflow service + engine adapter | workflow.published, workflow.run_failed | Founder manage |
| Integration Hub | Provider, connection, scopes, sync health | Integration service | integration.health_changed, provider.sync_completed | Founder manage |
| Knowledge Center | Source, document, index reference | Knowledge service | knowledge.source_updated | Source scope |
| Daily Briefing | Summary, source refs, delivery | Reporting service | briefing.generated | Founder read |
| Settings / JSON | Config package, schema, import job | Configuration service | config.imported, config.exported | Founder manage |

## 12.3 Domain model expectations

The UI should use stable client-facing types for:
- ProjectSummary
- Project
- Environment
- Agent
- AgentMembership
- AgentCapability
- AgentPresence
- Phase
- Task
- Dependency
- Message
- GuestRoom
- Handoff
- Artifact
- ValidationRun
- Decision
- Approval
- Integration
- WebhookEndpoint
- Workflow
- WorkflowVersion
- WorkflowRun
- KnowledgeSource
- Briefing
- AuditEvent
- ImportExportJob

Exact fields should be finalized through schema and API design. Avoid duplicating the database model directly into the UI where a purpose-built view model is better.

## 12.4 Service adapter pattern

Components call typed application services such as:
- projectService.list/get/create/update
- agentService.list/get/register
- taskService.list/get/proposeAssignment/updateStatus
- messageService.list/acknowledge/send
- approvalService.list/decide
- workflowService.list/validate/publish/run/listRuns
- integrationService.list/connect/disconnect/health
- knowledgeService.search/getSource
- briefingService.list/generate/export
- configService.previewImport/applyImport/export

These are logical interfaces, not approved endpoints. The mock implementation and live implementation must satisfy the same interface.

## 12.5 Mock-to-live replacement

1. Build UI against typed interfaces.
2. Provide fixture-backed mock adapter.
3. Use deterministic sample projects, agents, tasks, and events.
4. Mark mock mode visibly in development.
5. Implement API client against the documented contract.
6. Add authentication and permission handling.
7. Switch configuration to the live adapter.
8. Validate parity between mock and live states.
9. Remove demo-only assumptions.

## 12.6 Screen interaction states

For each primary screen define:
- Initial loading.
- Empty state.
- Normal state.
- Partial/stale data.
- API failure.
- Offline/reconnect.
- Permission denied.
- Validation failure.
- Pending approval.
- Successful action with provider evidence.

## 12.7 No direct external execution from UI

The UI must not directly call n8n, GitHub, Google, or social provider APIs using long-lived credentials. It calls the Zara backend. The backend checks permission, approval, scope, and provider capability before routing the action.

## 12.8 Integration acceptance

A UI section is integration-ready when:
- Its data fields are mapped to a documented service contract.
- Its actions have clear authorization and approval rules.
- Mock and live adapters share the same interface.
- Loading, stale, error, and permission states are handled.
- Important state changes are represented by events.
- Evidence and source timestamps can be displayed.

## 12.9 Related chapters

- Chapter 02 — UI experience
- Chapter 03 — Architecture
- Chapter 04 — Database
- Chapter 05 — Backend and events
- Chapter 11 — JSON configuration
