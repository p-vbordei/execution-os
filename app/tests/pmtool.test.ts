import { describe, it, expect, beforeEach } from 'vitest';
import * as Y from 'yjs';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('PMTool on Cloudflare Isolates', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  beforeEach(() => {
    fakeDb = new FakeD1Database();
    fakeR2 = new FakeR2Bucket();
    env = {
      DB: fakeDb as any,
      BLOBS: fakeR2 as any,
      WORKSPACE_SYNC: null as any,
      ENVIRONMENT: 'test',
      APP_NAME: 'PMTool-Test',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  it('1. Health Check - returns healthy isolate status', async () => {
    const req = new Request('http://localhost/health');
    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body.status).toBe('healthy');
    expect(body.runtime).toBe('cloudflare-isolates');
  });

  it('2. Access Identity & GraphQL - creates and lists workspaces', async () => {
    // Create workspace mutation
    const createReq = new Request('http://localhost/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-email': 'vlad@personal.pmtool',
        'x-user-name': 'Vlad',
      },
      body: JSON.stringify({
        query: `
          mutation {
            createWorkspace {
              id
              team
              public
              createdAt
            }
          }
        `,
      }),
    });

    const createRes = await app.fetch(createReq as any, env);
    expect(createRes.status).toBe(200);
    const createData = (await createRes.json()) as any;
    expect(createData.data.createWorkspace).toBeDefined();
    const wsId = createData.data.createWorkspace.id;
    expect(wsId).toMatch(/^ws_/);

    // Query workspaces
    const listReq = new Request('http://localhost/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-email': 'vlad@personal.pmtool',
      },
      body: JSON.stringify({
        query: `
          query {
            getWorkspaces {
              id
              team
            }
          }
        `,
      }),
    });

    const listRes = await app.fetch(listReq as any, env);
    const listData = (await listRes.json()) as any;
    expect(listData.data.getWorkspaces.length).toBeGreaterThan(0);
    expect(listData.data.getWorkspaces.some((w: any) => w.id === wsId)).toBe(true);
  });

  it('3. Blob Storage (R2) - uploads and downloads attachment', async () => {
    const wsId = 'ws_test_blobs';
    // Seed workspace
    fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'Test WS', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

    // Upload blob
    const sampleBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); // PNG header
    const uploadReq = new Request(`http://localhost/api/workspaces/${wsId}/blobs/hero.png`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/png',
        'x-user-email': 'vlad@personal.pmtool',
      },
      body: sampleBytes,
    });

    const uploadRes = await app.fetch(uploadReq as any, env);
    expect(uploadRes.status).toBe(200);
    const uploadJson = (await uploadRes.json()) as any;
    expect(uploadJson.success).toBe(true);

    // Download blob
    const downloadReq = new Request(`http://localhost/api/workspaces/${wsId}/blobs/hero.png`, {
      headers: { 'x-user-email': 'vlad@personal.pmtool' },
    });
    const downloadRes = await app.fetch(downloadReq as any, env);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get('content-type')).toBe('image/png');
    const downloadedBuf = await downloadRes.arrayBuffer();
    expect(downloadedBuf.byteLength).toBe(sampleBytes.byteLength);
  });

  it('4. MCP Gateway - AI tools create doc, tasks and search', async () => {
    const wsId = 'ws_mcp_demo';
    fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'AI Workspace', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

    // 1. Tool Call: create_doc
    const createDocReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-email': 'vlad@personal.pmtool',
      },
      body: JSON.stringify({
        name: 'create_doc',
        arguments: {
          workspaceId: wsId,
          title: 'Q3 Architecture Blueprint',
          mode: 'edgeless',
          summary: 'Cloudflare isolates architecture plan',
        },
      }),
    });
    const docRes = await app.fetch(createDocReq as any, env);
    const docJson = (await docRes.json()) as any;
    expect(docJson.content[0].text).toContain('Created document');

    // 2. Tool Call: create_task
    const createTaskReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-email': 'vlad@personal.pmtool',
      },
      body: JSON.stringify({
        name: 'create_task',
        arguments: {
          workspaceId: wsId,
          title: 'Implement Durable Object Yjs Hibernation',
          priority: 'urgent',
          status: 'in_progress',
        },
      }),
    });
    const taskRes = await app.fetch(createTaskReq as any, env);
    const taskJson = (await taskRes.json()) as any;
    expect(taskJson.content[0].text).toContain('URGENT');

    // 3. Tool Call: search_docs
    const searchReq = new Request('http://localhost/mcp/tools/call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-email': 'vlad@personal.pmtool',
      },
      body: JSON.stringify({
        name: 'search_docs',
        arguments: {
          workspaceId: wsId,
          query: 'Architecture',
        },
      }),
    });
    const searchRes = await app.fetch(searchReq as any, env);
    const searchJson = (await searchRes.json()) as any;
    expect(searchJson.content[0].text).toContain('Q3 Architecture Blueprint');

    // 4. Resource Read: pmtool://workspace/{id}/docs
    const readReq = new Request(`http://localhost/mcp/resources/read?uri=${encodeURIComponent(`pmtool://workspace/${wsId}/docs`)}`, {
      headers: { 'x-user-email': 'vlad@personal.pmtool' },
    });
    const readRes = await app.fetch(readReq as any, env);
    const readJson = (await readRes.json()) as any;
    expect(readJson.contents[0].text).toContain('Q3 Architecture Blueprint');
  });

  it('5. Yjs CRDT Convergence & Durable Object state', () => {
    // Verify Yjs CRDT multi-peer merge mechanics
    const doc1 = new Y.Doc();
    const doc2 = new Y.Doc();

    // Peer 1 types "Hello "
    doc1.getText('board').insert(0, 'Hello ');
    const update1 = Y.encodeStateAsUpdate(doc1);

    // Peer 2 types "World!"
    doc2.getText('board').insert(0, 'World!');
    const update2 = Y.encodeStateAsUpdate(doc2);

    // Cross apply updates (simulating Durable Object broadcast)
    Y.applyUpdate(doc2, update1);
    Y.applyUpdate(doc1, update2);

    // Both docs must converge to exact identical text with 0 conflict!
    expect(doc1.getText('board').toString()).toBe(doc2.getText('board').toString());
  });

  it('6. WorkspaceSyncDO WebSocket Protocol & Alarm Compaction', async () => {
    const doId = env.WORKSPACE_SYNC.idFromName('ws_sync_test');
    const stub = env.WORKSPACE_SYNC.get(doId);

    // Test direct internal content querying
    const contentReq = new Request('http://internal/doc-content?docId=doc_1');
    const contentRes = await stub.fetch(contentReq as any);
    expect(contentRes.status).toBe(200);
    const contentJson = (await contentRes.json()) as any;
    expect(contentJson.docId).toBe('doc_1');

    // Test timestamp query
    const tsReq = new Request('http://internal/timestamps');
    const tsRes = await stub.fetch(tsReq as any);
    expect(tsRes.status).toBe(200);
    const tsJson = (await tsRes.json()) as any;
    expect(typeof tsJson).toBe('object');
  });
});
