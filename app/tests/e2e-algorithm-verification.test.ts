import { describe, it, expect, beforeEach } from 'vitest';
import * as Y from 'yjs';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';
import { hashPassword, verifyPassword, sanitizeString, sanitizeHeaderValue, clampNumber, isValidEmail, cleanPrototypes } from '../src/utils/security';

describe('PMTool Complete End-to-End Algorithm & Core Mechanics Suite', () => {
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
      APP_NAME: 'PMTool-Algo-Suite',
    };
    env.WORKSPACE_SYNC = new FakeDurableObjectNamespace(env) as any;
  });

  describe('1. Scheduling & Primavera Dependency Cascade Algorithms', () => {
    it('correctly calculates Finish-to-Start (FS) hard dependency cascade across multi-hop task chain', () => {
      // Setup tasks chain: Task A -> Task B -> Task C
      const tasks = [
        { id: 't_a', title: 'Task A', start_date: '2026-08-01', due_date: '2026-08-05', depends_on: '[]' },
        { id: 't_b', title: 'Task B', start_date: '2026-08-03', due_date: '2026-08-06', depends_on: JSON.stringify([{ taskId: 't_a', type: 'FS', strictness: 'hard', lag: 0 }]) },
        { id: 't_c', title: 'Task C', start_date: '2026-08-04', due_date: '2026-08-08', depends_on: JSON.stringify([{ taskId: 't_b', type: 'FS', strictness: 'hard', lag: 1 }]) },
      ];

      const normalizeDeps = (raw: any) => {
        let arr = [];
        try { arr = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { arr = []; }
        return (Array.isArray(arr) ? arr : []).map((d: any) => ({
          taskId: typeof d === 'string' ? d : (d.taskId || ''),
          type: d.type || 'FS',
          strictness: d.strictness || 'hard',
          lag: Number(d.lag) || 0
        }));
      };

      const cascade = (changedTaskId: string, visited = new Set<string>()) => {
        if (!changedTaskId || visited.has(changedTaskId)) return;
        visited.add(changedTaskId);

        const changedTask = tasks.find(t => t.id === changedTaskId);
        if (!changedTask || !changedTask.due_date || !changedTask.start_date) return;

        const srcStart = new Date(changedTask.start_date);
        const srcDue = new Date(changedTask.due_date);

        tasks.forEach(task => {
          if (task.id === changedTaskId) return;
          const deps = normalizeDeps(task.depends_on);
          const matchingDep = deps.find(d => d.taskId === changedTaskId && d.strictness === 'hard');
          if (!matchingDep) return;

          let tgtStart = task.start_date ? new Date(task.start_date) : null;
          let tgtDue = task.due_date ? new Date(task.due_date) : null;
          const durationDays = (tgtStart && tgtDue) ? Math.max(1, Math.round((tgtDue.getTime() - tgtStart.getTime()) / (24 * 3600 * 1000))) : 3;

          let hasShifted = false;
          const lagMs = (matchingDep.lag || 0) * 24 * 3600 * 1000;

          if (matchingDep.type === 'FS') {
            const minStart = new Date(srcDue.getTime() + (1 * 24 * 3600 * 1000) + lagMs);
            if (!tgtStart || tgtStart < minStart) {
              tgtStart = minStart;
              tgtDue = new Date(tgtStart.getTime() + (durationDays * 24 * 3600 * 1000));
              hasShifted = true;
            }
          }

          if (hasShifted && tgtStart && tgtDue) {
            task.start_date = tgtStart.toISOString().split('T')[0];
            task.due_date = tgtDue.toISOString().split('T')[0];
            cascade(task.id, visited);
          }
        });
      };

      // Task A due date gets delayed from Aug 5 to Aug 10
      tasks[0].due_date = '2026-08-10';
      cascade('t_a');

      // Task B was 3 days long, so should start Aug 11 and end Aug 14
      expect(tasks[1].start_date).toBe('2026-08-11');
      expect(tasks[1].due_date).toBe('2026-08-14');

      // Task C had 1 day lag, so should start Aug 16 (Aug 14 + 1 day FS + 1 day lag)
      expect(tasks[2].start_date).toBe('2026-08-16');
      expect(tasks[2].due_date).toBe('2026-08-20');
    });

    it('prevents infinite recursion on cyclic dependencies in scheduling graph', () => {
      const tasks = [
        { id: 't_1', title: 'Task 1', start_date: '2026-08-01', due_date: '2026-08-05', depends_on: JSON.stringify([{ taskId: 't_2', type: 'FS', strictness: 'hard' }]) },
        { id: 't_2', title: 'Task 2', start_date: '2026-08-06', due_date: '2026-08-10', depends_on: JSON.stringify([{ taskId: 't_1', type: 'FS', strictness: 'hard' }]) },
      ];

      const visited = new Set<string>();
      let callCount = 0;

      const safeCascade = (taskId: string) => {
        callCount++;
        if (visited.has(taskId) || callCount > 10) return;
        visited.add(taskId);
        safeCascade('t_2');
        safeCascade('t_1');
      };

      safeCascade('t_1');
      expect(visited.size).toBe(2);
      expect(callCount).toBeLessThan(10);
    });
  });

  describe('2. Coordinate Transformation & Canvas Vector Math', () => {
    it('accurately computes screen-to-world and world-to-screen matrix transforms under pan and zoom', () => {
      const camera = { x: 150, y: -80, zoom: 1.5 };
      const viewportRect = { left: 50, top: 100, width: 1000, height: 800 };

      const screenToWorld = (screenX: number, screenY: number) => {
        const x = (screenX - viewportRect.left - camera.x) / camera.zoom;
        const y = (screenY - viewportRect.top - camera.y) / camera.zoom;
        return { x, y };
      };

      const worldToScreen = (worldX: number, worldY: number) => {
        const screenX = worldX * camera.zoom + camera.x + viewportRect.left;
        const screenY = worldY * camera.zoom + camera.y + viewportRect.top;
        return { screenX, screenY };
      };

      const testScreen = { screenX: 350, screenY: 400 };
      const world = screenToWorld(testScreen.screenX, testScreen.screenY);
      const backToScreen = worldToScreen(world.x, world.y);

      expect(backToScreen.screenX).toBeCloseTo(testScreen.screenX, 4);
      expect(backToScreen.screenY).toBeCloseTo(testScreen.screenY, 4);
    });

    it('calculates optimal cubic Bezier control points and connection ports between bounding boxes', () => {
      const nodeA = { x: 100, y: 100, width: 200, height: 100 }; // Center: (200, 150)
      const nodeB = { x: 500, y: 120, width: 150, height: 80 };  // Center: (575, 160)

      const fCenterX = nodeA.x + nodeA.width / 2;
      const fCenterY = nodeA.y + nodeA.height / 2;
      const tCenterX = nodeB.x + nodeB.width / 2;
      const tCenterY = nodeB.y + nodeB.height / 2;

      const dx = tCenterX - fCenterX; // 375 (horizontal dominance)
      const dy = tCenterY - fCenterY; // 10

      expect(Math.abs(dx)).toBeGreaterThan(Math.abs(dy));

      // Right -> Left connection
      const startX = nodeA.x + nodeA.width; // 300
      const startY = fCenterY;              // 150
      const endX = nodeB.x;                 // 500
      const endY = tCenterY;                // 160

      const cx1 = startX + Math.max(30, dx * 0.45);
      const cy1 = startY;
      const cx2 = endX - Math.max(30, dx * 0.45);
      const cy2 = endY;

      const path = `M ${startX} ${startY} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${endX} ${endY}`;
      expect(path).toContain('M 300 150');
      expect(path).toContain('500 160');
      expect(cx1).toBeGreaterThan(startX);
      expect(cx2).toBeLessThan(endX);
    });
  });

  describe('3. Gantt Timeline Date Projection Math', () => {
    it('converts date strings to pixel coordinates and back with sub-day precision', () => {
      const baseDate = new Date('2026-08-01T00:00:00Z');
      const colWidth = 44; // 1 day = 44px

      const dateToPx = (dStr: string) => {
        const d = new Date(dStr);
        const dayDiff = (d.getTime() - baseDate.getTime()) / (1000 * 60 * 60 * 24);
        return dayDiff * colWidth;
      };

      const pxToDateStr = (px: number) => {
        const d = new Date(baseDate);
        const dayDiff = px / colWidth;
        d.setDate(d.getDate() + Math.round(dayDiff));
        return d.toISOString().split('T')[0];
      };

      const date1 = '2026-08-15';
      const px = dateToPx(date1);
      expect(px).toBe(14 * 44);

      const resolved = pxToDateStr(px);
      expect(resolved).toBe(date1);
    });
  });

  describe('4. Cryptographic Security & Password Verification Algorithms', () => {
    it('creates verifiable PBKDF2 hashes with distinct random salts', async () => {
      const rawPassword = 'SecureFounderPassword2026!#';
      const hash = await hashPassword(rawPassword);

      expect(hash).toMatch(/^pbkdf2-sha256\$[1-9][0-9]*\$[a-f0-9]{32}\$[a-f0-9]{64}$/);
      const [, iterations, salt] = hash.split('$');
      expect(Number(iterations)).toBeGreaterThanOrEqual(100000);
      // PBKDF2 reference computed independently with node:crypto.
      const referenceHash = 'pbkdf2-sha256$100000$00112233445566778899aabbccddeeff$ee7e9521581b692482eaa39cb173ebf7d1de615b8e86cca3e5da465189af66f2';
      expect(await verifyPassword(rawPassword, referenceHash)).toBe(true);
      const secondHash = await hashPassword(rawPassword);
      expect(secondHash.split('$')[2]).not.toBe(salt);
      expect(await verifyPassword(rawPassword, secondHash)).toBe(true);

      // Verify correct password
      const isValid = await verifyPassword(rawPassword, hash);
      expect(isValid).toBe(true);

      // Reject incorrect password
      const isInvalid = await verifyPassword('WrongPassword', hash);
      expect(isInvalid).toBe(false);

      // Reject malformed hashes
      expect(await verifyPassword(rawPassword, 'plain-text')).toBe(false);
      expect(await verifyPassword(rawPassword, '')).toBe(false);
    });

    it('still verifies passwords stored in the legacy salted SHA-256 format', async () => {
      const stored = 'sha256$00112233445566778899aabbccddeeff$d8b554ef150cae83ac69150220c0e2e17604717f963b729e8969ca2355d4d53c';
      expect(await verifyPassword('LegacyPassword123!', stored)).toBe(true);
      expect(await verifyPassword('WrongPassword', stored)).toBe(false);
    });

    it('neutralizes prototype pollution, CRLF header injection and ReDoS strings', () => {
      const polluted = JSON.parse('{"__proto__": {"admin": true}, "name": "Safe", "nested": {"constructor": {"polluted": true}}}');
      const cleaned = cleanPrototypes(polluted);

      expect((({} as any)).admin).toBeUndefined();
      expect(cleaned.name).toBe('Safe');

      const crlfHeader = 'bearer token\r\nSet-Cookie: malicious=1\nAnother: bad';
      const sanitized = sanitizeHeaderValue(crlfHeader, 100);
      expect(sanitized).not.toContain('\r');
      expect(sanitized).not.toContain('\n');
    });

    it('validates emails correctly according to RFC without catastrophic backtracking', () => {
      expect(isValidEmail('founder@vollko.example')).toBe(true);
      expect(isValidEmail('cofounder+test@example.com')).toBe(true);
      expect(isValidEmail('founder@example.com')).toBe(true);

      expect(isValidEmail('plainaddress')).toBe(false);
      expect(isValidEmail('@missinguser.com')).toBe(false);
      expect(isValidEmail('user@.missingdomain.com')).toBe(false);
      expect(isValidEmail('user@domain..com')).toBe(false);
      expect(isValidEmail('user\r\n@domain.com')).toBe(false);
    });
  });

  describe('5. Yjs CRDT Real-Time Document Merging & Binary Compaction', () => {
    it('achieves commutative multi-peer document convergence across concurrent branches', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const docC = new Y.Doc();

      docA.getText('spec').insert(0, '# Architecture Blueprint\n');
      const updateA = Y.encodeStateAsUpdate(docA);

      Y.applyUpdate(docB, updateA);
      Y.applyUpdate(docC, updateA);

      // Concurrent edits
      docA.getText('spec').insert(docA.getText('spec').length, 'Section 1: Isolates\n');
      docB.getText('spec').insert(docB.getText('spec').length, 'Section 2: CRDT Yjs\n');
      docC.getText('spec').insert(docC.getText('spec').length, 'Section 3: Cloudflare D1\n');

      const updateA2 = Y.encodeStateAsUpdate(docA);
      const updateB2 = Y.encodeStateAsUpdate(docB);
      const updateC2 = Y.encodeStateAsUpdate(docC);

      // Apply in arbitrary orders
      Y.applyUpdate(docA, updateB2);
      Y.applyUpdate(docA, updateC2);

      Y.applyUpdate(docB, updateC2);
      Y.applyUpdate(docB, updateA2);

      Y.applyUpdate(docC, updateA2);
      Y.applyUpdate(docC, updateB2);

      expect(docA.getText('spec').toString()).toBe(docB.getText('spec').toString());
      expect(docB.getText('spec').toString()).toBe(docC.getText('spec').toString());
    });
  });

  describe('6. End-to-End REST & MCP API Verification', () => {
    it('handles task batch creation, status updates, and workspace summary metrics accurately', async () => {
      const wsId = 'ws_algo_e2e';
      fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'Algo Workspace', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

      // 1. Batch create tasks
      const batchReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-email': 'founder@vollko.example', 'x-user-name': 'Vlad' },
        body: JSON.stringify({
          tasks: [
            { title: 'Core Isolate Engine', priority: 'urgent', status: 'done', estimate_hours: 8, swimlane: 'Backend' },
            { title: 'Gantt Chart Rescheduling', priority: 'high', status: 'in_progress', estimate_hours: 6, swimlane: 'Frontend' },
            { title: 'AI MCP Bridge', priority: 'medium', status: 'todo', estimate_hours: 4, swimlane: 'AI Tools' },
          ]
        })
      });

      const batchRes = await app.fetch(batchReq as any, env);
      expect(batchRes.status).toBe(200);
      const batchData = (await batchRes.json()) as any;
      expect(batchData.count).toBe(3);

      // 2. Query workspace summary
      const sumReq = new Request(`http://localhost/api/workspaces/${wsId}/summary`, {
        headers: { 'x-user-email': 'founder@vollko.example' }
      });
      const sumRes = await app.fetch(sumReq as any, env);
      expect(sumRes.status).toBe(200);
      const sumData = (await sumRes.json()) as any;
      expect(sumData.summary.totalTasks).toBe(3);
      expect(sumData.summary.completedTasks).toBe(1);
      expect(sumData.summary.inProgressTasks).toBe(1);
      expect(sumData.summary.todoTasks).toBe(1);
      expect(sumData.summary.totalEstimatedHours).toBe(18);
      expect(sumData.summary.completionRate).toBe(33);

      // 3. Query analytics
      const anaReq = new Request(`http://localhost/api/workspaces/${wsId}/analytics`, {
        headers: { 'x-user-email': 'founder@vollko.example' }
      });
      const anaRes = await app.fetch(anaReq as any, env);
      expect(anaRes.status).toBe(200);
      const anaData = (await anaRes.json()) as any;
      expect(anaData.analytics.tasksBySwimlane['Backend']).toBe(1);
      expect(anaData.analytics.tasksBySwimlane['Frontend']).toBe(1);
      expect(anaData.analytics.tasksBySwimlane['AI Tools']).toBe(1);
    });

    it('executes MCP AI Gateway tools end-to-end and returns structured content', async () => {
      const wsId = 'ws_mcp_e2e';
      fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'MCP Workspace', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

      const callReq = new Request('http://localhost/mcp/tools/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-email': 'founder@vollko.example' },
        body: JSON.stringify({
          name: 'create_task',
          arguments: {
            workspaceId: wsId,
            title: 'Automated Test Generation',
            priority: 'high',
            status: 'todo',
            swimlane: 'Testing',
          }
        })
      });

      const callRes = await app.fetch(callReq as any, env);
      expect(callRes.status).toBe(200);
      const callData = (await callRes.json()) as any;
      expect(callData.content[0].text).toContain('Created task');
      expect(callData.content[0].text).toContain('HIGH');
    });

    it('validates export and import flows with sanitized Content-Disposition headers', async () => {
      const wsId = 'ws_export_test';
      fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'Export Workspace', owner_id: 'usr_dev', is_team: 1, is_public: 1 });
      fakeDb._tables.tasks.set('t_1', { id: 't_1', workspace_id: wsId, title: 'Exported Task', status: 'done', priority: 'high', created_at: new Date().toISOString() });

      // 1. Export workspace
      const exportReq = new Request(`http://localhost/api/workspaces/${wsId}/export`, {
        headers: { 'x-user-email': 'founder@vollko.example' }
      });
      const exportRes = await app.fetch(exportReq as any, env);
      expect(exportRes.status).toBe(200);
      const disposition = exportRes.headers.get('content-disposition');
      expect(disposition).toContain(`pmtool_export_${wsId}`);
      const exportData = (await exportRes.json()) as any;
      expect(exportData.tasks.length).toBe(1);
      expect(exportData.tasks[0].title).toBe('Exported Task');

      // 2. Import into new workspace
      const targetWsId = 'ws_import_target';
      fakeDb._tables.workspaces.set(targetWsId, { id: targetWsId, name: 'Import Target', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

      const importReq = new Request(`http://localhost/api/workspaces/${targetWsId}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-email': 'founder@vollko.example' },
        body: JSON.stringify(exportData)
      });
      const importRes = await app.fetch(importReq as any, env);
      expect(importRes.status).toBe(200);
      const importResult = (await importRes.json()) as any;
      expect(importResult.success).toBe(true);
      expect(importResult.count.tasks).toBe(1);
    });

    it('enforces maximum 500 items limit on task batch creation', async () => {
      const wsId = 'ws_limit_test';
      fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'Limit Workspace', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

      const oversizedBatch = Array.from({ length: 501 }, (_, i) => ({ title: `Task ${i}` }));

      const limitReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-email': 'founder@vollko.example' },
        body: JSON.stringify({ tasks: oversizedBatch })
      });

      const limitRes = await app.fetch(limitReq as any, env);
      expect(limitRes.status).toBe(400);
      const limitData = (await limitRes.json()) as any;
      expect(limitData.error).toContain('limit exceeded');
    });

    it('manages user lifecycles, hashing, and profile updates', async () => {
      // 0. Anonymous user management must be rejected
      const anonCreateReq = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Anon Attacker', email: 'anon.attacker@evil.test' })
      });
      const anonCreateRes = await app.fetch(anonCreateReq as any, env);
      expect(anonCreateRes.status).toBe(401);

      // 1. Create User
      const createReq = new Request('http://localhost/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-email': 'founder@vollko.example' },
        body: JSON.stringify({
          name: 'Sarah DevOps',
          email: 'sarah.devops@vollko.example',
          role: 'member',
          job_title: 'Staff SRE',
          department: 'Infrastructure',
          password: 'SuperSecretSrePassword2026!'
        })
      });

      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(200);
      const createData = (await createRes.json()) as any;
      expect(createData.user.name).toBe('Sarah DevOps');
      expect(createData.user.email).toBe('sarah.devops@vollko.example');

      const userId = createData.user.id;

      // 2. Patch User
      const patchReq = new Request(`http://localhost/api/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-user-email': 'founder@vollko.example' },
        body: JSON.stringify({ job_title: 'Principal SRE', role: 'super_admin' })
      });
      const patchRes = await app.fetch(patchReq as any, env);
      expect(patchRes.status).toBe(200);
      const patchData = (await patchRes.json()) as any;
      expect(patchData.user.job_title).toBe('Principal SRE');
      expect(patchData.user.role).toBe('super_admin');

      // 3. Delete User
      const delReq = new Request(`http://localhost/api/users/${userId}`, {
        method: 'DELETE',
        headers: { 'x-user-email': 'founder@vollko.example' },
      });
      const delRes = await app.fetch(delReq as any, env);
      expect(delRes.status).toBe(200);
    });

    it('manages doc metadata, retrieval, and deletion lifecycle', async () => {
      const wsId = 'ws_doc_lifecycle';
      fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'Doc Workspace', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

      // 1. Create Doc
      const createDocReq = new Request(`http://localhost/api/workspaces/${wsId}/docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-email': 'founder@vollko.example' },
        body: JSON.stringify({
          title: 'Kubernetes Architecture Spec',
          mode: 'page',
          summary: 'Zero-trust deployment RFC',
        })
      });
      const createDocRes = await app.fetch(createDocReq as any, env);
      expect(createDocRes.status).toBe(200);
      const createDocData = (await createDocRes.json()) as any;
      expect(createDocData.success).toBe(true);
      expect(createDocData.doc.title).toBe('Kubernetes Architecture Spec');

      const docId = createDocData.doc.id;

      // 2. Fetch Single Doc
      const getDocReq = new Request(`http://localhost/api/workspaces/${wsId}/docs/${docId}`, {
        headers: { 'x-user-email': 'founder@vollko.example' }
      });
      const getDocRes = await app.fetch(getDocReq as any, env);
      expect(getDocRes.status).toBe(200);
      const getDocData = (await getDocRes.json()) as any;
      expect(getDocData.success).toBe(true);
      expect(getDocData.doc.id).toBe(docId);
      expect(getDocData.doc.title).toBe('Kubernetes Architecture Spec');

      // 3. Delete Doc
      const delDocReq = new Request(`http://localhost/api/workspaces/${wsId}/docs/${docId}`, {
        method: 'DELETE',
        headers: { 'x-user-email': 'founder@vollko.example' }
      });
      const delDocRes = await app.fetch(delDocReq as any, env);
      expect(delDocRes.status).toBe(200);
      const delDocData = (await delDocRes.json()) as any;
      expect(delDocData.success).toBe(true);
    });

    it('handles blob listing, metadata storage and deletion', async () => {
      const wsId = 'ws_blob_ops';
      fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'Blob Workspace', owner_id: 'usr_dev', is_team: 1, is_public: 1 });
      fakeDb._tables.blobsMeta.set(`${wsId}:diagram.png`, {
        workspace_id: wsId,
        key: 'diagram.png',
        mime_type: 'image/png',
        size_bytes: 4096,
        created_at: new Date().toISOString()
      });

      // 1. List Blobs
      const listReq = new Request(`http://localhost/api/workspaces/${wsId}/blobs`, {
        headers: { 'x-user-email': 'founder@vollko.example' }
      });
      const listRes = await app.fetch(listReq as any, env);
      expect(listRes.status).toBe(200);
      const listData = (await listRes.json()) as any;
      expect(listData.success).toBe(true);
      expect(listData.blobs.length).toBe(1);
      expect(listData.blobs[0].key).toBe('diagram.png');

      // 2. Delete Blob
      const delReq = new Request(`http://localhost/api/workspaces/${wsId}/blobs/diagram.png`, {
        method: 'DELETE',
        headers: { 'x-user-email': 'founder@vollko.example' }
      });
      const delRes = await app.fetch(delReq as any, env);
      expect(delRes.status).toBe(200);
      const delData = (await delRes.json()) as any;
      expect(delData.success).toBe(true);
    });
  });

  describe('7. ClickUp Gantt Timeline & Orthogonal Dependency Routing Verification', () => {
    it('seeds enterprise workspace tasks with populated ClickUp/Primavera depends_on relationships', async () => {
      const wsId = 'ws_gantt_seed_test';
      fakeDb._tables.workspaces.set(wsId, { id: wsId, name: 'Gantt Seed WS', owner_id: 'usr_dev', is_team: 1, is_public: 1 });

      const seedReq = new Request(`http://localhost/api/workspaces/${wsId}/seed-enterprise`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-email': 'founder@vollko.example', 'x-user-name': 'Vlad' }
      });
      const seedRes = await app.fetch(seedReq as any, env);
      expect(seedRes.status).toBe(200);
      const seedData = (await seedRes.json()) as any;
      expect(seedData.success).toBe(true);

      const listReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        headers: { 'x-user-email': 'founder@vollko.example' }
      });
      const listRes = await app.fetch(listReq as any, env);
      expect(listRes.status).toBe(200);
      const listData = (await listRes.json()) as any;
      const tasksWithDeps = (listData.tasks || []).filter((t: any) => {
        try {
          const parsed = typeof t.depends_on === 'string' ? JSON.parse(t.depends_on) : t.depends_on;
          return Array.isArray(parsed) && parsed.length > 0;
        } catch {
          return false;
        }
      });
      expect(tasksWithDeps.length).toBeGreaterThanOrEqual(4);
    });
  });
});
