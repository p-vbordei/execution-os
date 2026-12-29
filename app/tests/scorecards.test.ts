import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('Scorecard Engine (EOS Cloudflare Edge D1)', () => {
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

  it('1. GET /api/workspaces/:ws/scorecards returns initial seed matching screenshot content', async () => {
    const req = new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      }
    });
    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data).toBeDefined();

    // Verify rolling 13 weeks
    expect(body.data.weeks).toHaveLength(13);
    expect(body.data.weeks[0].label).toBe('Jan 26 – 01');

    // Verify measurables from screenshots 1 & 3
    expect(body.data.measurables.length).toBeGreaterThanOrEqual(4);
    const titles = body.data.measurables.map((m: any) => m.title);
    expect(titles).toContain('New Qualified Leads');
    expect(titles).toContain('On-Time Project Delivery');
    expect(titles).toContain('Sales Meetings Held');
    expect(titles).toContain('Weekly Revenue');

    const leads = body.data.measurables.find((m: any) => m.title === 'New Qualified Leads');
    expect(leads.target).toBe(50);
    expect(leads.operator).toBe('>=');
    expect(leads.entries['2026-01-26']).toBe(65);

    const revenue = body.data.measurables.find((m: any) => m.title === 'Weekly Revenue');
    expect(revenue.target).toBe(200000);
    expect(revenue.type).toBe('currency');
  });

  it('2. PUT /api/workspaces/:ws/scorecards updates scorecard state', async () => {
    const updateReq = new Request('http://localhost/api/workspaces/ws_main/scorecards', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        teamId: 'leadership',
        data: {
          teamId: 'leadership',
          teamName: 'Executive Leadership',
          showChart: false,
          showAverage: true,
          showTotal: true,
          weeks: [],
          measurables: [
            {
              id: 'ms_custom',
              title: 'Net Promoter Score',
              type: 'number',
              target: 80,
              operator: '>=',
              color: '#3b82f6',
              activeInChart: true,
              entries: { '2026-01-26': 88 }
            }
          ]
        }
      })
    });
    const updateRes = await app.fetch(updateReq as any, env);
    expect(updateRes.status).toBe(200);

    const getReq = new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      }
    });
    const getRes = await app.fetch(getReq as any, env);
    const body = (await getRes.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.measurables[0].title).toBe('Net Promoter Score');
  });

  it('3. POST /api/workspaces/:ws/scorecards/measurables adds a new measurable (Screenshot 2)', async () => {
    const addReq = new Request('http://localhost/api/workspaces/ws_main/scorecards/measurables', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        title: 'Average response time',
        description: 'How quick we respond to our clients.',
        type: 'number',
        operator: '<=',
        target: 100,
        cadence: 'weekly',
        team: 'Leadership team',
        owner: { id: 'usr_claire', name: 'Claire J' }
      })
    });
    const addRes = await app.fetch(addReq as any, env);
    expect(addRes.status).toBe(200);
    const body = (await addRes.json()) as any;
    expect(body.success).toBe(true);
    expect(body.measurable.title).toBe('Average response time');
    expect(body.measurable.target).toBe(100);
    expect(body.measurable.owner.name).toBe('Claire J');
  });

  it('4. POST /api/workspaces/:ws/scorecards/entries updates inline cell value immediately', async () => {
    const entryReq = new Request('http://localhost/api/workspaces/ws_main/scorecards/entries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        measurableId: 'ms_1',
        dateKey: '2026-01-26',
        value: 75
      })
    });
    const entryRes = await app.fetch(entryReq as any, env);
    expect(entryRes.status).toBe(200);
    const body = (await entryRes.json()) as any;
    expect(body.success).toBe(true);

    const getReq = new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      }
    });
    const getRes = await app.fetch(getReq as any, env);
    const getBody = (await getRes.json()) as any;
    const leads = getBody.data.measurables.find((m: any) => m.id === 'ms_1');
    expect(leads.entries['2026-01-26']).toBe(75);
  });

  it('5. POST /api/workspaces/:ws/scorecards/import-csv bulk imports measurables (Screenshot 4)', async () => {
    const importReq = new Request('http://localhost/api/workspaces/ws_main/scorecards/import-csv', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        teamId: 'leadership',
        rows: [
          {
            title: 'Marketing Sign ups',
            type: 'number',
            operator: '>=',
            target: 25,
            team: 'Marketing',
            entries: { '2026-01-26': 28 }
          },
          {
            title: 'On track projects',
            type: 'boolean',
            operator: 'is',
            target: 'Yes',
            team: 'Operations',
            entries: { '2026-01-26': 'Yes' }
          }
        ]
      })
    });
    const importRes = await app.fetch(importReq as any, env);
    expect(importRes.status).toBe(200);
    const body = (await importRes.json()) as any;
    expect(body.success).toBe(true);
    expect(body.importedCount).toBe(2);
  });

  it('6. DELETE /api/workspaces/:ws/scorecards/measurables/:id removes a measurable cleanly', async () => {
    const delReq = new Request('http://localhost/api/workspaces/ws_main/scorecards/measurables/ms_1', {
      method: 'DELETE',
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      }
    });
    const delRes = await app.fetch(delReq as any, env);
    expect(delRes.status).toBe(200);
    const body = (await delRes.json()) as any;
    expect(body.success).toBe(true);
    expect(body.deletedId).toBe('ms_1');

    const remainingTitles = body.scorecard.measurables.map((m: any) => m.id);
    expect(remainingTitles).not.toContain('ms_1');
  });

  it('7. Default data isolation: adding a measurable to one workspace does not mutate other workspaces', async () => {
    // Add measurable to ws_main
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards/measurables', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        title: 'Workspace Specific KPI',
        type: 'number',
        target: 42
      })
    }) as any, env);

    // Create ws_second via POST /api/workspaces
    await app.fetch(new Request('http://localhost/api/workspaces', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({ id: 'ws_second', name: 'Second WS' })
    }) as any, env);

    const secondRes = await app.fetch(new Request('http://localhost/api/workspaces/ws_second/scorecards?teamId=leadership', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      }
    }) as any, env);
    expect(secondRes.status).toBe(200);
    const secondBody = (await secondRes.json()) as any;
    expect(secondBody.data.measurables.some((m: any) => m.title === 'Workspace Specific KPI')).toBe(false);
  });

  it('8. Team-specific scorecard isolation: managing marketing team measurables with teamId', async () => {
    // 1. Add measurable to Marketing team
    const addReq = new Request('http://localhost/api/workspaces/ws_main/scorecards/measurables', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        teamId: 'marketing',
        title: 'Paid CAC ($)',
        type: 'currency',
        operator: '<=',
        target: 450,
        cadence: 'weekly',
        team: 'Marketing',
        owner: { id: 'usr_sylvia', name: 'Sylvia Thompson' }
      })
    });
    const addRes = await app.fetch(addReq as any, env);
    expect(addRes.status).toBe(200);
    const addBody = (await addRes.json()) as any;
    const measurableId = addBody.measurable.id;

    // 2. Query marketing scorecard
    const getMkt = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=marketing', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    }) as any, env);
    const mktBody = (await getMkt.json()) as any;
    expect(mktBody.data.measurables.some((m: any) => m.id === measurableId)).toBe(true);

    // 3. Query leadership scorecard - should NOT contain Paid CAC
    const getLd = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    }) as any, env);
    const ldBody = (await getLd.json()) as any;
    expect(ldBody.data.measurables.some((m: any) => m.id === measurableId)).toBe(false);

    // 4. Delete from marketing team
    const delReq = new Request(`http://localhost/api/workspaces/ws_main/scorecards/measurables/${measurableId}?teamId=marketing`, {
      method: 'DELETE',
      headers: { 'x-user-id': 'usr_founder_vollko' }
    });
    const delRes = await app.fetch(delReq as any, env);
    expect(delRes.status).toBe(200);

    // 5. Verify deleted from marketing team
    const verifyMkt = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/scorecards?teamId=marketing', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    }) as any, env);
    const verifyBody = (await verifyMkt.json()) as any;
    expect(verifyBody.data.measurables.some((m: any) => m.id === measurableId)).toBe(false);
  });

  it('11. Departmental Team Switching: returns distinct scorecards for all 5 canonical teams', async () => {
    const teams = [
      { id: 'leadership', badge: 'LT', expectedMeasurable: 'New Qualified Leads' },
      { id: 'engineering', badge: 'ENG', expectedMeasurable: 'System Availability SLA' },
      { id: 'marketing', badge: 'MKT', expectedMeasurable: 'Inbound MQLs' },
      { id: 'sales', badge: 'REV', expectedMeasurable: 'Outbound SQLs Generated' },
      { id: 'operations', badge: 'OPS', expectedMeasurable: 'Key Talent Retention' }
    ];

    for (const t of teams) {
      const req = new Request(`http://localhost/api/workspaces/ws_main/scorecards?teamId=${t.id}`, {
        headers: {
          'x-user-id': 'usr_founder_vollko',
          'x-user-email': 'founder@vollko.example'
        }
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.data.teamBadge).toBe(t.badge);
      const titles = body.data.measurables.map((m: any) => m.title);
      expect(titles).toContain(t.expectedMeasurable);
    }
  });
});
