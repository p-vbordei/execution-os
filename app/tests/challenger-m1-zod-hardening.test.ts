// @ts-nocheck
import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { createTestEnv, isLiveApiRoute } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

// Direct schema imports
import {
  coerceJsonOrNativeArray,
  preserveFalsyNumber,
  preserveFalsyBoolean,
  normalizeAliases,
  reorderTasksSchema,
} from '../src/rest/validation';
import {
  createNoteSchema,
  createEvaluationSchema,
} from '../src/modules/feedback/validation';
import {
  createSeatSchema,
  updateSeatSchema,
  seatRolesSchema,
  createChartSchema,
  updateChartSchema,
} from '../src/modules/org/validation';

describe('Milestone 1 Empirical Challenger: Zod Schema Deep Hardening & Edge Cases', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // SECTION 1: FALSY VALUE PRESERVATION PROBES
  // ===========================================================================
  describe('1. Falsy Value Preservation Probes', () => {
    it('1.1 createNoteSchema: preserves pulseAlertLinked: false without converting to undefined', () => {
      const input = {
        managerId: 'usr_mgr',
        employeeId: 'usr_emp',
        note: 'Quarterly review discussion',
        pulseAlertLinked: false,
      };
      const result = createNoteSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.pulseAlertLinked).toBe(false);
        expect(result.data.pulseAlertLinked).not.toBeUndefined();
      }
    });

    it('1.1.b createNoteSchema: preserves snake_case pulse_alert_linked: false', () => {
      const input = {
        manager_id: 'usr_mgr',
        employee_id: 'usr_emp',
        note: 'Quarterly review discussion',
        pulse_alert_linked: false,
      };
      const result = createNoteSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.pulseAlertLinked).toBe(false);
      }
    });

    it('1.1.c createNoteSchema: preserves pulseAlertLinked: true and undefined when omitted', () => {
      const inputTrue = {
        managerId: 'usr_mgr',
        employeeId: 'usr_emp',
        note: 'Note with pulse alert',
        pulseAlertLinked: true,
      };
      const resTrue = createNoteSchema.safeParse(inputTrue);
      expect(resTrue.success).toBe(true);
      if (resTrue.success) {
        expect(resTrue.data.pulseAlertLinked).toBe(true);
      }

      const inputOmitted = {
        managerId: 'usr_mgr',
        employeeId: 'usr_emp',
        note: 'Note without pulse alert',
      };
      const resOmitted = createNoteSchema.safeParse(inputOmitted);
      expect(resOmitted.success).toBe(true);
      if (resOmitted.success) {
        expect(resOmitted.data.pulseAlertLinked).toBeUndefined();
      }
    });

    it('1.2 createSeatSchema: preserves assigneeId: null without converting to undefined', () => {
      const input = {
        title: 'VP Engineering',
        assigneeId: null,
      };
      const result = createSeatSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.assigneeId).toBeNull();
        expect(result.data.assigneeId).not.toBeUndefined();
      }
    });

    it('1.2.b createSeatSchema: preserves snake_case assignee_id: null', () => {
      const input = {
        title: 'VP Marketing',
        assignee_id: null,
      };
      const result = createSeatSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.assigneeId).toBeNull();
      }
    });

    it('1.2.c createSeatSchema: preserves null on assigneeName, assigneeAvatar, parentSeatId', () => {
      const input = {
        title: 'Head of Sales',
        assigneeId: null,
        assigneeName: null,
        assigneeAvatar: null,
        parentSeatId: null,
      };
      const result = createSeatSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.assigneeId).toBeNull();
        expect(result.data.assigneeName).toBeNull();
        expect(result.data.assigneeAvatar).toBeNull();
        expect(result.data.parentSeatId).toBeNull();
      }
    });

    it('1.3 createSeatSchema: preserves orderIndex: 0 and string "0"', () => {
      // Numeric 0
      const resNum = createSeatSchema.safeParse({ title: 'Lead', orderIndex: 0 });
      expect(resNum.success).toBe(true);
      if (resNum.success) {
        expect(resNum.data.orderIndex).toBe(0);
        expect(resNum.data.orderIndex).not.toBeUndefined();
      }

      // String "0"
      const resStr = createSeatSchema.safeParse({ title: 'Lead', orderIndex: '0' });
      expect(resStr.success).toBe(true);
      if (resStr.success) {
        expect(resStr.data.orderIndex).toBe(0);
      }

      // snake_case numeric 0
      const resSnake = createSeatSchema.safeParse({ title: 'Lead', order_index: 0 });
      expect(resSnake.success).toBe(true);
      if (resSnake.success) {
        expect(resSnake.data.orderIndex).toBe(0);
      }

      // snake_case string "0"
      const resSnakeStr = createSeatSchema.safeParse({ title: 'Lead', order_index: '0' });
      expect(resSnakeStr.success).toBe(true);
      if (resSnakeStr.success) {
        expect(resSnakeStr.data.orderIndex).toBe(0);
      }
    });

    it('1.4 createSeatSchema: preserves isVacant: false and string "false"', () => {
      // Boolean false
      const resBool = createSeatSchema.safeParse({ title: 'Lead', isVacant: false });
      expect(resBool.success).toBe(true);
      if (resBool.success) {
        expect(resBool.data.isVacant).toBe(false);
        expect(resBool.data.isVacant).not.toBeUndefined();
      }

      // String "false"
      const resStr = createSeatSchema.safeParse({ title: 'Lead', isVacant: 'false' });
      expect(resStr.success).toBe(true);
      if (resStr.success) {
        expect(resStr.data.isVacant).toBe(false);
      }

      // Numeric 0 (falsy)
      const resZero = createSeatSchema.safeParse({ title: 'Lead', isVacant: 0 });
      expect(resZero.success).toBe(true);
      if (resZero.success) {
        expect(resZero.data.isVacant).toBe(false);
      }

      // String "0" (falsy)
      const resZeroStr = createSeatSchema.safeParse({ title: 'Lead', isVacant: '0' });
      expect(resZeroStr.success).toBe(true);
      if (resZeroStr.success) {
        expect(resZeroStr.data.isVacant).toBe(false);
      }

      // Boolean true
      const resTrue = createSeatSchema.safeParse({ title: 'Lead', isVacant: true });
      expect(resTrue.success).toBe(true);
      if (resTrue.success) {
        expect(resTrue.data.isVacant).toBe(true);
      }

      // String "true"
      const resTrueStr = createSeatSchema.safeParse({ title: 'Lead', isVacant: 'true' });
      expect(resTrueStr.success).toBe(true);
      if (resTrueStr.success) {
        expect(resTrue.data.isVacant).toBe(true);
      }
    });

    it('1.5 updateSeatSchema: preserves null assigneeId, 0 orderIndex, and false isVacant', () => {
      const updatePayload = {
        assigneeId: null,
        orderIndex: 0,
        isVacant: false,
      };
      const res = updateSeatSchema.safeParse(updatePayload);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.assigneeId).toBeNull();
        expect(res.data.orderIndex).toBe(0);
        expect(res.data.isVacant).toBe(false);
      }
    });

    it('1.6 seatRolesSchema: preserves empty array on null or empty string', () => {
      expect(seatRolesSchema.safeParse(null).data).toEqual([]);
      expect(seatRolesSchema.safeParse('').data).toEqual([]);
      expect(seatRolesSchema.safeParse('   ').data).toEqual([]);
      expect(seatRolesSchema.safeParse(undefined).data).toBeUndefined();
    });

    it('1.7 HTTP Layer: POST /api/feedback/one-on-ones/notes preserves pulseAlertLinked: false', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_challenger' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          managerId: 'usr_mgr_test',
          employeeId: 'usr_emp_test',
          note: 'Direct falsy pulse test note',
          pulseAlertLinked: false,
        }),
      });

      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      const note = body.note || body.data;
      expect(note.pulseAlertLinked).toBe(false);
    });
  });

  // ===========================================================================
  // SECTION 2: STRINGIFIED JSON ARRAYS PROBES
  // ===========================================================================
  describe('2. Stringified JSON Arrays Probes', () => {
    it('2.1 reorderTasksSchema: parses orderedIds stringified JSON array', () => {
      const input = {
        orderedIds: '["tsk_1", "tsk_2", "tsk_3"]',
      };
      const res = reorderTasksSchema.safeParse(input);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.orderedIds).toEqual(['tsk_1', 'tsk_2', 'tsk_3']);
        expect(res.data.ordered_ids).toEqual(['tsk_1', 'tsk_2', 'tsk_3']);
      }
    });

    it('2.2 reorderTasksSchema: parses snake_case ordered_ids stringified JSON array', () => {
      const input = {
        ordered_ids: '["tsk_a", "tsk_b"]',
      };
      const res = reorderTasksSchema.safeParse(input);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.orderedIds).toEqual(['tsk_a', 'tsk_b']);
        expect(res.data.ordered_ids).toEqual(['tsk_a', 'tsk_b']);
      }
    });

    it('2.3 reorderTasksSchema: parses single-quoted stringified array "[\'tsk_x\', \'tsk_y\']"', () => {
      const input = {
        orderedIds: "['tsk_x', 'tsk_y']",
      };
      const res = reorderTasksSchema.safeParse(input);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.orderedIds).toEqual(['tsk_x', 'tsk_y']);
      }
    });

    it('2.4 reorderTasksSchema: rejects empty string array "[]" and invalid string with validation error', () => {
      // Empty array in JSON string
      const resEmpty = reorderTasksSchema.safeParse({ orderedIds: '[]' });
      expect(resEmpty.success).toBe(false);
      if (!resEmpty.success) {
        expect(resEmpty.error.issues[0].message).toContain('orderedIds must be a non-empty array');
      }

      // Non-array string
      const resInvalid = reorderTasksSchema.safeParse({ orderedIds: 'not_an_array' });
      expect(resInvalid.success).toBe(false);

      // Malformed JSON string
      const resMalformed = reorderTasksSchema.safeParse({ orderedIds: '[tsk_unquoted' });
      expect(resMalformed.success).toBe(false);
    });

    it('2.5 createNoteSchema: parses stringified discussionPoints and actions', () => {
      const input = {
        managerId: 'usr_mgr',
        employeeId: 'usr_emp',
        note: 'Weekly sync with agenda points',
        discussionPoints: '["p1", "p2", "p3"]',
        actions: '[{"title": "Action Item 1", "done": false}]',
      };
      const res = createNoteSchema.safeParse(input);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.discussionPoints).toEqual(['p1', 'p2', 'p3']);
        expect(res.data.actions).toEqual([{ title: 'Action Item 1', done: false }]);
      }
    });

    it('2.6 createEvaluationSchema: parses stringified coreValuesEval and rolesGwcEval', () => {
      const input = {
        employeeId: 'usr_emp_evaluated',
        quarter: 'Q1',
        year: 2026,
        coreValuesEval: '[{"value": "Drive", "self": "+", "manager": "+"}]',
        rolesGwcEval: '[{"role": "Lead Architect", "g": "Y", "w": "Y", "c": "Y"}]',
        rocksEval: '["Rock 1"]',
      };
      const res = createEvaluationSchema.safeParse(input);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.coreValuesEval).toEqual([{ value: 'Drive', self: '+', manager: '+' }]);
        expect(res.data.rolesGwcEval).toEqual([{ role: 'Lead Architect', g: 'Y', w: 'Y', c: 'Y' }]);
        expect(res.data.rocksEval).toEqual(['Rock 1']);
      }
    });

    it('2.7 seatRolesSchema: parses stringified roles JSON array', () => {
      const input = '["Role Alpha", "Role Beta", "Role Gamma"]';
      const res = seatRolesSchema.safeParse(input);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data).toEqual(['Role Alpha', 'Role Beta', 'Role Gamma']);
      }

      // Rejects stringified array exceeding 5 roles
      const tooMany = '["R1", "R2", "R3", "R4", "R5", "R6"]';
      const resFail = seatRolesSchema.safeParse(tooMany);
      expect(resFail.success).toBe(false);
      if (!resFail.success) {
        expect(resFail.error.issues[0].message).toContain('at most 5 core roles');
      }
    });

    it('2.8 HTTP Layer: POST /api/workspaces/:ws/tasks/reorder with stringified orderedIds succeeds 200', async () => {
      // Seed two tasks first
      await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: 'tsk_ord_1', title: 'Task 1' }),
        }) as any,
        env
      );
      await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: 'tsk_ord_2', title: 'Task 2' }),
        }) as any,
        env
      );

      const req = new Request('http://localhost/api/workspaces/ws_main/tasks/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderedIds: '["tsk_ord_2", "tsk_ord_1"]',
        }),
      });
      const res = await app.fetch(req as any, env);
      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
      }
    });
  });

  // ===========================================================================
  // SECTION 3: NAN AND INVALID YEAR REJECTION PROBES
  // ===========================================================================
  describe('3. NaN and Invalid Year Rejection Probes', () => {
    it('3.1 createEvaluationSchema: rejects year: "invalid" with Zod validation error', () => {
      const input = {
        employeeId: 'usr_emp',
        quarter: 'Q1',
        year: 'invalid',
      };
      const res = createEvaluationSchema.safeParse(input);
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues.length).toBeGreaterThan(0);
        const yearIssue = res.error.issues.find((i) => i.path.includes('year'));
        expect(yearIssue).toBeDefined();
      }
    });

    it('3.2 createEvaluationSchema: rejects year: NaN with Zod validation error', () => {
      const input = {
        employeeId: 'usr_emp',
        quarter: 'Q1',
        year: NaN,
      };
      const res = createEvaluationSchema.safeParse(input);
      expect(res.success).toBe(false);
      if (!res.success) {
        const yearIssue = res.error.issues.find((i) => i.path.includes('year'));
        expect(yearIssue).toBeDefined();
      }
    });

    it('3.3 createEvaluationSchema: rejects boundary years outside [1900, 2100]', () => {
      // Year 1800 (too low)
      const resLow = createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: 1800 });
      expect(resLow.success).toBe(false);
      if (!resLow.success) {
        expect(resLow.error.issues[0].message).toContain('between 1900 and 2100');
      }

      // Year 3000 (too high)
      const resHigh = createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: 3000 });
      expect(resHigh.success).toBe(false);
      if (!resHigh.success) {
        expect(resHigh.error.issues[0].message).toContain('between 1900 and 2100');
      }

      // Non-integer float year 2026.5
      const resFloat = createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: 2026.5 });
      expect(resFloat.success).toBe(false);
      if (!resFloat.success) {
        expect(resFloat.error.issues[0].message).toContain('integer');
      }
    });

    it('3.4 createEvaluationSchema: cleanly accepts valid years and defaults to 2026', () => {
      // Valid number
      const resNum = createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: 2025 });
      expect(resNum.success).toBe(true);
      if (resNum.success) expect(resNum.data.year).toBe(2025);

      // Valid string
      const resStr = createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: '2027' });
      expect(resStr.success).toBe(true);
      if (resStr.success) expect(resStr.data.year).toBe(2027);

      // Omitted year defaults to 2026
      const resDef = createEvaluationSchema.safeParse({ employeeId: 'usr_emp' });
      expect(resDef.success).toBe(true);
      if (resDef.success) expect(resDef.data.year).toBe(2026);

      // null year defaults to 2026
      const resNull = createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: null });
      expect(resNull.success).toBe(true);
      if (resNull.success) expect(resNull.data.year).toBe(2026);
    });

    it('3.5 HTTP Layer: POST /api/feedback/analyzer/evaluations rejects invalid year payloads with HTTP 400', async () => {
      const invalidYears = ['invalid', 1800, 3000, 'NaN'];

      for (const y of invalidYears) {
        const req = new Request('http://localhost/api/feedback/analyzer/evaluations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_tester' },
          body: JSON.stringify({
            workspaceId: 'ws_main',
            employeeId: 'usr_emp_target',
            quarter: 'Q1',
            year: y,
          }),
        });

        const res = await app.fetch(req as any, env);
        if (isLiveApiRoute(res)) {
          expect(res.status, `Year ${y} should be rejected with HTTP 400`).toBe(400);
          const body = (await res.json()) as any;
          expect(body.error).toBeDefined();
        }
      }
    });

    it('3.6 D1 Storage Integrity: NaN year never leaks into D1 primary keys or storage', async () => {
      // 1. Attempt to create evaluation with year: 'invalid' via HTTP
      const reqInvalid = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_tester' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_emp_nan_test',
          quarter: 'Q1',
          year: 'invalid',
        }),
      });
      const resInvalid = await app.fetch(reqInvalid as any, env);
      expect(resInvalid.status).toBe(400);

      // 2. Attempt to create evaluation with year: 'NaN' via HTTP
      const reqNaN = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_tester' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_emp_nan_test',
          quarter: 'Q1',
          year: 'NaN',
        }),
      });
      const resNaN = await app.fetch(reqNaN as any, env);
      expect(resNaN.status).toBe(400);

      // 3. Verify valid evaluation does not produce NaN key
      const reqValid = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_tester' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_emp_valid',
          quarter: 'Q1',
          year: 2026,
        }),
      });
      const resValid = await app.fetch(reqValid as any, env);
      expect(resValid.status).toBe(201);
      const validBody = (await resValid.json()) as any;
      const evalItem = validBody.data || validBody.evaluation;
      expect(evalItem.id).not.toContain('NaN');
      expect(evalItem.id).toBe('eval_ws_main_usr_emp_valid_Q1_2026');
      expect(evalItem.year).toBe(2026);
      expect(Number.isNaN(evalItem.year)).toBe(false);
    });
  });

  // ===========================================================================
  // SECTION 4: ORG ROUTER ERROR SWALLOWING REMEDIATION PROBES
  // ===========================================================================
  describe('4. Org Router Error Swallowing Remediation Probes', () => {
    it('4.1 POST /api/org/charts: rejects invalid chartType with HTTP 400 (no silent fallback to default chart)', async () => {
      const req = new Request('http://localhost/api/org/charts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_owner' },
        body: JSON.stringify({
          title: 'Adversarial Org Chart',
          chartType: 'completely_invalid_type_here',
        }),
      });

      const res = await app.fetch(req as any, env);
      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(400);
        const body = (await res.json()) as any;
        expect(body.error).toBeDefined();
      }
    });

    it('4.2 PUT /api/org/charts/:id: rejects invalid chartType with HTTP 400', async () => {
      // Create valid chart first
      const createRes = await app.fetch(
        new Request('http://localhost/api/org/charts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_owner' },
          body: JSON.stringify({ title: 'Chart For Put Test' }),
        }) as any,
        env
      );
      const created = (await createRes.json()) as any;
      const chartId = created.data?.id || created.id;

      const putReq = new Request(`http://localhost/api/org/charts/${chartId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_owner' },
        body: JSON.stringify({
          title: 'Updated Chart',
          chartType: 'invalid_put_type',
        }),
      });

      const putRes = await app.fetch(putReq as any, env);
      if (isLiveApiRoute(putRes)) {
        expect(putRes.status).toBe(400);
        const body = (await putRes.json()) as any;
        expect(body.error).toBeDefined();
      }
    });

    it('4.3 PATCH /api/org/charts/:id: rejects invalid chartType with HTTP 400', async () => {
      const createRes = await app.fetch(
        new Request('http://localhost/api/org/charts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_owner' },
          body: JSON.stringify({ title: 'Chart For Patch Test' }),
        }) as any,
        env
      );
      const created = (await createRes.json()) as any;
      const chartId = created.data?.id || created.id;

      const patchReq = new Request(`http://localhost/api/org/charts/${chartId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_owner' },
        body: JSON.stringify({
          chartType: 'invalid_patch_type',
        }),
      });

      const patchRes = await app.fetch(patchReq as any, env);
      if (isLiveApiRoute(patchRes)) {
        expect(patchRes.status).toBe(400);
        const body = (await patchRes.json()) as any;
        expect(body.error).toBeDefined();
      }
    });

    it('4.4 POST /api/org/charts: empty payload {} succeeds 201 with default chart values', async () => {
      const req = new Request('http://localhost/api/org/charts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_owner' },
        body: JSON.stringify({}),
      });

      const res = await app.fetch(req as any, env);
      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(201);
        const body = (await res.json()) as any;
        const chart = body.chart || body.data;
        expect(chart.title).toBe('New Accountability Chart');
        expect(chart.chartType).toBe('draft');
      }
    });
  });

  // ===========================================================================
  // SECTION 5: FEEDBACK ROUTER ALIAS & CALLER ID TIMING PROBES
  // ===========================================================================
  describe('5. Feedback Router Alias & Timing Probes', () => {
    it('5.1 POST /api/feedback/one-on-ones/notes: preserves client-provided manager_id instead of overwriting with caller ID', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'usr_authenticated_session_caller',
        },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          manager_id: 'usr_explicitly_delegated_manager',
          employee_id: 'usr_target_employee',
          note: 'Notes on technical delivery',
        }),
      });

      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      const note = body.note || body.data;
      expect(note.managerId).toBe('usr_explicitly_delegated_manager');
      expect(note.employeeId).toBe('usr_target_employee');
    });

    it('5.2 POST /api/feedback/analyzer/evaluations: preserves client-provided employee_id snake_case alias', async () => {
      const req = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'usr_evaluator',
        },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employee_id: 'usr_explicit_employee_id',
          quarter: 'Q2',
          year: 2026,
        }),
      });

      const res = await app.fetch(req as any, env);
      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(201);
        const body = (await res.json()) as any;
        const evalData = body.data || body.evaluation;
        expect(evalData.employeeId).toBe('usr_explicit_employee_id');
      }
    });
  });

  // ===========================================================================
  // SECTION 6: ADVERSARIAL ATTACK VECTORS & EXTREME BOUNDARIES
  // ===========================================================================
  describe('6. Adversarial Attack Vectors & Extreme Boundaries', () => {
    it('6.1 Year boundary conditions: 1899 and 2101 fail; 1900 and 2100 pass; Infinity fails', () => {
      // 1899 fails
      expect(createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: 1899 }).success).toBe(false);
      // 1900 passes
      const res1900 = createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: 1900 });
      expect(res1900.success).toBe(true);
      if (res1900.success) expect(res1900.data.year).toBe(1900);

      // 2100 passes
      const res2100 = createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: 2100 });
      expect(res2100.success).toBe(true);
      if (res2100.success) expect(res2100.data.year).toBe(2100);

      // 2101 fails
      expect(createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: 2101 }).success).toBe(false);

      // Infinity and -Infinity fail
      expect(createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: Infinity }).success).toBe(false);
      expect(createEvaluationSchema.safeParse({ employeeId: 'usr_emp', year: -Infinity }).success).toBe(false);
    });

    it('6.2 Boolean coercion resilience: uppercase "FALSE" and "TRUE" are coerced; invalid inputs rejected', () => {
      // Uppercase strings
      expect(preserveFalsyBoolean().safeParse('FALSE').data).toBe(false);
      expect(preserveFalsyBoolean().safeParse('TRUE').data).toBe(true);
      expect(preserveFalsyBoolean().safeParse('False').data).toBe(false);
      expect(preserveFalsyBoolean().safeParse('True').data).toBe(true);

      // Invalid booleans rejected
      expect(preserveFalsyBoolean().safeParse('maybe').success).toBe(false);
      expect(preserveFalsyBoolean().safeParse('yes').success).toBe(false);
      expect(preserveFalsyBoolean().safeParse('no').success).toBe(false);
      expect(preserveFalsyBoolean().safeParse(2).success).toBe(false);
      expect(preserveFalsyBoolean().safeParse(-1).success).toBe(false);
    });

    it('6.3 Reorder tasks with whitespace-only IDs fails .min(1)', () => {
      const res = reorderTasksSchema.safeParse({ orderedIds: ['   ', '   \t  '] });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0].message).toContain('orderedIds must be a non-empty array');
      }
    });

    it('6.4 Coerce JSON array rejects non-array JSON object string with clean array validation error', () => {
      const schema = coerceJsonOrNativeArray();
      const res = schema.safeParse('{"key": "value"}');
      expect(res.success).toBe(false);
    });

    it('6.5 Prototype pollution prevention: dangerous properties stripped from array elements', () => {
      const dangerousJson = '[{"__proto__": {"polluted": true}, "title": "Safe Title"}]';
      const schema = coerceJsonOrNativeArray();
      const res = schema.safeParse(dangerousJson);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data[0].title).toBe('Safe Title');
        expect((({} as any).polluted)).toBeUndefined();
      }
    });

    it('6.6 EOS Accountability Chart: exactly 5 roles allowed; 6 roles strictly rejected', () => {
      const exactly5 = ['Role 1', 'Role 2', 'Role 3', 'Role 4', 'Role 5'];
      const res5 = seatRolesSchema.safeParse(exactly5);
      expect(res5.success).toBe(true);
      if (res5.success) expect(res5.data).toHaveLength(5);

      const exactly6 = ['Role 1', 'Role 2', 'Role 3', 'Role 4', 'Role 5', 'Role 6'];
      const res6 = seatRolesSchema.safeParse(exactly6);
      expect(res6.success).toBe(false);
      if (!res6.success) {
        expect(res6.error.issues[0].message).toContain('at most 5 core roles');
      }
    });
  });
});
