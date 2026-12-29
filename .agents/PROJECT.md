# Project: PMTool Integration — Calendar, Feedback & Org-Engine

## Architecture

PMTool (`app`) is an edge-native enterprise operating system deployed on Cloudflare Workers, D1 SQLite database, Web Crypto, and WebAssembly, styled with an Obsidian & Warm Amber design system.

To fulfill the critical requirement of **very high modularity**, the codebase is structured around three independent, self-contained engine modules in `app/src/modules/`:

```
app/
├── src/
│   ├── index.ts                      # App entry point, mounts module routers
│   ├── db/
│   │   └── repo.ts                   # Core PMTool DB repository & task syncing
│   └── modules/
│       ├── calendar/                 # Calendar & Meeting Sync Engine
│       │   ├── crypto/               # AES-256-GCM token encryption via crypto.subtle
│       │   ├── providers/            # Google, Microsoft 365, Mock, iCal providers
│       │   ├── availability/         # Free/busy & mutual slot intersection
│       │   ├── meetings/             # EOS L10 state machine, ratings (1-10), timers, task sync
│       │   ├── storage/              # D1 & In-Memory calendar repositories
│       │   ├── router/               # Hono REST router (/api/calendar/*)
│       │   └── index.ts              # Module factory & public API
│       ├── feedback/                 # Feedback & EOS People Analyzer Engine
│       │   ├── services/             # Pure domain logic: Bar evaluation, GWC, 3-strike, k-anonymity
│       │   ├── db/                   # D1 repository for People Analyzer, 1-on-1s, Surveys
│       │   ├── router/               # Hono REST router (/api/feedback/*)
│       │   └── index.ts              # Module factory & public API
│       └── org/                      # Org-Engine & Accountability Chart
│           ├── engine/               # Edge-native WASM / TS layout computation
│           ├── db/                   # D1 repository for charts, seats, and shares
│           ├── router/               # Hono REST router (/api/org/*)
│           └── index.ts              # Module factory & public API
├── public/
│   ├── js/
│   │   ├── app.js                    # Global view switcher & nav
│   │   ├── calendar.js               # Calendar & Meeting sync UI
│   │   ├── feedback.js               # People Analyzer & Feedback UI
│   │   └── org.js                    # Org-Engine Accountability Chart canvas UI
│   └── css/
│       ├── calendar.css
│       ├── feedback.css
│       └── org.css
└── schema.sql                        # D1 schema migrations
```

## Feature Inventory

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Edge-Native Deployment | 100% Cloudflare Workers, D1, Web Crypto, WASM, 0 Docker | M1 | ORIGINAL_REQUEST §R4 |
| 2 | D1 Database Migrations | Schema extensions for Calendar, Feedback, Org tables | M1 | ORIGINAL_REQUEST §R1-R3 |
| 3 | Token Encryption | AES-256-GCM OAuth token encryption via `crypto.subtle` | M2 | ORIGINAL_REQUEST §R1 |
| 4 | Built-in Mock Calendar Provider | Credential-free calendar sync for local development & CI | M2 | ORIGINAL_REQUEST §R1 |
| 5 | Google Calendar Provider | Google Calendar API sync, OAuth, Free/Busy, Meet links | M2 | ORIGINAL_REQUEST §R1 |
| 6 | Microsoft 365 Provider | Microsoft Graph API sync, Teams links, Delta sync | M2 | ORIGINAL_REQUEST §R1 |
| 7 | iCal (.ics) Provider | RFC 5545 `.ics` export and calendar subscription feed | M2 | ORIGINAL_REQUEST §R1 |
| 8 | Calendar Repository | D1 tables `calendar_connections`, `calendars`, `calendar_events` | M2 | ORIGINAL_REQUEST §R1 |
| 9 | Availability Engine | Free/busy calculation and mutual meeting slot intersection | M2 | ORIGINAL_REQUEST §R1 |
| 10 | EOS Meetings Coupling | L10 agenda timers, attendee ratings (1-10), meeting recaps | M2 | ORIGINAL_REQUEST §R1 |
| 11 | Bi-directional Task Sync | Action items in `meeting_action_items` sync with `tasks` | M2 | ORIGINAL_REQUEST §R1 |
| 12 | Calendar REST API | Endpoints mounted at `/api/calendar` | M2 | ORIGINAL_REQUEST §R1 |
| 13 | People Analyzer Core Values | Evaluation matrix with standard marks (`+`, `+/-`, `-`) | M3 | ORIGINAL_REQUEST §R2 |
| 14 | People Analyzer GWC | Assessment ("Get it", "Want it", "Capacity to do it") strictly Y/N | M3 | ORIGINAL_REQUEST §R2 |
| 15 | The Bar Threshold Logic | Configurable minimum standards & Right Person/Right Seat flag | M3 | ORIGINAL_REQUEST §R2 |
| 16 | 3-Strike Progression | 3-strike escalation tracking with 30-day resolution targets | M3 | ORIGINAL_REQUEST §R2 |
| 17 | 1-on-1 & Quarterly Conversations | Manager/employee paired notes, coaching questions, action items | M3 | ORIGINAL_REQUEST §R2 |
| 18 | Anonymous Pulse Surveys | Strict anonymity gate (>= 3 responses) before revealing averages | M3 | ORIGINAL_REQUEST §R2 |
| 19 | Feedback Repository | D1 tables `people_analyzer_evaluations`, `one_on_one_notes`, `surveys` | M3 | ORIGINAL_REQUEST §R2 |
| 20 | Feedback REST API | Endpoints mounted at `/api/feedback` | M3 | ORIGINAL_REQUEST §R2 |
| 21 | Feedback Obsidian & Amber UI | Frontend UI for People Analyzer, 1-on-1s, and Surveys | M3 | ORIGINAL_REQUEST §R2 |
| 22 | Org-Engine Layout Engine | Edge-native WASM / TS tree layout calculation | M4 | ORIGINAL_REQUEST §R3 |
| 23 | EOS Accountability Hierarchy | Visionary -> Integrator -> Functional Heads | M4 | ORIGINAL_REQUEST §R3 |
| 24 | Seat Cards | Seat title, holder avatar/name, up to 5 clear roles, GWC flag | M4 | ORIGINAL_REQUEST §R3 |
| 25 | Multi-Chart Management | Primary Accountability Chart vs Draft/Scenario Charts & sharing | M4 | ORIGINAL_REQUEST §R3 |
| 26 | Tree Canvas Navigation | Zoom, pan, search highlight, expand/collapse badges, "+ Add seat" | M4 | ORIGINAL_REQUEST §R3 |
| 27 | Org Repository | D1 tables `org_charts`, `org_seats`, `org_chart_shares` | M4 | ORIGINAL_REQUEST §R3 |
| 28 | Org REST API | Endpoints mounted at `/api/org` or `/api/workspaces/:id/org` | M4 | ORIGINAL_REQUEST §R3 |
| 29 | Org Obsidian & Amber UI | Interactive tree canvas adhering to Obsidian & Amber design system | M4 | ORIGINAL_REQUEST §R3 |
| 30 | E2E Test Suite | Opaque-box 4-tier test suite verifying all features independently | E2E | ORIGINAL_REQUEST Acceptance |
| 31 | 100% E2E Test Pass | All Tier 1-4 tests passing cleanly | M5 | ORIGINAL_REQUEST Acceptance |
| 32 | Adversarial Hardening | Tier 5 white-box stress testing and edge-case validation | M5 | ORIGINAL_REQUEST Acceptance |

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| E2E | E2E Testing Track | Build opaque-box test suite (Tiers 1-4) across all requirements | none | DONE |
| M1 | Core Modular Schema & Edge Invariants | Add D1 tables in schema.sql, update wrangler.jsonc, typecheck | none | DONE |
| M2 | Calendar & Meeting Synchronization Engine | Port calendar-engine to `src/modules/calendar`, Web Crypto, providers, D1 storage, task sync, API | M1 | DONE |
| M3 | Feedback, Performance & EOS People Analyzer | Port feedback to `src/modules/feedback`, People Analyzer (+/+/-/-, GWC, Bar, 3-strike), 1-on-1s, Surveys, UI | M1 | IN_PROGRESS |
| M4 | Org-Engine & EOS Accountability Chart | Port Org-Engine to `src/modules/org`, WASM/TS layout, seat cards, multi-chart drafts, canvas UI | M1 | PLANNED |
| M5 | Final Verification & Adversarial Hardening | Phase 1: 100% E2E test pass (Tiers 1-4); Phase 2: Tier 5 adversarial coverage hardening | M2, M3, M4, E2E | PLANNED |

## Interface Contracts

### Calendar Engine ↔ Core Tasks
- **Action Item Creation**: When a meeting action item is created in `meeting_action_items`, `TaskSyncService.syncActionItemToTask(actionItem)` calls PMTool `repo.upsertTask({ id: actionItem.task_id, workspace_id, title, ... })`.
- **Task Status Webhook / Hook**: When a task in `tasks` changes status (`done`), `TaskSyncService.syncTaskStatusToActionItem(taskId, status)` updates `meeting_action_items.completed = 1`.
- **Foreign Key Invariant**: `meeting_action_items.task_id REFERENCES tasks(id) ON DELETE SET NULL`.

### Feedback Engine ↔ Core Users & Accountability Seats
- **Evaluation Target**: `people_analyzer_evaluations.user_id REFERENCES users(id)`.
- **Seat Roles Feed**: `GET /api/feedback/roles-for-user/:userId` reads assigned roles (up to 5) from `org_seats` when Org-Engine is active, with manual fallback.
- **1-on-1 Paired Notes**: `one_on_one_notes.manager_id REFERENCES users(id)`, `employee_id REFERENCES users(id)`.

### Org-Engine ↔ Core Workspace
- **Chart Association**: `org_charts.workspace_id REFERENCES workspaces(id)`.
- **Seat Assignee**: `org_seats.assignee_id REFERENCES users(id)`.
- **Layout Calculation**: Input JSON `{ root: { id, title, roles, children: [...] } }` $\to$ Output JSON `{ nodes: [{ id, x, y, width, height }], connectors: [{ points: [...] }] }`.

## Code Layout

- Agent state & metadata: `.agents/`
- Target codebase: `app/`
  - Modules: `app/src/modules/`
  - API Entrypoint: `app/src/index.ts`
  - Database Schema: `app/schema.sql`
  - Frontend Views: `app/public/`
  - Test suites: `app/tests/` or `app/src/modules/*/tests/`
