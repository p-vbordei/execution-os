# PMTool — Cloudflare Isolates Backbone (Multi-User Board & Workspace)

PMTool este o platformă de colaborare în timp real, spații de lucru și board edgeless (canvas infinit stil AFFiNE), construită integral pe **Cloudflare Isolates**.

---

## 🧠 De ce Cloudflare Isolates pentru un PM Tool?

În arhitectura tradițională, un backend colaborativ necesită containere grele (Node.js/Go/Java) care rulează pe VM-uri, mențin socket-uri permanent deschise în RAM și necesită clustere complexe de Redis Pub/Sub sau baze de date centrale.

Pe Cloudflare, folosim **V8 Isolates**:
- ⚡ **Zero Cold Start**: Isolates pornesc în `< 5ms` pe nodurile edge globale (300+ orașe).
- 🔄 **WebSocket Hibernation API**: Când utilizatorii sunt inactivi pe board, Durable Object-ul intră în hibernare fără a închide conexiunea TCP/WS — consumând **0ms CPU activ** la idle!
- 🧩 **Stateless-over-Stateful**: Worker-ul rămâne complet stateless (ușor de scalat și reprovizionat), iar starea trăiește exclusiv în **Durable Objects**, **D1 (SQLite)** și **R2 (Object Storage)**.

---

## 📐 Maparea Cuburilor pe Componentele Cloudflare

| Cub | Rol în Business | Componentă Cloudflare / Tehnologie | Fișiere cheie |
|---|---|---|---|
| **ACCESS** | Zero Trust Identity (fără parole locale) | **Cloudflare Access JWT** (`CF_Authorization`) | [`src/auth/access.ts`](src/auth/access.ts) |
| **SYNC** | Multi-user CRDT Live Sync & Presence | **Durable Objects** (`WorkspaceSyncDO` + `Yjs`) | [`src/do/WorkspaceSyncDO.ts`](src/do/WorkspaceSyncDO.ts) |
| **BOARD** | Canvas infinit edgeless & note | **Yjs CRDT** + WebSocket Hibernation | [`public/index.html`](public/index.html) |
| **WORKSPACE** | Spații de lucru, permisiuni, metadata | **Cloudflare D1** (Serverless SQLite) + **GraphQL** | [`src/db/repo.ts`](src/db/repo.ts), [`src/graphql/resolvers.ts`](src/graphql/resolvers.ts) |
| **ASSETS** | Atașamente, imagini board, blob-uri | **Cloudflare R2** (Zero-Egress Object Storage) | [`src/rest/blobs.ts`](src/rest/blobs.ts) |
| **MCP** | Model Context Protocol pentru Agenți AI | **Worker Isolate** Streamable MCP Endpoint | [`src/mcp/server.ts`](src/mcp/server.ts) |

---

## 🚀 Cum rulezi proiectul

### 1. Rulare teste unitare & contracte (Offline / CI)
Toate contractele (GraphQL, Sync, R2, MCP, Yjs convergence) au fakes deterministe în [`fakes/`](fakes) și rulează instant:
```bash
npm test
```

### 2. Verificare TypeScript
```bash
npm run typecheck
```

### 3. Pornire Server Local Cloudflare (Wrangler)
```bash
npm run dev
```
Deschide browserul la **`http://localhost:8787`** pentru a accesa panoul interactiv, board-ul live sincronizat, simulatorul de colaboratori și consola MCP!

---

## 🗄️ Baza de Date D1 (Schema SQLite)

Fișierul [`schema.sql`](schema.sql) include:
- `users`: Identități mapate din Cloudflare Access.
- `workspaces` & `workspace_members`: Structura multi-tenant și permisiunile de acces.
- `docs_meta`: Metadata pentru pagini și boards edgeless.
- `blobs_meta`: Registrul de atașamente stocate în R2.
- `tasks`: Sarcini și statusuri PM.

Aplicare schemă pe D1 local:
```bash
npm run db:migrate:local
```

---

## 🤖 Model Context Protocol (MCP)

PMTool expune un endpoint MCP complet pentru agenți AI (`/mcp`):
- **Resurse**:
  - `pmtool://workspaces` — lista workspace-urilor autorizate.
  - `pmtool://workspace/{id}/docs` — catalogul de documente și boards.
  - `pmtool://tasks/{workspaceId}` — lista sarcinilor active.
  - `pmtool://doc/{workspaceId}/{docId}` — textul extras din Yjs CRDT via DO.
- **Tool-uri**:
  - `search_docs({ workspaceId, query })`
  - `create_doc({ workspaceId, title, mode, summary })`
  - `create_task({ workspaceId, title, priority, status })`
  - `append_to_doc({ workspaceId, docId, text })`
