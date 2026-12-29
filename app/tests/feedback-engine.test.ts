import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  createFeedbackEngine,
  evaluatePeopleAnalyzer,
  calculateCoreValuesAlignment,
  createStrike,
  escalateStrike,
  resolveStrike,
  checkAbsolutistLanguage,
  aggregateSurveyResponses,
  validateSurveyAnswers,
  MemoryFeedbackRepo,
  FeedbackDbRepo,
  DEFAULT_BAR_STANDARD,
  type CoreValueEval,
  type RoleGwcEval,
  type BarStandard,
} from '../src/modules/feedback';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Feedback Engine Dedicated Unit & Integration Test Suite', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // 1. Module Factory & Engine Initialization
  // ===========================================================================
  describe('1. Module Factory & Engine Instantiation', () => {
    it('creates an in-memory feedback engine instance when no D1 database is passed', () => {
      const engine = createFeedbackEngine();
      expect(engine).toBeDefined();
      expect(engine.repository).toBeDefined();
      expect(engine.conversationService).toBeDefined();
      expect(engine.router).toBeDefined();
    });

    it('creates a D1-backed feedback engine instance when D1 database is passed', () => {
      const engine = createFeedbackEngine({ d1Database: env.DB });
      expect(engine.repository).toBeInstanceOf(FeedbackDbRepo);
    });
  });

  // ===========================================================================
  // 2. People Analyzer Core Values & Alignment Calculations
  // ===========================================================================
  describe('2. People Analyzer Core Values & Alignment', () => {
    it('calculates alignment between self and manager evaluations accurately', () => {
      const coreValues: CoreValueEval[] = [
        { value: 'Integrity', self: '+', manager: '+' },     // match
        { value: 'Ownership', self: '+', manager: '+/-' },   // mismatch
        { value: 'Speed', self: '+/-', manager: '+/-' },     // match
        { value: 'Transparency', self: '-', manager: '-' },  // match
        { value: 'Teamwork', self: '+', manager: '-' },      // mismatch
      ];

      const alignment = calculateCoreValuesAlignment(coreValues);
      expect(alignment).toBe(60); // 3 out of 5 = 60%
    });

    it('returns 100% alignment for empty core values list', () => {
      expect(calculateCoreValuesAlignment([])).toBe(100);
    });

    it('correctly handles all 4 quadrants of Right Person / Right Seat classification', () => {
      const passingCv: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '+' },
        { value: 'V3', self: '+', manager: '+' },
      ];
      const failingCv: CoreValueEval[] = [
        { value: 'V1', self: '-', manager: '-' },
        { value: 'V2', self: '-', manager: '-' },
        { value: 'V3', self: '-', manager: '-' },
      ];
      const passingGwc: RoleGwcEval[] = [{ role: 'Role A', g: 'Y', w: 'Y', c: 'Y' }];
      const failingGwc: RoleGwcEval[] = [{ role: 'Role A', g: 'N', w: 'Y', c: 'Y' }];

      expect(evaluatePeopleAnalyzer(passingCv, passingGwc).classification).toBe('right_person_right_seat');
      expect(evaluatePeopleAnalyzer(passingCv, failingGwc).classification).toBe('right_person_wrong_seat');
      expect(evaluatePeopleAnalyzer(failingCv, passingGwc).classification).toBe('wrong_person_right_seat');
      expect(evaluatePeopleAnalyzer(failingCv, failingGwc).classification).toBe('wrong_person_wrong_seat');
    });

    it('respects relaxed Bar standards with custom thresholds', () => {
      const customBar: BarStandard = {
        workspaceId: 'ws_custom',
        minPlus: 1,
        maxPlusMinus: 4,
        maxMinus: 2,
        requireAllGwcYes: true,
      };

      const cv: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+/-', manager: '+/-' },
        { value: 'V3', self: '+/-', manager: '+/-' },
        { value: 'V4', self: '-', manager: '-' },
      ];
      const roles: RoleGwcEval[] = [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }];

      const res = evaluatePeopleAnalyzer(cv, roles, customBar);
      expect(res.meetsCoreValues).toBe(true);
      expect(res.meetsTheBar).toBe(true);
    });
  });

  // ===========================================================================
  // 3. Three-Strike Progression State Machine
  // ===========================================================================
  describe('3. Three-Strike Progression State Machine', () => {
    it('creates Strike 1 with 30-day review date and active status', () => {
      const now = new Date('2026-09-15T12:00:00Z');
      const strike = createStrike('usr_john', 1, 'core_values', now, {
        issueDescription: 'Inconsistent ownership on deliverable deadlines',
        expectations: 'Meet 100% of committed sprint goals',
      });

      expect(strike.strikeLevel).toBe(1);
      expect(strike.status).toBe('active');
      expect(strike.employeeId).toBe('usr_john');
      expect(strike.issueDescription).toContain('Inconsistent ownership');

      const target = new Date(strike.targetReviewDate);
      const diffMs = target.getTime() - now.getTime();
      expect(diffMs).toBe(30 * 24 * 60 * 60 * 1000);
    });

    it('escalates Strike 1 to Strike 2, marking the predecessor as escalated', () => {
      const strike1 = createStrike('usr_john', 1, 'both');
      const strike2 = escalateStrike(strike1);

      expect(strike1.status).toBe('escalated');
      expect(strike2.strikeLevel).toBe(2);
      expect(strike2.status).toBe('active');
      expect(strike2.employeeId).toBe('usr_john');
    });

    it('escalates Strike 2 to Strike 3', () => {
      const strike2 = createStrike('usr_john', 2, 'gwc');
      const strike3 = escalateStrike(strike2);

      expect(strike2.status).toBe('escalated');
      expect(strike3.strikeLevel).toBe(3);
      expect(strike3.status).toBe('active');
    });

    it('throws when attempting to escalate beyond Strike 3', () => {
      const strike3 = createStrike('usr_john', 3, 'gwc');
      expect(() => escalateStrike(strike3)).toThrow('Cannot escalate beyond Strike 3');
    });

    it('resolves strike cleanly with cleared or transitioned status', () => {
      const s1 = createStrike('usr_john', 1, 'gwc');
      resolveStrike(s1, 'cleared', 'Performance reached bar standards');
      expect(s1.status).toBe('resolved');
      expect(s1.resolutionType).toBe('cleared');
      expect(s1.resolutionNotes).toBe('Performance reached bar standards');

      const s3 = createStrike('usr_alex', 3, 'core_values');
      resolveStrike(s3, 'separated', 'Respectful organizational exit');
      expect(s3.status).toBe('transitioned');
      expect(s3.resolutionType).toBe('separated');
    });
  });

  // ===========================================================================
  // 4. Cameron Herold Linguistic Linter
  // ===========================================================================
  describe('4. Cameron Herold Linguistic Linter', () => {
    it('detects multiple English absolutist words in a single text', () => {
      const text = 'There is nothing we can do, nobody listens and it is impossible!';
      const res = checkAbsolutistLanguage(text);

      expect(res.hasAbsolutist).toBe(true);
      expect(res.detected).toContain('nothing');
      expect(res.detected).toContain('nobody');
      expect(res.detected).toContain('impossible');
      expect(res.warning).toBeDefined();
    });

    it('detects Romanian absolutist terms with diacritics', () => {
      const text = 'Echipa nu face nimic și toți sunt de vină întotdeauna.';
      const res = checkAbsolutistLanguage(text);

      expect(res.hasAbsolutist).toBe(true);
      expect(res.detected).toContain('nimic');
      expect(res.detected).toContain('toți');
      expect(res.detected).toContain('întotdeauna');
    });

    it('does not flag words that contain absolutist substrings within longer words', () => {
      // "delivered", "severely", "always" vs "whenever"
      const text = 'The team delivered the release severely ahead of schedule whenever needed.';
      const res = checkAbsolutistLanguage(text);

      expect(res.hasAbsolutist).toBe(false);
      expect(res.detected.length).toBe(0);
    });

    it('handles empty or non-string input safely without throwing', () => {
      expect(checkAbsolutistLanguage('').hasAbsolutist).toBe(false);
      expect(checkAbsolutistLanguage(null as any).hasAbsolutist).toBe(false);
      expect(checkAbsolutistLanguage(undefined as any).hasAbsolutist).toBe(false);
    });
  });

  // ===========================================================================
  // 5. Pulse Surveys & k-Anonymity Gate
  // ===========================================================================
  describe('5. Pulse Surveys & k-Anonymity Gate', () => {
    it('validates survey ratings: accepts integers 1 to 5 only', () => {
      expect(validateSurveyAnswers([1, 2, 3, 4, 5], 5).valid).toBe(true);
      expect(validateSurveyAnswers([0, 2, 3]).valid).toBe(false);
      expect(validateSurveyAnswers([1, 6, 3]).valid).toBe(false);
      expect(validateSurveyAnswers('not-an-array').valid).toBe(false);
      expect(validateSurveyAnswers([3, 4], 3).valid).toBe(false); // count mismatch
    });

    it('veils results when responses count is below anonymity threshold', () => {
      const res = aggregateSurveyResponses('sv_test', 2, [[4, 5]], 3);
      expect(res.hidden).toBe(true);
      expect(res.count).toBe(1);
      expect(res.averages).toBeUndefined();
      expect(res.message).toContain('veiled');
    });

    it('unveils exact mathematical averages when responses count meets threshold', () => {
      const responses = [
        [5, 4, 3],
        [4, 4, 4],
        [3, 4, 5],
      ];
      const res = aggregateSurveyResponses('sv_test', 3, responses, 3);
      expect(res.hidden).toBe(false);
      expect(res.count).toBe(3);
      expect(res.averages).toEqual([4.0, 4.0, 4.0]);
    });
  });

  // ===========================================================================
  // 6. REST API Endpoints & Health Diagnostics
  // ===========================================================================
  describe('6. REST API Health & Diagnostics', () => {
    it('GET /api/feedback/health returns 200 with engine metadata and methodologies', async () => {
      const req = new Request('http://localhost/api/feedback/health');
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.status).toBe('ok');
      expect(body.engine).toBe('feedback');
      expect(body.version).toBe('2.0.0');
      expect(body.methodologies).toContain('EOS-People-Analyzer');
      expect(body.methodologies).toContain('Peakon-k-Anonymity');
    });

    it('GET /api/feedback/manifest returns permissions and route registry', async () => {
      const req = new Request('http://localhost/api/feedback/manifest');
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.name).toBe('feedback');
      expect(Array.isArray(body.routes)).toBe(true);
      expect(body.routes).toContain('/analyzer/matrix');
      expect(body.routes).toContain('/surveys/:id/results');
    });

    it('GET /api/feedback/export.csv returns valid CSV master export', async () => {
      const req = new Request('http://localhost/api/feedback/export.csv?workspaceId=ws_main');
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(200);
      const ct = res.headers.get('content-type') || '';
      expect(ct).toContain('text/csv');
      const text = await res.text();
      expect(text).toContain('Record Type');
      expect(text).toContain('ID');
    });
  });

  // ===========================================================================
  // 7. Empirical Multi-Instance Persistence & Real SQLite Schema Conformance
  // ===========================================================================
  describe('7. Empirical Multi-Instance Persistence & Schema Conformance', () => {
    it('persists data across multiple independent FeedbackDbRepo instances on the same DB', async () => {
      const repoInstanceA = new FeedbackDbRepo(env.DB);
      const repoInstanceB = new FeedbackDbRepo(env.DB);

      // 1. Evaluations: Write via A, Read via B
      const evalId = 'eval_multi_instance_1';
      await repoInstanceA.saveEvaluation({
        id: evalId,
        workspaceId: 'ws_multi',
        teamId: 'engineering',
        employeeId: 'usr_emp_1',
        evaluatorId: 'usr_mgr_1',
        quarter: 'Q3',
        year: 2026,
        coreValuesEval: [{ value: 'Excellence', self: '+', manager: '+' }],
        rolesGwcEval: [{ role: 'Staff Eng', g: 'Y', w: 'Y', c: 'Y' }],
        rocksEval: [],
        plusCount: 1,
        plusMinusCount: 0,
        minusCount: 0,
        meetsCoreValues: true,
        meetsGwc: true,
        meetsTheBar: true,
        classification: 'right_person_right_seat',
        overallNotes: 'Exceeds all engineering standards',
        state: 'calibrated',
        createdAt: '2026-09-13T10:00:00Z',
        updatedAt: '2026-09-13T10:00:00Z',
      });

      const fetchedByB = await repoInstanceB.getEvaluation(evalId);
      expect(fetchedByB).toBeDefined();
      expect(fetchedByB?.id).toBe(evalId);
      expect(fetchedByB?.employeeId).toBe('usr_emp_1');
      expect(fetchedByB?.meetsTheBar).toBe(true);
      expect(fetchedByB?.classification).toBe('right_person_right_seat');

      // 2. Bar Standards: Write via B, Read via A
      await repoInstanceB.saveBarStandard({
        id: 'bar_ws_multi_eng',
        workspaceId: 'ws_multi',
        teamId: 'engineering',
        minPlus: 4,
        maxPlusMinus: 1,
        maxMinus: 0,
        requireAllGwcYes: true,
      });

      const barFetchedByA = await repoInstanceA.getBarStandard('ws_multi', 'engineering');
      expect(barFetchedByA).toBeDefined();
      expect(barFetchedByA.minPlus).toBe(4);
      expect(barFetchedByA.maxPlusMinus).toBe(1);

      // 3. Strikes: Write via A, Update via B, Read via A
      const strikeId = 'strike_multi_1';
      await repoInstanceA.saveStrike({
        id: strikeId,
        workspaceId: 'ws_multi',
        employeeId: 'usr_emp_2',
        strikeLevel: 1,
        reasonType: 'gwc',
        issueDescription: 'Missed architecture deliverable',
        openedAt: '2026-09-13T10:00:00Z',
        targetReviewDate: '2026-10-13T10:00:00Z',
        status: 'active',
        createdAt: '2026-09-13T10:00:00Z',
      });

      await repoInstanceB.updateStrike(strikeId, {
        status: 'resolved',
        resolutionType: 'cleared',
        resolutionNotes: 'Deliverable completed with distinction',
      });

      const strikeFetchedByA = await repoInstanceA.getStrike(strikeId);
      expect(strikeFetchedByA).toBeDefined();
      expect(strikeFetchedByA?.status).toBe('resolved');
      expect(strikeFetchedByA?.resolutionType).toBe('cleared');
      expect(strikeFetchedByA?.resolutionNotes).toBe('Deliverable completed with distinction');

      // 4. 1-on-1 Notes: Write via A, List via B
      await repoInstanceA.saveOneOnOneNote({
        id: 'note_multi_1',
        workspaceId: 'ws_multi',
        managerId: 'usr_mgr_1',
        employeeId: 'usr_emp_1',
        meetingDate: '2026-09-13',
        conversationType: 'one_on_one',
        note: 'High impact week',
        discussionPoints: ['Roadmap', 'Refactoring'],
        actions: [{ id: 'act_1', text: 'Complete feedback engine', completed: true }],
        createdAt: '2026-09-13T10:00:00Z',
        updatedAt: '2026-09-13T10:00:00Z',
      });

      const notesByB = await repoInstanceB.listOneOnOneNotes('ws_multi', {
        managerId: 'usr_mgr_1',
        employeeId: 'usr_emp_1',
      });
      expect(notesByB.length).toBe(1);
      expect(notesByB[0].note).toBe('High impact week');
      expect(notesByB[0].discussionPoints).toEqual(['Roadmap', 'Refactoring']);

      // 5. Surveys: Write via B, Add Responses via A, Calculate Results via B
      const surveyId = 'survey_multi_1';
      await repoInstanceB.saveSurvey({
        id: surveyId,
        workspaceId: 'ws_multi',
        title: 'Multi-instance Pulse',
        questions: ['Q1 Alignment', 'Q2 Safety'],
        anonymityThreshold: 2,
        status: 'active',
        createdAt: '2026-09-13T10:00:00Z',
      });

      await repoInstanceA.saveSurveyResponse({
        id: 'resp_multi_1',
        surveyId,
        answers: [5, 4],
        submittedAt: '2026-09-13T10:01:00Z',
      });
      await repoInstanceA.saveSurveyResponse({
        id: 'resp_multi_2',
        surveyId,
        answers: [3, 4],
        submittedAt: '2026-09-13T10:02:00Z',
      });

      const results = await repoInstanceB.getSurveyResults(surveyId);
      expect(results.hidden).toBe(false);
      expect(results.count).toBe(2);
      expect(results.averages).toEqual([4.0, 4.0]);
    });

    it('empirically executes D1 feedback SQL schemas against real SQLite3 CLI without error', async () => {
      // @ts-ignore
      const { execSync } = (await import('node:child_process')) as any;
      // @ts-ignore
      const fs = (await import('node:fs')) as any;
      // @ts-ignore
      const path = (await import('node:path')) as any;

      const tempDbPath = '/tmp/empirical_feedback_test.db';
      const schemaPath = path.resolve(
        (globalThis as any).process ? (globalThis as any).process.cwd() : '.',
        'schema.sql'
      );

      try {
        if (fs.existsSync(tempDbPath)) {
          fs.unlinkSync(tempDbPath);
        }

        // Apply schema.sql directly to a fresh SQLite 3 database
        execSync(`sqlite3 "${tempDbPath}" < "${schemaPath}"`, { stdio: 'pipe' });

        // Empirically insert rows with exact D1 schema column names
        const insertSql = `
          INSERT INTO people_analyzer_evaluations (
            id, workspace_id, evaluator_id, user_id, period,
            core_values_marks, gwc_ratings, custom_roles,
            meets_bar, right_person_right_seat, notes,
            created_at, updated_at
          ) VALUES (
            'pa_empirical_1', 'ws_emp', 'usr_eval', 'usr_sub', '2026-Q3',
            '[{"value":"Truth","self":"+","manager":"+"}]',
            '[{"role":"Architect","g":"Y","w":"Y","c":"Y"}]',
            '[]', 1, 1, '{"text":"Solid","state":"finalized"}',
            datetime('now'), datetime('now')
          );

          INSERT INTO people_analyzer_bars (
            id, workspace_id, team_id, min_plus, max_plus_minus, max_minus, require_all_gwc_yes
          ) VALUES (
            'bar_emp_1', 'ws_emp', 'engineering', 3, 2, 0, 1
          );

          INSERT INTO people_analyzer_strikes (
            id, workspace_id, user_id, strike_number, issue_description, target_date, status
          ) VALUES (
            'strike_emp_1', 'ws_emp', 'usr_sub', 1, 'Initial warning', '2026-10-01', 'active'
          );

          INSERT INTO one_on_one_notes (
            id, workspace_id, manager_id, employee_id, meeting_date, discussion_points, coaching_notes
          ) VALUES (
            'note_emp_1', 'ws_emp', 'usr_eval', 'usr_sub', '2026-09-13', '["Goals"]', '{"note":"Good"}'
          );

          INSERT INTO surveys (
            id, workspace_id, title, description, questions, is_active, anonymity_threshold
          ) VALUES (
            'survey_emp_1', 'ws_emp', 'Empirical Survey', 'Test', '["Q1","Q2"]', 1, 3
          );

          INSERT INTO survey_responses (
            id, survey_id, answers
          ) VALUES (
            'resp_emp_1', 'survey_emp_1', '[5,5]'
          );
        `;

        execSync(`sqlite3 "${tempDbPath}" "${insertSql.replace(/\n/g, ' ')}"`, { stdio: 'pipe' });

        // Query row counts from all 6 tables to prove valid SQLite insertion
        const query = `
          SELECT
            (SELECT COUNT(*) FROM people_analyzer_evaluations) AS evals,
            (SELECT COUNT(*) FROM people_analyzer_bars) AS bars,
            (SELECT COUNT(*) FROM people_analyzer_strikes) AS strikes,
            (SELECT COUNT(*) FROM one_on_one_notes) AS notes,
            (SELECT COUNT(*) FROM surveys) AS surveys,
            (SELECT COUNT(*) FROM survey_responses) AS responses;
        `;
        const result = execSync(`sqlite3 "${tempDbPath}" "${query.replace(/\n/g, ' ')}"`, {
          encoding: 'utf8',
        }).trim();

        // Result format in sqlite3 default is pipe-separated: 1|1|1|1|1|1
        expect(result).toBe('1|1|1|1|1|1');
      } finally {
        if (fs.existsSync(tempDbPath)) {
          fs.unlinkSync(tempDbPath);
        }
      }
    });
  });
});

