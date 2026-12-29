# PMTool — Blob REST + MCP contracts — L2 Meso

## Blob REST (bytes move over REST, not GraphQL)

"GraphQL can't represent a File, so we use REST" — AFFiNE workspaces controller.

| Method + path | Purpose | Notes |
|---|---|---|
| `GET /api/workspaces/:id/blobs/:key` | Download blob bytes | Streams from R2. `?redirect=manual` → JSON `{url}` indirection for native clients (web can skip). |
| upload | via GraphQL `setBlob` (multipart `Upload!`) | Minimal path: `createBlobUpload` returns `method:GRAPHQL`, client POSTs the file as GraphQL multipart. |

Auth: Cloudflare Access cookie on the request; Worker verifies membership in `:id`.

Seam: `BlobStore` — **Fake**: in-memory map seeded with a tiny PNG; **Real**: R2
(`put`/`get`/`delete`) + D1 registry row (`key,size,mime,createdAt`).

---

## MCP contract (cube MCP) — expose the workspace to AI agents

Model Context Protocol surface so external AI agents/tools can read and act on
PMTool data. Vlad: *"mă interesează partea de mcp"*.

Served from the Worker (Streamable-HTTP MCP endpoint), identity = Access user; every
tool call is scoped to the workspaces that user can access.

### Resources (read)
| Resource | Returns |
|---|---|
| `pmtool://workspaces` | list of workspaces the caller belongs to |
| `pmtool://workspace/{id}/docs` | doc metadata (id,title,updatedAt) |
| `pmtool://doc/{workspaceId}/{docId}` | a doc rendered to Markdown (server-side Yjs → text) |

### Tools (act)
| Tool | Input | Effect |
|---|---|---|
| `search_docs` | `{workspaceId, query}` | keyword search over doc metadata |
| `create_doc` | `{workspaceId, title, markdown?}` | create a doc (markdown → Yjs) |
| `append_to_doc` | `{workspaceId, docId, markdown}` | append a block to a doc |

> Scope guard: MCP tools MUST enforce the same workspace-membership authorization as
> the GraphQL/sync paths. MCP is a *caller* behind the same seams, not a bypass.
> Rendering a doc to Markdown reuses AFFiNE's doc-renderer; if too heavy for MVP,
> start with metadata-only resources and add doc body later.

Seam: `McpGateway` — **Fake**: static resource/tool responses from synthetic data;
**Real**: wired to D1 (metadata) + DO/doc-renderer (bodies).

---

## Contract inventory (all seams)

| Seam | Contract file | Fake first? | Real backend |
|---|---|---|---|
| GraphQL API | `graphql.schema.graphql` | yes | Worker + D1 |
| Live Sync | `sync-protocol.md` | yes | WorkspaceSync DO |
| Blob store | this file | yes | R2 + D1 |
| MCP gateway | this file | yes | Worker + D1/DO |
| Identity | Access JWT/cookie | n/a (external) | Cloudflare Access |
