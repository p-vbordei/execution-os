import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env, TaskRecord } from '../src/types';

describe('PMTool AFFiNE Edgeless & BlockSuite E2E Tests', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-user-email': 'vlad@personal.pmtool',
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
      APP_NAME: 'PMTool-AFFiNE-Edgeless',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  async function createTestWorkspace(name: string = 'AFFiNE Edgeless Workspace') {
    const res = await app.fetch(
      new Request('http://localhost/graphql', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          query: 'mutation { createWorkspace { id team public createdAt } }',
        }),
      }) as any,
      env
    );
    const data = (await res.json()) as any;
    const wsId = data.data.createWorkspace.id;
    fakeDb._tables.workspaces.set(wsId, {
      id: wsId,
      name,
      owner_id: 'usr_vlad',
      is_team: 1,
      is_public: 1,
    });
    return wsId;
  }

  describe('1. Dual-Mode Document Operations & Page-in-Canvas', () => {
    it('creates, retrieves, and updates dual-mode documents with page and edgeless states', async () => {
      const wsId = await createTestWorkspace('Spatial Knowledge Base');

      // 1. Create Page Document via REST
      const createDocReq = new Request(`http://localhost/api/workspaces/${wsId}/docs`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'RFC-101: Zero-Trust CRDT State Vectors',
          mode: 'page',
          summary: 'Detailed architecture for Cloudflare Isolate WebSocket synchronization',
          is_public: 1,
        }),
      });
      const createDocRes = await app.fetch(createDocReq as any, env);
      expect(createDocRes.status).toBe(200);
      const docBody = (await createDocRes.json()) as any;
      expect(docBody.success).toBe(true);
      expect(docBody.doc.id).toMatch(/^doc_/);
      const docId = docBody.doc.id;

      // 2. Fetch workspace docs
      const listDocsReq = new Request(`http://localhost/api/workspaces/${wsId}/docs`, {
        method: 'GET',
        headers: authHeaders,
      });
      const listDocsRes = await app.fetch(listDocsReq as any, env);
      expect(listDocsRes.status).toBe(200);
      const listDocsBody = (await listDocsRes.json()) as any;
      expect(listDocsBody.docs.length).toBe(1);
      expect(listDocsBody.docs[0].id).toBe(docId);
      expect(listDocsBody.docs[0].title).toBe('RFC-101: Zero-Trust CRDT State Vectors');

      // 3. Switch document mode to 'edgeless'
      const updateDocReq = new Request(`http://localhost/api/workspaces/${wsId}/docs`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          id: docId,
          title: 'RFC-101: Zero-Trust CRDT State Vectors',
          mode: 'edgeless',
          summary: 'Converted to Whiteboard Canvas Mode',
        }),
      });
      const updateDocRes = await app.fetch(updateDocReq as any, env);
      const updateDocBody = (await updateDocRes.json()) as any;
      expect(updateDocBody.doc.mode).toBe('edgeless');

      // 4. Delete document
      const delDocReq = new Request(`http://localhost/api/workspaces/${wsId}/docs/${docId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const delDocRes = await app.fetch(delDocReq as any, env);
      expect(delDocRes.status).toBe(200);
    });
  });

  describe('2. Cross-Board & Swimlane Task Movement', () => {
    it('moves tasks dynamically across different swimlanes and board columns', async () => {
      const wsId = await createTestWorkspace('Multi-Board Transformation');

      // 1. Create a task in "Rollout ERP & Digitalizare"
      const taskReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Configurare Modul Achiziții & Aprobări',
          status: 'todo',
          priority: 'urgent',
          swimlane: '🏢 Rollout ERP & Digitalizare',
          tags: ['ERP Rollout', 'Core'],
          estimate_hours: 12,
        }),
      });
      const taskRes = await app.fetch(taskReq as any, env);
      const taskBody = (await taskRes.json()) as any;
      const taskId = taskBody.task.id;
      expect(taskBody.task.swimlane).toBe('🏢 Rollout ERP & Digitalizare');

      // 2. Patch task to move to "Change Management & Training" and status "in_progress"
      const patchReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          swimlane: '👥 Change Management & Training',
          status: 'in_progress',
        }),
      });
      const patchRes = await app.fetch(patchReq as any, env);
      expect(patchRes.status).toBe(200);
      const patchBody = (await patchRes.json()) as any;
      expect(patchBody.task.swimlane).toBe('👥 Change Management & Training');
      expect(patchBody.task.status).toBe('in_progress');

      // 3. Verify workspace summary reflects the transition
      const summaryReq = new Request(`http://localhost/api/workspaces/${wsId}/summary`, {
        method: 'GET',
        headers: authHeaders,
      });
      const summaryRes = await app.fetch(summaryReq as any, env);
      const summaryBody = (await summaryRes.json()) as any;
      expect(summaryBody.summary.totalTasks).toBe(1);
      expect(summaryBody.summary.inProgressTasks).toBe(1);
      expect(summaryBody.summary.todoTasks).toBe(0);
    });
  });

  describe('3. MCP Server AI Gateway Invocations', () => {
    it('executes full suite of MCP tools for autonomous agents', async () => {
      const wsId = await createTestWorkspace('MCP Agentic Automation');

      // 1. Tool: create_doc
      const createDocToolReq = new Request('http://localhost/mcp/tools/call', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: 'create_doc',
          arguments: {
            workspaceId: wsId,
            title: 'SOP: Security Audit Guidelines',
            mode: 'page',
            content: '# Security Invariants\n- Zero-trust authentication\n- Immutable audit logs\n',
          },
        }),
      });
      const createDocToolRes = await app.fetch(createDocToolReq as any, env);
      expect(createDocToolRes.status).toBe(200);
      const createDocToolBody = (await createDocToolRes.json()) as any;
      expect(createDocToolBody.content[0].text).toContain('Created doc');

      // 2. Tool: batch_create_tasks
      const batchToolReq = new Request('http://localhost/mcp/tools/call', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: 'batch_create_tasks',
          arguments: {
            workspaceId: wsId,
            tasks: [
              { title: 'Migrare Schema D1', priority: 'high', status: 'done', swimlane: 'Core Engine' },
              { title: 'Testare WebSocket Hibernation', priority: 'urgent', status: 'in_progress', swimlane: 'Core Engine' },
              { title: 'Optimizare Bundle Client', priority: 'medium', status: 'todo', swimlane: 'Frontend' },
            ],
          },
        }),
      });
      const batchToolRes = await app.fetch(batchToolReq as any, env);
      expect(batchToolRes.status).toBe(200);
      const batchToolBody = (await batchToolRes.json()) as any;
      expect(batchToolBody.content[0].text).toContain('batch created 3 tasks');

      // 3. Tool: summarize_workspace
      const sumToolReq = new Request('http://localhost/mcp/tools/call', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: 'summarize_workspace',
          arguments: { workspaceId: wsId },
        }),
      });
      const sumToolRes = await app.fetch(sumToolReq as any, env);
      expect(sumToolRes.status).toBe(200);
      const sumToolBody = (await sumToolRes.json()) as any;
      expect(sumToolBody.content[0].text).toContain('totalTasks');
      expect(sumToolBody.content[0].text).toContain('3');
    });
  });

  describe('4. AI Copilot Generation Endpoints', () => {
    it('generates milestone tasks, architecture docs, and whiteboard clusters', async () => {
      // 1. Brainstorm Tasks
      const aiTasksReq = new Request('http://localhost/api/ai/copilot', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'brainstorm_tasks',
          prompt: 'Integrate Zero-Trust SSO with Cloudflare Access',
        }),
      });
      const aiTasksRes = await app.fetch(aiTasksReq as any, env);
      expect(aiTasksRes.status).toBe(200);
      const aiTasksBody = (await aiTasksRes.json()) as any;
      expect(aiTasksBody.success).toBe(true);
      expect(aiTasksBody.tasks.length).toBeGreaterThan(0);

      // 2. Generate Architecture Doc
      const aiDocReq = new Request('http://localhost/api/ai/copilot', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'generate_doc',
          prompt: 'Distributed CRDT Sync Architecture',
        }),
      });
      const aiDocRes = await app.fetch(aiDocReq as any, env);
      expect(aiDocRes.status).toBe(200);
      const aiDocBody = (await aiDocRes.json()) as any;
      expect(aiDocBody.success).toBe(true);
      expect(aiDocBody.content).toContain('Cloudflare Isolates');

      // 3. Generate Whiteboard Architecture Cluster
      const aiClusterReq = new Request('http://localhost/api/ai/copilot', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'whiteboard_cluster',
          prompt: 'High Availability Multi-Region Edge Infrastructure',
        }),
      });
      const aiClusterRes = await app.fetch(aiClusterReq as any, env);
      expect(aiClusterRes.status).toBe(200);
      const aiClusterBody = (await aiClusterRes.json()) as any;
      expect(aiClusterBody.success).toBe(true);
      expect(aiClusterBody.nodes.length).toBe(5);
    });
  });
});
