# Zara My Digi — Founder control surface (UI-first build)

A complete, responsive frontend for **Zara My Digi**, the private personal operating platform for one
Founder: project visibility, AI-agent/Manager coordination, approvals, automation, integrations,
knowledge, and daily reporting.

This repository contains the **Phase 1 (UI shell and design system)** deliverable described in the
Zara My Digi blueprint (chapters 01, 02, 03, 12, 13). Every screen is functional and driven by typed
mock services over deterministic, linked demo data. No backend, database, OAuth flow, provider API,
or n8n execution is used anywhere — and the UI never claims otherwise.

---

## Quick start

```bash
npm install             # install dependencies
npm run dev             # UI dev server (http://localhost:5173)
npm run build           # type-check + production build into ./dist
npm run preview         # serve the production build locally

# Full stack (API + MariaDB/embedded store + built UI on http://localhost:8787)
npm run server
npm run dev:server      # API with watch
npm run db:migrate      # apply migrations to the configured MariaDB target
```

Copy `.env.example` to `.env` and set `SESSION_SECRET` (+ `MARIADB_*` for the MariaDB driver,
`N8N_BASE_URL`/`N8N_API_KEY` for the engine adapter). Seeded control-plane accounts:
`founder@mydigi.example` / `zara-demo-2026` (full control) and
`viewer@mydigi.example` / `zara-demo-2026` (read-only) — change via `ZMD_FOUNDER_PASSWORD` /
`ZMD_VIEWER_PASSWORD` before any real deployment. The API contract lives in **API.md**; the backend handoff in
**BACKEND-HANDOFF-REPORT.md**. The exhaustive endpoint/security audit (115 checks) is
`scripts/api_audit.py` — run it against a booted server (`python3 scripts/api_audit.py`).

Optional QA harness (headless Chromium, screenshots, console-error sweep):

```bash
npm run build
python3 scripts/qa_run.py     # serves ./dist on 127.0.0.1:4173, writes ./qa/screens/*.png
```

## Stack

| Layer | Choice |
| --- | --- |
| Framework | React 19 + TypeScript (strict) |
| Build | Vite 7 |
| Styling | Tailwind CSS v4 (design tokens via `@theme`, light/dark via `[data-theme]`) |
| Routing | react-router-dom 7 (`BrowserRouter`) |
| Icons | lucide-react |
| Backend | Express 5 control plane (`server/`), scrypt+HMAC auth, rate limiting |
| Database | MariaDB driver (mysql2) with designed schema/migrations; embedded file-backed driver as default fallback |
| Fonts | System font stacks (Inter/system sans, JetBrains Mono/system mono, Iowan/Palatino display) |

No database, no server code, no provider SDKs, no new runtime dependencies beyond the four listed
above.

## Structure

```
src/
  main.tsx                 entry point (applies stored theme before first paint)
  App.tsx                  routes
  types.ts                 client-facing domain models (Blueprint ch. 12.3)
  store.ts                 local demo store + localStorage persistence
  lib/
    utils.ts               formatting, dates (fixed demo clock), download, guards
    demo.ts                theme/role/offline/stale/error prefs, version bus, reset
  data/fixtures/           deterministic linked demo data (projects, agents, approvals, …)
  services/                typed mock service adapters (the only data access layer)
    http.ts                apiResult/commit helpers, simulated failure + offline handling
    projects.ts agents.ts inbox.ts approvals.ts workflows.ts integrations.ts
    knowledge.ts briefing.ts config.ts dashboard.ts settings.ts
    useDemoQuery.ts        loading/error/stale/offline query hook
  components/
    ui/                    design-system primitives (button, badge, card, form, overlays,
                           feedback, toast, tabs, tooltip, data)
    layout/                sidebar, top bar, mobile nav, command palette, app shell
    domain/                StatCard, status badges, event timeline, freshness
  pages/                   one file per route (15 routes)
public/favicon.svg         wordmark mark
scripts/qa_run.py          Playwright QA harness
qa/screens/                captured screenshots (desktop, mobile, dark, states)
HANDOFF-REPORT.md          full handoff: status, routes, services, integration map
```

## What works (summary)

- **11 primary sections** from the blueprint: Command Center, Projects (+ full workspace with 9
  tabs), Agent Hub (+ profile), Manager Hub, Inbox, Approval Center (+ detail), Workflow Studio
  (+ node editor), Integration Hub, Knowledge Center, Daily Briefing, Settings.
- Command palette (⌘K / Ctrl+K) with global search, keyboard navigation, and simulation controls.
- Light/dark themes, demo role switch (Founder / Viewer), offline, stale, and simulated-error modes.
- Every visible control works or is disabled with an explanatory tooltip; consequential actions are
  confirmed and labelled as local demo actions.
- Loading, empty, error, offline, stale, permission-denied, and success states on every screen.
- Local persistence: decisions, drafts, task statuses, workflow edits, integrations, and settings
  survive reload in the browser only, clearly labelled as local demo storage.

See **HANDOFF-REPORT.md** for the complete screen inventory, service methods, simulated actions,
backend integration map, QA results, and limitations.

## Scope boundaries (deliberate)

- UI only. No auth, no MariaDB, no n8n execution, no OAuth, no provider API calls, no emails.
- Nothing is claimed as an external action: exports are labelled simulated, publishing a workflow
  records a local version, connecting an integration updates a local registry entry.
- Real credentials/secrets are never requested, stored, or rendered; the JSON importer refuses
  secret-like values and never executes package code.
