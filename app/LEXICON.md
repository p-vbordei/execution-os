# LEXICON — PMTool (Domain-Shared Lexicon)

> Single source of truth for domain terms. Everyone — client, engineer, AI, fresh
> session — uses these meanings. Load every session. If a word below is being used
> in a new sense, stop and update this file before continuing.
>
> Format per the `dsl` skill: **Term → definition → aliases to avoid**, plus
> relationships and flagged ambiguities. No architecture decisions here (those live
> in `business-models/decisions.html`).

_Product working name: **PMTool** (naming is an open decision — see decision log)._
_The product must **look like AFFiNE and function like AFFiNE**, multi-user, on Cloudflare._

---

## The product & its pieces

### PMTool
The product we are building: a multi-user, real-time knowledge/workspace tool that
looks and functions like AFFiNE, running on Cloudflare. Working name only.
_Avoid:_ calling it "AFFiNE" (that is the upstream reference, not our product).

### board
The AFFiNE **edgeless canvas** — the infinite whiteboard where blocks, shapes, notes
and embeds are placed freely. Vlad: *"mă interesează partea de board"*. A first-class
capability (cube BOARD).
_Avoid:_ using "board" to mean the whole product, or a kanban board.

### workspace
A bounded shared space that contains docs and members. AFFiNE's term. Multi-user
collaboration happens *inside* a workspace.
_Avoid:_ confusing with a Cloudflare account/zone (also sometimes "workspace").
Here it always means the AFFiNE workspace.

### doc
A single page/board inside a workspace. Its body is a **Yjs CRDT**, synced live.
_Avoid:_ "document" meaning project documentation. A *doc* is always an AFFiNE page.

### blob
An image or file attachment stored in a workspace and embedded in docs. Bytes live in
R2; metadata lives in D1.
_Avoid:_ "asset"/"file" interchangeably — use *blob* to match AFFiNE's contract.

### awareness
Yjs presence data — who is in a doc, where their cursor/selection is. Rendered as
live collaborator cursors. Part of the SYNC cube.

### local-first
The frontend works fully in the browser (IndexedDB) and reconciles with the cloud when
connected. The editor never blocks on the network.

---

## The engine we inherit (reference, not rebuilt)

### AFFiNE
The upstream open-source product we cloned. Source of the frontend look/feel and the
domain contract. We keep its **frontend** and its **API contract**; we replace its
Node/Postgres backend with a Cloudflare-native one.

### BlockSuite
AFFiNE's editor/canvas engine (the thing that renders the board and docs). Lives in
the frontend; we do not rewrite it.

### nbstore
AFFiNE's storage/sync abstraction layer in the frontend. It defines the client side of
the sync contract (Socket.IO `space:*` events, GraphQL, blob REST). Our backend must
satisfy nbstore — nbstore is the spec.

---

## The platform (Cloudflare)

### Access
**Cloudflare Access (Zero Trust)** — the identity gate. It authenticates users (SSO,
one-time-pin, OAuth) *before* requests reach us. We do **not** build login; we read the
identity Access passes. Cube ACCESS.
_Avoid:_ "login"/"auth" implying we store credentials — we don't.

### Worker
A stateless Cloudflare compute isolate (V8). Holds **no durable state**. Our API runs
here (Hono).

### DO / Durable Object
The stateful actor. One **DO per workspace** holds the live sync room (Y.Doc, update
log, broadcast). The idiomatic Cloudflare answer for multiplayer/coordination.

### D1
Cloudflare's serverless SQLite database. Holds global, queryable metadata: users,
workspaces, members, doc metadata, blob registry.

### R2
Zero-egress object storage. Holds blob bytes.

### Static Assets
Workers feature that serves the built frontend SPA from the same Worker
(`run_worker_first`, SPA fallback). How the frontend is delivered.

### MCP
**Model Context Protocol** — the surface that lets AI agents/tools read and act on the
workspace. Vlad: *"mă interesează partea de mcp"*. Cube MCP.

### Tauri
Shell-ul Rust pentru aplicații desktop; găzduiește UI-ul web (AFFiNE/BlockSuite) într-un webview.
Rust pune fereastra, stocarea locală SQLite și integrarea nativă. _Avoid:_ Electron (e JS/Node, nu Rust).

### yrs
Implementarea Rust a Yjs (din proiectul y-crdt). Opțiunea pentru un motor de sync/merge nativ în
Rust, în desktop. Update-urile Yjs sunt portabile între JS și Rust.

### backend / backbone
Backend-ul nu mai e un server de care depinde clientul: e *backbone-ul de sync* Cloudflare (Worker + DO + D1 + R2)
care reconciliază stări locale ale mai multor clienți. Aplicatia desktop e local-first pe SQLite.

---

## The method (cubemap)

### cube
One business capability mapped all the way down: story, policies, contracts, fakes,
statecharts, evidence. The unit of redeployment. This project's cubes: ACCESS,
WORKSPACE, SYNC, BOARD, ASSETS, NAVIGATE, MCP, (CALENDAR later).

### seam
A small contract at a boundary, with a deterministic stand-in behind it. Real services
are adapters behind a seam, never the design.

### fake
A deterministic, offline stand-in for a real edge. Source of truth for behaviour in CI.
A real adapter that diverges from its fake is a bug.

---

## Flagged ambiguities (same word, two meanings)

| Word | Meaning A | Meaning B | Rule |
|---|---|---|---|
| workspace | AFFiNE space of docs+members | Cloudflare account/zone | Always the AFFiNE one here |
| doc | AFFiNE page/board (Yjs CRDT) | project documentation | *doc* = AFFiNE page; docs/ = writeups |
| board | the edgeless canvas | the whole product / a kanban | *board* = edgeless canvas only |
| server | AFFiNE's old Node/Postgres backend | our new Cloudflare backend | say "AFFiNE server" vs "our Worker" |
| auth | Cloudflare Access (identity gate) | AFFiNE's built-in credential auth | we only mean Access |
| backend | un server tradițional | backbone-ul de sync Cloudflare | „backend” = backbone-ul de sync |

## Relationships

- A **workspace** has many **docs**, many **blobs**, and many members.
- A **doc** body is one Yjs CRDT; its live edits are **updates**; its merged state is a **snapshot**.
- One **DO** serves exactly one **workspace** (the sync room).
- **Access** identifies a user; our Worker maps that identity to a user row and enforces **workspace** membership.
- The **frontend** (BlockSuite + nbstore) talks to the backend only through the **contracts** (GraphQL + sync socket + blob REST).
