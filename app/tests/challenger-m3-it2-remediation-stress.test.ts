import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  FeedbackDbRepo,
  createStrike,
  escalateStrike,
  resolveStrike,
  DEFAULT_BAR_STANDARD,
  type PeopleAnalyzerEvaluation,
  type PeopleAnalyzerBar,
  type StrikeRecord,
  type OneOnOneNote,
  type PulseSurvey,
} from '../src/modules/feedback';
import { createTestEnv, isLiveApiRoute } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';
import type { D1Database } from '@cloudflare/workers-types';

describe('Milestone 3 Iteration 2 Challenger: Empirical Stress & Validation Suite', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // 1. D1 SQL & SCHEMA ALIGNMENT & MULTI-INSTANCE PERSISTENCE
  // ===========================================================================
  describe('1. D1 SQL & Schema Alignment across Independent Repositories', () => {
    it('verifies that two distinct FeedbackDbRepo instances on the same DB observe shared state across all 6 tables', async () => {
      const repoA = new FeedbackDbRepo(env.DB);
      const repoB = new FeedbackDbRepo(env.DB);

      // 1.1 Evaluations: Save via repoA, list and get via repoB
      const evalItem: PeopleAnalyzerEvaluation = {
        id: 'pa_multi_stress_1',
        workspaceId: 'ws_stress',
        teamId: 'ops',
        employeeId: 'usr_emp_stress',
        evaluatorId: 'usr_mgr_stress',
        quarter: 'Q2',
        year: 2026,
        coreValuesEval: [
          { value: 'Honesty', self: '+', manager: '+' },
          { value: 'Speed', self: '+', manager: '+' },
          { value: 'Focus', self: '+', manager: '+' },
        ],
        rolesGwcEval: [{ role: 'Lead', g: 'Y', w: 'Y', c: 'Y' }],
        rocksEval: [],
        plusCount: 3,
        plusMinusCount: 0,
        minusCount: 0,
        meetsCoreValues: true,
        meetsGwc: true,
        meetsTheBar: true,
        classification: 'right_person_right_seat',
        overallNotes: 'Rockstar performer',
        state: 'draft',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await repoA.saveEvaluation(evalItem);

      const fetchedByB = await repoB.getEvaluation('pa_multi_stress_1');
      expect(fetchedByB).toBeDefined();
      expect(fetchedByB?.id).toBe('pa_multi_stress_1');
      expect(fetchedByB?.employeeId).toBe('usr_emp_stress');
      expect(fetchedByB?.meetsTheBar).toBe(true);
      expect(fetchedByB?.state).toBe('draft');

      // Calibrate via repoB, verify repoA sees calibrated state
      const calibrated = await repoB.calibrateEvaluation('pa_multi_stress_1');
      expect(calibrated?.state).toBe('calibrated');

      const fetchedByA = await repoA.getEvaluation('pa_multi_stress_1');
      expect(fetchedByA?.state).toBe('calibrated');
      expect(fetchedByA?.calibratedAt).toBeDefined();

      // 1.2 Bar Standards: Save via repoB, read via repoA
      const barItem: PeopleAnalyzerBar = {
        id: 'bar_stress_ops',
        workspaceId: 'ws_stress',
        teamId: 'ops',
        minPlus: 5,
        maxPlusMinus: 0,
        maxMinus: 0,
        requireAllGwcYes: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await repoB.saveBarStandard(barItem);

      const barA = await repoA.getBarStandard('ws_stress', 'ops');
      expect(barA.minPlus).toBe(5);
      expect(barA.maxPlusMinus).toBe(0);
      expect(barA.requireAllGwcYes).toBe(true);

      // 1.3 Strikes: Save via repoA, update status via repoB, read via repoA
      const strikeItem: StrikeRecord = {
        id: 'strk_stress_1',
        workspaceId: 'ws_stress',
        employeeId: 'usr_emp_stress',
        managerId: 'usr_mgr_stress',
        strikeLevel: 1,
        reasonType: 'core_values',
        issueDescription: 'Missed team standups repeatedly',
        openedAt: new Date().toISOString(),
        targetReviewDate: new Date(Date.now() + 30 * 86400000).toISOString(),
        status: 'active',
        createdAt: new Date().toISOString(),
      };

      await repoA.saveStrike(strikeItem);

      const strikeB = await repoB.getStrike('strk_stress_1');
      expect(strikeB).toBeDefined();
      expect(strikeB?.status).toBe('active');

      await repoB.updateStrike('strk_stress_1', {
        status: 'resolved',
        resolutionType: 'cleared',
        resolutionNotes: 'Attendance flawless for 30 days',
        resolvedAt: new Date().toISOString(),
      });

      const updatedA = await repoA.getStrike('strk_stress_1');
      expect(updatedA?.status).toBe('resolved');
      expect(updatedA?.resolutionType).toBe('cleared');
      expect(updatedA?.resolutionNotes).toBe('Attendance flawless for 30 days');

      // 1.4 1-on-1 Notes: Save via repoA, list via repoB
      const noteItem: OneOnOneNote = {
        id: 'note_stress_1',
        workspaceId: 'ws_stress',
        managerId: 'usr_mgr_stress',
        employeeId: 'usr_emp_stress',
        meetingDate: '2026-09-13',
        conversationType: 'one_on_one',
        note: 'Sprint retrospective and career growth discussion',
        discussionPoints: ['Architecture', 'Mentorship'],
        actions: [{ id: 'act_1', text: 'Write technical spec', completed: false }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await repoA.saveOneOnOneNote(noteItem);

      const notesB = await repoB.listOneOnOneNotes('ws_stress', { employeeId: 'usr_emp_stress' });
      expect(notesB.length).toBe(1);
      expect(notesB[0].note).toContain('Sprint retrospective');
      expect(notesB[0].discussionPoints).toEqual(['Architecture', 'Mentorship']);

      // 1.5 Surveys and Responses: Save survey via repoB, save responses via repoA, query results via repoB
      const surveyItem: PulseSurvey = {
        id: 'sv_stress_inst_1',
        workspaceId: 'ws_stress',
        title: 'Team Morale Pulse',
        questions: ['Autonomy', 'Mastery', 'Purpose'],
        anonymityThreshold: 2,
        status: 'active',
        createdAt: new Date().toISOString(),
      };

      await repoB.saveSurvey(surveyItem);

      await repoA.saveSurveyResponse({
        id: 'resp_stress_1',
        surveyId: 'sv_stress_inst_1',
        answers: [5, 4, 3],
        submittedAt: new Date().toISOString(),
      });

      // At 1 response (threshold = 2), repoB must veil results
      const res1 = await repoB.getSurveyResults('sv_stress_inst_1');
      expect(res1.hidden).toBe(true);
      expect(res1.count).toBe(1);

      // Add 2nd response via repoA
      await repoA.saveSurveyResponse({
        id: 'resp_stress_2',
        surveyId: 'sv_stress_inst_1',
        answers: [3, 4, 5],
        submittedAt: new Date().toISOString(),
      });

      // At 2 responses, repoB must unveil exact averages
      const res2 = await repoB.getSurveyResults('sv_stress_inst_1');
      expect(res2.hidden).toBe(false);
      expect(res2.count).toBe(2);
      expect(res2.averages).toEqual([4.0, 4.0, 4.0]);
    });
  });

  // ===========================================================================
  // 2. ERROR HANDLING: DATABASE ERRORS MUST NOT BE SILENTLY SWALLOWED
  // ===========================================================================
  describe('2. Database Error Propagation (No Silent Fallback)', () => {
    it('propagates database execution errors directly without catching or hiding them', async () => {
      // Test 1: ensureSchema throws immediately if exec fails
      const brokenExecD1: D1Database = {
        prepare: (_query: string) => ({
          bind: (..._params: any[]) => ({
            run: async () => {},
            first: async () => null,
            all: async () => ({ results: [] }),
          }),
        }),
        exec: async () => {
          throw new Error('SQLITE_CANTOPEN: unable to open database file');
        },
      } as any;

      const repoWithBrokenExec = new FeedbackDbRepo(brokenExecD1);
      await expect(
        repoWithBrokenExec.saveStrike({
          id: 'strk_err_1',
          workspaceId: 'ws_err',
          employeeId: 'usr_err',
          strikeLevel: 1,
          reasonType: 'core_values',
          issueDescription: 'Testing error propagation',
          openedAt: new Date().toISOString(),
          targetReviewDate: new Date().toISOString(),
          status: 'active',
          createdAt: new Date().toISOString(),
        })
      ).rejects.toThrow('SQLITE_CANTOPEN');

      // Test 2: SQL constraint and statement errors thrown by prepare().run() propagate immediately
      const brokenD1: D1Database = {
        prepare: (_query: string) => ({
          bind: (..._params: any[]) => ({
            run: async () => {
              throw new Error('SQLITE_CONSTRAINT: UNIQUE constraint failed: people_analyzer_strikes.id');
            },
            first: async () => {
              throw new Error('SQLITE_ERROR: no such table: non_existent_table');
            },
            all: async () => {
              throw new Error('SQLITE_BUSY: database is locked');
            },
          }),
        }),
        exec: async () => {}, // Schema initialization succeeds
      } as any;

      const repo = new FeedbackDbRepo(brokenD1);

      // Ensure saveStrike throws SQLITE_CONSTRAINT error rather than swallowing it
      await expect(
        repo.saveStrike({
          id: 'strk_err_1',
          workspaceId: 'ws_err',
          employeeId: 'usr_err',
          strikeLevel: 1,
          reasonType: 'core_values',
          issueDescription: 'Testing error propagation',
          openedAt: new Date().toISOString(),
          targetReviewDate: new Date().toISOString(),
          status: 'active',
          createdAt: new Date().toISOString(),
        })
      ).rejects.toThrow('SQLITE_CONSTRAINT');

      // Ensure getStrike throws SQLITE_ERROR rather than returning null
      await expect(repo.getStrike('strk_err_1')).rejects.toThrow('SQLITE_ERROR');

      // Ensure listStrikes throws SQLITE_BUSY rather than returning []
      await expect(repo.listStrikes('ws_err')).rejects.toThrow('SQLITE_BUSY');
    });
  });

  // ===========================================================================
  // 3. SURVEY ANSWERS VALIDATION VIA REST API
  // ===========================================================================
  describe('3. Survey Answers Validation via REST API (HTTP 400 Bad Request)', () => {
    const surveyId = `sv_validate_test_${Date.now()}`;

    beforeEach(async () => {
      // Create survey with exactly 3 questions
      const createReq = new Request('http://localhost/api/feedback/surveys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          id: surveyId,
          workspaceId: 'ws_main',
          title: 'Tri-Question Feedback Survey',
          questions: ['Q1 Alignment', 'Q2 Velocity', 'Q3 Morale'],
          anonymityThreshold: 3,
        }),
      });
      const res = await app.fetch(createReq as any, env);
      expect(res.status).toBe(201);
    });

    it('rejects empty answers array: answers: [] with HTTP 400', async () => {
      const req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [] }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const data = (await res.json()) as any;
      expect(data.error).toContain('non-empty array');
    });

    it('rejects answers array length < questions count (2 answers for 3 questions) with HTTP 400', async () => {
      const req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [4, 5] }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const data = (await res.json()) as any;
      expect(data.error).toContain('Expected exactly 3 answers, received 2');
    });

    it('rejects answers array length > questions count (4 answers for 3 questions) with HTTP 400', async () => {
      const req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [4, 5, 3, 2] }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const data = (await res.json()) as any;
      expect(data.error).toContain('Expected exactly 3 answers, received 4');
    });

    it('rejects non-array answers (string, object, null) with HTTP 400', async () => {
      for (const invalidAnswers of ['4,5,3', { 0: 4, 1: 5, 2: 3 }, null, 123]) {
        const req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: invalidAnswers }),
        });
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(400);
      }
    });

    it('rejects out-of-range ratings (< 1 or > 5 or NaN) with HTTP 400', async () => {
      const invalidSets = [
        [0, 4, 5],
        [-1, 3, 4],
        [6, 4, 3],
        [10, 2, 3],
        [NaN, 4, 4],
      ];

      for (const answers of invalidSets) {
        const req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers }),
        });
        const res = await app.fetch(req as any, env);
        expect(res.status).toBe(400);
      }
    });

    it('accepts exactly matching valid answers (3 answers between 1 and 5) with HTTP 201', async () => {
      const req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [5, 4, 3] }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(201);
      const data = (await res.json()) as any;
      expect(data.success).toBe(true);
    });
  });

  // ===========================================================================
  // 4. THREE-STRIKE STATE MACHINE & TRANSITION GUARDS
  // ===========================================================================
  describe('4. Three-Strike Progression Level & Transition Guards', () => {
    it('rejects POST /api/feedback/strikes with strikeLevel: 0 with HTTP 400', async () => {
      const req = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          employeeId: 'usr_emp_guard',
          issueDescription: 'Testing invalid strikeLevel 0',
          strikeLevel: 0,
        }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const data = (await res.json()) as any;
      expect(data.error).toContain('strikeLevel must be 1, 2, or 3');
    });

    it('rejects POST /api/feedback/strikes with strikeLevel: -1 with HTTP 400', async () => {
      const req = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          employeeId: 'usr_emp_guard',
          issueDescription: 'Testing negative strikeLevel',
          strikeLevel: -1,
        }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
      const data = (await res.json()) as any;
      expect(data.error).toContain('strikeLevel must be 1, 2, or 3');
    });

    it('rejects POST /api/feedback/strikes with strikeLevel: "abc" with HTTP 400', async () => {
      const req = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          employeeId: 'usr_emp_guard',
          issueDescription: 'Testing non-numeric strikeLevel',
          strikeLevel: 'abc',
        }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
    });

    it('rejects POST /api/feedback/strikes with strikeLevel: 4 with HTTP 400', async () => {
      const req = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          employeeId: 'usr_emp_guard',
          issueDescription: 'Testing strikeLevel beyond 3',
          strikeLevel: 4,
        }),
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(400);
    });

    it('rejects POST /api/feedback/strikes/:id/escalate on an already escalated strike with HTTP 400', async () => {
      // 1. Create Strike 1
      const createReq = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          employeeId: 'usr_emp_guard',
          issueDescription: 'Initial performance gap',
          strikeLevel: 1,
        }),
      });
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const createdStrike = (await createRes.json()) as any;
      const strikeId = createdStrike.strike.id;

      // 2. First escalation: Strike 1 -> Strike 2 (Succeeds with 201)
      const esc1Req = new Request(`http://localhost/api/feedback/strikes/${strikeId}/escalate`, {
        method: 'POST',
      });
      const esc1Res = await app.fetch(esc1Req as any, env);
      expect(esc1Res.status).toBe(201);
      const esc1Data = (await esc1Res.json()) as any;
      expect(esc1Data.strike.strikeLevel).toBe(2);

      // 3. Second escalation on the SAME Strike 1 (Status is now 'escalated') -> MUST FAIL WITH 400
      const esc2Req = new Request(`http://localhost/api/feedback/strikes/${strikeId}/escalate`, {
        method: 'POST',
      });
      const esc2Res = await app.fetch(esc2Req as any, env);
      expect(esc2Res.status).toBe(400);
      const esc2Data = (await esc2Res.json()) as any;
      expect(esc2Data.error).toContain("Cannot escalate strike with status 'escalated'");
    });

    it('rejects POST /api/feedback/strikes/:id/escalate on a resolved or transitioned strike with HTTP 400', async () => {
      // 1. Create Strike 2 directly
      const createReq = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          employeeId: 'usr_emp_guard',
          issueDescription: 'Secondary gap',
          strikeLevel: 2,
        }),
      });
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const createdStrike = (await createRes.json()) as any;
      const strikeId = createdStrike.strike.id;

      // 2. Resolve Strike 2
      const resolveReq = new Request(`http://localhost/api/feedback/strikes/${strikeId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'resolved',
          resolutionType: 'cleared',
          resolutionNotes: 'Issue fully resolved',
        }),
      });
      const resolveRes = await app.fetch(resolveReq as any, env);
      expect(resolveRes.status).toBe(200);

      // 3. Attempt to escalate resolved strike -> MUST FAIL WITH 400
      const escReq = new Request(`http://localhost/api/feedback/strikes/${strikeId}/escalate`, {
        method: 'POST',
      });
      const escRes = await app.fetch(escReq as any, env);
      expect(escRes.status).toBe(400);
      const escData = (await escRes.json()) as any;
      expect(escData.error).toContain("Cannot escalate strike with status 'resolved'");
    });

    it('rejects escalating Strike 3 with HTTP 400 (Cannot escalate beyond Strike 3)', async () => {
      // Create Strike 3
      const createReq = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          employeeId: 'usr_emp_guard',
          issueDescription: 'Final warning level',
          strikeLevel: 3,
        }),
      });
      const createRes = await app.fetch(createReq as any, env);
      expect(createRes.status).toBe(201);
      const createdStrike = (await createRes.json()) as any;
      const strikeId = createdStrike.strike.id;

      // Escalating Strike 3 must return HTTP 400
      const escReq = new Request(`http://localhost/api/feedback/strikes/${strikeId}/escalate`, {
        method: 'POST',
      });
      const escRes = await app.fetch(escReq as any, env);
      expect(escRes.status).toBe(400);
      const escData = (await escRes.json()) as any;
      expect(escData.error).toContain('Cannot escalate beyond Strike 3');
    });
  });
});
