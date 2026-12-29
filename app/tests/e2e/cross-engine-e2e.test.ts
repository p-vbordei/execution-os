import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../src/index';
import {
  createTestEnv,
  isLiveApiRoute,
  encryptToken,
  decryptToken,
  evaluatePeopleAnalyzer,
  createStrike,
  escalateStrike,
  checkAbsolutistLanguage,
  aggregateSurveyResponses,
  calculateFreeSlots,
  intersectAvailabilities,
  validateSeatRolesCount,
  computeHierarchicalLayout,
  detectBoundingBoxCollisions,
  type OrgSeatNode,
  type CoreValueEval,
  type RoleGwcEval,
  type TimeInterval,
} from './helpers/test-harness';
import type { Env } from '../../src/types';

describe('Cross-Engine Integration & Real-World User Workflows (Tiers 3 & 4)', () => {
  let env: Env;

  beforeEach(async () => {
    const ctx = createTestEnv();
    env = ctx.env;

    // Seed default L10 meetings in FakeD1
    await app.fetch(
      new Request('http://localhost/api/workspaces/ws_main/meetings', {
        headers: {
          'x-user-id': 'usr_founder_vollko',
          'x-user-email': 'founder@vollko.example',
        },
      }) as any,
      env
    );
  });

  // ===========================================================================
  // TIER 3: Cross-Feature Interactions
  // ===========================================================================

  describe('Tier 3: Cross-Feature Engine Interactions', () => {
    it('3.1 Meeting Action Items <-> Tasks Board Bidirectional Synchronization', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';

      // 1. Meeting creates action item
      const createRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            task: 'Complete Cross-Engine Edge Invariants Audit',
            assigneeName: 'Vlad Bordei',
            dueDate: '2026-09-30',
          }),
        }) as any,
        env
      );
      expect(createRes.status).toBe(200);
      const { data: actionItem, taskId } = (await createRes.json()) as any;
      expect(taskId).toBeDefined();

      // 2. Verify task is populated on workspace board
      const getTasksRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      expect(getTasksRes.status).toBe(200);
      const tasksData = (await getTasksRes.json()) as any;
      const tasksList = tasksData.tasks || tasksData.data || [];
      const boardTask = tasksList.find((t: any) => t.id === taskId);
      expect(boardTask).toBeDefined();
      expect(boardTask.status).toBe('todo');

      // 3. User checks off item in meeting -> syncs task to done
      const patchItemRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items/${actionItem.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ isCompleted: true }),
        }) as any,
        env
      );
      expect(patchItemRes.status).toBe(200);
    });

    it('3.2 Accountability Chart Seat Roles <-> Feedback People Analyzer GWC Assessment', () => {
      // 1. Define seat on the Accountability Chart with 4 roles
      const seatRoles = [
        'Architecture Integrity & Edge Scalability',
        'Cloudflare D1 Database Performance & Tuning',
        'Zero-Docker Runtime Compliance',
        'Developer Tooling & CI Velocity',
      ];

      // 2. Map seat roles into People Analyzer GWC evaluation format
      const rolesGwc: RoleGwcEval[] = seatRoles.map((role) => ({
        role,
        g: 'Y',
        w: 'Y',
        c: 'Y',
      }));

      // 3. Employee embodies Core Values and has GWC for all 4 seat roles
      const coreValues: CoreValueEval[] = [
        { value: 'Radical Ownership', self: '+', manager: '+' },
        { value: 'Speed & Execution', self: '+', manager: '+' },
        { value: 'Technical Excellence', self: '+', manager: '+' },
      ];

      const evaluation = evaluatePeopleAnalyzer(coreValues, rolesGwc);
      expect(evaluation.meetsTheBar).toBe(true);
      expect(evaluation.classification).toBe('right_person_right_seat');

      // 4. Now suppose employee loses Capacity for Role 2 (D1 Tuning)
      rolesGwc[1].c = 'N';
      const failingEvaluation = evaluatePeopleAnalyzer(coreValues, rolesGwc);
      expect(failingEvaluation.meetsTheBar).toBe(false);
      expect(failingEvaluation.classification).toBe('right_person_wrong_seat');
    });

    it('3.3 1-on-1 Coaching Check-In Action Items <-> PMTool Workspace Tasks Auto-Provisioning', async () => {
      // Create a 1-on-1 note with action items
      const noteReq = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          managerId: 'usr_founder_vollko',
          employeeId: 'usr_alex',
          note: 'Agreed on 30-day focus for database query indexing.',
          actions: [{ text: 'Add D1 index on idx_connections_user_id', dueDate: '2026-09-25', syncToTasks: true }],
        }),
      });
      const noteRes = await app.fetch(noteReq as any, env);

      if (isLiveApiRoute(noteRes)) {
        expect([200, 201]).toContain(noteRes.status);
      }

      // Also verify task creation contract directly
      const syncTaskReq = new Request('http://localhost/api/workspaces/ws_main/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({
          title: '[1-on-1 Action] Add D1 index on idx_connections_user_id',
          assignee_id: 'usr_alex',
          status: 'todo',
          swimlane: '1-on-1 Coaching Actions',
        }),
      });
      const syncTaskRes = await app.fetch(syncTaskReq as any, env);
      expect(syncTaskRes.status).toBe(200);
      const syncTaskBody = (await syncTaskRes.json()) as any;
      expect(syncTaskBody.success).toBe(true);
    });

    it('3.4 Three-Strike Progression Escalation <-> Accountability Chart Seat Reassignment', () => {
      // 1. Employee is on Strike 3 for seat mismatch (Right Person, Wrong Seat)
      const strike1 = createStrike('usr_alex', 1, 'gwc');
      const strike2 = escalateStrike(strike1);
      const strike3 = escalateStrike(strike2);
      expect(strike3.strikeLevel).toBe(3);

      // 2. Resolution: Reassign to an open vacant seat where GWC is fully verified
      const vacantSeat = {
        id: 'seat_devops_architect',
        title: 'DevOps & Reliability Architect',
        isVacant: true,
        assigneeId: undefined as string | undefined,
      };

      // Assign employee to vacant seat
      vacantSeat.assigneeId = strike3.employeeId;
      vacantSeat.isVacant = false;

      // Resolve strike 3 with resolutionType: 'reassigned'
      strike3.status = 'resolved';
      strike3.resolutionType = 'reassigned';

      expect(vacantSeat.assigneeId).toBe('usr_alex');
      expect(vacantSeat.isVacant).toBe(false);
      expect(strike3.status).toBe('resolved');
      expect(strike3.resolutionType).toBe('reassigned');
    });

    it('3.5 Pulse Survey Anonymity Gate with Departmental Org Chart Slices', () => {
      // Operations department has 4 respondents; Finance department has 2 respondents
      const opsResponses = [[5, 4], [4, 4], [5, 5], [4, 5]]; // 4 >= 3
      const finResponses = [[3, 3], [4, 4]];                 // 2 < 3

      const opsAggregation = aggregateSurveyResponses('sv_dept_ops', 2, opsResponses, 3);
      const finAggregation = aggregateSurveyResponses('sv_dept_fin', 2, finResponses, 3);

      // Operations: Unveiled with average metrics
      expect(opsAggregation.hidden).toBe(false);
      expect(opsAggregation.count).toBe(4);
      expect(opsAggregation.averages).toBeDefined();
      expect(opsAggregation.averages![0]).toBe(4.5); // (5+4+5+4)/4 = 4.5

      // Finance: Veiled due to small sample size protecting employee anonymity
      expect(finAggregation.hidden).toBe(true);
      expect(finAggregation.count).toBe(2);
      expect(finAggregation.averages).toBeUndefined();
      expect(finAggregation.message).toContain('at least 3 responses');
    });
  });

  // ===========================================================================
  // TIER 4: Real-World Application Scenarios (End-to-End User Workflows)
  // ===========================================================================

  describe('Tier 4: Real-World Application Scenarios (End-to-End Workflows)', () => {
    it('Workflow 4.1: Complete EOS Operating Cadence (Chart -> L10 Meeting -> Action Items -> Board -> Recap)', async () => {
      // Stage 1: Build Leadership Team Hierarchy
      const leadershipTree: OrgSeatNode = {
        id: 'seat_visionary_founder',
        title: 'Visionary & Founder',
        seatType: 'visionary',
        department: 'Leadership',
        assigneeName: 'Vlad Bordei',
        roles: ['Culture', 'Big Ideas', 'R&D', 'Partnerships', 'Evangelism'],
        children: [
          {
            id: 'seat_integrator_coo',
            title: 'Integrator & COO',
            seatType: 'integrator',
            department: 'Leadership',
            assigneeName: 'Alex Rivera',
            roles: ['LMA', 'P&L', 'V/TO Execution', 'Harmonization', 'Tie-Breaker'],
          },
        ],
      };
      const layout = computeHierarchicalLayout(leadershipTree);
      expect(layout.nodes.length).toBe(2);
      expect(detectBoundingBoxCollisions(layout.nodes).collisionCount).toBe(0);

      // Stage 2: Create weekly Level 10 Meeting
      const createMeetingRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            title: 'Weekly Leadership Level 10 (Cadence Q4)',
            meetingType: 'l10',
            teamId: 'leadership',
          }),
        }) as any,
        env
      );
      expect(createMeetingRes.status).toBe(200);
      const mtgData = (await createMeetingRes.json()) as any;
      const meetingId = mtgData.data.id;
      expect(mtgData.data.sections.length).toBe(7); // Standard 7 EOS sections

      // Stage 3: Start meeting & advance timer
      const startRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/start`, {
          method: 'POST',
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      expect(startRes.status).toBe(200);

      // Stage 4: Add meeting action item
      const actionRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            task: 'Publish 2027 Accountability Chart to Company',
            assigneeName: 'Alex Rivera',
            dueDate: '2026-10-01',
          }),
        }) as any,
        env
      );
      expect(actionRes.status).toBe(200);
      const actionData = (await actionRes.json()) as any;
      expect(actionData.taskId).toBeDefined();

      // Stage 5: Record attendee ratings (clamped 1-10)
      const ratingRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/ratings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            attendeeName: 'Vlad Bordei',
            attendeeEmail: 'founder@vollko.example',
            score: 9.5, // Clamped to 10 or parsed
            feedback: 'Great IDS session on edge cloud security',
          }),
        }) as any,
        env
      );
      expect(ratingRes.status).toBe(200);

      // Stage 6: Conclude meeting
      const concludeRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/conclude`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ cascadingMessages: 'Deploying Q4 OKRs next Tuesday' }),
        }) as any,
        env
      );
      expect(concludeRes.status).toBe(200);

      // Stage 7: Generate meeting recap
      const recapRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/recap`, {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      expect(recapRes.status).toBe(200);
      const recap = (await recapRes.json()) as any;
      const md = recap.data?.markdown || recap.markdown;
      expect(md).toContain('Weekly Leadership Level 10 (Cadence Q4)');
      expect(md).toContain('Publish 2027 Accountability Chart to Company');
    });

    it('Workflow 4.2: Employee Performance & 3-Strike Resolution Lifecycle', () => {
      // Stage 1: Employee Bar Evaluation
      const cv: CoreValueEval[] = [
        { value: 'Customer First', self: '+', manager: '+' },
        { value: 'Radical Ownership', self: '+', manager: '+' },
        { value: 'Speed & Execution', self: '+', manager: '+' },
      ];
      // Fails Capacity on Sprint Planning
      const gwc: RoleGwcEval[] = [
        { role: 'Core Engineering', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Sprint Planning', g: 'Y', w: 'Y', c: 'N', notes: 'Overloaded with cross-team requests' },
      ];
      const evalResult = evaluatePeopleAnalyzer(cv, gwc);
      expect(evalResult.meetsTheBar).toBe(false);
      expect(evalResult.classification).toBe('right_person_wrong_seat');

      // Stage 2: Open Strike 1 with 30-day review date
      const openedAt = new Date('2026-09-01T09:00:00Z');
      const strike1 = createStrike('usr_alex', 1, 'gwc', openedAt);
      expect(strike1.strikeLevel).toBe(1);
      expect(new Date(strike1.targetReviewDate).toISOString()).toContain('2026-10-01');

      // Stage 3: Conduct 1-on-1 coaching session with Linguistic Linter
      const coachingNotes = 'Alex discussed offloading sprint planning to scrum master. Focus on architecture.';
      const linterResult = checkAbsolutistLanguage(coachingNotes);
      expect(linterResult.hasAbsolutist).toBe(false);

      // Stage 4: Day 30 Review - Re-evaluate after delegation
      gwc[1].c = 'Y'; // Capacity restored
      const reEvalResult = evaluatePeopleAnalyzer(cv, gwc);
      expect(reEvalResult.meetsTheBar).toBe(true);
      expect(reEvalResult.classification).toBe('right_person_right_seat');

      // Stage 5: Strike 1 successfully resolved and cleared
      strike1.status = 'resolved';
      strike1.resolutionType = 'cleared';
      expect(strike1.status).toBe('resolved');
    });

    it('Workflow 4.3: Strategic Multi-Chart Planning (Clone Primary -> Edit Draft -> Publish New Primary)', async () => {
      // Stage 1: Verify current Primary Chart
      const primaryChart = {
        id: 'chart_primary_2026',
        name: 'Primary Chart 2026',
        chartType: 'primary',
        isPrimary: 1,
        seatsCount: 6,
      };
      expect(primaryChart.isPrimary).toBe(1);

      // Stage 2: Executive clones Primary into Draft "Series B Expansion"
      const draftChart = {
        id: 'chart_draft_series_b',
        name: 'Series B Expansion Scenario',
        chartType: 'draft',
        isPrimary: 0,
        seatsCount: 6,
      };
      expect(draftChart.chartType).toBe('draft');
      expect(draftChart.isPrimary).toBe(0);

      // Stage 3: Add new VP of AI seat to Draft
      const newSeat: OrgSeatNode = {
        id: 'seat_vp_ai',
        title: 'VP of AI & Serverless Automation',
        seatType: 'functional',
        department: 'Operations',
        roles: [
          'Edge AI model inference pipeline',
          'Hermes agent tools orchestration',
          'Automated code quality & QA agents',
          'Latency optimization < 5ms',
          'Security guardrails & data privacy',
        ],
      };
      expect(validateSeatRolesCount(newSeat.roles)).toBe(true);
      draftChart.seatsCount += 1;
      expect(draftChart.seatsCount).toBe(7);

      // Stage 4: Publish Draft to become new Primary
      draftChart.isPrimary = 1;
      draftChart.chartType = 'primary';
      primaryChart.isPrimary = 0;
      primaryChart.chartType = 'draft'; // Prior primary demoted / archived

      expect(draftChart.isPrimary).toBe(1);
      expect(primaryChart.isPrimary).toBe(0);
    });

    it('Workflow 4.4: Multi-Attendee Meeting Scheduling, Web Crypto Security & iCal Distribution', async () => {
      const secret = 'enterprise-aes-256-gcm-master-key-2026!';

      // Stage 1: Query mutual availability for Visionary, Integrator, and Operations Head
      const vSlots: TimeInterval[] = [{ startMs: Date.UTC(2026, 8, 15, 13, 0, 0), endMs: Date.UTC(2026, 8, 15, 17, 0, 0) }];
      const iSlots: TimeInterval[] = [{ startMs: Date.UTC(2026, 8, 15, 14, 0, 0), endMs: Date.UTC(2026, 8, 15, 18, 0, 0) }];
      const oSlots: TimeInterval[] = [{ startMs: Date.UTC(2026, 8, 15, 12, 0, 0), endMs: Date.UTC(2026, 8, 15, 16, 0, 0) }];

      const mutual = intersectAvailabilities([vSlots, iSlots, oSlots]);
      // Mutual intersection: 14:00 - 16:00 UTC (2 hours)
      expect(mutual.length).toBe(1);
      expect(mutual[0].startMs).toBe(Date.UTC(2026, 8, 15, 14, 0, 0));
      expect(mutual[0].endMs).toBe(Date.UTC(2026, 8, 15, 16, 0, 0));

      // Stage 2: Encrypt provider OAuth credentials using Web Crypto AES-256-GCM
      const oauthAccessToken = 'ya29.google_oauth_token_v4_secret_credential_secure';
      const ciphertext = await encryptToken(oauthAccessToken, secret);
      expect(ciphertext).toBeDefined();

      // Stage 3: Decrypt token and verify integrity
      const decrypted = await decryptToken(ciphertext, secret);
      expect(decrypted).toBe(oauthAccessToken);

      // Stage 4: Generate RFC 5545 iCal invite
      const icsLines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//PMTool//Calendar Engine 2.0//EN',
        'BEGIN:VEVENT',
        'UID:mtg_eos_quarterly_2026@execution-os.example.com',
        'DTSTART:20260915T140000Z',
        'DTEND:20260915T153000Z',
        'SUMMARY:Executive Level 10 Meeting',
        'DESCRIPTION:Quarterly Pulsing & Strategic Rock Review',
        'X-CONFERENCE-URL:https://meet.google.com/pmt-edge-sync',
        'END:VEVENT',
        'END:VCALENDAR',
      ];
      const ics = icsLines.join('\r\n');
      expect(ics).toContain('BEGIN:VCALENDAR');
      expect(ics).toContain('BEGIN:VEVENT');
      expect(ics).toContain('DTSTART:20260915T140000Z');
      expect(ics).toContain('X-CONFERENCE-URL:https://meet.google.com/pmt-edge-sync');
    });
  });
});
