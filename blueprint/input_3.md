# Chapter 02 — UI and Product Experience

## 2.1 UI objective

Build a complete, premium, practical web and mobile interface before connecting the live backend. The first UI milestone should demonstrate the entire intended product experience with clearly marked mock data.

The UI must feel like one coherent operating platform, not a collection of unrelated admin panels.

## 2.2 Experience requirements

- Responsive desktop, tablet, and mobile layouts.
- Mobile-first information prioritization for urgent actions and notifications.
- Desktop layouts optimized for multi-project visibility, tables, timelines, and workflow editing.
- Fast navigation between projects, agents, messages, approvals, and automations.
- Clear separation between observed facts, recommendations, simulated UI data, and actions awaiting approval.
- Consistent visual language, component patterns, status vocabulary, and interaction behavior.
- Useful empty, loading, offline, stale-data, error, permission-denied, and success states.
- Keyboard accessibility, visible focus, readable contrast, and sensible touch targets.

## 2.3 Proposed information architecture

| Primary section | Purpose |
|---|---|
| Command Center | Cross-project overview, urgent items, recent events, and daily snapshot |
| Projects | Project registry, health, milestones, repositories, environments, and project-specific workspace |
| Agent Hub | Agent directory, identities, roles, status, capabilities, current work, and sessions |
| Manager Hub | Manager inbox, plans, dependency review, task proposals, verification, and Agent Dispatch |
| Inbox | Messages, guest-room updates, handoffs, blockers, and external notifications |
| Approval Center | Founder decisions, proposed assignments, sensitive operations, and approval history |
| Workflow Studio | Workflow catalogue, visual editor, webhook configuration, execution history |
| Integration Hub | Connected accounts, providers, scopes, health, and sync status |
| Knowledge Center | Documents, project notes, decisions, resources, and searchable evidence |
| Daily Briefing | Daily and weekly summaries, changes, unresolved items, and priorities |
| Settings | Identity, security, preferences, JSON configuration, backups, and system health |

The navigation may be adapted after the first UI prototype, but these capabilities must remain discoverable.

## 2.4 Required screens

### Command Center
- Project cards with health and last-updated timestamps.
- Agent activity summary.
- Pending approval count and urgent blockers.
- Recent project events.
- Quick command entry for Zara.
- Daily briefing preview.
- Stale connector and webhook warnings.

### Project workspace
- Project overview and status.
- Project-specific agents and Managers.
- Tasks, phases, dependencies, milestones, and verification.
- Guest-room communication and inbox.
- Repository and environment references.
- Recent activity and evidence.
- Project-specific integration settings.

### Agent profile
- Stable agent ID and display name.
- Role, host/tool, project membership, capabilities, and scope.
- Current assignment and status.
- Last heartbeat/event and session reference.
- Allowed and forbidden write scopes.
- Recent messages, handoffs, and validation results.

### Manager workspace
- Incoming project events.
- Unread messages and blockers.
- Dependency readiness.
- Proposed next actions.
- Assignment drafts and review findings.
- Verification queue.
- Agent Dispatch preview.

### Approval detail
- Requested action and reason.
- Requesting agent/Manager.
- Target project, agent, integration, or environment.
- Scope and affected records.
- Risk level and reversibility.
- Supporting evidence and expected outcome.
- Approve, reject, request changes, or defer.
- Audit history.

### Workflow Studio
- Workflow list, folders, tags, enabled/disabled state.
- Visual canvas or configuration editor.
- Trigger, action, condition, and integration details.
- GET/POST endpoint configuration where supported.
- Input/output schema and sample payload.
- Credential reference selector; never expose secret values.
- Test/dry-run, publish, version history, and execution logs.

### Integration Hub
- Provider catalogue.
- Connected account identity.
- Granted scopes and capabilities.
- Connection health and last successful sync.
- Reauthorization and disconnect controls.
- Rate-limit and provider error indicators.

### Knowledge and briefing
- Search by project, date, source, agent, and topic.
- Source-linked summaries.
- Daily activity timeline.
- Pending decisions and follow-up actions.
- Export to approved Drive/Sheets destinations.

## 2.5 UI-first implementation contract

During the UI-only phase:

- Use mock data fixtures behind a mock service adapter.
- Do not hard-code mock state into visual components.
- Keep domain types for projects, agents, tasks, messages, approvals, workflows, integrations, and events.
- Model loading, empty, success, error, stale, and permission-denied states.
- Use local simulated actions only where clearly labeled as demonstrations.
- Do not display a successful external action unless a real provider response confirms it.
- Keep API and event contracts documented alongside the UI.
- Use the same component and interaction patterns for mock and future live adapters.

## 2.6 UI-to-service boundaries

UI components should call application services or typed client adapters. They should not connect directly to MariaDB, n8n databases, project databases, or third-party APIs.

The UI should request actions such as “propose assignment” or “approve workflow publication”. The backend checks identity, scope, policy, and approval state before execution.

## 2.7 Native versus responsive app decision

The Founder wants web and mobile access and asked for a full/native UI-first approach. The final implementation route is OPEN:

- A responsive web application/PWA may deliver the first complete experience fastest.
- Expo / React Native may support a shared Android, iOS, and web codebase if native device capabilities are required.
- A web-first UI and a later native shell are also possible.

Do not lock the technology choice until the screen inventory, offline needs, push-notification requirements, device integrations, and development constraints are reviewed. The visual design must support both desktop and mobile from the beginning.

## 2.8 Interaction quality

Required interaction patterns include:
- Search and command palette.
- Global project and agent filters.
- Sortable and filterable data tables.
- Detail drawers or focused detail pages.
- Timeline and event stream.
- Confirm dialogs for consequential actions.
- Optimistic UI only when rollback and failure feedback are correct.
- Undo or cancel for reversible drafts.
- Real-time status refresh with visible freshness.
- Responsive navigation and touch-friendly controls.

## 2.9 Visual workflow canvas

A node-based editor is a candidate for Workflow Studio. React Flow / @xyflow/react is a researched option for a React-based implementation. It is a UI library, not an automation engine. The actual execution remains with n8n or another selected engine.

## 2.10 UI acceptance baseline

The first full UI is acceptable when:
- Every agreed primary section has a complete navigation destination.
- Critical user journeys can be completed using mock adapters.
- Mobile and desktop layouts are both reviewed.
- All visible controls have meaningful behavior or are explicitly disabled with an explanation.
- Loading, empty, error, stale, and approval states are represented.
- UI components do not bypass service adapters.
- A screen-to-data/API/event map exists in Chapter 12.
- No mock action is presented as a real external execution.

## 2.11 Related chapters

- Chapter 03 — System architecture
- Chapter 07 — Automation and Workflow Studio
- Chapter 12 — UI-to-backend integration map
- Chapter 13 — UI-first delivery roadmap
