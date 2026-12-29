import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('Challenger M2 Empirical Verification: Rocks and Scorecards Route Stress Suite', () => {
  let env: Env;
  let fakeDb: FakeD1Database;
  let fakeR2: FakeR2Bucket;

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-user-id': 'usr_founder_vollko',
    'x-user-email': 'founder@vollko.example',
  };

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

  // ==========================================================================
  // SECTION 1: SCORECARDS ROUTE TESTS
  // ==========================================================================
  describe('Scorecards Route Empirical Verification', () => {
    it('S1. Submit measurable creation with target: 0. Verify response has target: 0 (NOT 100)', async () => {
      const payload = {
        title: 'Zero Downtime Incidents',
        description: 'Monthly production downtime target is strictly zero',
        type: 'number',
        operator: '==',
        target: 0,
        cadence: 'weekly',
        teamId: 'leadership',
      };

      const req = new Request('http://localhost/api/workspaces/ws_main/scorecards/measurables', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });

      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);

      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.measurable).toBeDefined();
      expect(body.measurable.title).toBe('Zero Downtime Incidents');
      // Crucial: target must be 0, NOT default 100
      expect(body.measurable.target).toBe(0);
      expect(body.measurable.target).not.toBe(100);

      // Verify persistent state via GET
      const getReq = new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
        headers: authHeaders,
      });
      const getRes = await app.fetch(getReq as any, env);
      const getBody = (await getRes.json()) as any;
      const found = getBody.data.measurables.find((m: any) => m.id === body.measurable.id);
      expect(found).toBeDefined();
      expect(found.target).toBe(0);
    });

    it('S2. Submit cell entry with value: 0. Verify entry value is recorded as 0', async () => {
      // First ensure default scorecards data is seeded/retrieved
      await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
        headers: authHeaders,
      }) as any, env);

      const entryPayload = {
        measurableId: 'ms_1',
        dateKey: '2026-01-26',
        value: 0,
      };

      const req = new Request('http://localhost/api/workspaces/ws_main/scorecards/entries', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(entryPayload),
      });

      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);

      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.measurableId).toBe('ms_1');
      expect(body.dateKey).toBe('2026-01-26');
      expect(body.value).toBe(0);

      // Verify persistence in GET
      const getReq = new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
        headers: authHeaders,
      });
      const getRes = await app.fetch(getReq as any, env);
      const getBody = (await getRes.json()) as any;
      const ms1 = getBody.data.measurables.find((m: any) => m.id === 'ms_1');
      expect(ms1).toBeDefined();
      expect(ms1.entries['2026-01-26']).toBe(0);
    });

    it('S3. Submit cell entry with value: false. Verify entry value is recorded as false', async () => {
      // Seed scorecard
      await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
        headers: authHeaders,
      }) as any, env);

      const entryPayload = {
        measurableId: 'ms_2',
        dateKey: '2026-01-19',
        value: false,
      };

      const req = new Request('http://localhost/api/workspaces/ws_main/scorecards/entries', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(entryPayload),
      });

      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);

      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.measurableId).toBe('ms_2');
      expect(body.dateKey).toBe('2026-01-19');
      expect(body.value).toBe(false);

      // Verify persistence in GET
      const getReq = new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
        headers: authHeaders,
      });
      const getRes = await app.fetch(getReq as any, env);
      const getBody = (await getRes.json()) as any;
      const ms2 = getBody.data.measurables.find((m: any) => m.id === 'ms_2');
      expect(ms2).toBeDefined();
      expect(ms2.entries['2026-01-19']).toBe(false);
    });

    it('S4. Submit CSV import with empty rows: []. Verify response is HTTP 400 with "No rows provided for CSV import"', async () => {
      const payload = {
        teamId: 'leadership',
        rows: [],
      };

      const req = new Request('http://localhost/api/workspaces/ws_main/scorecards/import-csv', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });

      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);

      const body = (await res.json()) as any;
      expect(body.error).toBe('No rows provided for CSV import');
    });

    it('S5. Adversarial: Scorecards CSV import with missing or non-array rows field returns 400', async () => {
      // 1. Missing rows
      const res1 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards/import-csv', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ teamId: 'leadership' }),
      }) as any, env);
      expect(res1.status).toBe(400);
      const body1 = (await res1.json()) as any;
      expect(body1.error).toBe('No rows provided for CSV import');

      // 2. Non-array rows
      const res2 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards/import-csv', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ teamId: 'leadership', rows: 'invalid_string' }),
      }) as any, env);
      expect(res2.status).toBe(400);
      const body2 = (await res2.json()) as any;
      expect(body2.error).toBe('No rows provided for CSV import');
    });

    it('S6. Adversarial: Scorecard entry submission with missing measurableId or dateKey returns 400', async () => {
      const res1 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards/entries', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ value: 10 }),
      }) as any, env);
      expect(res1.status).toBe(400);
      const body1 = (await res1.json()) as any;
      expect(body1.error).toBe('measurableId and dateKey are required');

      const res2 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards/entries', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ measurableId: 'ms_1', dateKey: '', value: 10 }),
      }) as any, env);
      expect(res2.status).toBe(400);
      const body2 = (await res2.json()) as any;
      expect(body2.error).toBe('measurableId and dateKey are required');
    });

    it('S7. Adversarial: Malformed JSON syntax to scorecards returns 400 Invalid JSON request body', async () => {
      const res = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards/measurables', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'usr_founder_vollko',
          'x-user-email': 'founder@vollko.example',
        },
        body: '{"title": "Broken JSON,',
      }) as any, env);

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('Invalid JSON request body');
    });

    it('S8. Adversarial: Measurable creation with string numeric "0" preserves numeric 0 and omitted target defaults to 100', async () => {
      // String "0" target
      const res1 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards/measurables', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Zero Bugs Target',
          target: '0',
        }),
      }) as any, env);
      expect(res1.status).toBe(200);
      const body1 = (await res1.json()) as any;
      expect(body1.measurable.target).toBe(0);

      // Omitted target defaults to 100
      const res2 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards/measurables', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Default Target Metric',
        }),
      }) as any, env);
      expect(res2.status).toBe(200);
      const body2 = (await res2.json()) as any;
      expect(body2.measurable.target).toBe(100);
    });
  });

  // ==========================================================================
  // SECTION 2: ROCKS ROUTE TESTS
  // ==========================================================================
  describe('Rocks Route Empirical Verification', () => {
    it('R1. Submit rock creation with empty body {}. Verify HTTP 200/201 with default title "New Quarterly Rock"', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      });

      const res = await app.fetch(req as any, env);
      expect([200, 201]).toContain(res.status);

      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.data).toBeDefined();
      expect(body.data.title).toBe('New Quarterly Rock');
      expect(body.data.status).toBe('on_track');
      expect(body.data.type).toBe('company');
      expect(body.data.quarter).toBeDefined();
    });

    it('R2. Submit rock creation with quarter: null. Verify it succeeds without throwing error', async () => {
      const payload = {
        title: 'Quarter Null Rock',
        quarter: null,
      };

      const req = new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });

      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);

      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.data).toBeDefined();
      expect(body.data.title).toBe('Quarter Null Rock');
      // quarter should safely fall back to currentQuarter or 'Q1 2026', not crash
      expect(typeof body.data.quarter).toBe('string');
      expect(body.data.quarter.length).toBeGreaterThan(0);
      // Downstream operations such as .toLowerCase() must execute cleanly
      expect(() => body.data.quarter.toLowerCase()).not.toThrow();
    });

    it('R3. Submit comment creation with text: "" or text: "   ". Verify HTTP 400 with "Comment text required"', async () => {
      // 1. Create a rock to attach comments to
      const rockRes = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ title: 'Rock For Comment Stress Test' }),
      }) as any, env);
      expect(rockRes.status).toBe(200);
      const rockData = (await rockRes.json()) as any;
      const rockId = rockData.data.id;

      // 2. Submit comment with empty string text: ""
      const emptyReq = new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${rockId}/comments`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ text: '' }),
      });
      const emptyRes = await app.fetch(emptyReq as any, env);
      expect(emptyRes.status).toBe(400);
      const emptyBody = (await emptyRes.json()) as any;
      expect(emptyBody.error).toBe('Comment text required');

      // 3. Submit comment with whitespace only text: "   "
      const wsReq = new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${rockId}/comments`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ text: '   ' }),
      });
      const wsRes = await app.fetch(wsReq as any, env);
      expect(wsRes.status).toBe(400);
      const wsBody = (await wsRes.json()) as any;
      expect(wsBody.error).toBe('Comment text required');

      // 4. Submit comment with valid text succeeds
      const validReq = new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${rockId}/comments`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ text: 'Valid progress note on rock' }),
      });
      const validRes = await app.fetch(validReq as any, env);
      expect(validRes.status).toBe(200);
      const validBody = (await validRes.json()) as any;
      expect(validBody.success).toBe(true);
      expect(validBody.data.text).toBe('Valid progress note on rock');
    });

    it('R4. Submit import with invalid payload. Verify HTTP 400 with "Invalid rocks import payload. Expected { rocks: [...] }"', async () => {
      // 1. Empty payload {}
      const res1 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks/import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      }) as any, env);
      expect(res1.status).toBe(400);
      const body1 = (await res1.json()) as any;
      expect(body1.error).toBe('Invalid rocks import payload. Expected { rocks: [...] }');

      // 2. Empty rocks array { rocks: [] }
      const res2 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks/import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ rocks: [] }),
      }) as any, env);
      expect(res2.status).toBe(400);
      const body2 = (await res2.json()) as any;
      expect(body2.error).toBe('Invalid rocks import payload. Expected { rocks: [...] }');

      // 3. Invalid rocks type { rocks: "not-an-array" }
      const res3 = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks/import', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ rocks: 'not-an-array' }),
      }) as any, env);
      expect(res3.status).toBe(400);
      const body3 = (await res3.json()) as any;
      expect(body3.error).toBe('Invalid rocks import payload. Expected { rocks: [...] }');
    });

    it('R5. Adversarial: Malformed JSON syntax to rocks items returns 400 Invalid JSON request body', async () => {
      const res = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'usr_founder_vollko',
          'x-user-email': 'founder@vollko.example',
        },
        body: '{"title": unquoted_value',
      }) as any, env);

      expect(res.status).toBe(400);
      const body = (await res.json()) as any;
      expect(body.error).toBe('Invalid JSON request body');
    });

    it('R6. Adversarial: Convert rock to task and drop to issues with falsy/custom values', async () => {
      // Create rock
      const createRes = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Adversarial Rock for Task Conversion',
          status: 'off_track',
          quarter: null,
          milestones: [
            { title: 'Sub-milestone 1', status: 'completed' },
            { title: 'Sub-milestone 2', status: 'pending' },
          ],
        }),
      }) as any, env);
      expect(createRes.status).toBe(200);
      const rock = ((await createRes.json()) as any).data;

      // Drop to issues
      const dropRes = await app.fetch(new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${rock.id}/drop-to-issues`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Rock Drop Issue',
          termType: 'short_term',
        }),
      }) as any, env);
      expect(dropRes.status).toBe(200);
      const dropBody = (await dropRes.json()) as any;
      expect(dropBody.success).toBe(true);
      expect(dropBody.issue.title).toBe('Rock Drop Issue');

      // Convert to task
      const convertRes = await app.fetch(new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${rock.id}/convert-to-task`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      }) as any, env);
      expect(convertRes.status).toBe(200);
      const convertBody = (await convertRes.json()) as any;
      expect(convertBody.success).toBe(true);
      expect(convertBody.task.title).toContain('Adversarial Rock for Task Conversion');
    });
  });
});
