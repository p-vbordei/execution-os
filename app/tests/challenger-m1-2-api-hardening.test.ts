import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';
import { reorderTasksSchema } from '../src/rest/validation';
import { createChartSchema, updateChartSchema } from '../src/modules/org/validation';
import { createNoteSchema, createEvaluationSchema } from '../src/modules/feedback/validation';

describe('Milestone 1 Empirical Challenger 2: API Route Hardening & Edge Cases', () => {
  let env: Env;

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-user-id': 'usr_session_user',
    'x-user-email': 'session@pmtool.test',
    'x-user-name': 'Session User',
  };

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  async function createWorkspace(name: string): Promise<string> {
    const res = await app.fetch(
      new Request('http://localhost/api/workspaces', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name }),
      }) as any,
      env
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    return data.workspace.id;
  }

  async function createTask(wsId: string, title: string): Promise<string> {
    const res = await app.fetch(
      new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title, status: 'todo' }),
      }) as any,
      env
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    return data.task.id;
  }

  // ===========================================================================
  // OBJECTIVE 1: ORG ROUTER VALIDATION & ERROR HANDLING
  // ===========================================================================
  describe('Objective 1: org-router.ts Chart Validation & Error Handling', () => {
    it('1.1 Rejects invalid chartType with HTTP 400 and does NOT create empty draft chart (201)', async () => {
      const wsId = await createWorkspace('Org Test WS 1');
      const req = new Request(`http://localhost/api/workspaces/${wsId}/org/charts`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ chartType: 'non_existent_type' }),
      });
      const res = await app.fetch(req as any, env);

      // Must be 400 Bad Request
      expect(res.status).toBe(400);

      const body = (await res.json()) as any;
      expect(body).toHaveProperty('error');
      // Crucially, must NOT return 201 or a created chart
      expect(res.status).not.toBe(201);
      expect(body.chart).toBeUndefined();
    });

    it('1.2 Rejects invalid snake_case chart_type with HTTP 400', async () => {
      const wsId = await createWorkspace('Org Test WS 2');
      const req = new Request(`http://localhost/api/workspaces/${wsId}/org/charts`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ chart_type: 'completely_bogus' }),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body).toHaveProperty('error');
      expect(res.status).not.toBe(201);
    });

    it('1.3 Rejects invalid chart payload on root-level alias POST /api/org/charts with HTTP 400', async () => {
      const req = new Request('http://localhost/api/org/charts', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ chartType: 'illegal_type' }),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body).toHaveProperty('error');
      expect(res.status).not.toBe(201);
    });

    it('1.4 Rejects invalid chart update payload on PUT /api/workspaces/:wsId/org/charts/:chartId with HTTP 400', async () => {
      const wsId = await createWorkspace('Org Test WS 3');

      // Create a valid chart first
      const createReq = new Request(`http://localhost/api/workspaces/${wsId}/org/charts`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title: 'Valid Base Chart', chartType: 'draft' }),
      });
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const chart = (await createRes.json() as any).chart;

      // Now attempt invalid update via PUT
      const updateReq = new Request(`http://localhost/api/workspaces/${wsId}/org/charts/${chart.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ chartType: 'invalid_put_type' }),
      });
      const updateRes = await app.fetch(updateReq as any, env);

      expect(updateRes.status).toBe(400);
      const body = (await updateRes.json()) as any;
      expect(body).toHaveProperty('error');
    });

    it('1.5 Rejects invalid chart update payload on PATCH /api/workspaces/:wsId/org/charts/:chartId with HTTP 400', async () => {
      const wsId = await createWorkspace('Org Test WS 4');

      // Create a valid chart first
      const createReq = new Request(`http://localhost/api/workspaces/${wsId}/org/charts`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title: 'Valid Base Chart 2', chartType: 'draft' }),
      });
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const chart = (await createRes.json() as any).chart;

      // Now attempt invalid update via PATCH
      const patchReq = new Request(`http://localhost/api/workspaces/${wsId}/org/charts/${chart.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ chart_type: 'invalid_patch_type' }),
      });
      const patchRes = await app.fetch(patchReq as any, env);

      expect(patchRes.status).toBe(400);
      const body = (await patchRes.json()) as any;
      expect(body).toHaveProperty('error');
    });

    it('1.6 Accepts valid chartType ("draft", "primary", "department") and creates chart with HTTP 201', async () => {
      const wsId = await createWorkspace('Org Test WS 5');
      const req = new Request(`http://localhost/api/workspaces/${wsId}/org/charts`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title: 'Engineering 2027 Strategy', chartType: 'draft' }),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.chart.title).toBe('Engineering 2027 Strategy');
      expect(body.chart.chartType).toBe('draft');
    });

    it('1.7 Accepts empty payload {} and correctly populates default chart with HTTP 201', async () => {
      const wsId = await createWorkspace('Org Test WS 6');
      const req = new Request(`http://localhost/api/workspaces/${wsId}/org/charts`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.chart.title).toBe('New Accountability Chart');
      expect(body.chart.chartType).toBe('draft');
    });
  });

  // ===========================================================================
  // OBJECTIVE 2: FEEDBACK ROUTER ALIAS PRESERVATION & NOTE CREATION
  // ===========================================================================
  describe('Objective 2: feedback-router.ts Note Creation & manager_id Alias Preservation', () => {
    it('2.1 Note creation with explicit manager_id preserves manager_id and does NOT overwrite with session user ID', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: authHeaders, // auth user is 'usr_session_user'
        body: JSON.stringify({
          workspaceId: 'ws_main',
          manager_id: 'usr_explicit_mgr',
          employee_id: 'usr_emp_target',
          note: 'Strategic 1-on-1 alignment note on roadmap deliverables.',
        }),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.note).toBeDefined();

      // Assert created note records 'usr_explicit_mgr' and was NOT overwritten by 'usr_session_user'
      expect(body.note.managerId).toBe('usr_explicit_mgr');
      expect(body.note.managerId).not.toBe('usr_session_user');
      expect(body.note.employeeId).toBe('usr_emp_target');
    });

    it('2.2 Note creation with alternative alias "manager" preserves explicit manager', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: authHeaders, // auth user is 'usr_session_user'
        body: JSON.stringify({
          workspaceId: 'ws_main',
          manager: 'usr_alt_explicit_mgr',
          employee: 'usr_alt_emp_target',
          note: '1-on-1 note using manager and employee aliases.',
        }),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.note.managerId).toBe('usr_alt_explicit_mgr');
      expect(body.note.managerId).not.toBe('usr_session_user');
      expect(body.note.employeeId).toBe('usr_alt_emp_target');
    });

    it('2.3 Note creation without manager falls back cleanly to session user ID', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: authHeaders, // auth user is 'usr_session_user'
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employee_id: 'usr_emp_target',
          note: '1-on-1 note where manager is omitted so session user applies.',
        }),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.note.managerId).toBe('usr_session_user');
    });

    it('2.4 Preserves pulseAlertLinked: false without converting to undefined', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          workspaceId: 'ws_main',
          manager_id: 'usr_explicit_mgr',
          employee_id: 'usr_emp_target',
          note: 'Checking falsy boolean preservation.',
          pulse_alert_linked: false,
        }),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.note.pulseAlertLinked).toBe(false);
      expect(body.note.pulseAlertLinked).not.toBeUndefined();
    });

    it('2.5 Alias path POST /api/feedback/one-on-ones also preserves explicit manager_id', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          workspaceId: 'ws_main',
          manager_id: 'usr_alias_route_mgr',
          employee_id: 'usr_emp_alias',
          note: 'Direct alias route test.',
        }),
      });
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.note.managerId).toBe('usr_alias_route_mgr');
      expect(body.note.managerId).not.toBe('usr_session_user');
    });

    it('2.6 Evaluation creation preserves employee_id alias and rejects non-numeric year', async () => {
      // 2.6.1 Evaluation with employee_id and valid year parses cleanly
      const validReq = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employee_id: 'usr_emp_eval_target',
          quarter: 'Q3',
          year: '2026',
        }),
      });
      const validRes = await app.fetch(validReq as any, env);
      expect(validRes.status).toBe(201);
      const validBody = (await validRes.json()) as any;
      expect(validBody.evaluation.employeeId).toBe('usr_emp_eval_target');
      expect(validBody.evaluation.year).toBe(2026);

      // 2.6.2 Evaluation with invalid non-numeric year rejects with HTTP 400
      const badYearReq = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employee_id: 'usr_emp_eval_target',
          quarter: 'Q3',
          year: 'not_a_year',
        }),
      });
      const badYearRes = await app.fetch(badYearReq as any, env);
      expect(badYearRes.status).toBe(400);
      const badYearBody = (await badYearRes.json()) as any;
      expect(badYearBody).toHaveProperty('error');
    });
  });

  // ===========================================================================
  // OBJECTIVE 3: REORDER TASKS SCHEMA & ENDPOINT
  // ===========================================================================
  describe('Objective 3: reorderTasksSchema & POST /tasks/reorder with snake_case ordered_ids', () => {
    it('3.1 Reorders tasks successfully when payload has ordered_ids (snake_case) only', async () => {
      const wsId = await createWorkspace('Reorder WS 1');
      const id1 = await createTask(wsId, 'Task Alpha');
      const id2 = await createTask(wsId, 'Task Beta');
      const id3 = await createTask(wsId, 'Task Gamma');

      // Send payload with ONLY ordered_ids (snake_case), no orderedIds
      const reorderReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ordered_ids: [id3, id1, id2],
        }),
      });
      const reorderRes = await app.fetch(reorderReq as any, env);

      expect(reorderRes.status).toBe(200);
      const reorderBody = (await reorderRes.json()) as any;
      expect(reorderBody.success).toBe(true);
      expect(reorderBody.count).toBe(3);

      // Verify task positions in database
      const listReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks`, {
        headers: authHeaders,
      });
      const listRes = await app.fetch(listReq as any, env);
      expect(listRes.status).toBe(200);
      const listBody = (await listRes.json()) as any;
      const tasksMap: Record<string, any> = Object.fromEntries(
        listBody.tasks.map((t: any) => [t.id, t])
      );

      // id3 was first in ordered_ids -> pos 0
      // id1 was second -> pos 1024
      // id2 was third -> pos 2048
      expect(tasksMap[id3].position).toBe(0);
      expect(tasksMap[id1].position).toBe(1024);
      expect(tasksMap[id2].position).toBe(2048);
    });

    it('3.2 Reorders tasks and updates status when using ordered_ids and status', async () => {
      const wsId = await createWorkspace('Reorder WS 2');
      const id1 = await createTask(wsId, 'Task 1');
      const id2 = await createTask(wsId, 'Task 2');

      const reorderReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ordered_ids: [id2, id1],
          status: 'in_progress',
        }),
      });
      const reorderRes = await app.fetch(reorderReq as any, env);

      expect(reorderRes.status).toBe(200);
      const reorderBody = (await reorderRes.json()) as any;
      expect(reorderBody.success).toBe(true);
      expect(reorderBody.count).toBe(2);

      // Verify id2 status updated to in_progress and position 0
      const listRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/${wsId}/tasks`, { headers: authHeaders }) as any,
        env
      );
      const listBody = (await listRes.json()) as any;
      const tasksMap: Record<string, any> = Object.fromEntries(
        listBody.tasks.map((t: any) => [t.id, t])
      );
      expect(tasksMap[id2].status).toBe('in_progress');
      expect(tasksMap[id2].position).toBe(0);
      expect(tasksMap[id1].position).toBe(1024);
    });

    it('3.3 Reorders tasks when ordered_ids is passed as a stringified JSON array', async () => {
      const wsId = await createWorkspace('Reorder WS 3');
      const id1 = await createTask(wsId, 'Task Stringified 1');
      const id2 = await createTask(wsId, 'Task Stringified 2');

      const reorderReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ordered_ids: JSON.stringify([id2, id1]),
        }),
      });
      const reorderRes = await app.fetch(reorderReq as any, env);

      expect(reorderRes.status).toBe(200);
      const reorderBody = (await reorderRes.json()) as any;
      expect(reorderBody.success).toBe(true);
      expect(reorderBody.count).toBe(2);
    });

    it('3.4 Reorders tasks when ordered_ids is single-quoted stringified JSON array', async () => {
      const wsId = await createWorkspace('Reorder WS 4');
      const id1 = await createTask(wsId, 'Single Quote 1');
      const id2 = await createTask(wsId, 'Single Quote 2');

      const reorderReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ordered_ids: `['${id2}', '${id1}']`,
        }),
      });
      const reorderRes = await app.fetch(reorderReq as any, env);

      expect(reorderRes.status).toBe(200);
      const reorderBody = (await reorderRes.json()) as any;
      expect(reorderBody.success).toBe(true);
      expect(reorderBody.count).toBe(2);
    });

    it('3.5 Rejects empty ordered_ids [] with HTTP 400', async () => {
      const wsId = await createWorkspace('Reorder WS 5');
      const reorderReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          ordered_ids: [],
        }),
      });
      const reorderRes = await app.fetch(reorderReq as any, env);

      expect(reorderRes.status).toBe(400);
      const body = (await reorderRes.json()) as any;
      expect(body.error).toContain('orderedIds must be a non-empty array of task ids');
    });

    it('3.6 Rejects reorder when both orderedIds and ordered_ids are missing with HTTP 400', async () => {
      const wsId = await createWorkspace('Reorder WS 6');
      const reorderReq = new Request(`http://localhost/api/workspaces/${wsId}/tasks/reorder`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          status: 'done',
        }),
      });
      const reorderRes = await app.fetch(reorderReq as any, env);

      expect(reorderRes.status).toBe(400);
      const body = (await reorderRes.json()) as any;
      expect(body.error).toContain('orderedIds must be a non-empty array of task ids');
    });

    it('3.7 Direct Zod Schema Unit Assertion: reorderTasksSchema accepts ordered_ids and outputs both', () => {
      const result = reorderTasksSchema.safeParse({
        ordered_ids: ['tsk_foo', 'tsk_bar'],
        status: 'todo',
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.orderedIds).toEqual(['tsk_foo', 'tsk_bar']);
        expect(result.data.ordered_ids).toEqual(['tsk_foo', 'tsk_bar']);
        expect(result.data.status).toBe('todo');
      }
    });
  });
});
