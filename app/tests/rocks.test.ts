import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('Rocks Engine (EOS 90-Day Quarterly Priorities & Milestones matching Screenshot 16.25.09)', () => {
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

  it('1. GET /api/workspaces/:ws/rocks returns initial seed matching Screenshot 16.25.09 exactly', async () => {
    const req = new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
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

    expect(body.data.currentQuarter).toBe('Q1 2026');
    expect(body.data.rocks.length).toBe(6);

    const titles = body.data.rocks.map((r: any) => r.title);
    expect(titles).toContain('Complete CRM implementation and team training');
    expect(titles).toContain('Complete Q4 hiring plan - 4 strategic roles');
    expect(titles).toContain('Implement new project management system');
    expect(titles).toContain('Hit $2.5M in new business revenue Q4!');
    expect(titles).toContain('Achieve 15% cost reduction target');
    expect(titles).toContain('Launch new Brand Strategy service line');

    // Amanda WeaverY - CRM - 50%
    const crm = body.data.rocks.find((r: any) => r.id === 'rock_crm');
    expect(crm.ownerName).toBe('Amanda WeaverY');
    expect(crm.status).toBe('on_track');
    expect(crm.milestones.length).toBe(2);
    expect(crm.milestones[0].status).toBe('completed');
    expect(crm.milestones[1].status).toBe('pending');

    // Sophie Gibson - Cost reduction - Off-track
    const cost = body.data.rocks.find((r: any) => r.id === 'rock_cost');
    expect(cost.ownerName).toBe('Sophie Gibson');
    expect(cost.status).toBe('off_track');
    expect(cost.milestones.length).toBe(2);

    // Sylvia Thompson - Brand strategy - 34%
    const brand = body.data.rocks.find((r: any) => r.id === 'rock_brand');
    expect(brand.ownerName).toBe('Sylvia Thompson');
    expect(brand.milestones.length).toBe(3);
    expect(brand.milestones[0].status).toBe('completed');
  });

  it('2. POST /api/workspaces/:ws/rocks/items creates a new rock with milestones', async () => {
    const payload = {
      title: 'Launch Cloudflare Edge Isolates v2',
      description: 'Zero-latency global execution for PMTool enterprise workspaces',
      type: 'company',
      status: 'on_track',
      ownerName: 'Vlad',
      team: 'Leadership team',
      teamBadge: 'LT',
      dueDate: '2026-03-31',
      quarter: 'Q1 2026',
      milestones: [
        { title: 'Benchmarking latency p99 < 15ms', status: 'pending' },
        { title: 'Pass security hardening audit', status: 'completed' }
      ]
    };

    const req = new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify(payload)
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.id).toMatch(/^rock_/);
    expect(body.data.title).toBe('Launch Cloudflare Edge Isolates v2');
    expect(body.data.milestones).toHaveLength(2);
    expect(body.data.milestones[1].status).toBe('completed');
  });

  it('3. PATCH /api/workspaces/:ws/rocks/items/:id updates status and metadata', async () => {
    // Seed first
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    }) as any, env);

    const patchReq = new Request('http://localhost/api/workspaces/ws_main/rocks/items/rock_crm', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        status: 'off_track',
        title: 'Complete CRM implementation and team training (Updated)'
      })
    });

    const patchRes = await app.fetch(patchReq as any, env);
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as any;
    expect(patchBody.data.status).toBe('off_track');
    expect(patchBody.data.title).toBe('Complete CRM implementation and team training (Updated)');
  });

  it('4. Milestone CRUD: add, toggle complete, and delete milestone', async () => {
    // Seed
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    }) as any, env);

    // 1. Add milestone
    const addMsReq = new Request('http://localhost/api/workspaces/ws_main/rocks/items/rock_hire/milestones', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        title: 'Finalize compensation bands & JD templates',
        dueDate: '2026-02-15',
        assigneeName: 'Chris Carpenter'
      })
    });
    const addMsRes = await app.fetch(addMsReq as any, env);
    expect(addMsRes.status).toBe(200);
    const addMsBody = (await addMsRes.json()) as any;
    expect(addMsBody.success).toBe(true);
    const newMsId = addMsBody.data.id;

    // 2. Toggle to completed
    const toggleReq = new Request(`http://localhost/api/workspaces/ws_main/rocks/items/rock_hire/milestones/${newMsId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({ status: 'completed' })
    });
    const toggleRes = await app.fetch(toggleReq as any, env);
    expect(toggleRes.status).toBe(200);
    const toggleBody = (await toggleRes.json()) as any;
    expect(toggleBody.data.status).toBe('completed');

    // 3. Delete milestone
    const delReq = new Request(`http://localhost/api/workspaces/ws_main/rocks/items/rock_hire/milestones/${newMsId}`, {
      method: 'DELETE',
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      }
    });
    const delRes = await app.fetch(delReq as any, env);
    expect(delRes.status).toBe(200);
  });

  it('5. Discussion Comments on a Rock', async () => {
    // Seed
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    }) as any, env);

    const cmtReq = new Request('http://localhost/api/workspaces/ws_main/rocks/items/rock_crm/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        text: 'All marketing assets have passed legal clearance!'
      })
    });

    const cmtRes = await app.fetch(cmtReq as any, env);
    expect(cmtRes.status).toBe(200);
    const cmtBody = (await cmtRes.json()) as any;
    expect(cmtBody.success).toBe(true);
    expect(cmtBody.data.text).toBe('All marketing assets have passed legal clearance!');
  });

  it('6. Drop to Issues: Raises issue/task from off-track rock', async () => {
    // Seed
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    }) as any, env);

    const dropReq = new Request('http://localhost/api/workspaces/ws_main/rocks/items/rock_cost/drop-to-issues', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        termType: 'short_term',
        priority: 'high',
        title: "Rock 'Achieve 15% cost reduction target' is off-track",
        description: 'Cloud infrastructure rightsizing blocked by legacy contract lock-in.'
      })
    });

    const dropRes = await app.fetch(dropReq as any, env);
    expect(dropRes.status).toBe(200);
    const dropBody = (await dropRes.json()) as any;
    expect(dropBody.success).toBe(true);
    expect(dropBody.issue.title).toContain('off-track');
    expect(dropBody.issue.termType).toBe('short_term');

    // Also assert that V/TO received the issue with proper `text` and `status` fields
    const vtoRes = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/vision?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko' }
    }) as any, env);
    const vtoBody = (await vtoRes.json()) as any;
    const vtoIssues = vtoBody.data.traction?.issuesList || [];
    const addedIssue = vtoIssues.find((i: any) => i.text?.includes('Achieve 15% cost reduction target') || i.issue?.includes('Achieve 15% cost reduction target'));
    expect(addedIssue).toBeDefined();
    expect(addedIssue.text).toContain('Achieve 15% cost reduction target');
    expect(addedIssue.status).toBe('open');
  });

  it('7. Convert Rock to PMTool Task & To-Dos', async () => {
    // Seed
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    }) as any, env);

    const convReq = new Request('http://localhost/api/workspaces/ws_main/rocks/items/rock_crm/convert-to-task', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      }
    });

    const convRes = await app.fetch(convReq as any, env);
    expect(convRes.status).toBe(200);
    const convBody = (await convRes.json()) as any;
    expect(convBody.success).toBe(true);
    expect(convBody.task.id).toBe('tsk_rock_rock_crm');
    expect(convBody.task.title).toBe('[Rock] Complete CRM implementation and team training');
    expect(convBody.task.swimlane).toBe('Quarterly Rocks');

    const tags = JSON.parse(convBody.task.tags);
    expect(tags).toContain('eos-rock');
    expect(tags).toContain('company-rock');

    const subtasks = JSON.parse(convBody.task.subtasks);
    expect(subtasks).toHaveLength(2);
    expect(subtasks[0].title).toBe('System architecture & data schema configured');
    expect(subtasks[0].done).toBe(true);
  });

  it('8. Export and Import Rocks data', async () => {
    // Seed
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    }) as any, env);

    // Export
    const expReq = new Request('http://localhost/api/workspaces/ws_main/rocks/export?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    });
    const expRes = await app.fetch(expReq as any, env);
    expect(expRes.status).toBe(200);
    const exported = (await expRes.json()) as any;
    const initialCount = exported.rocks.length;
    expect(initialCount).toBeGreaterThanOrEqual(6);

    // Modify and Import
    exported.rocks.push({
      id: 'rock_custom_imp',
      title: 'Imported Enterprise Goal',
      type: 'company',
      status: 'on_track',
      ownerName: 'Vlad',
      team: 'Leadership team',
      teamBadge: 'LT',
      dueDate: '2026-03-31',
      quarter: 'Q1 2026',
      milestones: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const impReq = new Request('http://localhost/api/workspaces/ws_main/rocks/import', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify(exported)
    });
    const impRes = await app.fetch(impReq as any, env);
    expect(impRes.status).toBe(200);
    const impBody = (await impRes.json()) as any;
    expect(impBody.success).toBe(true);
    expect(impBody.data.rocks.length).toBe(initialCount + 1);
  });

  it('9. DELETE /api/workspaces/:ws/rocks/items/:id deletes rock', async () => {
    // Seed
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    }) as any, env);

    const delReq = new Request('http://localhost/api/workspaces/ws_main/rocks/items/rock_pm', {
      method: 'DELETE',
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      }
    });

    const delRes = await app.fetch(delReq as any, env);
    expect(delRes.status).toBe(200);

    // Verify gone
    const checkReq = new Request('http://localhost/api/workspaces/ws_main/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    });
    const checkRes = await app.fetch(checkReq as any, env);
    const checkBody = (await checkRes.json()) as any;
    expect(checkBody.data.rocks.find((r: any) => r.id === 'rock_pm')).toBeUndefined();
  });

  it('10. Default data isolation across workspaces: modifying one workspace does not pollute other workspaces', async () => {
    // Add new rock to ws_alpha
    await app.fetch(new Request('http://localhost/api/workspaces/ws_alpha/rocks/items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        title: 'Alpha Unique Rock'
      })
    }) as any, env);

    // Fetch fresh ws_beta - should not contain Alpha Unique Rock and should have the initial seed
    const betaRes = await app.fetch(new Request('http://localhost/api/workspaces/ws_beta/rocks?teamId=leadership', {
      headers: { 'x-user-id': 'usr_founder_vollko', 'x-user-email': 'founder@vollko.example' }
    }) as any, env);
    const betaBody = (await betaRes.json()) as any;
    expect(betaBody.data.rocks.length).toBe(6);
    expect(betaBody.data.rocks.some((r: any) => r.title === 'Alpha Unique Rock')).toBe(false);
  });

  it('11. Quote & special character resilience in rock titles and drop-to-issues', async () => {
    const specialTitle = "Scale Client's Enterprise & O'Reilly Partners' Platform";
    const specialDesc = "Verify that apostrophes and ampersands don't break JSON or SQL storage";

    const createReq = new Request('http://localhost/api/workspaces/ws_main/rocks/items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        title: specialTitle,
        description: specialDesc,
        status: 'off_track',
        type: 'company',
        milestones: [
          { title: "Review partner's API specs", status: 'completed' },
          { title: "Sign client's SLA agreement", status: 'pending' },
        ],
      }),
    });

    const createRes = await app.fetch(createReq as any, env);
    expect(createRes.status).toBe(200);
    const body = (await createRes.json()) as any;
    expect(body.data.title).toBe(specialTitle);

    // Drop to issues
    const dropReq = new Request(`http://localhost/api/workspaces/ws_main/rocks/items/${body.data.id}/drop-to-issues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        termType: 'short_term',
        priority: 'high',
        title: `Issue: ${specialTitle}`,
      }),
    });
    const dropRes = await app.fetch(dropReq as any, env);
    expect(dropRes.status).toBe(200);
    const dropBody = (await dropRes.json()) as any;
    expect(dropBody.success).toBe(true);
    expect(dropBody.issue.title).toContain("Client's Enterprise");
  });

  it('11. Departmental Team Switching: returns distinct rocks for all 5 canonical teams', async () => {
    const teams = [
      { id: 'leadership', badge: 'LT', expectedRock: 'Complete CRM implementation and team training' },
      { id: 'engineering', badge: 'ENG', expectedRock: 'Achieve 99.99% Edge Platform Uptime SLA' },
      { id: 'marketing', badge: 'MKT', expectedRock: 'Scale Inbound Organic Pipeline to 10,000 MQLs/month' },
      { id: 'sales', badge: 'REV', expectedRock: 'Deliver $3.2M Closed-Won Enterprise ARR in Q1' },
      { id: 'operations', badge: 'OPS', expectedRock: 'Maintain 90+ Employee eNPS and Zero Regrettable Attrition' }
    ];

    for (const t of teams) {
      const req = new Request(`http://localhost/api/workspaces/ws_teams_test/rocks?teamId=${t.id}`, {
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
      const titles = body.data.rocks.map((r: any) => r.title);
      expect(titles).toContain(t.expectedRock);
    }
  });
});
