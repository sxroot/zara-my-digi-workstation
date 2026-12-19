# Chapter 01 — Product Vision and Scope

## 1.1 Product definition

**Zara My Digi** is a private personal digital operating platform for the Founder. It combines a project portfolio, multi-agent development coordination, automation control, external integrations, knowledge retrieval, approvals, and daily reporting in one web and mobile experience.

The Founder should not need to manually copy status updates between separate agent chats, project databases, GitHub, spreadsheets, and automation tools when those systems can exchange authorized structured events.

Zara is the conversational assistant and command interface. Zara My Digi is the persistent application, data layer, and control surface.

## 1.2 Primary outcome

Give the Founder one reliable place to understand what is happening across projects and to approve, assign, automate, and review work without losing control of project boundaries.

## 1.3 Confirmed product requirements

The following requirements come from the Founder’s discussions and are treated as confirmed at the product-intent level:

- Private personal platform, not a public SaaS product in the initial scope.
- Web and mobile user experience.
- Multiple projects can be registered and monitored.
- Multiple AI coding agents and Managers can work across projects.
- Agent identities and roles must be stable and individually scoped.
- Agents should update structured status in their project’s management data rather than relying on manual chat-copying.
- Manager M should detect new events, inspect the changed project state, understand dependencies, and prepare the next plan or prompt.
- Founder approval should be available in the platform before actions that require it.
- Agent assignments and messages should be delivered through supported channels or integrations; manual handoff remains possible when no reliable adapter exists.
- Project-specific agents must not modify data owned by other agents without authorization.
- n8n and webhooks should support flexible automation, including configurable GET and POST integrations.
- JSON import/export should support configuration portability.
- MariaDB is the intended central database direction.
- Google Sheets and Google Drive are relevant connected services for reporting and document storage.
- GitHub, LinkedIn, Facebook, Instagram, TikTok, and other tools should be considered in the integration catalogue.
- Daily summaries and cross-project answers should be available through Zara.

## 1.4 Main user and actors

| Actor | Responsibility |
|---|---|
| Founder | Product owner, final authority, approvals, priorities, cross-project decisions |
| Zara Assistant | Conversational interface; retrieves evidence, explains status, prepares action previews |
| Manager M | Project planning, task coordination, dependency checks, agent dispatch, integration review |
| Developer agent | Implements assigned work and updates only authorized records |
| Reviewer / QA agent | Independently checks implementation and evidence |
| Automation service | Executes approved triggers and workflows |
| Connector identity | Exchanges data with a provider using explicitly granted permissions |

Initially, the Founder is the only human user. The design should not require a multi-tenant SaaS model, billing, or public user onboarding.

## 1.5 Core use cases

### Cross-project visibility
The Founder asks which agents are active, idle, blocked, or waiting for review across Gazi Electronics, Your Choice, SOJIX, and other registered projects. The answer must include data freshness and evidence.

### Automatic project updates
A developer agent records progress, a blocker, a completed task, or a handoff in its project management system. A structured event reaches Zara My Digi. The Manager receives a relevant update without the Founder copying text between chats.

### Manager planning
The Manager reads the current task, dependencies, ownership, contracts, recent changes, and evidence. It proposes the next useful task or plan and routes it for the appropriate approval.

### Founder approval
A proposed assignment, scope change, integration action, or sensitive operation appears in the Approval Center with context, impact, target agent, and expected result. The Founder approves or rejects it.

### Automation control
The Founder configures a workflow or webhook through Zara My Digi. The platform validates the configuration and passes an approved definition to n8n or another selected execution engine.

### Daily briefing
Zara summarizes project changes, agent activity, pending approvals, blockers, completed verification, new content ideas, and upcoming work using connected records.

### Knowledge retrieval
The Founder asks for a project decision, GitHub change, design prompt, document, or daily summary. Zara retrieves the relevant source and identifies what is confirmed versus inferred.

## 1.6 Product boundaries

Zara My Digi is not intended to:

- Replace GitHub as the source of truth for code, commits, pull requests, and repository history.
- Replace each project's application database.
- Replace n8n's execution engine or recreate every n8n node.
- Pretend that every AI coding tool exposes the same remote-control API.
- Publish social content or modify external accounts without the required platform permission and approval.
- Treat a Markdown status report as authoritative when a structured project record is available.
- Automatically execute every Manager recommendation.
- Become a public multi-user SaaS before the personal workflow is proven.

## 1.7 Product principles

1. **Founder remains in control.** Recommendations and automation do not silently become approvals.
2. **Evidence before conclusions.** Status answers show source, timestamp, and confidence.
3. **Project ownership remains local.** Cross-project visibility does not grant cross-project write access.
4. **Events reduce manual coordination.** Important changes should be emitted as structured events.
5. **Adapters keep tools replaceable.** One provider outage should not break the entire platform.
6. **UI and backend contracts evolve together.** UI-first work uses explicit mock adapters and stable domain concepts.
7. **Human-readable and machine-readable records coexist.** Markdown is useful for plans and handoffs; databases are better for live state and permissions.
8. **Start with a modular system.** Do not introduce distributed infrastructure before actual concurrency and scale require it.

## 1.8 Success measures

Initial measures should focus on reliability and reduced manual coordination rather than vanity metrics:

- Percentage of agent status changes captured automatically.
- Time from a project event to Manager visibility.
- Number of manual copy/paste handoffs avoided.
- Percentage of proposed actions with traceable approval records.
- Percentage of task status claims linked to evidence.
- Cross-project status freshness.
- Webhook delivery success, retry, and duplicate rates.
- Time required to recover the system after a failed integration.

Targets should be agreed after a baseline is measured.

## 1.9 Naming and history

The current product meaning is a personal digital operating platform. A historical July 2026 discussion used the same name for a 3D virtual try-on concept. That older concept is preserved as historical context in Chapter 16 and is not part of the current scope unless the Founder explicitly reintroduces it.

## 1.10 Related chapters

- Chapter 02 — UI and product experience
- Chapter 03 — System architecture
- Chapter 06 — Agent governance and LMADF
- Chapter 13 — UI-first delivery roadmap
- Chapter 16 — Decisions, risks, and historical context
