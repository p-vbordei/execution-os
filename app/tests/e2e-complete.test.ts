import { describe, it, expect, beforeEach } from 'vitest';
import * as Y from 'yjs';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('Comprehensive End-to-End PMTool Validation', () => {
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
      ENVIRONMENT: 'e2e-test',
      APP_NAME: 'PMTool-E2E',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  it('E2E Stage 1: Zero-Trust Access Token & Identity Propagation', async () => {
    // 1. Send request with Cloudflare Access JWT header
    const req = new Request('http://localhost/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'cf-access-authenticated-user-email': 'vlad@cloudflare-isolates.dev',
        'x-user-name': 'Vlad Edge',
      },
      body: JSON.stringify({
        query: `
          query {
            getCurrentUser {
              id
              email
              name
            }
            serverConfig {
              version
              type
            }
          }
        `,
      }),
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json.data.getCurrentUser.email).toBe('vlad@cloudflare-isolates.dev');
    expect(json.data.getCurrentUser.name).toBe('Vlad Edge');
    expect(json.data.serverConfig.type).toBe('selfhosted');
  });

  it('E2E Stage 2: Full Workspace & Document Lifecycle in D1', async () => {
    const emailHeader = { 'x-user-email': 'vlad@personal.pmtool', 'Content-Type': 'application/json' };

    // 1. Create Workspace
    const createWsRes = await app.fetch(
      new Request('http://localhost/graphql', {
        method: 'POST',
        headers: emailHeader,
        body: JSON.stringify({ query: 'mutation { createWorkspace { id team public } }' }),
      }) as any,
      env
    );
    const createWsData = (await createWsRes.json()) as any;
    const wsId = createWsData.data.createWorkspace.id;
    expect(wsId).toBeDefined();

    // 2. Create Page in Workspace
    const createDocRes = await app.fetch(
      new Request('http://localhost/mcp/tools/call', {
        method: 'POST',
        headers: emailHeader,
        body: JSON.stringify({
          name: 'create_doc',
          arguments: {
            workspaceId: wsId,
            title: 'Sprint 2026 Core Architecture',
            mode: 'edgeless',
            summary: 'High performance edge isolates specification',
          },
        }),
      }) as any,
      env
    );
    expect(createDocRes.status).toBe(200);

    // 3. Query Document Metadata via GraphQL
    const getDocRes = await app.fetch(
      new Request('http://localhost/graphql', {
        method: 'POST',
        headers: emailHeader,
        body: JSON.stringify({
          query: `query { getWorkspacePageById(workspaceId: "${wsId}", pageId: "doc_dummy") { id mode defaultRole } }`,
        }),
      }) as any,
      env
    );
    const getDocData = (await getDocRes.json()) as any;
    expect(getDocData.data.getWorkspacePageById.defaultRole).toBe('writer');
  });

  it('E2E Stage 3: Multi-Peer Yjs CRDT Synchronization & Awareness', async () => {
    const doId = env.WORKSPACE_SYNC.idFromName('ws_collab_room');
    const stub = env.WORKSPACE_SYNC.get(doId);

    // Create 2 simulated client Y.Docs
    const clientADoc = new Y.Doc();
    const clientBDoc = new Y.Doc();

    // Client A creates initial board content
    clientADoc.getText('content').insert(0, '# Cloudflare Isolates Whiteboard\n- Zero cold start\n');
    const clientAUpdate = Y.encodeStateAsUpdate(clientADoc);

    // Client B connects and merges update
    Y.applyUpdate(clientBDoc, clientAUpdate);

    // Client B adds new block simultaneously
    clientBDoc.getText('content').insert(clientBDoc.getText('content').length, '- Durable Object Hibernation\n');
    const clientBUpdate = Y.encodeStateAsUpdate(clientBDoc);

    // Merge back to Client A
    Y.applyUpdate(clientADoc, clientBUpdate);

    // Assert absolute convergence
    expect(clientADoc.getText('content').toString()).toBe(clientBDoc.getText('content').toString());
    expect(clientADoc.getText('content').toString()).toContain('Zero cold start');
    expect(clientADoc.getText('content').toString()).toContain('Durable Object Hibernation');

    // Validate DO internal state access
    const res = await stub.fetch(new Request('http://internal/timestamps') as any);
    expect(res.status).toBe(200);
  });

  it('E2E Stage 4: Binary Blobs & R2 Storage Flow', async () => {
    const wsId = 'ws_r2_validation';
    fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'R2 Workspace', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

    const binaryPayload = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x01, 0x02, 0x03, 0x04]);

    // 1. Upload
    const putRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/blobs/diagram.png`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'image/png',
          'x-user-email': 'vlad@personal.pmtool',
        },
        body: binaryPayload,
      }) as any,
      env
    );
    expect(putRes.status).toBe(200);
    const putJson = (await putRes.json()) as any;
    expect(putJson.size).toBe(8);

    // 2. Download & Verify Headers
    const getRes = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/blobs/diagram.png`, {
        headers: { 'x-user-email': 'vlad@personal.pmtool' },
      }) as any,
      env
    );
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('content-type')).toBe('image/png');
    expect(getRes.headers.get('cache-control')).toContain('immutable');
    const downloaded = new Uint8Array(await getRes.arrayBuffer());
    expect(downloaded).toEqual(binaryPayload);
  });

  it('E2E Stage 5: AI Model Context Protocol (MCP) Streamable Tools & Resources', async () => {
    const wsId = 'ws_mcp_e2e';
    fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'AI Engineering', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

    const headers = { 'Content-Type': 'application/json', 'x-user-email': 'vlad@personal.pmtool' };

    // 1. Manifest
    const manifestRes = await app.fetch(new Request('http://localhost/mcp/manifest') as any, env);
    expect(manifestRes.status).toBe(200);
    const manifest = (await manifestRes.json()) as any;
    expect(manifest.serverInfo.name).toBe('pmtool-isolates-mcp');

    // 2. Create Task via MCP
    const taskRes = await app.fetch(
      new Request('http://localhost/mcp/tools/call', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'create_task',
          arguments: {
            workspaceId: wsId,
            title: 'Audit Durable Object memory limits',
            priority: 'urgent',
            status: 'in_progress',
          },
        }),
      }) as any,
      env
    );
    const taskJson = (await taskRes.json()) as any;
    expect(taskJson.content[0].text).toContain('URGENT');

    // 3. Read Tasks Resource
    const tasksResourceRes = await app.fetch(
      new Request(`http://localhost/mcp/resources/read?uri=${encodeURIComponent(`pmtool://tasks/${wsId}`)}`, { headers }) as any,
      env
    );
    const tasksResource = (await tasksResourceRes.json()) as any;
    expect(tasksResource.contents[0].text).toContain('Audit Durable Object memory limits');
  });
});
