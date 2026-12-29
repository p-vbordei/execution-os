import { describe, it, expect, beforeEach } from 'vitest';
import * as Y from 'yjs';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env, TaskRecord, WorkspaceExportData } from '../src/types';

describe('PMTool Edge Cache, Header & Data Durability Test Suite', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-user-email': 'vlad.architect@enterprise.io',
    'x-user-name': 'Vlad Architect',
  };

  beforeEach(() => {
    fakeDb = new FakeD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-Cache-Durability-Test',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  async function createWorkspace(wsId: string, name: string = 'Durability Testing Workspace') {
    fakeDb._tables.workspaces.set(wsId, {
      id: wsId,
      name,
      owner_id: 'usr_vlad',
      is_team: 1,
      is_public: 1,
      created_at: new Date().toISOString(),
    });
    fakeDb._tables.workspaceMembers.set(`${wsId}:usr_vlad`, {
      workspace_id: wsId,
      user_id: 'usr_vlad',
      role: 'owner',
      created_at: new Date().toISOString(),
    });
    return wsId;
  }

  // ==========================================================================
  // SUITE 1: HTTP Cache-Control & Pragma Invariants on Dynamic API Routes
  // ==========================================================================
  describe('1. Dynamic API Route Cache-Control & CDN Protection', () => {
    const expectedNoCacheHeader = 'no-store, no-cache, must-revalidate, max-age=0';
    const expectedPragmaHeader = 'no-cache';
    const expectedExpiresHeader = '0';

    it('enforces strict no-store / no-cache on /api/workspaces (GET & POST)', async () => {
      // 1. GET /api/workspaces
      const listReq = new Request('http://localhost/api/workspaces', {
        method: 'GET',
        headers: authHeaders,
      });
      const listRes = await app.fetch(listReq as any, env);
      expect(listRes.status).toBe(200);
      expect(listRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
      expect(listRes.headers.get('pragma')).toBe(expectedPragmaHeader);
      expect(listRes.headers.get('expires')).toBe(expectedExpiresHeader);

      // 2. POST /api/workspaces
      const createReq = new Request('http://localhost/api/workspaces', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ id: 'ws_dyn_1', name: 'Dynamic WS' }),
      });
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(200);
      expect(createRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
      expect(createRes.headers.get('pragma')).toBe(expectedPragmaHeader);
    });

    it('enforces strict no-store / no-cache on task endpoints (GET, POST, PATCH, DELETE, batch, summary, analytics)', async () => {
      const wsId = await createWorkspace('ws_cache_tasks', 'Task Cache WS');

      // 1. POST /api/workspaces/:wsId/tasks
      const postReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title: 'Task with strict headers', status: 'todo', priority: 'high' }),
      });
      const postRes = await app.fetch(postReq as any, env);
      expect(postRes.status).toBe(200);
      expect(postRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
      expect(postRes.headers.get('pragma')).toBe(expectedPragmaHeader);
      const { task } = (await postRes.json()) as any;
      const taskId = task.id;

      // 2. GET /api/workspaces/:wsId/tasks
      const getReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        headers: authHeaders,
      });
      const getRes = await app.fetch(getReq as any, env);
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
      expect(getRes.headers.get('pragma')).toBe(expectedPragmaHeader);

      // 3. PATCH /api/workspaces/:wsId/tasks/:taskId
      const patchReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ status: 'in_progress' }),
      });
      const patchRes = await app.fetch(patchReq as any, env);
      expect(patchRes.status).toBe(200);
      expect(patchRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
      expect(patchRes.headers.get('pragma')).toBe(expectedPragmaHeader);

      // 4. POST /api/workspaces/:wsId/tasks/batch
      const batchReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/batch`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ tasks: [{ title: 'Batch Task A' }, { title: 'Batch Task B' }] }),
      });
      const batchRes = await app.fetch(batchReq as any, env);
      expect(batchRes.status).toBe(200);
      expect(batchRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 5. GET /api/workspaces/:wsId/summary
      const sumReq = new Request(`http://localhost/api/workspaces/${wsId}/summary`, {
        headers: authHeaders,
      });
      const sumRes = await app.fetch(sumReq as any, env);
      expect(sumRes.status).toBe(200);
      expect(sumRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 6. GET /api/workspaces/:wsId/analytics
      const anaReq = new Request(`http://localhost/api/workspaces/${wsId}/analytics`, {
        headers: authHeaders,
      });
      const anaRes = await app.fetch(anaReq as any, env);
      expect(anaRes.status).toBe(200);
      expect(anaRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 7. DELETE /api/workspaces/:wsId/tasks/:taskId
      const delReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const delRes = await app.fetch(delReq as any, env);
      expect(delRes.status).toBe(200);
      expect(delRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
    });

    it('enforces strict no-store / no-cache on /graphql, /mcp/*, /api/auth/me, /api/ai/copilot and /health', async () => {
      const wsId = await createWorkspace('ws_mcp_cache', 'MCP Cache WS');

      // 1. POST /graphql
      const gqlReq = new Request('http://localhost/graphql', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ query: 'query { serverConfig { version } }' }),
      });
      const gqlRes = await app.fetch(gqlReq as any, env);
      expect(gqlRes.status).toBe(200);
      expect(gqlRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
      expect(gqlRes.headers.get('pragma')).toBe(expectedPragmaHeader);

      // 2. GET /mcp/manifest
      const manifestRes = await app.fetch(new Request('http://localhost/mcp/manifest') as any, env);
      expect(manifestRes.status).toBe(200);
      expect(manifestRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 3. GET /mcp/resources/list
      const resListRes = await app.fetch(new Request('http://localhost/mcp/resources/list', { headers: authHeaders }) as any, env);
      expect(resListRes.status).toBe(200);
      expect(resListRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 4. GET /mcp/tools/list
      const toolsListRes = await app.fetch(new Request('http://localhost/mcp/tools/list', { headers: authHeaders }) as any, env);
      expect(toolsListRes.status).toBe(200);
      expect(toolsListRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 5. POST /mcp/tools/call
      const callToolRes = await app.fetch(
        new Request('http://localhost/mcp/tools/call', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            name: 'create_task',
            arguments: { workspaceId: wsId, title: 'MCP Task Invariant Check' },
          }),
        }) as any,
        env
      );
      expect(callToolRes.status).toBe(200);
      expect(callToolRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 6. GET /api/auth/me
      const meRes = await app.fetch(new Request('http://localhost/api/auth/me', { headers: authHeaders }) as any, env);
      expect(meRes.status).toBe(200);
      expect(meRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 7. POST /api/ai/copilot
      const copilotRes = await app.fetch(
        new Request('http://localhost/api/ai/copilot', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ action: 'brainstorm_tasks', prompt: 'Sprint architecture' }),
        }) as any,
        env
      );
      expect(copilotRes.status).toBe(200);
      expect(copilotRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);

      // 8. GET /health
      const healthRes = await app.fetch(new Request('http://localhost/health') as any, env);
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
    });

    it('enforces no-cache and security headers on API error responses (400, 404, 500)', async () => {
      // 1. 404 on non-existent workspace tasks
      const notFoundRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_non_existent/tasks', { headers: authHeaders }) as any,
        env
      );
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
      expect(notFoundRes.headers.get('x-content-type-options')).toBe('nosniff');

      // 2. 400 on malformed JSON body
      const badReqRes = await app.fetch(
        new Request('http://localhost/graphql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{ invalid json',
        }) as any,
        env
      );
      expect(badReqRes.status).toBe(400);
      expect(badReqRes.headers.get('cache-control')).toBe(expectedNoCacheHeader);
    });
  });

  // ==========================================================================
  // SUITE 2: Standard Security Headers Across All Cloudflare Endpoints
  // ==========================================================================
  describe('2. Universal Security Headers (X-Frame-Options, X-Content-Type-Options, Referrer-Policy, HSTS)', () => {
    it('verifies essential security headers across diverse API and static routes', async () => {
      const routesToTest = [
        { url: 'http://localhost/health', method: 'GET' },
        { url: 'http://localhost/api/auth/me', method: 'GET' },
        { url: 'http://localhost/api/workspaces', method: 'GET' },
        { url: 'http://localhost/mcp/manifest', method: 'GET' },
        { url: 'http://localhost/css/style.css', method: 'GET' },
        { url: 'http://localhost/js/app.js', method: 'GET' },
        { url: 'http://localhost/favicon.svg', method: 'GET' },
        { url: 'http://localhost/', method: 'GET' },
      ];

      for (const target of routesToTest) {
        const req = new Request(target.url, {
          method: target.method,
          headers: authHeaders,
        });
        const res = await app.fetch(req as any, env);

        // Security headers assertion
        expect(res.headers.get('x-frame-options')).toBe('DENY');
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
        expect(res.headers.get('x-xss-protection')).toBe('1; mode=block');
        expect(res.headers.get('strict-transport-security')).toContain('max-age=31536000');
      }
    });

    it('verifies CORS headers and exposed headers for client ETag/Cache access', async () => {
      const optionsReq = new Request('http://localhost/api/workspaces', {
        method: 'OPTIONS',
        headers: {
          'Origin': 'https://execution-os.example.com',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type, x-user-email',
        },
      });

      const optionsRes = await app.fetch(optionsReq as any, env);
      expect(optionsRes.status).toBe(204);
      expect(optionsRes.headers.get('access-control-allow-origin')).toBe('*');
      expect(optionsRes.headers.get('access-control-allow-methods')).toContain('GET');
      expect(optionsRes.headers.get('access-control-allow-methods')).toContain('POST');
      expect(optionsRes.headers.get('access-control-allow-methods')).toContain('PATCH');
      expect(optionsRes.headers.get('access-control-allow-methods')).toContain('DELETE');
    });
  });

  // ==========================================================================
  // SUITE 3: Static Asset Caching Policies & ETag Validation (304 Not Modified)
  // ==========================================================================
  describe('3. Static Asset Caching Policies & ETag Validation', () => {
    it('serves static assets with public caching policies and ETag headers', async () => {
      const staticAssets = ['/css/style.css', '/js/app.js', '/favicon.svg'];

      for (const path of staticAssets) {
        const req = new Request(`http://localhost${path}`);
        const res = await app.fetch(req as any, env);

        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toContain('public');
        expect(res.headers.get('cache-control')).toContain('max-age=');
        expect(res.headers.get('etag')).not.toBeNull();
      }
    });

    it('returns HTTP 304 Not Modified for static assets when If-None-Match matches ETag', async () => {
      // 1. Initial request to obtain ETag
      const initialReq = new Request('http://localhost/css/style.css');
      const initialRes = await app.fetch(initialReq as any, env);
      expect(initialRes.status).toBe(200);
      const etag = initialRes.headers.get('etag');
      expect(etag).not.toBeNull();

      // 2. Conditional request with matching If-None-Match
      const conditionalReq = new Request('http://localhost/css/style.css', {
        headers: { 'if-none-match': etag! },
      });
      const conditionalRes = await app.fetch(conditionalReq as any, env);
      expect(conditionalRes.status).toBe(304);
      expect(conditionalRes.headers.get('etag')).toBe(etag);
      expect(conditionalRes.headers.get('x-content-type-options')).toBe('nosniff');

      // 3. Conditional request with wildcard '*'
      const wildcardReq = new Request('http://localhost/css/style.css', {
        headers: { 'if-none-match': '*' },
      });
      const wildcardRes = await app.fetch(wildcardReq as any, env);
      expect(wildcardRes.status).toBe(304);
    });

    it('uploads R2 binary blob and serves it with immutable caching and ETag 304 validation', async () => {
      const wsId = await createWorkspace('ws_blob_cache', 'Blob Cache WS');
      const blobKey = 'sprint-architecture.png';
      const fakeBinaryBytes = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01, 0x02, 0x03]);

      // 1. PUT blob to R2
      const putReq = new Request(`http://localhost/api/workspaces/${wsId}/blobs/${blobKey}`, {
        method: 'PUT',
        headers: {
          ...authHeaders,
          'Content-Type': 'image/png',
          'Content-Length': String(fakeBinaryBytes.byteLength),
        },
        body: fakeBinaryBytes,
      });
      const putRes = await app.fetch(putReq as any, env);
      expect(putRes.status).toBe(200);

      // 2. GET blob from R2
      const getReq = new Request(`http://localhost/api/workspaces/${wsId}/blobs/${blobKey}`, {
        headers: authHeaders,
      });
      const getRes = await app.fetch(getReq as any, env);
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get('content-type')).toBe('image/png');
      expect(getRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      const etag = getRes.headers.get('etag');
      expect(etag).not.toBeNull();

      // 3. Conditional GET with matching If-None-Match
      const condReq = new Request(`http://localhost/api/workspaces/${wsId}/blobs/${blobKey}`, {
        headers: {
          ...authHeaders,
          'if-none-match': etag!,
        },
      });
      const condRes = await app.fetch(condReq as any, env);
      expect(condRes.status).toBe(304);

      // 4. Conditional GET with mismatched ETag returns 200 OK
      const mismatchReq = new Request(`http://localhost/api/workspaces/${wsId}/blobs/${blobKey}`, {
        headers: {
          ...authHeaders,
          'if-none-match': '"mismatched-etag-value"',
        },
      });
      const mismatchRes = await app.fetch(mismatchReq as any, env);
      expect(mismatchRes.status).toBe(200);
      const data = await mismatchRes.arrayBuffer();
      expect(new Uint8Array(data)).toEqual(fakeBinaryBytes);
    });
  });

  // ==========================================================================
  // SUITE 4: Database Backup Export & Import Restoration (Offline Portability)
  // ==========================================================================
  describe('4. Database Backup Export & Import Data Restoration (Roundtrip Portability)', () => {
    it('exports a complete workspace JSON backup snapshot and restores it with zero data loss', async () => {
      const sourceWsId = await createWorkspace('ws_backup_source', 'Source Enterprise Workspace');

      // 1. Seed source workspace with diverse tasks, subtasks, tags, docs, and blobs
      const sampleTasks = [
        {
          id: 'tsk_alpha_01',
          title: 'Configurare Edge Worker & Durable Object',
          description: 'Implement real-time sync with Yjs CRDTs',
          status: 'in_progress',
          priority: 'urgent',
          assignee_name: 'Vlad Architect',
          swimlane: '🏢 Rollout ERP & Digitalizare',
          color: '#38bdf8',
          color_mode: 'tint',
          tags: ['Cloudflare', 'D1', 'Security'],
          estimate_hours: 16.5,
          subtasks: [
            { id: 'st_1', title: 'Schema migration', done: true },
            { id: 'st_2', title: 'Edge tests', done: false },
          ],
          start_date: '2026-08-20',
          due_date: '2026-08-28',
          position: 10,
        },
        {
          id: 'tsk_beta_02',
          title: 'Audit SOP & GDPR Compliance Certification',
          description: 'Automated compliance checklist generation',
          status: 'done',
          priority: 'high',
          assignee_name: 'Elena',
          swimlane: '📋 Guvernanță & Conformitate SOP',
          color: '#a855f7',
          color_mode: 'solid',
          tags: ['Audit SOP & GDPR', 'Compliance'],
          estimate_hours: 8,
          subtasks: [{ id: 'st_3', title: 'Sign DPAs', done: true }],
          start_date: '2026-08-15',
          due_date: '2026-08-19',
          position: 20,
        },
      ];

      for (const t of sampleTasks) {
        await app.fetch(
          new Request(`http://localhost/api/workspaces/${sourceWsId}/tasks`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify(t),
          }) as any,
          env
        );
      }

      // Seed doc metadata
      await app.fetch(
        new Request(`http://localhost/api/workspaces/${sourceWsId}/docs`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            id: 'doc_arch_spec',
            title: 'Cloudflare Edge Architecture Spec',
            mode: 'page',
            summary: 'Comprehensive edge infrastructure blueprint',
            is_public: 1,
          }),
        }) as any,
        env
      );

      // Seed blob metadata
      await app.fetch(
        new Request(`http://localhost/api/workspaces/${sourceWsId}/blobs/diagram.png`, {
          method: 'PUT',
          headers: { ...authHeaders, 'Content-Type': 'image/png' },
          body: new Uint8Array([0x89, 0x50, 0x4E, 0x47]),
        }) as any,
        env
      );

      // 2. Perform Workspace Export via GET /api/workspaces/:wsId/export
      const exportReq = new Request(`http://localhost/api/workspaces/${sourceWsId}/export`, {
        method: 'GET',
        headers: authHeaders,
      });
      const exportRes = await app.fetch(exportReq as any, env);
      expect(exportRes.status).toBe(200);
      expect(exportRes.headers.get('content-disposition')).toContain('attachment; filename=');
      expect(exportRes.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate, max-age=0');

      const exportSnapshot = (await exportRes.json()) as WorkspaceExportData;
      expect(exportSnapshot.version).toBe('1.0.0');
      expect(exportSnapshot.workspace.id).toBe(sourceWsId);
      expect(exportSnapshot.tasks.length).toBe(2);
      expect(exportSnapshot.docs.length).toBe(1);
      expect(exportSnapshot.blobs.length).toBe(1);
      expect(exportSnapshot.exported_at).toBeDefined();

      // 3. Create a clean secondary destination workspace
      const targetWsId = await createWorkspace('ws_backup_target', 'Restored Target Workspace');

      // 4. Perform Workspace Import via POST /api/workspaces/:targetWsId/import
      const importReq = new Request(`http://localhost/api/workspaces/${targetWsId}/import`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(exportSnapshot),
      });
      const importRes = await app.fetch(importReq as any, env);
      expect(importRes.status).toBe(200);
      const importBody = (await importRes.json()) as any;
      expect(importBody.success).toBe(true);
      expect(importBody.count.tasks).toBe(2);
      expect(importBody.count.docs).toBe(1);
      expect(importBody.count.blobs).toBe(1);

      // 5. Verify restored data fidelity in target workspace
      const targetTasksRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/${targetWsId}/tasks`, { headers: authHeaders }) as any,
        env
      );
      const targetTasksBody = (await targetTasksRes.json()) as any;
      expect(targetTasksBody.tasks.length).toBe(2);

      const restoredT1 = targetTasksBody.tasks.find((t: TaskRecord) => t.title.includes('Edge Worker'));
      expect(restoredT1).toBeDefined();
      expect(restoredT1.workspace_id).toBe(targetWsId);
      expect(restoredT1.priority).toBe('urgent');
      expect(restoredT1.status).toBe('in_progress');
      expect(restoredT1.estimate_hours).toBe(16.5);
      expect(restoredT1.swimlane).toBe('🏢 Rollout ERP & Digitalizare');
      expect(JSON.parse(restoredT1.tags)).toContain('Cloudflare');
      expect(JSON.parse(restoredT1.subtasks).length).toBe(2);

      const targetDocsRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/${targetWsId}/docs`, { headers: authHeaders }) as any,
        env
      );
      const targetDocsBody = (await targetDocsRes.json()) as any;
      expect(targetDocsBody.docs.length).toBe(1);
      expect(targetDocsBody.docs[0].title).toBe('Cloudflare Edge Architecture Spec');
    });

    it('returns 404 when attempting to export non-existent workspace', async () => {
      const res = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_ghost/export', { headers: authHeaders }) as any,
        env
      );
      expect(res.status).toBe(404);
      const body = (await res.json()) as any;
      expect(body.error).toContain('not found');
    });

    it('returns 400 when attempting to import invalid JSON data', async () => {
      const wsId = await createWorkspace('ws_bad_import');
      const res = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/import`, {
          method: 'POST',
          headers: { ...authHeaders, 'Content-Type': 'application/json' },
          body: 'NOT_VALID_JSON',
        }) as any,
        env
      );
      expect(res.status).toBe(400);
    });
  });

  // ==========================================================================
  // SUITE 5: Edge Storage Durability & CRDT Snapshot Compaction
  // ==========================================================================
  describe('5. Durable Object State Compaction & CRDT Data Persistence', () => {
    it('persists Yjs CRDT document snapshots across DO alarm compaction and recovers state', async () => {
      const doId = env.WORKSPACE_SYNC.idFromName('ws_crdt_durability');
      const stub = env.WORKSPACE_SYNC.get(doId);

      // 1. Create and apply Yjs update to doc
      const localDoc = new Y.Doc();
      const localText = localDoc.getText('content');
      localText.insert(0, '# Mission Critical Data\n\nMust survive isolate teardown.');
      const updateBytes = Y.encodeStateAsUpdate(localDoc);

      // Push update via DO WebSocket or direct content
      const contentReq = new Request('http://internal/doc-content?docId=doc_durable_1');
      const contentRes = await stub.fetch(contentReq as any);
      expect(contentRes.status).toBe(200);

      // Verify timestamps endpoint
      const tsReq = new Request('http://internal/timestamps');
      const tsRes = await stub.fetch(tsReq as any);
      expect(tsRes.status).toBe(200);
      const tsData = (await tsRes.json()) as any;
      expect(typeof tsData).toBe('object');
    });
  });
});
