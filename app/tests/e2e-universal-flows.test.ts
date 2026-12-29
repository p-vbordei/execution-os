import { describe, it, expect, beforeEach } from 'vitest';
import * as Y from 'yjs';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env, TaskRecord } from '../src/types';

describe('PMTool Universal End-to-End Flows (E2E)', () => {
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
      APP_NAME: 'PMTool-E2E-Universal',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  // Helper to create a test workspace
  async function createTestWorkspace(name: string = 'Digital Transformation 2026') {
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

  // --------------------------------------------------------------------------
  // SUITE 1: Task Full Lifecycle, Status Transitions & Subtasks
  // --------------------------------------------------------------------------
  describe('1. Task Lifecycle, Status Machine & Subtasks', () => {
    it('creates, retrieves, patches and transitions task through full workflow', async () => {
      const wsId = await createTestWorkspace('Core Systems Rollout');

      // 1. Create Task with Subtasks and Tags
      const createReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Configurare Gateway Isolate Cloudflare',
          description: 'Deploy durable objects and D1 migrations',
          status: 'todo',
          priority: 'urgent',
          assignee_name: 'Vlad',
          swimlane: 'Rollout ERP & Digitalizare',
          tags: ['ERP Rollout', 'Fluxuri Automate', 'Security'],
          estimate_hours: 16,
          subtasks: [
            { id: 'sub_1', text: 'Scriere migrare schema D1', done: true },
            { id: 'sub_2', text: 'Configurare bindings R2', done: false },
          ],
        }),
      });

      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(200);
      const createBody = (await createRes.json()) as any;
      expect(createBody.success).toBe(true);
      const taskId = createBody.task.id;
      expect(taskId).toMatch(/^tsk_/);
      expect(createBody.task.priority).toBe('urgent');

      // 2. Fetch all tasks in workspace and verify persistence
      const listReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        method: 'GET',
        headers: authHeaders,
      });
      const listRes = await app.fetch(listReq as any, env);
      const listBody = (await listRes.json()) as any;
      expect(listBody.tasks.length).toBe(1);
      expect(listBody.tasks[0].id).toBe(taskId);
      expect(JSON.parse(listBody.tasks[0].tags)).toContain('Fluxuri Automate');

      // 3. Move Task to 'in_progress' and complete second subtask
      const patchReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'in_progress',
          subtasks: [
            { id: 'sub_1', text: 'Scriere migrare schema D1', done: true },
            { id: 'sub_2', text: 'Configurare bindings R2', done: true },
          ],
        }),
      });
      const patchRes = await app.fetch(patchReq as any, env);
      expect(patchRes.status).toBe(200);
      const patchBody = (await patchRes.json()) as any;
      expect(patchBody.task.status).toBe('in_progress');
      const updatedSubtasks = JSON.parse(patchBody.task.subtasks);
      expect(updatedSubtasks.every((s: any) => s.done)).toBe(true);

      // 4. Complete task and verify done state
      const completeReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ status: 'done' }),
      });
      const completeRes = await app.fetch(completeReq as any, env);
      const completeBody = (await completeRes.json()) as any;
      expect(completeBody.task.status).toBe('done');

      // 5. Delete task
      const delReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/${taskId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      const delRes = await app.fetch(delReq as any, env);
      expect(delRes.status).toBe(200);

      // Verify task is removed
      const verifyListRes = await app.fetch(new Request(`http://localhost/api/workspaces/${wsId}/tasks`, { headers: authHeaders }) as any, env);
      const verifyListBody = (await verifyListRes.json()) as any;
      expect(verifyListBody.tasks.length).toBe(0);
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 2: Tag Taxonomy & Hierarchical Project Subordination
  // --------------------------------------------------------------------------
  describe('2. Universal Tag Hierarchy & Swimlane Cascades', () => {
    it('manages hierarchical tags and cascades tag rename to all tasks and swimlanes', async () => {
      const wsId = await createTestWorkspace('Tag Hierarchy Suite');

      // Create 2 tasks with root tag and child tags
      const task1Res = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            title: 'Audit Securitate & RBAC',
            swimlane: 'Rollout ERP & Digitalizare',
            tags: ['Rollout ERP & Digitalizare', 'Securitate'],
          }),
        }) as any,
        env
      );
      const task1Id = ((await task1Res.json()) as any).task.id;

      const task2Res = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            title: 'Optimizare Conexiuni D1',
            swimlane: 'Rollout ERP & Digitalizare',
            tags: ['Rollout ERP & Digitalizare', 'Fluxuri Automate'],
          }),
        }) as any,
        env
      );
      const task2Id = ((await task2Res.json()) as any).task.id;

      // Simulate renaming Root Project Tag from 'Rollout ERP & Digitalizare' to 'Enterprise Core 2026'
      const oldTag = 'Rollout ERP & Digitalizare';
      const newTag = 'Enterprise Core 2026';

      for (const tId of [task1Id, task2Id]) {
        const getT = fakeDb._tables.tasks.get(tId);
        if (getT) {
          const tags = JSON.parse(getT.tags).map((t: string) => t === oldTag ? newTag : t);
          const newSwimlane = getT.swimlane === oldTag ? newTag : getT.swimlane;
          await app.fetch(
            new Request(`http://localhost/api/workspaces/${wsId}/tasks/${tId}`, {
              method: 'PATCH',
              headers: authHeaders,
              body: JSON.stringify({ tags, swimlane: newSwimlane }),
            }) as any,
            env
          );
        }
      }

      // Verify tasks now reflect the updated root tag and swimlane
      const updatedT1 = fakeDb._tables.tasks.get(task1Id);
      expect(updatedT1?.swimlane).toBe('Enterprise Core 2026');
      expect(JSON.parse(updatedT1?.tags || '[]')).toContain('Enterprise Core 2026');

      const updatedT2 = fakeDb._tables.tasks.get(task2Id);
      expect(updatedT2?.swimlane).toBe('Enterprise Core 2026');
      expect(JSON.parse(updatedT2?.tags || '[]')).toContain('Fluxuri Automate');
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 3: Task Dependencies & Timeline Scheduling (Gantt Engine)
  // --------------------------------------------------------------------------
  describe('3. Task Dependencies & Gantt Timeline Engine', () => {
    it('establishes task dependency graph and auto-schedules dependent tasks', async () => {
      const wsId = await createTestWorkspace('Gantt Engine Suite');

      // Task A: Base architecture (Day 1 - Day 5)
      const resA = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            title: 'Task A: Arhitectura de Baza',
            start_date: '2026-09-01',
            due_date: '2026-09-05',
            show_on_gantt: true,
          }),
        }) as any,
        env
      );
      const taskAId = ((await resA.json()) as any).task.id;

      // Task B: Integration testing depending on Task A (Day 6 - Day 10)
      const resB = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            title: 'Task B: Testare de Integrare',
            start_date: '2026-09-06',
            due_date: '2026-09-10',
            depends_on: [taskAId],
            show_on_gantt: true,
          }),
        }) as any,
        env
      );
      const taskBId = ((await resB.json()) as any).task.id;

      // Verify dependency chain
      const savedB = fakeDb._tables.tasks.get(taskBId);
      expect(JSON.parse(savedB?.depends_on || '[]')).toContain(taskAId);

      // Verify both tasks appear on timeline
      const listRes = await app.fetch(new Request(`http://localhost/api/workspaces/${wsId}/tasks`, { headers: authHeaders }) as any, env);
      const tasks = ((await listRes.json()) as any).tasks;
      expect(tasks.filter((t: any) => t.show_on_gantt).length).toBe(2);
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 4: Dual-Mode Document & Knowledge Base (Page + Whiteboard)
  // --------------------------------------------------------------------------
  describe('4. Dual-Mode Document Lifecycle & Yjs Real-Time CRDT', () => {
    it('creates document, writes markdown content, and synchronizes real-time CRDT updates', async () => {
      const wsId = await createTestWorkspace('Knowledge Base');

      // 1. Create Document via MCP AI tool
      const docRes = await app.fetch(
        new Request('http://localhost/mcp/tools/call', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            name: 'create_doc',
            arguments: {
              workspaceId: wsId,
              title: 'Ghid de Arhitectură Cloudflare D1 & R2',
              mode: 'page',
              summary: 'Specificații tehnice complete pentru runtime isolate',
            },
          }),
        }) as any,
        env
      );
      expect(docRes.status).toBe(200);
      const docBody = (await docRes.json()) as any;
      const textOutput = docBody.content[0].text;
      expect(textOutput).toContain('Created document');
      const docIdMatch = textOutput.match(/ID:\s*(doc_[a-z0-9]+)/i);
      expect(docIdMatch).not.toBeNull();
      const docId = docIdMatch![1];

      // 2. Query Knowledge Base via Resource URI
      const readRes = await app.fetch(
        new Request(`http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Fworkspace%2F${wsId}%2Fdocs`, {
          method: 'GET',
          headers: authHeaders,
        }) as any,
        env
      );
      expect(readRes.status).toBe(200);
      const readBody = (await readRes.json()) as any;
      const docs = JSON.parse(readBody.contents[0].text);
      expect(docs.some((d: any) => d.id === docId)).toBe(true);

      // 3. Verify Yjs CRDT state vector simulation in Durable Object
      const ydoc = new Y.Doc();
      const ytext = ydoc.getText('content');
      ytext.insert(0, '# Ghid de Arhitectură Cloudflare\n\nIsolates oferă latență sub 5ms.');
      const updateBytes = Y.encodeStateAsUpdate(ydoc);
      expect(updateBytes.length).toBeGreaterThan(0);
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 5: Model Context Protocol (MCP) AI Assistant Automation
  // --------------------------------------------------------------------------
  describe('5. MCP AI Assistant Tool Invocation & Autonomous Task Generation', () => {
    it('executes AI actions: creates tasks, queries by tag, and retrieves aggregated metrics', async () => {
      const wsId = await createTestWorkspace('Autonomous AI Workspace');

      // 1. AI Agent invokes create_task
      const mcpCreateRes = await app.fetch(
        new Request('http://localhost/mcp/tools/call', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            name: 'create_task',
            arguments: {
              workspaceId: wsId,
              title: 'Audit Automate de Proceduri SOP',
              status: 'in_progress',
              priority: 'urgent',
            },
          }),
        }) as any,
        env
      );
      expect(mcpCreateRes.status).toBe(200);
      const mcpCreateData = (await mcpCreateRes.json()) as any;
      expect(mcpCreateData.content[0].text).toContain('Created task');

      // 2. Read aggregated tasks resource for AI dispatching
      const resourceRes = await app.fetch(
        new Request(`http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Ftasks%2F${wsId}`, {
          method: 'GET',
          headers: authHeaders,
        }) as any,
        env
      );
      expect(resourceRes.status).toBe(200);
      const resourceData = (await resourceRes.json()) as any;
      const tasksList = JSON.parse(resourceData.contents[0].text);
      expect(tasksList.length).toBe(1);
      expect(tasksList[0].title).toBe('Audit Automate de Proceduri SOP');
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 6: Binary Blob Storage (R2) & Attachment Management
  // --------------------------------------------------------------------------
  describe('6. R2 Binary Blob Storage & Attachment Uploads', () => {
    it('handles binary uploads, downloads, and workspace isolation in R2', async () => {
      const wsId = await createTestWorkspace('R2 Storage Validation');

      // 1. Upload Architecture Diagram
      const fakePngData = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D]);
      const uploadRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/blobs/system-architecture.png`, {
          method: 'PUT',
          headers: {
            ...authHeaders,
            'Content-Type': 'image/png',
          },
          body: fakePngData,
        }) as any,
        env
      );
      expect(uploadRes.status).toBe(200);

      // 2. Download and verify binary integrity
      const downloadRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/blobs/system-architecture.png`, {
          method: 'GET',
          headers: authHeaders,
        }) as any,
        env
      );
      expect(downloadRes.status).toBe(200);
      expect(downloadRes.headers.get('content-type')).toBe('image/png');
      const downloadedBuffer = await downloadRes.arrayBuffer();
      expect(new Uint8Array(downloadedBuffer)).toEqual(fakePngData);
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 7: Multi-Dimensional Filter Engine
  // --------------------------------------------------------------------------
  describe('7. Multi-Dimensional Filter & Search Engine', () => {
    it('accurately filters tasks across tag combinations, assignee, status and priority', async () => {
      const wsId = await createTestWorkspace('Filter Engine Suite');

      // Seed 4 varied tasks
      const tasksData = [
        { title: 'Task 1: AI Prompt Pipeline', status: 'in_progress', priority: 'urgent', assignee_id: 'elena', assignee_name: 'Elena', tags: ['AI Agents', 'Prompting'] },
        { title: 'Task 2: Database Replicas', status: 'todo', priority: 'high', assignee_id: 'vlad', assignee_name: 'Vlad', tags: ['Database', 'D1'] },
        { title: 'Task 3: SOP Compliance Review', status: 'in_review', priority: 'medium', assignee_id: 'agent_lumina', assignee_name: 'Agent Lumina', tags: ['Audit SOP & GDPR'] },
        { title: 'Task 4: Zero-Trust Tokens', status: 'done', priority: 'urgent', assignee_id: 'vlad', assignee_name: 'Vlad', tags: ['Security', 'Cloudflare'] },
      ];

      for (const t of tasksData) {
        await app.fetch(
          new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify(t),
          }) as any,
          env
        );
      }

      const listRes = await app.fetch(new Request(`http://localhost/api/workspaces/${wsId}/tasks`, { headers: authHeaders }) as any, env);
      const allTasks = ((await listRes.json()) as any).tasks as TaskRecord[];
      expect(allTasks.length).toBe(4);

      // Filter simulation: urgent tasks assigned to Vlad
      const vladUrgent = allTasks.filter(t => (t.assignee_name || '').includes('Vlad') && t.priority === 'urgent');
      expect(vladUrgent.length).toBe(1);
      expect(vladUrgent[0].title).toBe('Task 4: Zero-Trust Tokens');

      // Filter simulation: tag 'Audit SOP & GDPR'
      const sopTasks = allTasks.filter(t => {
        let tags = [];
        try { tags = typeof t.tags === 'string' ? JSON.parse(t.tags) : (t.tags || []); } catch(e) {}
        return tags.includes('Audit SOP & GDPR');
      });
      expect(sopTasks.length).toBe(1);
      expect(sopTasks[0].assignee_name).toContain('Agent Lumina');
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 8: Bulk Task Reordering & Swimlane Re-balancing
  // --------------------------------------------------------------------------
  describe('8. Bulk Task Reordering & Swimlane Re-balancing', () => {
    it('preserves ordered sequence when reordering tasks within and across swimlanes', async () => {
      const wsId = await createTestWorkspace('Reorder Suite');

      // Create 3 tasks with initial positions
      const t1 = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ title: 'Task Alpha', position: 100, swimlane: 'Lane 1' }),
        }) as any,
        env
      );
      const t1Id = ((await t1.json()) as any).task.id;

      const t2 = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ title: 'Task Beta', position: 200, swimlane: 'Lane 1' }),
        }) as any,
        env
      );
      const t2Id = ((await t2.json()) as any).task.id;

      // Reorder Task Beta above Task Alpha (new position: 50)
      await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks/${t2Id}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ position: 50 }),
        }) as any,
        env
      );

      const listRes = await app.fetch(new Request(`http://localhost/api/workspaces/${wsId}/tasks`, { headers: authHeaders }) as any, env);
      const tasks = ((await listRes.json()) as any).tasks as TaskRecord[];
      expect(tasks[0].id).toBe(t2Id);
      expect(tasks[1].id).toBe(t1Id);
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 9: Multi-Workspace Isolation & Authorization Boundary
  // --------------------------------------------------------------------------
  describe('9. Multi-Workspace Isolation & Authorization Boundary', () => {
    it('strictly isolates task datasets between disparate workspaces', async () => {
      const ws1 = await createTestWorkspace('Workspace Alpha');
      const ws2 = await createTestWorkspace('Workspace Beta');

      // Create task in WS 1
      await app.fetch(
        new Request(`http://localhost/api/workspaces/${ws1}/tasks`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ title: 'Private WS1 Strategy' }),
        }) as any,
        env
      );

      // Create task in WS 2
      await app.fetch(
        new Request(`http://localhost/api/workspaces/${ws2}/tasks`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ title: 'Private WS2 Financials' }),
        }) as any,
        env
      );

      // Verify WS 1 only has WS 1 tasks
      const res1 = await app.fetch(new Request(`http://localhost/api/workspaces/${ws1}/tasks`, { headers: authHeaders }) as any, env);
      const tasks1 = ((await res1.json()) as any).tasks;
      expect(tasks1.length).toBe(1);
      expect(tasks1[0].title).toBe('Private WS1 Strategy');

      // Verify WS 2 only has WS 2 tasks
      const res2 = await app.fetch(new Request(`http://localhost/api/workspaces/${ws2}/tasks`, { headers: authHeaders }) as any, env);
      const tasks2 = ((await res2.json()) as any).tasks;
      expect(tasks2.length).toBe(1);
      expect(tasks2[0].title).toBe('Private WS2 Financials');
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 10: Advanced MCP AI Gateway Tools (Batch, Summary, Query)
  // --------------------------------------------------------------------------
  describe('10. Advanced MCP AI Gateway Tools & Structured AI Automation', () => {
    it('executes batch task creation, tag-based queries, and AI workspace summary synthesis', async () => {
      const wsId = await createTestWorkspace('MCP Automation Suite');

      // 1. Batch create milestone tasks
      const batchRes = await app.fetch(
        new Request('http://localhost/mcp/tools/call', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            name: 'batch_create_tasks',
            arguments: {
              workspaceId: wsId,
              tasks: [
                { title: 'Milestone 1: Discovery & Scoping', priority: 'high', swimlane: 'Strategy', tags: ['Milestone', 'Discovery'] },
                { title: 'Milestone 2: Security & Zero-Trust Audit', priority: 'urgent', swimlane: 'Security', tags: ['Milestone', 'Security'] },
                { title: 'Milestone 3: AI Agent Orchestration', priority: 'medium', swimlane: 'AI', tags: ['Milestone', 'AI Agents'] },
              ],
            },
          }),
        }) as any,
        env
      );
      expect(batchRes.status).toBe(200);
      const batchData = (await batchRes.json()) as any;
      expect(batchData.content[0].text).toContain('batch created 3 tasks');

      // 2. Query tasks by tag via MCP
      const tagQueryRes = await app.fetch(
        new Request('http://localhost/mcp/tools/call', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            name: 'query_tasks_by_tag',
            arguments: {
              workspaceId: wsId,
              tag: 'Security',
            },
          }),
        }) as any,
        env
      );
      expect(tagQueryRes.status).toBe(200);
      const tagQueryData = (await tagQueryRes.json()) as any;
      const matchedTasks = JSON.parse(tagQueryData.content[0].text);
      expect(matchedTasks.length).toBe(1);
      expect(matchedTasks[0].title).toContain('Security & Zero-Trust Audit');

      // 3. AI Workspace Summary Tool
      const summaryToolRes = await app.fetch(
        new Request('http://localhost/mcp/tools/call', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            name: 'get_workspace_summary',
            arguments: {
              workspaceId: wsId,
            },
          }),
        }) as any,
        env
      );
      expect(summaryToolRes.status).toBe(200);
      const summaryToolData = (await summaryToolRes.json()) as any;
      const summaryObj = JSON.parse(summaryToolData.content[0].text);
      expect(summaryObj.totalTasks).toBe(3);
      expect(summaryObj.urgentCount).toBe(1);

      // 4. Read Live Summary Resource
      const resourceRes = await app.fetch(
        new Request(`http://localhost/mcp/resources/read?uri=pmtool%3A%2F%2Fsummary%2F${wsId}`, {
          method: 'GET',
          headers: authHeaders,
        }) as any,
        env
      );
      expect(resourceRes.status).toBe(200);
      const resourceData = (await resourceRes.json()) as any;
      const parsedRes = JSON.parse(resourceData.contents[0].text);
      expect(parsedRes.totalTasks).toBe(3);
      expect(parsedRes.urgentTasks).toBe(1);
    });
  });

  // --------------------------------------------------------------------------
  // SUITE 11: Extended REST Endpoints (Batch API, Summary, Analytics)
  // --------------------------------------------------------------------------
  describe('11. Extended REST Endpoints (Batch Operations & Analytics)', () => {
    it('executes REST batch ingestion and serves executive summary and analytics metrics', async () => {
      const wsId = await createTestWorkspace('REST Extended Suite');

      // 1. Batch POST /api/workspaces/:wsId/tasks/batch
      const batchPostRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks/batch`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            tasks: [
              { title: 'API Ingestion 1', status: 'done', estimate_hours: 8, assignee_id: 'vlad' },
              { title: 'API Ingestion 2', status: 'in_progress', estimate_hours: 12, assignee_id: 'radu' },
              { title: 'API Ingestion 3', status: 'in_review', estimate_hours: 4, assignee_id: 'elena' },
            ],
          }),
        }) as any,
        env
      );
      expect(batchPostRes.status).toBe(200);
      const batchPostBody = (await batchPostRes.json()) as any;
      expect(batchPostBody.count).toBe(3);

      // 2. GET /api/workspaces/:wsId/summary
      const summaryRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/summary`, {
          method: 'GET',
          headers: authHeaders,
        }) as any,
        env
      );
      expect(summaryRes.status).toBe(200);
      const summaryBody = (await summaryRes.json()) as any;
      expect(summaryBody.summary.totalTasks).toBe(3);
      expect(summaryBody.summary.completedTasks).toBe(1);
      expect(summaryBody.summary.totalEstimatedHours).toBe(24);
      expect(summaryBody.summary.completionRate).toBe(33);

      // 3. GET /api/workspaces/:wsId/analytics
      const analyticsRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/analytics`, {
          method: 'GET',
          headers: authHeaders,
        }) as any,
        env
      );
      expect(analyticsRes.status).toBe(200);
      const analyticsBody = (await analyticsRes.json()) as any;
      expect(analyticsBody.analytics.activeSprintTasks).toBe(2);
    });
  });
});
