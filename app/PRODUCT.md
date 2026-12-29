# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are a small cross-functional operations & business implementation team (2–5 people) collaborating directly with autonomous AI agents to drive enterprise rollouts:
- **Operations & Transformation Lead (COO / Transformation Director)**: Strategic oversight, milestone approvals, executive reporting, resource governance.
- **Change Management & People Enablement Lead**: Internal enablement, process training, SOP adoption, documentation in Document mode, feedback loops.
- **Process & Tools Implementation Specialist**: Workflow mapping, ERP/CRM configuration, no-code integrations, operational data pipelines.
- **Client Rollout & Operations Success Lead**: Enterprise client onboarding, SLA tracking, deliverables validation.
- **AI Agent Collaborators (Lumina, Hermes, Nexus)**: Real-time compliance auditing, automated meeting synthesis, blocker dispatching, and KPI forecasting.

## Product Purpose

**VOLLKO Execution OS** (`PMTool`) unifies four stages of company execution—**1. Ideate (Infinite Whiteboard & Docs) → 2. Plan (Gantt Timeline & Dependencies) → 3. Execute (Kanban Board, Lists, Calendar, Topology & MCP AI Agents) → 4. Align (EOS Vision V/TO, Quarterly Rocks, Weekly Scorecards, Level 10 Meetings, Org Chart & 360° People Feedback)**—into a single zero-latency workspace powered by Cloudflare Isolates, D1 SQLite, R2, and Yjs CRDTs.

## Positioning

Unlike fragmented tool stacks that split spatial brainstorming (Miro), specs (Notion), sprint tracking (Linear/Jira), and leadership alignment (Ninety.io) across separate silos, **VOLLKO Execution OS** connects every stage in one continuous flow with first-class autonomous AI agent collaboration (`/mcp`), instant local-first view switching, and 7 curated Omarchy developer themes.

## Operating Context

- **Daily Standups & Async Updates**: Quick status toggling, drag-and-drop timeline adjustments, and AI-generated progress briefs.
- **Cross-Department Rollouts**: Coordinating Finance, HR, Sales, and Ops during software, ERP, or policy transitions.
- **Board & Executive Reviews**: Presenting live Gantt timelines, tag topology graphs, and milestone roadmaps.
- **Compliance & SOP Verification**: Documenting processes and running automated AI audits against operational standards.

## Capabilities and Constraints

- **Multi-View Parity**: Instant switching between Kanban Board, Timeline (Gantt), List, Calendar, Infinite Canvas Whiteboard, Split View, and Markdown Documents.
- **Real-Time Multi-User CRDT Sync**: Yjs-based synchronization running over Cloudflare Durable Objects with WebSocket Hibernation (0ms idle CPU).
- **Relational Data & Blobs**: Cloudflare D1 (SQLite) for structured metadata and R2 for zero-egress attachments.
- **MCP Endpoint (`/mcp`)**: Native Model Context Protocol allowing AI agents to read docs, create tasks, and update progress programmatically.
- **Universal Tag Topology**: Multi-dimensional tagging categorized by Projects, Domains, Criticality, and Milestones with lead role assignment.

## Brand Commitments

- **Visual Tone**: Deep obsidian dark mode (`--bg-app: #08090a`), luxury amber accents (`--brand-amber: #f59e0b`), and crisp lineart stroke-based icons.
- **Typography**: Figtree for high-legibility UI typography and JetBrains Mono for dates, tags, IDs, and tabular numbers.
- **Zero-Bloat UX**: Fast keyboard shortcuts (`⌘K`, `⌘B`, `⌘\`, `?`), zero-flicker transitions, and clutter-free minimalist toolbars.

## Product Principles

1. **Human + AI First-Class Collaboration**: AI agents are assigned tasks, produce deliverables, and participate in peer sync alongside human team members.
2. **Business Implementation Over Code Syntax**: Language and workflows reflect operational milestones, change management, and company deliverables.
3. **Instantaneous Edge Response**: Every interaction (drag, edit, filter, split) renders optimistically with sub-millisecond local latency and background isolate sync.
4. **Information Architecture with Zero Friction**: Keep primary actions within one click and secondary power tools accessible via Command Palette (`⌘K`).
