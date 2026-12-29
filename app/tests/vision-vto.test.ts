import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('V/TO Vision & History Engine (Cloudflare Edge D1)', () => {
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

  it('1. GET /api/workspaces/:ws/vision returns initial seed matching screenshot content', async () => {
    const req = new Request('http://localhost/api/workspaces/ws_main/vision?teamId=leadership', {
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

    // Verify Core values from screenshot 1 & 2
    expect(body.data.coreValues).toHaveLength(3);
    expect(body.data.coreValues[0].title).toBe('Client Success First');
    expect(body.data.coreValues[1].title).toBe('Go the extra mile');
    expect(body.data.coreValues[2].title).toBe('Think and act like an owner');

    // Verify Core focus
    expect(body.data.coreFocus.purpose).toContain('mid-market B2B companies');
    expect(body.data.coreFocus.niche).toContain('$10M-$100M revenue');

    // Verify 10-year target
    expect(body.data.tenYearTarget).toContain('The most respected B2B marketing agency');

    // Verify 3-year picture
    expect(body.data.threeYearPicture.futureDate).toBe('Aug 10, 2028');
    expect(body.data.threeYearPicture.revenue.value).toBe('$20m');
    expect(body.data.threeYearPicture.profit.value).toBe('$4m');
    expect(body.data.threeYearPicture.measurables[0].label).toBe('Client Retention');
    expect(body.data.threeYearPicture.measurables[0].target).toBe('>= 90');
  });

  it('2. PUT /api/workspaces/:ws/vision directly updates fields and saves to D1', async () => {
    const updatePayload = {
      teamId: 'leadership',
      data: {
        coreValues: [
          { id: 'cv_1', title: 'Customer first', description: 'We go the extra mile for our customers.' },
          { id: 'cv_2', title: 'Integrity', description: 'We integrate every stakeholder.' }
        ],
        coreFocus: {
          purpose: 'Transforming growth through exceptional strategy.',
          niche: 'High-growth technology companies.'
        },
        tenYearTarget: '$100M ARR globally recognized platform',
        threeYearPicture: {
          futureDate: 'Dec 31, 2029',
          revenue: { label: 'ARR', value: '$50m' },
          profit: { label: 'EBITDA', value: '$12m' },
          measurables: [
            { id: 'm1', label: 'Net Retention', badge: '%', target: '>= 120%' }
          ],
          whatDoesItLookLike: [
            { id: 'w1', text: 'Global delivery footprint', done: true }
          ]
        }
      }
    };

    const putReq = new Request('http://localhost/api/workspaces/ws_main/vision', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify(updatePayload)
    });

    const putRes = await app.fetch(putReq as any, env);
    expect(putRes.status).toBe(200);
    const putBody = (await putRes.json()) as any;
    expect(putBody.success).toBe(true);

    // Fetch back and assert persistence
    const getReq = new Request('http://localhost/api/workspaces/ws_main/vision?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    });
    const getRes = await app.fetch(getReq as any, env);
    const getBody = (await getRes.json()) as any;
    expect(getBody.data.tenYearTarget).toBe('$100M ARR globally recognized platform');
    expect(getBody.data.coreValues[0].title).toBe('Customer first');
  });

  it('3. Version History lifecycle: create snapshot, list, rename, restore, and delete', async () => {
    // 3.1 Initial history retrieval
    const listReq = new Request('http://localhost/api/workspaces/ws_main/vision/history?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    });
    const listRes = await app.fetch(listReq as any, env);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as any;
    expect(listBody.success).toBe(true);
    expect(listBody.history.length).toBeGreaterThanOrEqual(1);

    // 3.2 Create new version snapshot "V/TO - Q1 2025"
    const createSnapReq = new Request('http://localhost/api/workspaces/ws_main/vision/history', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_philipp_maucher',
        'x-user-name': 'Philipp Maucher',
      },
      body: JSON.stringify({
        teamId: 'leadership',
        versionName: 'V/TO - Q1 2025',
        data: {
          tenYearTarget: 'Target in Q1 Snapshot',
          coreValues: [{ id: '1', title: 'Value Q1', description: 'Desc Q1' }]
        }
      })
    });
    const createSnapRes = await app.fetch(createSnapReq as any, env);
    expect(createSnapRes.status).toBe(200);
    const snapBody = (await createSnapRes.json()) as any;
    expect(snapBody.success).toBe(true);
    const snapId = snapBody.item.id;
    expect(snapId).toBeDefined();

    // 3.3 Rename version snapshot
    const renameReq = new Request(`http://localhost/api/workspaces/ws_main/vision/history/${snapId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
      },
      body: JSON.stringify({ versionName: 'V/TO - Q1 2025 (Final)' })
    });
    const renameRes = await app.fetch(renameReq as any, env);
    expect(renameRes.status).toBe(200);

    // 3.4 Restore version snapshot
    const restoreReq = new Request(`http://localhost/api/workspaces/ws_main/vision/history/${snapId}/restore`, {
      method: 'POST',
      headers: { 'x-user-id': 'usr_founder_vollko' }
    });
    const restoreRes = await app.fetch(restoreReq as any, env);
    expect(restoreRes.status).toBe(200);
    const restoreBody = (await restoreRes.json()) as any;
    expect(restoreBody.success).toBe(true);
    expect(restoreBody.data.tenYearTarget).toBe('Target in Q1 Snapshot');

    // 3.5 Delete version snapshot
    const delReq = new Request(`http://localhost/api/workspaces/ws_main/vision/history/${snapId}`, {
      method: 'DELETE',
      headers: { 'x-user-id': 'usr_founder_vollko' }
    });
    const delRes = await app.fetch(delReq as any, env);
    expect(delRes.status).toBe(200);
    const delBody = (await delRes.json()) as any;
    expect(delBody.success).toBe(true);
  });

  it('4. Multi-team isolation: engineering vs leadership team visions remain segregated', async () => {
    // Save for leadership
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/vision', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
      body: JSON.stringify({ teamId: 'leadership', data: { tenYearTarget: 'Lead Agency' } })
    }) as any, env);

    // Save for engineering
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/vision', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
      body: JSON.stringify({ teamId: 'engineering', data: { tenYearTarget: 'Lead Tech Platform' } })
    }) as any, env);

    // Fetch leadership
    const resL = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/vision?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    }) as any, env);
    const dataL = (await resL.json()) as any;

    // Fetch engineering
    const resE = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/vision?teamId=engineering', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    }) as any, env);
    const dataE = (await resE.json()) as any;

    expect(dataL.data.tenYearTarget).toBe('Lead Agency');
    expect(dataE.data.tenYearTarget).toBe('Lead Tech Platform');
  });

  it('5. EOS Traction: supports 1-Year Plan, Quarterly Rocks, and Issues List (IDS)', async () => {
    const res = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/vision?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    }) as any, env);
    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.traction).toBeDefined();

    // 1-Year Plan
    expect(body.data.traction.oneYearPlan.futureDate).toBe('Dec 31, 2026');
    expect(body.data.traction.oneYearPlan.revenue.value).toBe('$8.5m');
    expect(body.data.traction.oneYearPlan.goals.length).toBeGreaterThanOrEqual(3);

    // Quarterly Rocks
    expect(body.data.traction.quarterlyRocks.rocks.length).toBeGreaterThanOrEqual(3);
    const rock = body.data.traction.quarterlyRocks.rocks[0];
    expect(rock.title).toBeDefined();
    expect(rock.status).toMatch(/on_track|off_track|complete/);

    // Issues List
    expect(body.data.traction.issuesList.length).toBeGreaterThanOrEqual(2);
    expect(body.data.traction.issuesList[0].priority).toBe(1);
  });

  it('6. Quote & special character resilience in snapshot names and V/TO sections', async () => {
    const snapReq = new Request('http://localhost/api/workspaces/ws_main/vision/history', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-name': "Vlad O'Bordei",
      },
      body: JSON.stringify({
        teamId: 'leadership',
        versionName: "Q2 2026 Strategy — Founder's Cut & Vision",
        data: {
          tenYearTarget: "World's #1 Distributed Team OS",
          coreValues: [
            { id: 'cv_quote_1', title: "Client's Success First", description: "Always put customer's goals above our own" }
          ]
        }
      })
    });
    const snapRes = await app.fetch(snapReq as any, env);
    expect(snapRes.status).toBe(200);
    const snapBody = (await snapRes.json()) as any;
    expect(snapBody.success).toBe(true);
    expect(snapBody.item.version_name).toContain("Founder's Cut");

    // Restore it
    const restoreRes = await app.fetch(new Request(`http://localhost/api/workspaces/ws_main/vision/history/${snapBody.item.id}/restore`, {
      method: 'POST',
      headers: { 'x-user-id': 'usr_founder_vollko' }
    }) as any, env);
    expect(restoreRes.status).toBe(200);
    const restoreBody = (await restoreRes.json()) as any;
    expect(restoreBody.data.tenYearTarget).toBe("World's #1 Distributed Team OS");
  });
});

