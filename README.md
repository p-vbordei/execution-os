# VOLLKO Execution OS (`execution-os`)

An edge-native **Spatial Execution & EOS Operating System** running entirely on **Cloudflare Workers** (V8 Isolates, Durable Objects + Yjs CRDT, D1 SQLite, R2 Object Storage), with a **Rust/WASM `org-engine`**, built-in **Calendar Engine**, and native **Model Context Protocol (MCP)** server so humans and AI agents collaborate in the same workspace.

## Architecture

| Layer | Technology | Role |
|---|---|---|
| **Runtime** | Cloudflare Workers + Hono | Stateless edge API, SSR assets, GraphQL & REST |
| **Realtime Sync** | Durable Objects + Yjs CRDT | Multi-user edgeless whiteboard & WebSocket Hibernation |
| **Database** | Cloudflare D1 (SQLite) | Multi-tenant workspaces, tasks, EOS V/TO, Rocks, Scorecards, Level 10 meetings |
| **Object Storage** | Cloudflare R2 | Attachments, board assets, and blobs |
| **Org Engine** | Rust → WebAssembly (`org_engine_wasm`) | Graph/hierarchy analytics and capacity calculations |
| **Calendar Engine** | TypeScript + RFC 5545 iCalendar | Scheduling, availability, Google/Microsoft/iCal provider adapters |
| **Auth** | Cloudflare Access JWT + RBAC | Zero Trust identity mapping and workspace isolation |
| **AI Interface** | Native MCP Server (`/mcp`) + CLI (`bin/pmtool-mcp.js`) | First-class AI agent tools and resources |

## Key Views & Capabilities

- **Infinite Whiteboard (Edgeless Canvas)** with Yjs CRDT real-time sync and presence
- **Task & Delivery Views:** Kanban, List, Gantt (direct editing & rescheduling), Calendar, Split View, Docs
- **EOS Operating System:** V/TO, Quarterly Rocks, Scorecards, Level 10 Meetings, Accountability Chart & People Analyzer
- **Deterministic Offline Tests:** Full fake-backed D1/R2/DO test harness running without live cloud resources

## Quick Start

```bash
cd app
bun install
bun run typecheck
bun run test
```

### Local Development (Wrangler)

1. Update `app/wrangler.jsonc` with your own Cloudflare D1 `database_id` and R2 bucket name (see `app/wrangler.jsonc.example`).
2. Copy `app/.dev.vars.example` to `app/.dev.vars` and fill in your local variables.
3. Apply the schema and start the dev server:

```bash
cd app
bun run db:migrate:local
bun run dev
```

## Documentation

- [`PRODUCT.md`](PRODUCT.md) — Product identity and execution model
- [`DESIGN.md`](DESIGN.md) — Design system & interaction guidelines
- [`PROJECT.md`](PROJECT.md) — Project structure and milestones
- [`app/README.md`](app/README.md) — Backend architecture & MCP endpoint details

## License

[MIT](LICENSE)
