# PMTool — Live Sync contract (Socket.IO `space:*`)  — L2 Meso

The CORE contract. Doc bodies never touch GraphQL; they sync here. This is the
contract that makes PMTool "function like AFFiNE" for many users at once.

- **Transport:** Socket.IO v4 over WebSocket. Cloud (self-hosted) client uses
  `transports: ['polling','websocket']`; the WebSocket transport is the one we must
  serve from a Durable Object.
- **Auth:** the browser's Cloudflare **Access** cookie rides the WS upgrade request.
  The DO resolves identity from it (no custom token exchange).
- **Encoding:** every Yjs payload is a **base64 string** inside JSON. Updates are raw
  Yjs `encodeStateAsUpdate` buffers. **The server never merges — the client merges.**
  The server stores/forwards updates and serves diffs.
- **Space:** `spaceType` ∈ { `workspace`, `userspace` }; `spaceId` = workspace id.

Source of truth (client): `packages/common/nbstore/src/impls/cloud/{doc,socket,awareness}.ts`
Source of truth (server to mirror): `packages/backend/server/src/core/sync/gateway.ts`

---

## Client → Server (each is ack'd with `{ data }` or `{ error:{name,message} }`)

| Event | Payload | Ack `data` |
|---|---|---|
| `space:join` | `{spaceType, spaceId, clientVersion}` | `{clientId}` |
| `space:leave` | `{spaceType, spaceId}` | — |
| `space:load-doc` | `{spaceType, spaceId, docId, stateVector?}` | `{missing, state, timestamp}` (base64) |
| `space:push-doc-update` | `{spaceType, spaceId, docId, update}` | `{timestamp}` |
| `space:load-doc-timestamps` | `{spaceType, spaceId, timestamp?}` | `Record<docId, ms>` |
| `space:delete-doc` | `{spaceType, spaceId, docId}` | `{success:true}` |

`space:load-doc` semantics: given the client's `stateVector`, return the update the
client is **missing** (`encodeStateAsUpdate(ydoc, stateVector)`), the server's current
`state`, and the doc's sync `timestamp`. This requires the DO to run **yjs** and hold a
`Y.Doc` per docId.

## Server → Client (broadcast)

| Event | Payload |
|---|---|
| `space:broadcast-doc-updates` | `{spaceType, spaceId, docId, updates[], timestamp, editor?, compressed?}` |
| `space:broadcast-doc-update` | legacy single-update variant `{…, update, timestamp, editor}` |

Broadcast goes to all *other* members of the space who joined that doc.

## Awareness (presence / live cursors)

| Direction | Event | Payload |
|---|---|---|
| C→S | `space:join-awareness` | `{spaceType, spaceId, docId}` |
| C→S | `space:leave-awareness` | `{spaceType, spaceId, docId}` |
| C→S | `space:load-awarenesses` | `{spaceType, spaceId, docId}` |
| C→S | `space:update-awareness` | `{spaceType, spaceId, docId, awareness(base64)}` |
| S→C | `space:collect-awareness` | `{docId, awareness[]}` |
| S→C | `space:broadcast-awareness-update` | `{docId, awareness(base64)}` |

## Generic realtime channel (`realtime:*`) — minimal subset

Used for permissions/presence metadata. For MVP implement the two request ops the
frontend probes; stub the topic subscriptions.

| Direction | Event | Envelope |
|---|---|---|
| C→S | `realtime:request` | `{op, input, clientVersion}` → `{data}` |
| C→S | `realtime:subscribe` / `realtime:unsubscribe` | `{topic, input}` → `{subscriptionId}` |
| S→C | `realtime:event` | `{topic, payload}` |

Required `realtime:request` ops for MVP: `workspace.access.get`, `user.profile.get`.
(Stub topics: `workspace.access.changed`, `notification.count.changed`.)

---

## Reconciliation model (what the backend must honour)

- The client is the sync brain (`DocSyncPeer`): on connect it pulls
  `space:load-doc-timestamps`, then per doc pulls diffs (vs its local state vector) and
  pushes merged local updates. Server timestamps are the sync clock.
- The DO is a **strongly-consistent update log + broadcast room** for one workspace.
  Persist updates durably (DO storage), periodically snapshot.
- **docIds are opaque strings**; the client may send old-style ids with the spaceId
  embedded (`db$…`, `userdata$…`). Treat as opaque.

## Implementation seam

`SyncRoom` (Durable Object, one per workspace) implements this contract.
- **Fake** (CI/offline): an in-memory `SyncRoom` with a synthetic workspace + 2 fake
  clients, asserting diff/broadcast behaviour with no network.
- **Real**: the DO, speaking Socket.IO-over-WebSocket, persisting to DO storage.

> ⚠ Highest-risk piece: speaking the Socket.IO wire protocol from a Durable Object.
> De-risk with a spike before building (see decisions.html / the path).
