import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { FakeD1Database } from '../fakes/fake-d1';
import { FakeR2Bucket } from '../fakes/fake-r2';
import { FakeDurableObjectNamespace } from '../fakes/fake-do';
import type { Env } from '../src/types';

describe('Level 10 Meetings Engine (EOS Weekly Pulse, IDS & Calendar Sync)', () => {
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

  it('1. GET /api/workspaces/:ws/meetings returns seeded Level 10 meetings with 7 EOS sections', async () => {
    const req = new Request('http://localhost/api/workspaces/ws_main/meetings', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThanOrEqual(2);

    const upcoming = body.data.find((m: any) => m.id === 'mtg_l10_upcoming_ws_main_leadership');
    expect(upcoming).toBeDefined();
    expect(upcoming.meetingType).toBe('l10');
    expect(upcoming.sections.length).toBe(7);

    // Verify 7 standard EOS L10 sections and allocated minutes (90m total)
    const sectionTitles = upcoming.sections.map((s: any) => s.title);
    expect(sectionTitles[0]).toContain('Good News / Segue');
    expect(upcoming.sections[0].allocatedMinutes).toBe(5);

    expect(sectionTitles[1]).toContain('Scorecard Review');
    expect(upcoming.sections[1].allocatedMinutes).toBe(5);

    expect(sectionTitles[2]).toContain('Rock Review');
    expect(upcoming.sections[2].allocatedMinutes).toBe(5);

    expect(sectionTitles[3]).toContain('Customer & Team Headlines');
    expect(upcoming.sections[3].allocatedMinutes).toBe(5);

    expect(sectionTitles[4]).toContain('To-Do List Review');
    expect(upcoming.sections[4].allocatedMinutes).toBe(5);

    expect(sectionTitles[5]).toContain('IDS (Identify, Discuss, Solve)');
    expect(upcoming.sections[5].allocatedMinutes).toBe(60);

    expect(sectionTitles[6]).toContain('Conclude');
    expect(upcoming.sections[6].allocatedMinutes).toBe(5);

    const totalMinutes = upcoming.sections.reduce((acc: number, s: any) => acc + s.allocatedMinutes, 0);
    expect(totalMinutes).toBe(90);

    // Verify all 4 cadences exist in default seeded meetings
    const cadences = new Set(body.data.map((m: any) => m.meetingType));
    expect(cadences.has('l10')).toBe(true);
    expect(cadences.has('quarterly_pulsing')).toBe(true);
    expect(cadences.has('one_on_one')).toBe(true);
    expect(cadences.has('standup')).toBe(true);
  });

  it('2. POST /api/workspaces/:ws/meetings creates a new Level 10 meeting', async () => {
    const payload = {
      title: 'Q1 Strategic Alignment & L10 Pulse',
      meetingType: 'l10',
      teamId: 'leadership',
      scheduledAt: '2026-03-24T09:00:00Z',
    };

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify(payload),
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.id).toMatch(/^mtg_/);
    expect(body.data.title).toBe(payload.title);
    expect(body.data.status).toBe('planned');
    expect(body.data.sections.length).toBe(7);
  });

  it('3. GET /api/workspaces/:ws/meetings/:id retrieves a single meeting record', async () => {
    // Seed first
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.id).toBe('mtg_l10_upcoming_ws_main_leadership');
    expect(body.data.actionItems.length).toBeGreaterThanOrEqual(1);
  });

  it('4. POST /:id/start transitions meeting to in_progress and records start timestamp', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/start', {
      method: 'POST',
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('in_progress');
    expect(body.data.startedAt).toBeDefined();
    expect(body.data.sections[0].startedAt).toBeDefined();
  });

  it('5. POST /:id/advance-section advances meeting section and saves section notes', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/advance-section', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        nextSectionIndex: 1,
        notes: 'Great segue! Personal wins: Alex moved into new house. Professional wins: Closed Enterprise Deal.',
      }),
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.currentSectionIndex).toBe(1);
    expect(body.data.sections[0].isCompleted).toBe(true);
    expect(body.data.sections[0].notes).toContain('Great segue!');
  });

  it('6. POST /:id/action-items creates an action item and synchronizes to PMTool tasks table', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const payload = {
      task: 'Benchmark D1 read throughput during peak EU traffic',
      assigneeName: 'Alex',
      assigneeEmail: 'alex@vollko.example',
      dueDate: '2026-03-28',
    };

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/action-items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify(payload),
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.task).toContain('Benchmark D1 read throughput');
    expect(body.data.assigneeName).toBe('Alex');

    // Verify task was inserted into PMTool tasks table
    const taskReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });
    const taskRes = await app.fetch(taskReq as any, env);
    const taskBody = (await taskRes.json()) as any;
    const syncedTask = taskBody.tasks.find((t: any) => t.title.includes('Benchmark D1 read throughput'));
    expect(syncedTask).toBeDefined();
    expect(syncedTask.swimlane).toBe('Level 10 Action Items');
    expect(syncedTask.tags).toContain('l10-meeting');
  });

  it('7. PATCH /:id/action-items/:actId toggles action item completion status', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/action-items/act_seed_1', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({ isCompleted: true }),
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.isCompleted).toBe(true);
  });

  it('8. POST /:id/ratings records meeting ratings and calculates live average rating', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const ratingsToAdd = [
      { userName: 'Vlad', userEmail: 'founder@vollko.example', rating: 10, feedback: 'Great focus on resolving the rate limit issue.' },
      { userName: 'Sylvia', userEmail: 'sylvia@vollko.example', rating: 9, feedback: 'Productive 60m IDS.' },
      { userName: 'Elena', userEmail: 'elena@vollko.example', rating: 8, feedback: 'Good energy, started right on time.' },
    ];

    for (const r of ratingsToAdd) {
      const res = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/ratings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_founder_vollko',
            'x-user-email': 'founder@vollko.example',
          },
          body: JSON.stringify(r),
        }) as any,
        env
      );
      expect(res.status).toBe(200);
    }

    const checkRes = await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership') as any, env);
    const checkBody = (await checkRes.json()) as any;
    expect(checkBody.data.ratings.length).toBe(3);
    // (10 + 9 + 8) / 3 = 9.0
    expect(checkBody.data.averageRating).toBe(9);
  });

  it('9. POST /:id/conclude finalizes meeting and saves cascading messages', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/conclude', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        notes: 'Meeting concluded on time with 3 key problems resolved.',
        cascadingMessages: 'Inform DevOps of new rate-limit policy; notify Client Success of CRM rollout.',
      }),
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('completed');
    expect(body.data.completedAt).toBeDefined();
    expect(body.data.cascadingMessages).toContain('Inform DevOps');
  });

  it('10. GET /:id/recap returns comprehensive Markdown and HTML email summary', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_past_ws_main_leadership/recap', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.markdown).toContain('# Meeting Recap:');
    expect(body.data.markdown).toContain('Average Rating');
    expect(body.data.markdown).toContain('Action Items');

    expect(body.data.html).toContain('Meeting Recap:');
    expect(body.data.html).toContain('Action Items (To-Dos)');
    expect(body.data.averageRating).toBe(9.3);
  });

  it('11. GET /:id/ics generates valid RFC 5545 iCalendar file', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/ics', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/calendar');
    expect(res.headers.get('Content-Disposition')).toContain('attachment; filename="mtg_l10_upcoming_ws_main_leadership.ics"');

    const icsText = await res.text();
    expect(icsText).toContain('BEGIN:VCALENDAR');
    expect(icsText).toContain('VERSION:2.0');
    expect(icsText).toContain('PRODID:-//PMTool//Level 10 Meeting Engine//EN');
    expect(icsText).toContain('BEGIN:VEVENT');
    expect(icsText).toContain('SUMMARY:Weekly Leadership Level 10 Meeting');
    expect(icsText).toContain('RRULE:FREQ=WEEKLY;BYDAY=TU');
    expect(icsText).toContain('END:VEVENT');
    expect(icsText).toContain('END:VCALENDAR');
  });

  it('12. DELETE /:id deletes meeting record', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership', {
      method: 'DELETE',
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const checkReq = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership');
    const checkRes = await app.fetch(checkReq as any, env);
    expect(checkRes.status).toBe(404);
  });

  it('13. GET /:id/recap handles unrated meetings gracefully without NaN or errors', async () => {
    await app.fetch(new Request('http://localhost/api/workspaces/ws_main/meetings') as any, env);

    const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/recap', {
      headers: {
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
    });

    const res = await app.fetch(req as any, env);
    expect(res.status).toBe(200);

    const body = (await res.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.averageRating).toBeUndefined();
    expect(body.data.html).toContain('N/A');
    expect(body.data.markdown).not.toContain('NaN');
  });

  it('14. Meeting persistence saves created_at timestamp and supports custom scheduled dates', async () => {
    const scheduled = '2026-04-14T10:00:00.000Z';
    const createReq = new Request('http://localhost/api/workspaces/ws_main/meetings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        title: 'Future Quarterly Strategic Session',
        meetingType: 'quarterly_pulsing',
        teamId: 'leadership',
        scheduledAt: scheduled,
      }),
    });

    const createRes = await app.fetch(createReq as any, env);
    expect(createRes.status).toBe(200);
    const body = (await createRes.json()) as any;
    expect(body.success).toBe(true);
    expect(body.data.scheduledAt).toBe(scheduled);
    expect(body.record.created_at).toBeDefined();

    // Verify retrieval
    const getReq = new Request(`http://localhost/api/workspaces/ws_main/meetings/${body.data.id}`);
    const getRes = await app.fetch(getReq as any, env);
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as any;
    expect(getBody.data.title).toBe('Future Quarterly Strategic Session');
  });

  it('15. Multi-team workspace filtering and response schemas for action items and ratings', async () => {
    // Create an engineering meeting
    const engReq = new Request('http://localhost/api/workspaces/ws_main/meetings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        title: 'Engineering Deep Dive Sync',
        meetingType: 'level_10',
        teamId: 'engineering',
        scheduledAt: '2026-03-25T14:00:00.000Z',
      }),
    });
    const engRes = await app.fetch(engReq as any, env);
    expect(engRes.status).toBe(200);
    const engData = ((await engRes.json()) as any).data;

    // 1. Workspace-wide fetch with no teamId specified should return both leadership and engineering meetings
    const allReq = new Request('http://localhost/api/workspaces/ws_main/meetings');
    const allRes = await app.fetch(allReq as any, env);
    expect(allRes.status).toBe(200);
    const allBody = (await allRes.json()) as any;
    const teamIds = allBody.data.map((m: any) => m.teamId);
    expect(teamIds).toContain('engineering');

    // 2. Fetch with teamId=all should return both
    const allExplicitReq = new Request('http://localhost/api/workspaces/ws_main/meetings?teamId=all');
    const allExplicitRes = await app.fetch(allExplicitReq as any, env);
    expect(allExplicitRes.status).toBe(200);
    const allExplicitBody = (await allExplicitRes.json()) as any;
    const allExplicitTeams = allExplicitBody.data.map((m: any) => m.teamId);
    expect(allExplicitTeams).toContain('engineering');

    // 3. Fetch with teamId=engineering should ONLY return engineering meetings
    const engFilterReq = new Request('http://localhost/api/workspaces/ws_main/meetings?teamId=engineering');
    const engFilterRes = await app.fetch(engFilterReq as any, env);
    expect(engFilterRes.status).toBe(200);
    const engFilterBody = (await engFilterRes.json()) as any;
    expect(engFilterBody.data.length).toBeGreaterThan(0);
    expect(engFilterBody.data.every((m: any) => m.teamId === 'engineering')).toBe(true);

    // 4. Action item creation returns both item object in data and the full actionItems array
    const actReq = new Request(`http://localhost/api/workspaces/ws_main/meetings/${engData.id}/action-items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        task: 'Implement multi-tenant SQLite connection pooling',
        assigneeName: 'Alex',
        assigneeEmail: 'alex@vollko.example',
        dueDate: '2026-03-30',
      }),
    });
    const actRes = await app.fetch(actReq as any, env);
    expect(actRes.status).toBe(200);
    const actBody = (await actRes.json()) as any;
    expect(actBody.success).toBe(true);
    expect(actBody.data.task).toBe('Implement multi-tenant SQLite connection pooling');
    expect(Array.isArray(actBody.actionItems)).toBe(true);
    expect(actBody.actionItems.length).toBeGreaterThan(0);

    // 5. Rating submission returns averageRating at the top level
    const rateReq = new Request(`http://localhost/api/workspaces/ws_main/meetings/${engData.id}/ratings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        userName: 'Alex',
        userEmail: 'alex@vollko.example',
        rating: 9,
        feedback: 'Very thorough architectural discussion.',
      }),
    });
    const rateRes = await app.fetch(rateReq as any, env);
    expect(rateRes.status).toBe(200);
    const rateBody = (await rateRes.json()) as any;
    expect(rateBody.success).toBe(true);
    expect(rateBody.averageRating).toBe(9);
    expect(rateBody.data.rating).toBe(9);
  });

  it('15. IDS Issues Persistence: verifies PUT ids-issues real-time sync, conclude persistence, and recap output', async () => {
    const meetingId = 'mtg_l10_upcoming_ws_main_leadership';

    // 1. Check seeded IDS issues
    const getReq = new Request('http://localhost/api/workspaces/ws_main/meetings');
    const getRes = await app.fetch(getReq as any, env);
    const getBody = (await getRes.json()) as any;
    const meeting = getBody.data.find((m: any) => m.id === meetingId);
    expect(meeting).toBeDefined();
    expect(Array.isArray(meeting.idsIssues)).toBe(true);
    expect(meeting.idsIssues.length).toBeGreaterThanOrEqual(2);
    expect(meeting.idsIssues[0].text).toContain('Enterprise API rate limits');

    // 2. Real-time update of IDS issues via PUT /ids-issues
    const putReq = new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ids-issues`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        idsIssues: [
          { text: 'Enterprise API rate limits spiking during EU peak hours', isSolved: true },
          { text: 'Customer onboarding conversion dropped 4% this sprint', isSolved: false },
          { text: 'New IDS Issue: Database connection pooling optimization', isSolved: false, owner: 'Alex' },
        ],
      }),
    });
    const putRes = await app.fetch(putReq as any, env);
    expect(putRes.status).toBe(200);
    const putBody = (await putRes.json()) as any;
    expect(putBody.success).toBe(true);
    expect(putBody.idsIssues.length).toBe(3);
    expect(putBody.idsIssues[0].isSolved).toBe(true);

    // 3. Conclude meeting with updated IDS issues
    const concludeReq = new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/conclude`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': 'usr_founder_vollko',
        'x-user-email': 'founder@vollko.example',
      },
      body: JSON.stringify({
        notes: 'Level 10 meeting concluded successfully.',
        cascadingMessages: 'Share API rate limit resolution with engineering leads.',
        idsIssues: [
          { text: 'Enterprise API rate limits spiking during EU peak hours', isSolved: true },
          { text: 'Customer onboarding conversion dropped 4% this sprint', isSolved: true },
          { text: 'New IDS Issue: Database connection pooling optimization', isSolved: false, owner: 'Alex' },
        ],
      }),
    });
    const concludeRes = await app.fetch(concludeReq as any, env);
    expect(concludeRes.status).toBe(200);
    const concludeBody = (await concludeRes.json()) as any;
    expect(concludeBody.success).toBe(true);
    expect(concludeBody.data.status).toBe('completed');
    expect(concludeBody.data.idsIssues.length).toBe(3);
    expect(concludeBody.data.idsIssues[1].isSolved).toBe(true);

    // 4. Verify Recap contains IDS issues and Obsidian styling
    const recapReq = new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/recap`);
    const recapRes = await app.fetch(recapReq as any, env);
    expect(recapRes.status).toBe(200);
    const recapBody = (await recapRes.json()) as any;
    expect(recapBody.success).toBe(true);
    expect(recapBody.data.markdown).toContain('## Issues Solved & Discussed (IDS)');
    expect(recapBody.data.markdown).toContain('[x] **Enterprise API rate limits spiking during EU peak hours** (Solved)');
    expect(recapBody.data.markdown).toContain('[ ] **New IDS Issue: Database connection pooling optimization** (Open)');
    expect(recapBody.data.html).toContain('Issues (IDS)');
    expect(recapBody.data.html).toContain('background:#08090a');
  });
});
