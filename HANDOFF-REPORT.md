# Zara My Digi — UI Handoff Report

**Deliverable:** complete Phase-1 frontend (full UI shell + design system + mock services) for the
Zara My Digi personal operating platform.
**Blueprint basis:** chapters 01 (vision/scope), 02 (UI & product experience), 03 (architecture),
12 (UI-to-backend integration map), 13 (UI-first delivery roadmap).
**Date of report:** 12 December 2026.
**Status legend:** `IMPLEMENTED` = built and exercised in this build · `SIMULATED` = local demo
behaviour, explicitly labelled in the UI, no external effect · `NOT IMPLEMENTED` = out of scope for
this milestone and not present · `NEEDS REVIEW` = built, but the Founder should confirm the choice.

---

## 1. Summary and honest completion status

The complete UI exists and runs. All eleven primary sections from the brief are implemented as
navigable screens with working controls, linked demo records, and the required interaction states.
The build passes `tsc --strict` and `vite build` with no errors, and a Playwright sweep of every
route (desktop 1440px and mobile 390px, plus tabs, dialogs, palette, theme, offline/stale/error and
role switches) recorded **zero console errors and zero page errors**.

| Area | Status |
| --- | --- |
| App shell: sidebar, top bar, mobile nav, command palette, toasts, dialogs, drawers | `IMPLEMENTED` |
| Command Center (health, presence, approvals, blockers, timeline, Zara preview, connector warnings, freshness) | `IMPLEMENTED` |
| Projects list + project workspace (overview, phases, tasks, dependencies, agents, repo/env, evidence, timeline, connectors) | `IMPLEMENTED` |
| Agent Hub directory + agent profile (identity, scope, capabilities, assignment, messages, handoffs, evidence, history) | `IMPLEMENTED` |
| Manager Hub (events, blockers, dependencies, plans, drafts, reviews, verification, Agent Dispatch) | `IMPLEMENTED` |
| Inbox (messages, guest rooms, handoffs, blockers, notifications; search, read/unread, acknowledge, reply, compose) | `IMPLEMENTED` |
| Approval Center (all six statuses; detail with exact action, scope, risk, reversibility, evidence, impact, audit; four decisions) | `IMPLEMENTED` |
| Workflow Studio catalogue + node canvas editor (select, move, connect, edit, delete, local save; HTTP/webhook config; validate, dry-run, publish, enable/disable, versions, runs) | `IMPLEMENTED` |
| Integration Hub (9 providers, scopes, capabilities, health, sync, connect/disconnect/reauthorize simulated, capability availability) | `IMPLEMENTED` |
| Knowledge Center (search, 7 filter axes, preview, linked records, citations) | `IMPLEMENTED` |
| Daily Briefing (daily/weekly, facts vs recommendations, priorities, failures, integration health, labelled exports) | `IMPLEMENTED` |
| Settings (profile, preferences/theme, notifications, timezone, session/security, health, backups, JSON import/export) | `IMPLEMENTED` |
| Light/dark themes, demo role (Founder/Viewer), offline/stale/error simulation | `IMPLEMENTED` |
| Local persistence of demo changes (localStorage) | `IMPLEMENTED` |
| Backend, auth, database, n8n execution, OAuth, provider calls, push notifications, native apps | `NOT IMPLEMENTED` (by design — Phase 2+) |
| Toast-level **Undo** | `SIMULATED` for integration disconnect (the one destructive local action with a reversible path); other actions confirm before executing and are re-doable manually |
| Node-canvas undo history / multi-select | `NOT IMPLEMENTED` (single-select; delete + re-add is the recovery path) |

Nothing in this build claims an external action happened. Every consequential control is confirmed
and labelled; every export is marked simulated; the workflow engine banner states that n8n is not
running.

## 2. Stack, versions, commands, structure

| Item | Value |
| --- | --- |
| React | 19.2.0 |
| TypeScript | 5.9.3 (strict) |
| Vite | 7.3.6 |
| Tailwind CSS | 4.2.1 (`@tailwindcss/vite`) |
| react-router-dom | 7.13.1 |
| lucide-react | 0.577.0 |
| framer-motion | present in `package.json` (installed with the template; **not used** — no animation dependency is needed) |

Commands: `npm install` · `npm run dev` · `npm run build` (= `tsc -b && vite build`) ·
`npm run preview` · `npm run lint` · `python3 scripts/qa_run.py` (QA + screenshots).

Structure: see `README.md`. Data access is **services only** — `src/services/*` are the single
boundary; pages never import fixtures or the store directly.

## 3. Implemented routes / screens

| Route | Screen | Key content |
| --- | --- | --- |
| `/` | Command Center | 4 summary cards, project health list, agent presence grid, Zara quick command, pending approvals, blockers & priorities, connector warnings, filtered event timeline, briefing preview, freshness strip |
| `/briefing` | Daily Briefing | daily/weekly scope, date control, fact filter chips, recommendations, priorities, agent activity, workflow failures, integration health, JSON/CSV exports, regenerate |
| `/projects` | Projects | search/status/health/sort filters, table (desktop) + cards (mobile), create-project form |
| `/projects/:projectId` | Project workspace | 9 tabs: Overview, Phases, Tasks, Dependencies, Agents, Repo & Environment, Evidence, Timeline, Connectors; edit-project form; add-task form; task drawer with status update |
| `/agents` | Agent Hub | filters (project/role/status/host/search), presence summary, agent cards |
| `/agents/:agentId` | Agent profile | identity, scope/memberships, capabilities (supported/unsupported), current assignment, messages, handoffs, validation runs, evidence, history timeline |
| `/manager` | Manager Hub | tabs: Events, Blockers, Dependencies, Plans & drafts, Reviews & verification, Agent Dispatch; draft creation; local proposal states |
| `/inbox` | Inbox | tabs via `?tab=` (all/messages/rooms/handoffs/blockers/notifications), search, project filter, unread-only, message drawer (acknowledge, reply), room drawer, compose form |
| `/approvals` | Approval Center | status tabs with counts, kind/risk/search filters, decision queue |
| `/approvals/:approvalId` | Approval detail | exact action, target, scope, affected records, risk, reversibility, expected outcome, impact, evidence, audit, Approve/Reject/Request changes/Defer with note + confirm |
| `/workflows` | Workflow Studio | catalogue, filters, create draft, enable/disable, engine banner |
| `/workflows/:workflowId` | Workflow editor | node canvas (select/move/connect/delete), node config (trigger/action/condition/HTTP integration with method, URL, query, headers, body, schema, timeout), workflow settings (inputs/outputs/conditions/retry/credential ref), validate, dry-run, publish, enable/disable, versions, runs |
| `/integrations` | Integration Hub | filters, provider cards, connect/disconnect/reauthorize (simulated), detail drawer with scopes and capability availability |
| `/knowledge` | Knowledge Center | search, type/project/source/owner/topic/date filters, result previews, detail drawer with linked records and citation copy |
| `/settings` | Settings | tabs: Profile, Preferences, Session & security, Health & backups, Data & JSON (export, sample schema, paste/file import, validate, preview, apply) |
| `*` | 404 | calm not-found with links back |

Global: command palette (`⌘K`/`Ctrl+K`) with grouped search results and simulation controls; toast
system; confirm dialogs; tooltips; breadcrumbs in the top bar; notification bell dropdown.

## 4. Components, design tokens, themes

**UI primitives** (`src/components/ui/`): `Button`/`IconButton`/`buttonStyles` (6 variants × 4
sizes), `Badge`/`AgentStatusBadge`/`ApprovalStatusBadge`/`RiskBadge`/`HealthBadge`/`StatusDot`,
`Card`/`CardHeader`/`CardBody`/`CardFooter`/`Progress`, `Field`/`Input`/`Textarea`/`Select`/
`Checkbox`, `Modal`/`ConfirmDialog`/`Drawer` (portal-based, Esc close, focus restore, scroll lock),
`EmptyState`/`LoadingState`/`Skeleton`/`ErrorState`/`PermissionDenied`/`Banner`/`OfflineBanner`/
`StaleBanner`, `ToastProvider`/`useToast` (aria-live region, action buttons, auto-dismiss),
`Tabs` (role=tablist), `Tip` (hover+focus tooltip), `SearchInput`, `Avatar`, `PageHeader`,
`Pagination`, `Kbd`.

**Domain components** (`src/components/domain/`): `StatCard`, `ProjectStatusBadge`, `Freshness`,
`EventTimeline` (category filter chips, severity accents).

**Layout**: `Sidebar` (persistent ≥1024px, grouped nav, demo-mode chip, user card, theme toggle),
`Topbar` (breadcrumb, search, palette, theme, notifications dropdown, avatar), `MobileNav`
(bottom bar: Command, Projects, Inbox, Approvals, More), `MoreNav` (sheet with full nav +
simulation controls), `CommandPalette`, `AppLayout` (global offline/stale/role banners).

**Design tokens** (`src/index.css`, Tailwind v4 `@theme`): semantic palette `bg / surface /
surface-2 / surface-3 / border / border-strong / text / text-2 / muted` plus status hues
`accent (deep green #0d6b5b) / accent-2 (indigo) / warn / danger / success / info / purple`, each
with a soft background and foreground pair so text contrast holds in both themes; `--on-accent`
keeps accent buttons readable in dark mode. Typography: system sans (Inter stack) for UI, mono
(JetBrains Mono stack) for IDs/correlation IDs/JSON, a serif display stack (Iowan/Palatino) used
for the wordmark and the 404. Radii are consistent (rounded-lg controls, rounded-xl surfaces),
shadows are subtle single- and two-layer values defined per theme.

**Themes**: light ("warm paper") and dark (graphite + teal) driven by `data-theme` on `<html>`,
set before first paint in `main.tsx`, switchable from the sidebar, the top bar, Settings, and the
command palette, persisted locally. `prefers-reduced-motion` disables transitions/animations; the
UI otherwise uses only short colour/opacity transitions.

## 5. Working interactions and user flows

Flows that were exercised end-to-end in headless Chromium:

1. **Cross-project triage** — Command Center summary cards route to Projects/Agents/Approvals/
   Manager; project rows open workspaces; agent cards open profiles; the event timeline filters by
   category; the briefing preview opens Daily Briefing.
2. **Zara quick command** — type a prompt (agents/approvals/blockers/projects/briefing), receive a
   simulated preview that cites real demo counts, labelled "no model or backend is connected".
3. **Create a project** — validated modal form → local registry write → toast → appears at the top
   of the list and persists across reload (localStorage).
4. **Project workspace** — switch tabs; edit project (validated form); add task (validated);
   open task drawer; change task status; re-sync a connector (simulated); export the event log.
5. **Approval decision** — open pending approval → Approve/Reject/Request changes/Defer → note +
   confirm → status, decision banner, and audit trail update → reflected in Command Center counts.
6. **Agent review** — filter directory by project/role/status/host; open profile; inspect scopes,
   capability availability (unsupported adapters are explicit), heartbeats, UNKNOWN-vs-IDLE.
7. **Manager coordination** — resolve a blocker (confirmed); create an assignment draft; send for
   review / approve locally / reject locally; dispatch table shows every agent with next action,
   blocker, and owner; "Propose" pre-fills a draft.
8. **Inbox** — search/filter/read-unread; open message → marked read; acknowledge; reply (creates a
   local mock message); guest-room drawer with mark-all-read; compose message (validated).
9. **Workflow authoring** — add trigger/action/condition/integration nodes; drag to move; click to
   select; connect from selected → click target (or via the dropdown); delete node (button or
   Delete key); edit labels and HTTP config (method, URL, query, headers with credential reference,
   body, schema, timeout); edit inputs/outputs/conditions/retry/credential ref; Save locally;
   Validate (checks list); Dry run (simulated node results + correlation ID); Publish (confirm,
   bumps version and records a version entry); Enable/Disable; inspect versions and run history.
10. **Integration lifecycle** — connect (account + scope selection, refuses for n8n with an
    explanation, unavailable for unconfirmed providers); disconnect with Undo toast; reauthorize;
    detail drawer shows scopes, capability modes, rate limit, last error.
11. **Knowledge retrieval** — full-text search plus type/project/source/owner/topic/date filters;
    open item for content, freshness, linked records; copy citation.
12. **Briefing** — switch daily/weekly; filter facts by kind; follow links to records; regenerate
    (simulated); export JSON/CSV (labelled simulated downloads).
13. **Settings** — edit profile/preferences (persisted); switch theme; switch demo role; run
    simulated backup; export configuration; validate an imported package (errors, warnings, counts,
    secret refusal); apply (confirmed) which reloads the local registry; reset all demo data.
14. **Command palette** — search pages/projects/agents/approvals/workflows; arrow/Enter navigation;
    toggle offline/stale/error; switch role; reset.

## 6. Mock models, fixtures, IDs, service methods

**Models** (`src/types.ts`) map to Blueprint ch. 12.3: `Project`, `Phase`, `Task`, `Dependency`,
`EvidenceItem`, `ValidationRun`, `Agent`, `AgentMembership`, `AgentCapabilityState`,
`AssignmentDraft`, `Message`, `GuestRoom`, `Handoff`, `Blocker`, `Approval`, `Workflow`,
`WorkflowNode`, `WorkflowEdge`, `WorkflowVersion`, `WorkflowRun`, `Integration`,
`KnowledgeItem`, `Briefing`, `AuditEvent`, `Settings`, `ImportPreview`.

**Deterministic fixtures** (`src/data/fixtures/`): a fixed demo clock
(`DEMO_NOW = 2026-12-12T09:30:00Z`) keeps every relative timestamp stable.

| Entity | IDs |
| --- | --- |
| Projects | `prj_gazi`, `prj_yourchoice`, `prj_sojix`, `prj_kestrel` |
| Agents | `agt_mgr_m`, `agt_dev_gazi_01`, `agt_dev_gazi_02`, `agt_dev_yc_01`, `agt_rev_01`, `agt_dev_sojix`, `agt_content`, `agt_auto` |
| Tasks | `t_gazi_101…107`, `t_yc_201…205`, `t_so_301…304`, `t_ks_401…402` |
| Phases / dependencies | `ph_gazi_1…3`, `ph_yc_1`, `ph_so_1…2`, `ph_ks_1` · `dep_1…6` |
| Evidence / validations | `ev_gazi_101`, `ev_gazi_106`, `ev_yc_204`, `ev_so_304`, `ev_ks_401` · `vr_gazi_1…2`, `vr_yc_1`, `vr_so_1`, `vr_ks_1` |
| Approvals | `appr_001` pending (assignment), `appr_002` pending (sensitive operation), `appr_003` approved, `appr_004` rejected, `appr_005` changes_requested, `appr_006` expired, `appr_007` cancelled |
| Workflows / versions / runs | `wf_release_check`, `wf_brief`, `wf_social_draft`, `wf_issue_sync`, `wf_backup_alert`, `wf_untitled` · `wf_version_*` · `run_1001…1005` |
| Integrations | `int_github`, `int_drive`, `int_sheets`, `int_n8n`, `int_hosting`, `int_linkedin`, `int_facebook`, `int_instagram`, `int_tiktok` |
| Inbox | rooms `rm_gazi`, `rm_yc`, `rm_sojix` · messages `msg_001…010` · handoffs `hand_1…2` · blockers `blk_1…3` |
| Knowledge | `kn_001…012` |
| Events / assignments | `evt_001…022` · `asg_1…3` |

**Service surface** (all `async`, all return `ApiResult<T>` = `{ data, meta: { stale, source, updatedAt } }`,
all go through `apiResult()` which honours the offline/stale/error simulation):

```
dashboardService.get() · events()
projectService.list/get/create/update · tasks · phases · dependencies · agents · evidence
              · validationRuns · connectors · timeline
projectServiceExtra.refreshConnector(projectId, connectorId)
projectServiceExtras.allTasks() · allRuns() · allDependencies()
taskService.list/create/updateStatus/proposeAssignment
agentService.list/get/memberships/activity(agentId)
assignmentService.list/create/setLocalStatus
messageService.list/get/listByRoom/markRead/markThreadRead/acknowledge/reply/create
roomService.list/get · handoffService.list · blockerService.list/resolve
approvalService.list/get/decide(id, 'approved'|'rejected'|'changes_requested'|'deferred', note)
workflowService.list/get/create/saveDraft/validate/dryRun/publish/setEnabled/listVersions/listRuns
integrationService.list/get/connect/disconnect/reauthorize
knowledgeService.search/get/sources/types
briefingService.get(scope, date)/regenerate
configService.exportJson/previewImport/applyImport/sampleSchema
settingsService.get/update/runBackup
```

**Persistence**: `store.ts` holds the demo state and writes it to `localStorage` key
`zmd.demo.data.v1` after each mutation; preferences live under `zmd.demo.prefs.v1`. Every mutation
bumps a version bus so mounted queries refetch. Reset is available in Settings, the command palette,
and the mobile More sheet.

## 7. Simulated / unavailable / unimplemented actions

| Action | Behaviour in this build |
| --- | --- |
| Connect / disconnect / reauthorize an integration | `SIMULATED` — updates the local registry; no OAuth redirect, token exchange, or API call. n8n refuses to connect ("engine is not running"); TikTok is `unavailable` until official access is confirmed |
| Workflow validate / dry-run / publish / enable / disable | `SIMULATED` — local checks and a local version record; banner states n8n is not running and nothing executes |
| Connector re-sync (project detail) | `SIMULATED` — refreshes the local timestamp |
| Blocker resolve, local proposal approve/reject, task status change, message reply/compose, acknowledgement | `SIMULATED` — local demo store only; labelled in the UI |
| JSON export (config, briefing, event log) | `SIMULATED` — downloads a file explicitly marked `"simulated": true`; no Drive/Sheets write |
| JSON import | `SIMULATED` — validates schema/structure, refuses secret-like values, never executes code; apply replaces local registry entries after confirmation |
| Backup check / regenerate briefing / sign out / health check | `SIMULATED` — timestamps or toasts only |
| Zara assistant answers | `SIMULATED` preview with a "no model or backend is connected" note |
| Founder authentication, 2FA, real sessions | `NOT IMPLEMENTED` (Phase 2); Settings shows the boundary and a simulated sign-out |
| MariaDB, event outbox, webhooks, SSE/WebSockets | `NOT IMPLEMENTED` |
| Push notifications, offline cache, native iOS/Android packaging | `NOT IMPLEMENTED` (Phase 8); this build is a responsive web app and does not claim native delivery |
| Social publishing (LinkedIn/Facebook/Instagram/TikTok) | `NOT IMPLEMENTED` — capabilities are shown as read-only or unavailable; a rejected approval fixture documents the policy |

## 8. Responsive behaviour and tested breakpoints

- **≥1280px (`xl`)** — three-column Command Center, two-column workspaces, workflow editor as
  canvas + 360px side panel, data tables.
- **1024–1279px (`lg`)** — persistent sidebar, two-column grids, tables remain.
- **768–1023px (`md`)** — tables collapse to card lists, filters wrap into rows, modal footers wrap.
- **<768px (`sm`)** — sidebar hidden; bottom navigation (Command, Projects, Inbox, Approvals, More)
  with a full-navigation + simulation sheet; drawers become centred sheets; summary cards run 2-up;
  the dispatch table scrolls horizontally; main content gains bottom padding so nothing hides
  behind the bar.
- Touch targets are ≥32px (buttons `h-9`/`h-8`, icon buttons 32px) and modal/drawer close zones are
  large. Tested in Playwright at 1440×900 and 390×844 (see `qa/screens/mobile-*.png`).

## 9. Accessibility / QA (actual results)

Automated sweep (`scripts/qa_run.py`, headless Chromium):

- **Routes** — all 15 routes loaded with `networkidle`; every screen renders an `<h1>`.
- **Console/page errors** — **0** across the full sweep, including tab switches, dialogs, the
  palette, theme toggles, offline/stale/error modes, role switches, project creation, and the
  workflow canvas.
- **Interactions verified** — command-palette search navigated to the Gazi project; project create
  appeared in the registry and persisted; approval approve flow updated status, banner, and audit;
  workflow add-node → select → connect → save → delete → save all produced the expected toasts and
  canvas state.
- **States verified** — loading skeletons, empty (filtered) states, error state with retry/reset,
  offline banner with last-known data, stale banner, viewer-role permission-denied panels and
  disabled controls, success toasts.

Structural a11y implemented: landmarks (`header`/`nav`/`main`/`aside`), `role="tablist"`/`tab` with
`aria-selected`, `role="dialog"` + `aria-modal` + labelled titles, `aria-live` toast region,
`role="switch"` toggles, `aria-pressed` filter chips, labelled inputs (`htmlFor`/`aria-label`),
Esc-to-close everywhere, focus restore to the trigger after dialogs close, visible `:focus-visible`
rings, tooltips that appear on keyboard focus, `aria-hidden` on decorative icons.

**Pass**: keyboard-only operation of the palette, dialogs, tabs, and filters; contrast of body text
and status text in both themes (token pairs chosen for ≥4.5:1 on soft backgrounds).
**Needs review / known gaps**: a full screen-reader pass (NVDA/VoiceOver) was not performed; there
is no automated axe/Lighthouse run in the repo; the dispatch table relies on horizontal scrolling
on narrow screens rather than a card variant; drag-and-drop on the canvas has no keyboard
alternative (nodes can be repositioned only by pointer).

## 10. Screenshots mapped to routes

All in `qa/screens/` (1440×900 unless noted):

| File | Route / state |
| --- | --- |
| `command-center.png` | `/` |
| `command-center-dark.png` | `/` in dark theme |
| `command-palette.png` | `⌘K` palette with search results + simulation controls |
| `offline-state.png` | `/` with offline simulation (last-known banner) |
| `briefing.png` | `/briefing` |
| `projects.png` | `/projects` |
| `project-create-form.png` | `/projects` create modal |
| `error-state.png` | `/projects` with simulated API failure |
| `project-overview.png` | `/projects/prj_gazi` (Overview) |
| `project-tasks.png` | `/projects/prj_gazi` (Tasks) |
| `project-dependencies.png` | `/projects/prj_gazi` (Dependencies) |
| `project-connectors.png` | `/projects/prj_gazi` (Connectors) |
| `agents.png` | `/agents` |
| `agent-detail.png` | `/agents/agt_mgr_m` |
| `manager-hub.png` | `/manager` (Events) |
| `manager-dispatch.png` | `/manager` (Agent Dispatch) |
| `manager-plans.png` | `/manager` (Plans & drafts) |
| `inbox.png` | `/inbox` |
| `approvals.png` | `/approvals` |
| `approval-detail.png` | `/approvals/appr_001` |
| `approval-decision-dialog.png` | decision confirmation dialog |
| `viewer-role-approvals.png` | `/approvals/appr_001` as Viewer (permission denied) |
| `viewer-role-dispatch.png` | `/manager` dispatch as Viewer |
| `workflow-studio.png` | `/workflows` |
| `workflow-editor.png` | `/workflows/wf_release_check` |
| `workflow-node-selected.png` | editor with a selected node + config panel |
| `workflow-runs.png` | editor, Runs panel |
| `integrations.png` | `/integrations` |
| `knowledge.png` | `/knowledge` |
| `settings.png` | `/settings` |
| `mobile-command-center.png`, `mobile-projects.png`, `mobile-inbox.png`, `mobile-approvals.png`, `mobile-more-sheet.png` | 390×844 mobile pass |

## 11. Bugs / limitations / remaining work

Fixed during QA (documented for the record): the Projects list passed the literal `'all'` filter to
the service and matched nothing (fixed); agent avatars in the Projects table showed ID initials
(fixed); the `⌘K` hint had no global listener (fixed); a stray un-closed `</dd>` in Settings (fixed).

Current limitations:

1. **Single JS chunk (≈771 kB minified)** — routes are not code-split. Fine for a personal tool;
   worth lazy-loading routes before the live backend lands.
2. **Demo clock is fixed** to 2026-12-12 so freshness stays deterministic; selecting another date in
   Daily Briefing shows the same content (stated in the UI).
3. **Weekly briefing** is derived (daily facts + recent events), not a separate fixture.
4. **No virtualisation/pagination on some dense tables** (dispatch, knowledge) — fine at demo
   volume, revisit if lists grow.
5. **Canvas ergonomics** — single-select only, no undo stack, no keyboard repositioning, no
   zoom/pan (the canvas scrolls).
6. **Avatars** derive initials heuristically from names; real identities should come from the
   backend.
7. **Playwright harness is Python** (devDependency-free), while the app is Node-based; it is a QA
   aid, not a CI test suite. No unit tests are included.
8. **`framer-motion`** remains in `package.json` unused — safe to remove to slim the install.

Remaining work for later phases (per roadmap ch. 13): live adapter implementations of the same
service interfaces, auth/permissions, event intake, real engine adapter for Workflow Studio,
provider credentials server-side, mobile packaging, push, offline cache.

## 12. Run / build / preview steps

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build → ./dist
npm run preview    # serve ./dist
python3 scripts/qa_run.py   # optional: QA sweep + screenshots into ./qa/screens
```

Requires Node 20+ (Vite 7) and, for the QA harness, Python 3 with Playwright + Chromium installed.

## 13. Per-screen backend integration map

> Logical services only — the blueprint forbids inventing final endpoints. Each row names the data
> the screen needs, the service that should back it, the events it should subscribe to, and the
> permission/approval rule the backend must enforce.

| Screen | Data required | Backend service (logical) | Events consumed | Permissions / approvals |
| --- | --- | --- | --- | --- |
| Command Center | project summaries, agent presence, pending approvals, open blockers, connector warnings, briefing preview, freshness | Dashboard/query service | `project.updated`, `agent.status_changed`, `approval.requested`, `connector.health_changed`, `workflow.run_failed` | Founder read; no cross-project writes |
| Projects list | project registry, health, task counts | Project service | `project.created`, `project.updated` | Founder manage |
| Project workspace | project, phases, tasks, dependencies, memberships, repo/env refs, evidence, validations, events, connector health | Project + task + connector services | `task.updated`, `task.blocked`, `connector.health_changed`, `evidence.added` | Founder manage; agents scoped to own project |
| Agent Hub / profile | agents, memberships, capabilities, sessions, heartbeats, messages, handoffs, evidence, events | Agent service + adapter registry | `agent.registered`, `agent.heartbeat_received`, `agent.status_changed`, `message.created` | Founder manage; scoped agent self-read |
| Manager Hub | events, blockers, dependencies, proposals, drafts, review/verification queues | Orchestration service | `plan.proposed`, `task.ready`, `verification.requested`, `blocker.raised` | Manager scoped by project; dispatch requires Founder approval |
| Inbox | messages, rooms, handoffs, blockers, notifications | Messaging service | `message.created`, `message.acknowledged`, `handoff.created` | Room membership |
| Approval Center | approvals, audit | Approval service | `approval.requested`, `approval.decided`, `approval.expired` | Founder decide only; immutable audit |
| Workflow Studio | workflows, versions, runs, engine health | Workflow service + engine adapter | `workflow.published`, `workflow.run_failed`, `engine.health_changed` | Founder manage; publish gated by validation + approval policy |
| Integration Hub | providers, connections, scopes, capabilities, sync health | Integration service | `integration.health_changed`, `provider.sync_completed` | Founder manage; token exchange server-side only |
| Knowledge Center | sources, documents, decisions, evidence | Knowledge/index service | `knowledge.source_updated` | Source-scope read |
| Daily Briefing | summaries, source refs, delivery | Reporting service | `briefing.generated` | Founder read; delivery needs an approved destination |
| Settings | profile, preferences, session, health, backups, config packages | Configuration + identity services | `config.imported`, `config.exported`, `backup.completed` | Founder manage; import refuses secrets |

## 14. Decisions made where the brief was open

1. **Web app, responsive** — the blueprint leaves native vs. responsive open (ch. 2.7). A responsive
   web app delivers the full experience fastest and is explicitly allowed; no native claims are
   made anywhere in the UI.
2. **Custom node canvas** instead of React Flow/@xyflow — avoids a new dependency for a
   UI-only milestone and keeps the editor replaceable; the canvas implements the required
   select/move/connect/edit/delete/local-save.
3. **Fixed demo clock** — deterministic freshness for review instead of ageing relative data.
4. **Deep-linked tabs** — project and inbox tabs use `?tab=` so screens are shareable.
5. **Demo role switch** — a Viewer role was added (beyond the brief) so permission-denied states
   are genuinely demonstrable rather than asserted.
6. **Simulation controls in the palette** — offline/stale/error toggles are global so every screen's
   degraded states can be inspected without code changes.
7. **Wordmark** — "Zara" in a serif display face + "My Digi" beneath, with a green "Z" mark;
   original branding, no third-party assets.
8. **Fixture volume** — 4 projects / 8 agents / 17 tasks / 7 approvals / 6 workflows / 9 providers /
   12 knowledge items / 22 events: enough to exercise every state (including empty Kestrel) without
   noise.

## 15. Integration steps for Zara My Digi

1. **Copy, don't merge.** Drop the `src/` tree into the application workspace (or mount it as a
   workspace package). No original-repository files need to change to adopt the UI.
2. **Keep the service boundary.** Replace the bodies of `src/services/*` with API clients that
   return the same `ApiResult<T>` shape (`{ data, meta }`). No page or component changes should be
   required; `meta.stale` is what drives last-known banners.
3. **Map models to the API contract.** `src/types.ts` is the client-facing view-model layer
   (ch. 12.3); reconcile field names during schema design and keep view models where they help.
4. **Swap the query transport.** `useDemoQuery` already models loading/error/stale; point its
   loader at the real client, keep the global offline/stale simulation for failure drills.
5. **Wire auth and permissions.** Replace `demo.prefs.role` with real identity/permission data; the
   `PermissionDenied` components and disabled-control tooltips already expect a role signal.
6. **Move persistence server-side.** Delete `store.ts` localStorage writes once real endpoints
   exist; the version bus can stay as the refetch trigger (or be replaced by SSE/WebSockets per
   ch. 3.9).
7. **Connect Workflow Studio last** (roadmap Phase 5): implement `workflowService.validate/dryRun/
   publish` against the engine adapter and drop the "n8n is not running" banner when `health.
   workflowEngine` reports running.
8. **Gate real actions.** Every confirm dialog in the UI marks the action as local; keep those
   confirmations and route them through the Approval Center flow when the action is gated.
9. **Verify parity.** Re-run `scripts/qa_run.py` against the live adapter; the sweep asserts zero
   console errors and functioning flows on every route.

---

### Report rule compliance

Only existing, tested work is reported above. `IMPLEMENTED`, `SIMULATED`, `NOT IMPLEMENTED`, and
`NEEDS REVIEW` are separated per section. Export/testing limits: QA was executed against the
production build in headless Chromium at two breakpoints; no physical device, screen reader, or CI
environment was used, and no screenshot exists for states that require a live backend (by design,
there are none in this build).
