import * as Y from 'yjs';
import type { Env } from '../types';
import { sanitizeHeaderValue, sanitizeString, cleanPrototypes } from '../utils/security';

interface WebSocketAttachment {
  workspaceId: string;
  userId: string;
  userName: string;
  joinedDocs: Set<string>;
  joinedAwareness: Set<string>;
}

const MAX_DOCS_PER_ROOM = 500;
const MAX_AWARENESS_BYTES = 64 * 1024;

function sanitizeDocId(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return '';
  return sanitizeString(raw.replace(/[^a-zA-Z0-9_\-]/g, ''), 100);
}

export class WorkspaceSyncDO {
  protected ctx: any;
  protected env: Env;
  private docs: Map<string, Y.Doc> = new Map();
  private docTimestamps: Map<string, number> = new Map();
  private awarenessStates: Map<string, Map<string, string>> = new Map(); // docId -> (userId -> base64)
  private attachments: Map<WebSocket, WebSocketAttachment> = new Map();
  private initialized: boolean = false;
  private initPromise: Promise<void> | null = null;

  constructor(ctx: any, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        // Load persisted doc snapshots & timestamps from DO SQLite storage
        const stored = (await this.ctx.storage.list({ prefix: 'doc:snapshot:' })) as Map<string, Uint8Array>;
        if (stored) {
          for (const [key, value] of stored) {
            const docId = key.replace('doc:snapshot:', '');
            const ydoc = new Y.Doc();
            try {
              if (value && value.byteLength > 0) {
                try {
                  Y.applyUpdate(ydoc, value);
                } catch {
                  Y.applyUpdateV2(ydoc, value);
                }
              }
            } catch (err) {
              console.error(`Failed to restore snapshot for doc ${docId}:`, err);
            }
            this.docs.set(docId, ydoc);
          }
        }

        const timestamps = (await this.ctx.storage.get('meta:timestamps')) as Record<string, number> | undefined;
        if (timestamps && typeof timestamps === 'object') {
          for (const [docId, ts] of Object.entries(timestamps)) {
            this.docTimestamps.set(docId, Number(ts) || Date.now());
          }
        }
        this.initialized = true;
      } catch (err) {
        console.error('Error during WorkspaceSyncDO storage initialization:', err);
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  private async persistDocSnapshot(docId: string, ydoc: Y.Doc, timestamp: number): Promise<void> {
    try {
      const snapshot = Y.encodeStateAsUpdate(ydoc);
      const timestampsObj: Record<string, number> = {};
      for (const [k, v] of this.docTimestamps.entries()) {
        timestampsObj[k] = v;
      }
      await this.ctx.storage.put({
        [`doc:snapshot:${docId}`]: snapshot,
        'meta:timestamps': timestampsObj,
      });
    } catch (e) {
      console.error(`Failed to persist snapshot for doc ${docId}:`, e);
    }
  }

  private getDoc(docId: string): Y.Doc | null {
    if (!docId) return null;
    let doc = this.docs.get(docId);
    if (!doc) {
      if (this.docs.size >= MAX_DOCS_PER_ROOM) return null;
      doc = new Y.Doc();
      this.docs.set(docId, doc);
      this.docTimestamps.set(docId, Date.now());
    }
    return doc;
  }

  private getAttachment(ws: WebSocket): WebSocketAttachment {
    let att = this.attachments.get(ws);
    if (!att) {
      try {
        const stored = (ws as any).deserializeAttachment?.();
        if (stored && typeof stored === 'object') {
          att = {
            workspaceId: String(stored.workspaceId || 'default'),
            userId: String(stored.userId || 'usr_anon'),
            userName: String(stored.userName || 'Anonymous'),
            joinedDocs: new Set(Array.isArray(stored.joinedDocs) ? stored.joinedDocs : []),
            joinedAwareness: new Set(Array.isArray(stored.joinedAwareness) ? stored.joinedAwareness : []),
          };
          this.attachments.set(ws, att);
        }
      } catch (e) {}
    }
    if (!att) {
      att = {
        workspaceId: 'default',
        userId: 'usr_anon',
        userName: 'Anonymous',
        joinedDocs: new Set(),
        joinedAwareness: new Set(),
      };
      this.attachments.set(ws, att);
    }
    return att;
  }

  private saveAttachment(ws: WebSocket, att: WebSocketAttachment): void {
    this.attachments.set(ws, att);
    try {
      (ws as any).serializeAttachment?.({
        workspaceId: att.workspaceId,
        userId: att.userId,
        userName: att.userName,
        joinedDocs: Array.from(att.joinedDocs),
        joinedAwareness: Array.from(att.joinedAwareness),
      });
    } catch (e) {}
  }

  private safeSend(ws: WebSocket, message: any): boolean {
    try {
      const str = typeof message === 'string' ? message : JSON.stringify(message);
      ws.send(str);
      return true;
    } catch (e) {
      // Socket may have closed or disconnected
      return false;
    }
  }

  async fetch(request: Request): Promise<Response> {
    await this.ensureInitialized();

    const url = new URL(request.url);

    // Handle WebSocket upgrade
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      const userId = sanitizeHeaderValue(request.headers.get('x-user-id') || 'usr_anon', 100);
      const userName = sanitizeHeaderValue(request.headers.get('x-user-name') || 'Anonymous', 100);
      const rawWsId = url.searchParams.get('workspaceId') || url.pathname.split('/')[2] || 'default';
      const workspaceId = sanitizeString(rawWsId.replace(/[^a-zA-Z0-9_\-]/g, ''), 100) || 'default';

      // Accept WebSocket using Cloudflare's WebSocket Hibernation API
      try {
        this.ctx.acceptWebSocket(server, [workspaceId, userId]);
      } catch (e) {
        // Fallback for mock/test environments
      }

      const att: WebSocketAttachment = {
        workspaceId,
        userId,
        userName,
        joinedDocs: new Set(),
        joinedAwareness: new Set(),
      };
      this.saveAttachment(server, att);

      return new Response(null, { status: 101, webSocket: client });
    }

    // Direct HTTP queries to the DO (e.g. for MCP or server-side markdown export)
    if (url.pathname.endsWith('/doc-content')) {
      const docId = url.searchParams.get('docId');
      if (!docId) return new Response('Missing docId', { status: 400 });
      const safeDocId = sanitizeDocId(docId);
      if (!safeDocId) return new Response('Invalid docId', { status: 400 });
      const doc = this.getDoc(safeDocId);
      if (!doc) return new Response('Doc room at capacity', { status: 429 });
      const text = doc.getText('content').toString();
      return Response.json({ docId: safeDocId, text, timestamp: this.docTimestamps.get(safeDocId) || Date.now() });
    }

    if (url.pathname.endsWith('/timestamps')) {
      const timestampsObj: Record<string, number> = {};
      for (const [k, v] of this.docTimestamps.entries()) {
        timestampsObj[k] = v;
      }
      return Response.json(timestampsObj);
    }

    if (url.pathname.endsWith('/append-text')) {
      const body: any = await request.json().catch(() => ({}));
      const docId = sanitizeDocId(body?.docId);
      const text = typeof body?.text === 'string' ? body.text.slice(0, 100000) : '';
      if (!docId || !text) {
        return Response.json({ error: 'Missing docId or text' }, { status: 400 });
      }
      const doc = this.getDoc(docId);
      if (!doc) return Response.json({ error: 'Doc room at capacity' }, { status: 429 });
      const ytext = doc.getText('content');
      ytext.insert(ytext.length, (ytext.length > 0 ? '\n\n' : '') + text);
      const now = Date.now();
      this.docTimestamps.set(docId, now);

      const update = toBase64(Y.encodeStateAsUpdate(doc));
      this.broadcastToDoc(docId, {
        event: 'space:broadcast-doc-updates',
        data: { spaceId: 'default', docId, updates: [update], timestamp: now, editor: 'mcp' },
      });
      this.scheduleCompaction();
      await this.persistDocSnapshot(docId, doc, now);

      return Response.json({ success: true, docId, text, timestamp: now });
    }

    if (url.pathname.endsWith('/set-doc-content')) {
      const body: any = await request.json().catch(() => ({}));
      const docId = sanitizeDocId(body?.docId);
      const text = typeof body?.text === 'string' ? body.text.slice(0, 500000) : '';
      if (!docId) {
        return Response.json({ error: 'Missing docId' }, { status: 400 });
      }
      const doc = this.getDoc(docId);
      if (!doc) return Response.json({ error: 'Doc room at capacity' }, { status: 429 });
      doc.transact(() => {
        const ytext = doc.getText('content');
        ytext.delete(0, ytext.length);
        if (text) ytext.insert(0, text);
      });
      const now = Date.now();
      this.docTimestamps.set(docId, now);

      const update = toBase64(Y.encodeStateAsUpdate(doc));
      this.broadcastToDoc(docId, {
        event: 'space:broadcast-doc-updates',
        data: { spaceId: 'default', docId, updates: [update], timestamp: now, editor: 'autosave' },
      });
      this.scheduleCompaction();
      await this.persistDocSnapshot(docId, doc, now);

      return Response.json({ success: true, docId, timestamp: now });
    }

    return new Response('WorkspaceSyncDO active', { status: 200 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.ensureInitialized();
    const attachment = this.getAttachment(ws);

    try {
      if (typeof message === 'string') {
        if (message.length > 2 * 1024 * 1024) {
          this.safeSend(ws, { error: { message: 'Message payload exceeds 2MB limit' } });
          return;
        }
        const rawPayload = JSON.parse(message);
        const payload = cleanPrototypes(rawPayload);
        await this.handleJsonEvent(ws, attachment, payload);
      } else {
        // Binary Yjs update
        const uint8 = new Uint8Array(message);
        if (uint8.byteLength > 10 * 1024 * 1024) {
          this.safeSend(ws, { error: { message: 'Binary payload exceeds 10MB limit' } });
          return;
        }
        // Binary updates are only accepted for docs this socket explicitly joined.
        // Unjoined sockets never write into an implicit 'root' doc.
        const joined = Array.from(attachment.joinedDocs);
        if (joined.length === 0) {
          this.safeSend(ws, { error: { message: 'Join a doc before sending updates' } });
          return;
        }
        const docId = joined[0];
        await this.applyAndBroadcastUpdate(docId, uint8, attachment.userId, ws);
      }
    } catch (err: any) {
      console.error('Error handling WebSocket message in DO:', err);
      this.safeSend(ws, { error: { message: err?.message || 'Internal error' } });
    }
  }

  private async handleJsonEvent(ws: WebSocket, attachment: WebSocketAttachment, envelope: any): Promise<void> {
    if (!envelope || typeof envelope !== 'object') return;

    const event = envelope.event || envelope.type;
    const { data, id, ackId } = envelope;
    if (!event || typeof event !== 'string') return;

    const responseAck = (resData: any) => {
      const reply = { ackId: ackId ?? id, event: `${event}:ack`, data: resData };
      this.safeSend(ws, reply);
    };

    switch (event) {
      case 'space:join': {
        const { spaceId } = data || {};
        if (spaceId && typeof spaceId === 'string') {
          attachment.workspaceId = spaceId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 100);
        }
        responseAck({ clientId: attachment.userId });
        break;
      }

      case 'space:leave': {
        attachment.joinedDocs.clear();
        attachment.joinedAwareness.clear();
        responseAck({ success: true });
        break;
      }

      case 'space:load-doc': {
        const { docId, stateVector } = data || {};
        const safeDocId = sanitizeDocId(docId);
        if (!safeDocId) {
          responseAck({ error: 'Missing or invalid docId' });
          return;
        }
        const doc = this.getDoc(safeDocId);
        if (!doc) {
          responseAck({ error: 'Doc room at capacity, try again later' });
          return;
        }
        attachment.joinedDocs.add(safeDocId);

        let missingBase64 = '';
        try {
          if (stateVector) {
            const sv = typeof stateVector === 'string' ? fromBase64(stateVector) : new Uint8Array(stateVector);
            const missingUpdate = Y.encodeStateAsUpdate(doc, sv);
            missingBase64 = toBase64(missingUpdate);
          } else {
            const fullUpdate = Y.encodeStateAsUpdate(doc);
            missingBase64 = toBase64(fullUpdate);
          }
        } catch (e) {
          const fullUpdate = Y.encodeStateAsUpdate(doc);
          missingBase64 = toBase64(fullUpdate);
        }

        const fullStateBase64 = toBase64(Y.encodeStateVector(doc));
        const timestamp = this.docTimestamps.get(safeDocId) || Date.now();

        responseAck({
          missing: missingBase64,
          state: fullStateBase64,
          timestamp,
        });
        break;
      }

      case 'space:push-doc-update': {
        const { docId, update } = data || {};
        const safeDocId = sanitizeDocId(docId);
        if (!safeDocId || !update) {
          responseAck({ error: 'Invalid push update parameters' });
          return;
        }
        if (!attachment.joinedDocs.has(safeDocId)) {
          attachment.joinedDocs.add(safeDocId);
        }
        const updateBytes = typeof update === 'string' ? fromBase64(update) : new Uint8Array(update);
        const timestamp = await this.applyAndBroadcastUpdate(safeDocId, updateBytes, attachment.userId, ws);
        if (timestamp === 0) {
          responseAck({ error: 'Doc room at capacity, try again later' });
          return;
        }
        responseAck({ timestamp });
        break;
      }

      case 'update': {
        const { docId, update } = data || {};
        const safeDocId = sanitizeDocId(docId) || Array.from(attachment.joinedDocs)[0];
        if (!safeDocId || !update) {
          responseAck({ error: 'Invalid update parameters' });
          return;
        }
        if (!attachment.joinedDocs.has(safeDocId)) {
          attachment.joinedDocs.add(safeDocId);
        }
        const updateBytes = typeof update === 'string' ? fromBase64(update) : new Uint8Array(update);
        const timestamp = await this.applyAndBroadcastUpdate(safeDocId, updateBytes, attachment.userId, ws);
        if (timestamp === 0) {
          responseAck({ error: 'Doc room at capacity, try again later' });
          return;
        }
        responseAck({ success: true, timestamp });
        break;
      }

      case 'space:load-doc-timestamps': {
        const result: Record<string, number> = {};
        for (const [k, v] of this.docTimestamps.entries()) {
          result[k] = v;
        }
        responseAck(result);
        break;
      }

      case 'space:join-awareness': {
        const { docId } = data || {};
        const safeDocId = sanitizeDocId(docId);
        if (!safeDocId) return;
        attachment.joinedAwareness.add(safeDocId);
        const map = this.awarenessStates.get(safeDocId) || new Map();
        const awarenessList = Array.from(map.values());
        responseAck({ docId: safeDocId, awareness: awarenessList });
        break;
      }

      case 'space:leave-awareness': {
        const { docId } = data || {};
        const safeDocId = sanitizeDocId(docId);
        if (!safeDocId) return;
        attachment.joinedAwareness.delete(safeDocId);
        const map = this.awarenessStates.get(safeDocId);
        if (map) {
          map.delete(attachment.userId);
          this.broadcastToDoc(safeDocId, {
            event: 'space:broadcast-awareness-update',
            data: { docId: safeDocId, userId: attachment.userId, awareness: null },
          }, ws);
        }
        break;
      }

      case 'space:update-awareness': {
        const { docId, awareness } = data || {};
        const safeDocId = sanitizeDocId(docId);
        if (!safeDocId) return;
        if (!attachment.joinedAwareness.has(safeDocId)) return;
        let awarenessStr: string;
        try {
          awarenessStr = typeof awareness === 'string' ? awareness : JSON.stringify(awareness);
        } catch {
          return;
        }
        if (!awarenessStr || awarenessStr.length > MAX_AWARENESS_BYTES) return;
        let map = this.awarenessStates.get(safeDocId);
        if (!map) {
          map = new Map();
          this.awarenessStates.set(safeDocId, map);
        }
        map.set(attachment.userId, awarenessStr);

        this.broadcastToDoc(safeDocId, {
          event: 'space:broadcast-awareness-update',
          data: { docId: safeDocId, userId: attachment.userId, awareness: awarenessStr },
        }, ws);

        responseAck({ success: true });
        break;
      }

      case 'realtime:request': {
        const { op } = data || {};
        if (op === 'workspace.access.get') {
          // The DO has no membership store: report identity honestly instead of
          // hardcoded owner. Anonymous sockets are read-only; writers are decided
          // by the API layer, which owns the D1 membership tables.
          const isAnon = !attachment.userId || attachment.userId === 'usr_anon';
          responseAck({ role: isAnon ? 'reader' : 'writer', isOwner: false, canWrite: !isAnon });
        } else if (op === 'user.profile.get') {
          responseAck({ id: attachment.userId, name: attachment.userName });
        } else {
          responseAck({ success: true });
        }
        break;
      }

      default: {
        responseAck({ status: 'ignored', event });
        break;
      }
    }

    this.saveAttachment(ws, attachment);
  }

  private async applyAndBroadcastUpdate(
    docId: string,
    updateBytes: Uint8Array,
    editorId: string,
    originWs?: WebSocket
  ): Promise<number> {
    const doc = this.getDoc(docId);
    if (!doc) return 0;

    // Safely attempt to apply Yjs update (handles V1, V2, or custom JSON updates without throwing)
    try {
      if (updateBytes.length > 0 && updateBytes[0] !== 123 /* '{' */) {
        try {
          Y.applyUpdate(doc, updateBytes);
        } catch {
          Y.applyUpdateV2(doc, updateBytes);
        }
      }
    } catch {
      // Non-Yjs binary payload (e.g. JSON action payload or custom event), safe to broadcast
    }

    const now = Date.now();
    this.docTimestamps.set(docId, now);

    const base64Update = toBase64(updateBytes);

    // Broadcast to other peers joined to this doc
    this.broadcastToDoc(docId, {
      event: 'space:broadcast-doc-updates',
      data: {
        spaceId: originWs ? (this.attachments.get(originWs)?.workspaceId || 'default') : 'default',
        docId,
        updates: [base64Update],
        timestamp: now,
        editor: editorId,
      },
    }, originWs);

    // Schedule debounce compaction / persist snapshot via Alarm
    this.scheduleCompaction();

    // Persist doc snapshot immediately so it survives isolate termination
    await this.persistDocSnapshot(docId, doc, now);

    return now;
  }

  private broadcastToDoc(docId: string, message: any, excludeWs?: WebSocket): void {
    const sockets = this.ctx.getWebSockets ? this.ctx.getWebSockets() : [];

    for (const ws of sockets) {
      if (ws === excludeWs) continue;
      const att = this.getAttachment(ws);
      if (att && (att.joinedDocs.has(docId) || att.joinedAwareness.has(docId))) {
        this.safeSend(ws, message);
      }
    }
  }

  private async scheduleCompaction(): Promise<void> {
    try {
      const currentAlarm = await this.ctx.storage.getAlarm();
      if (!currentAlarm) {
        // Set alarm in 10 seconds to compact and persist all docs
        await this.ctx.storage.setAlarm(Date.now() + 10000);
      }
    } catch (e) {
      // Alarms might be unsupported in test fakes
    }
  }

  async alarm(): Promise<void> {
    try {
      await this.ensureInitialized();
      const entries: Record<string, any> = {};

      // Compact each in-memory doc to a single snapshot buffer and persist
      for (const [docId, ydoc] of this.docs.entries()) {
        try {
          const snapshot = Y.encodeStateAsUpdate(ydoc);
          entries[`doc:snapshot:${docId}`] = snapshot;
        } catch (e) {
          console.error(`Failed to encode snapshot for doc ${docId}:`, e);
        }
      }

      const timestampsObj: Record<string, number> = {};
      for (const [k, v] of this.docTimestamps.entries()) {
        timestampsObj[k] = v;
      }
      entries['meta:timestamps'] = timestampsObj;

      await this.ctx.storage.put(entries);
    } catch (err) {
      console.error('Error during DO compaction alarm execution:', err);
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string, wasClean: boolean): Promise<void> {
    const attachment = this.getAttachment(ws);
    if (attachment) {
      // Clear awareness for all joined docs
      for (const docId of attachment.joinedAwareness) {
        const map = this.awarenessStates.get(docId);
        if (map) {
          map.delete(attachment.userId);
        }
        this.broadcastToDoc(docId, {
          event: 'space:broadcast-awareness-update',
          data: { docId, userId: attachment.userId, awareness: null },
        });
      }
    }
    this.attachments.delete(ws);
  }

  async webSocketError(ws: WebSocket, error: unknown): Promise<void> {
    const attachment = this.getAttachment(ws);
    if (attachment) {
      for (const docId of attachment.joinedAwareness) {
        const map = this.awarenessStates.get(docId);
        if (map) {
          map.delete(attachment.userId);
        }
        this.broadcastToDoc(docId, {
          event: 'space:broadcast-awareness-update',
          data: { docId, userId: attachment.userId, awareness: null },
        });
      }
    }
    this.attachments.delete(ws);
  }
}

// Helpers for Uint8Array <-> Base64 (Chunked & UTF-8 / URL safe)
function toBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000; // 32KB chunks prevent call stack size limits
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, Math.min(i + CHUNK_SIZE, len));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

function fromBase64(base64: unknown): Uint8Array {
  if (typeof base64 !== 'string' || !base64 || base64.length > 15 * 1024 * 1024) {
    return new Uint8Array();
  }
  try {
    let b64 = base64.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) {
      b64 += '=';
    }
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch (e) {
    return new Uint8Array();
  }
}
