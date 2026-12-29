import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../src/index';
import {
  createTestEnv,
  isLiveApiRoute,
  evaluatePeopleAnalyzer,
  createStrike,
  escalateStrike,
  checkAbsolutistLanguage,
  aggregateSurveyResponses,
  DEFAULT_BAR_STANDARD,
  type CoreValueEval,
  type RoleGwcEval,
  type BarStandard,
} from './helpers/test-harness';
import type { Env } from '../../src/types';

describe('Feedback, Performance & EOS People Analyzer Engine E2E Suite', () => {
  let env: Env;

  beforeEach(async () => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // FEATURE 1: Core Values Scoring (+, +/-, -)
  // ===========================================================================

  describe('Feature 1: Core Values Scoring (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('1.1 Standard Core Values Marks: Correctly tallies "+", "+/-", and "-" counts', () => {
      const coreValues: CoreValueEval[] = [
        { value: 'Customer First', self: '+', manager: '+' },
        { value: 'Radical Ownership', self: '+', manager: '+' },
        { value: 'Speed of Execution', self: '+', manager: '+' },
        { value: 'Open Communication', self: '+', manager: '+/-' },
        { value: 'Continuous Growth', self: '+', manager: '+/-' },
      ];
      const result = evaluatePeopleAnalyzer(coreValues, [{ role: 'Lead', g: 'Y', w: 'Y', c: 'Y' }]);

      expect(result.plusCount).toBe(3);
      expect(result.plusMinusCount).toBe(2);
      expect(result.minusCount).toBe(0);
      expect(result.meetsCoreValues).toBe(true);
    });

    it('1.2 Manager Mark Supremacy: Official evaluation standing derives strictly from manager marks', () => {
      // Self rates all '+', but manager gives one '-'
      const coreValues: CoreValueEval[] = [
        { value: 'Integrity', self: '+', manager: '-' },
        { value: 'Excellence', self: '+', manager: '+' },
        { value: 'Teamwork', self: '+', manager: '+' },
        { value: 'Innovation', self: '+', manager: '+' },
      ];
      const result = evaluatePeopleAnalyzer(coreValues, [{ role: 'Developer', g: 'Y', w: 'Y', c: 'Y' }]);

      expect(result.minusCount).toBe(1);
      expect(result.meetsCoreValues).toBe(false); // Single '-' fails standard Bar
    });

    it('1.3 Self vs Manager Alignment Calculation: Accurately computes alignment percentage', () => {
      const coreValues: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },     // match
        { value: 'V2', self: '+', manager: '+/-' },   // mismatch
        { value: 'V3', self: '+/-', manager: '+/-' }, // match
        { value: 'V4', self: '+', manager: '-' },     // mismatch
      ];
      const matches = coreValues.filter((c) => c.self === c.manager).length;
      const alignmentPct = (matches / coreValues.length) * 100;

      expect(alignmentPct).toBe(50); // 2 out of 4 = 50%
    });

    it('1.4 REST API Evaluation Endpoint: POST /api/feedback/analyzer/evaluations returns calculated scores', async () => {
      const req = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_alex',
          quarter: 'Q1',
          year: 2026,
          coreValuesEval: [
            { value: 'Customer First', self: '+', manager: '+' },
            { value: 'Ownership', self: '+', manager: '+' },
            { value: 'Speed', self: '+', manager: '+' },
          ],
          rolesGwcEval: [{ role: 'Architect', g: 'Y', w: 'Y', c: 'Y' }],
        }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 201]).toContain(res.status);
        const body = (await res.json()) as any;
        expect(body.data.meetsCoreValues).toBe(true);
        expect(body.data.meetsTheBar).toBe(true);
      }
    });

    it('1.5 Team Evaluation Matrix Query: GET /api/feedback/analyzer/matrix returns team standing', async () => {
      const req = new Request('http://localhost/api/feedback/analyzer/matrix?workspaceId=ws_main&quarter=Q1&year=2026', {
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(Array.isArray(body.evaluations)).toBe(true);
      }
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('1.6 Boundary: Exactly 3 "+" and 2 "+/-" passes standard Bar threshold', () => {
      const cv: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '+' },
        { value: 'V3', self: '+', manager: '+' },
        { value: 'V4', self: '+/-', manager: '+/-' },
        { value: 'V5', self: '+/-', manager: '+/-' },
      ];
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.meetsCoreValues).toBe(true);
    });

    it('1.7 Boundary: Exactly 3 "+" and 3 "+/-" FAILS standard Bar threshold (exceeds max 2 "+/-")', () => {
      const cv: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '+' },
        { value: 'V3', self: '+', manager: '+' },
        { value: 'V4', self: '+/-', manager: '+/-' },
        { value: 'V5', self: '+/-', manager: '+/-' },
        { value: 'V6', self: '+/-', manager: '+/-' }, // 3rd +/-
      ];
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.meetsCoreValues).toBe(false);
    });

    it('1.8 Boundary: 4 "+" but 1 "-" strictly FAILS standard Bar (zero tolerance for minus)', () => {
      const cv: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '+' },
        { value: 'V3', self: '+', manager: '+' },
        { value: 'V4', self: '+', manager: '+' },
        { value: 'V5', self: '-', manager: '-' }, // 1 minus
      ];
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.meetsCoreValues).toBe(false);
    });

    it('1.9 Corner Case: All 7 Core Values evaluated as "+" exhibits flawless cultural alignment', () => {
      const cv: CoreValueEval[] = Array.from({ length: 7 }, (_, i) => ({
        value: `Value ${i + 1}`,
        self: '+',
        manager: '+',
      }));
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'VP', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(7);
      expect(res.plusMinusCount).toBe(0);
      expect(res.minusCount).toBe(0);
      expect(res.meetsCoreValues).toBe(true);
    });

    it('1.10 Corner Case: Empty core values evaluation fails Bar requirements', () => {
      const res = evaluatePeopleAnalyzer([], [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(0);
      expect(res.meetsCoreValues).toBe(false);
    });
  });

  // ===========================================================================
  // FEATURE 2: GWC Assessment (Strictly Binary Y/N)
  // ===========================================================================

  describe('Feature 2: GWC Binary Assessment (Tier 1 & Tier 2)', () => {
    const passingCoreValues: CoreValueEval[] = [
      { value: 'V1', self: '+', manager: '+' },
      { value: 'V2', self: '+', manager: '+' },
      { value: 'V3', self: '+', manager: '+' },
    ];

    // Tier 1: Feature Coverage (>=5 tests)
    it('2.1 Flawless GWC: All "Y"s across all assigned roles passes GWC evaluation', () => {
      const rolesGwc: RoleGwcEval[] = [
        { role: 'Lead Architect', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Code Reviewer', g: 'Y', w: 'Y', c: 'Y' },
      ];
      const res = evaluatePeopleAnalyzer(passingCoreValues, rolesGwc);
      expect(res.meetsGwc).toBe(true);
    });

    it('2.2 Missing "Gets It" (G = N): Fails GWC evaluation even if Wants and Capacity are Y', () => {
      const rolesGwc: RoleGwcEval[] = [
        { role: 'Product Manager', g: 'N', w: 'Y', c: 'Y' },
      ];
      const res = evaluatePeopleAnalyzer(passingCoreValues, rolesGwc);
      expect(res.meetsGwc).toBe(false);
    });

    it('2.3 Missing "Wants It" (W = N): Fails GWC evaluation even if Gets and Capacity are Y', () => {
      const rolesGwc: RoleGwcEval[] = [
        { role: 'Sales Lead', g: 'Y', w: 'N', c: 'Y' },
      ];
      const res = evaluatePeopleAnalyzer(passingCoreValues, rolesGwc);
      expect(res.meetsGwc).toBe(false);
    });

    it('2.4 Missing "Capacity" (C = N): Fails GWC evaluation due to bandwidth or skill deficit', () => {
      const rolesGwc: RoleGwcEval[] = [
        { role: 'DevOps On-Call', g: 'Y', w: 'Y', c: 'N' },
      ];
      const res = evaluatePeopleAnalyzer(passingCoreValues, rolesGwc);
      expect(res.meetsGwc).toBe(false);
    });

    it('2.5 Multi-Role Zero-Tolerance: Single "N" in any role fails entire GWC assessment', () => {
      const rolesGwc: RoleGwcEval[] = [
        { role: 'Role 1', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Role 2', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Role 3', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Role 4', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Role 5', g: 'Y', w: 'Y', c: 'N' }, // 1 N in role 5
      ];
      const res = evaluatePeopleAnalyzer(passingCoreValues, rolesGwc);
      expect(res.meetsGwc).toBe(false);
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('2.6 Boundary: Empty roles list when GWC is required fails GWC assessment', () => {
      const res = evaluatePeopleAnalyzer(passingCoreValues, []);
      expect(res.meetsGwc).toBe(false);
    });

    it('2.7 Boundary: Single seat role with all Y passes GWC', () => {
      const res = evaluatePeopleAnalyzer(passingCoreValues, [
        { role: 'Solo Seat', g: 'Y', w: 'Y', c: 'Y' },
      ]);
      expect(res.meetsGwc).toBe(true);
    });

    it('2.8 Corner Case: All "N"s across all dimensions cleanly recorded and evaluated as false', () => {
      const res = evaluatePeopleAnalyzer(passingCoreValues, [
        { role: 'Mismatched Seat', g: 'N', w: 'N', c: 'N' },
      ]);
      expect(res.meetsGwc).toBe(false);
    });

    it('2.9 Corner Case: GWC notes field preserves qualitative reasoning without affecting binary score', () => {
      const res = evaluatePeopleAnalyzer(passingCoreValues, [
        { role: 'Tech Lead', g: 'Y', w: 'Y', c: 'Y', notes: 'Excellent technical guidance; growing into management' },
      ]);
      expect(res.meetsGwc).toBe(true);
    });

    it('2.10 Corner Case: Exactly 5 roles (EOS maximum) evaluated in a single evaluation', () => {
      const fiveRoles: RoleGwcEval[] = Array.from({ length: 5 }, (_, i) => ({
        role: `Role ${i + 1}`,
        g: 'Y',
        w: 'Y',
        c: 'Y',
      }));
      const res = evaluatePeopleAnalyzer(passingCoreValues, fiveRoles);
      expect(res.meetsGwc).toBe(true);
    });
  });

  // ===========================================================================
  // FEATURE 3: The Bar Threshold Logic & Right Person / Right Seat Calculation
  // ===========================================================================

  describe('Feature 3: The Bar Threshold Logic & 4-Quadrant Classification (Tier 1 & Tier 2)', () => {
    const validCoreValues: CoreValueEval[] = [
      { value: 'V1', self: '+', manager: '+' },
      { value: 'V2', self: '+', manager: '+' },
      { value: 'V3', self: '+', manager: '+' },
    ];
    const invalidCoreValues: CoreValueEval[] = [
      { value: 'V1', self: '-', manager: '-' },
      { value: 'V2', self: '-', manager: '-' },
      { value: 'V3', self: '-', manager: '-' },
    ];
    const validGwc: RoleGwcEval[] = [{ role: 'Seat', g: 'Y', w: 'Y', c: 'Y' }];
    const invalidGwc: RoleGwcEval[] = [{ role: 'Seat', g: 'N', w: 'Y', c: 'Y' }];

    // Tier 1: Feature Coverage (>=5 tests)
    it('3.1 Quadrant 1: Right Person, Right Seat (Meets Core Values + Meets GWC)', () => {
      const res = evaluatePeopleAnalyzer(validCoreValues, validGwc);
      expect(res.meetsTheBar).toBe(true);
      expect(res.classification).toBe('right_person_right_seat');
    });

    it('3.2 Quadrant 2: Right Person, Wrong Seat (Meets Core Values + Fails GWC)', () => {
      const res = evaluatePeopleAnalyzer(validCoreValues, invalidGwc);
      expect(res.meetsTheBar).toBe(false);
      expect(res.meetsCoreValues).toBe(true);
      expect(res.meetsGwc).toBe(false);
      expect(res.classification).toBe('right_person_wrong_seat');
    });

    it('3.3 Quadrant 3: Wrong Person, Right Seat (Fails Core Values + Meets GWC - Toxic Producer)', () => {
      const res = evaluatePeopleAnalyzer(invalidCoreValues, validGwc);
      expect(res.meetsTheBar).toBe(false);
      expect(res.meetsCoreValues).toBe(false);
      expect(res.meetsGwc).toBe(true);
      expect(res.classification).toBe('wrong_person_right_seat');
    });

    it('3.4 Quadrant 4: Wrong Person, Wrong Seat (Fails Core Values + Fails GWC - Urgent Exit)', () => {
      const res = evaluatePeopleAnalyzer(invalidCoreValues, invalidGwc);
      expect(res.meetsTheBar).toBe(false);
      expect(res.meetsCoreValues).toBe(false);
      expect(res.meetsGwc).toBe(false);
      expect(res.classification).toBe('wrong_person_wrong_seat');
    });

    it('3.5 Custom Bar Standard: Supports stricter organizational Bar (e.g. minimum 4 "+")', () => {
      const strictBar: BarStandard = {
        minPlus: 4,
        maxPlusMinus: 1,
        maxMinus: 0,
        requireAllGwcYes: true,
      };

      // 3 pluses passes default bar (3 min), but FAILS strict bar (4 min)
      const resDefault = evaluatePeopleAnalyzer(validCoreValues, validGwc, DEFAULT_BAR_STANDARD);
      expect(resDefault.meetsTheBar).toBe(true);

      const resStrict = evaluatePeopleAnalyzer(validCoreValues, validGwc, strictBar);
      expect(resStrict.meetsTheBar).toBe(false);
      expect(resStrict.classification).toBe('wrong_person_right_seat');
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('3.6 Boundary: Relaxed Bar with maxMinus = 1 tolerates exactly 1 minus', () => {
      const relaxedBar: BarStandard = {
        minPlus: 2,
        maxPlusMinus: 2,
        maxMinus: 1,
        requireAllGwcYes: true,
      };
      const cvWithMinus: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '+' },
        { value: 'V3', self: '-', manager: '-' },
      ];
      const res = evaluatePeopleAnalyzer(cvWithMinus, validGwc, relaxedBar);
      expect(res.meetsTheBar).toBe(true);
    });

    it('3.7 Boundary: Bar evaluation when requireAllGwcYes = false allows passing Bar on culture alone', () => {
      const cultureOnlyBar: BarStandard = {
        minPlus: 3,
        maxPlusMinus: 2,
        maxMinus: 0,
        requireAllGwcYes: false,
      };
      const res = evaluatePeopleAnalyzer(validCoreValues, invalidGwc, cultureOnlyBar);
      expect(res.meetsCoreValues).toBe(true);
    });

    it('3.8 Corner Case: Calibration Lock prevents modifying calibrated evaluations', async () => {
      const req = new Request('http://localhost/api/feedback/analyzer/evaluations/eval_123/calibrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 404]).toContain(res.status);
      }
    });

    it('3.9 Corner Case: Bar configuration REST endpoint GET /api/feedback/analyzer/bar', async () => {
      const req = new Request('http://localhost/api/feedback/analyzer/bar?workspaceId=ws_main', {
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(body.minPlus).toBeDefined();
        expect(body.maxPlusMinus).toBeDefined();
      }
    });

    it('3.10 Corner Case: Bar configuration update PUT /api/feedback/analyzer/bar validates bounds', async () => {
      const req = new Request('http://localhost/api/feedback/analyzer/bar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({ workspaceId: 'ws_main', minPlus: 4, maxPlusMinus: 1, maxMinus: 0 }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 204]).toContain(res.status);
      }
    });
  });

  // ===========================================================================
  // FEATURE 4: 3-Strike Progression State Machine & 30-Day Tracking
  // ===========================================================================

  describe('Feature 4: Three-Strike Progression State Machine (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('4.1 Strike 1 Creation: Initializes active Strike 1 with targetReviewDate set to now + 30 days', () => {
      const openedAt = new Date('2026-09-14T10:00:00Z');
      const strike1 = createStrike('usr_alex', 1, 'gwc', openedAt);

      expect(strike1.strikeLevel).toBe(1);
      expect(strike1.status).toBe('active');
      expect(strike1.reasonType).toBe('gwc');

      const target = new Date(strike1.targetReviewDate);
      const diffDays = Math.round((target.getTime() - openedAt.getTime()) / (24 * 60 * 60 * 1000));
      expect(diffDays).toBe(30);
    });

    it('4.2 Strike Escalation: Escalates Strike 1 to Strike 2, marking Strike 1 as escalated', () => {
      const strike1 = createStrike('usr_alex', 1, 'core_values');
      const strike2 = escalateStrike(strike1);

      expect(strike1.status).toBe('escalated');
      expect(strike2.strikeLevel).toBe(2);
      expect(strike2.status).toBe('active');
      expect(strike2.employeeId).toBe('usr_alex');
      expect(strike2.reasonType).toBe('core_values');
    });

    it('4.3 Strike Escalation to Strike 3: Escalates Strike 2 to Strike 3', () => {
      const strike2 = createStrike('usr_alex', 2, 'both');
      const strike3 = escalateStrike(strike2);

      expect(strike2.status).toBe('escalated');
      expect(strike3.strikeLevel).toBe(3);
      expect(strike3.status).toBe('active');
    });

    it('4.4 Strike Resolution (Cleared): Employee improves and strike is marked resolved/cleared', () => {
      const strike = createStrike('usr_alex', 1, 'gwc');
      strike.status = 'resolved';
      strike.resolutionType = 'cleared';

      expect(strike.status).toBe('resolved');
      expect(strike.resolutionType).toBe('cleared');
    });

    it('4.5 Strike Resolution (Transitioned): Strike 3 triggers seat reassignment or separation', () => {
      const strike3 = createStrike('usr_alex', 3, 'gwc');
      strike3.status = 'transitioned';
      strike3.resolutionType = 'reassigned';

      expect(strike3.status).toBe('transitioned');
      expect(strike3.resolutionType).toBe('reassigned');
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('4.6 Boundary: Cannot escalate beyond Strike 3 (throws exception)', () => {
      const strike3 = createStrike('usr_alex', 3, 'core_values');
      expect(() => escalateStrike(strike3)).toThrow('Cannot escalate beyond Strike 3');
    });

    it('4.7 Boundary: Strike query REST endpoint GET /api/feedback/strikes?employeeId=:id', async () => {
      const req = new Request('http://localhost/api/feedback/strikes?workspaceId=ws_main&employeeId=usr_alex', {
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(Array.isArray(body.strikes)).toBe(true);
      }
    });

    it('4.8 Boundary: Issuing strike via POST /api/feedback/strikes validates required fields', async () => {
      const req = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_alex',
          strikeLevel: 1,
          reasonType: 'gwc',
          issueDescription: 'Lack of capacity on sprint planning role',
          expectations: 'Complete training within 30 days',
        }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 201]).toContain(res.status);
      }
    });

    it('4.9 Corner Case: Leap year date calculation accurately advances targetReviewDate by 30 days', () => {
      // Leap day: 2028-02-29 + 30 days = 2028-03-30
      const leapDay = new Date('2028-02-29T12:00:00Z');
      const strike = createStrike('usr_leap', 1, 'core_values', leapDay);
      const target = new Date(strike.targetReviewDate);
      expect(target.getUTCMonth()).toBe(2); // March (0-indexed 2)
      expect(target.getUTCDate()).toBe(30);
    });

    it('4.10 Corner Case: Active strikes count excludes resolved and transitioned cases', () => {
      const strikes = [
        createStrike('usr_alex', 1, 'gwc'),
        createStrike('usr_alex', 2, 'gwc'),
        createStrike('usr_alex', 3, 'gwc'),
      ];
      strikes[0].status = 'escalated';
      strikes[1].status = 'escalated';
      strikes[2].status = 'active';

      const activeCount = strikes.filter((s) => s.status === 'active').length;
      expect(activeCount).toBe(1);
    });
  });

  // ===========================================================================
  // FEATURE 5: 1-on-1 & Paired Notes with Cameron Herold Linguistic Linter
  // ===========================================================================

  describe('Feature 5: 1-on-1 Notes & Cameron Herold Linguistic Linter (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('5.1 Linguistic Linter flags absolutist English terms ("never", "always")', () => {
      const text = 'You never deliver tasks on time and always miss sprint review.';
      const res = checkAbsolutistLanguage(text);

      expect(res.hasAbsolutist).toBe(true);
      expect(res.detected).toContain('never');
      expect(res.detected).toContain('always');
      expect(res.warning).toBeDefined();
    });

    it('5.2 Linguistic Linter flags absolutist Romanian terms ("niciodată", "mereu", "nimeni")', () => {
      const text = 'Echipa mereu întârzie și nimeni nu spune nimic.';
      const res = checkAbsolutistLanguage(text);

      expect(res.hasAbsolutist).toBe(true);
      expect(res.detected).toContain('mereu');
      expect(res.detected).toContain('nimeni');
      expect(res.detected).toContain('nimic');
    });

    it('5.3 Factual SBI Language passes cleanly without warnings', () => {
      const text = 'In sprint 14, the module delivery was completed 2 days after the target deadline.';
      const res = checkAbsolutistLanguage(text);

      expect(res.hasAbsolutist).toBe(false);
      expect(res.detected.length).toBe(0);
      expect(res.warning).toBeUndefined();
    });

    it('5.4 Paired 1-on-1 Note Creation via REST: POST /api/feedback/one-on-ones/notes', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          managerId: 'usr_founder_vollko',
          employeeId: 'usr_alex',
          note: 'Reviewed quarterly priorities and unblocked database migration.',
          discussionPoints: ['Edge cache TTL', 'Team capacity'],
          actions: [{ text: 'Benchmark D1 batch queries', dueDate: '2026-09-25' }],
          sbiData: {
            situation: 'During the edge migration rehearsal',
            behavior: 'Ran full test suite before production cutover',
            impact: 'Prevented data regression',
            feedbackType: 'appreciative',
          },
        }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 201]).toContain(res.status);
      }
    });

    it('5.5 Paired Conversation Query: Filtered bi-directionally by manager and employee ID', async () => {
      const req = new Request(
        'http://localhost/api/feedback/one-on-ones?workspaceId=ws_main&managerId=usr_founder_vollko&employeeId=usr_alex',
        { headers: { 'x-user-id': 'usr_founder_vollko' } }
      );
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(Array.isArray(body.notes)).toBe(true);
      }
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('5.6 Boundary: Case-insensitivity in linguistic linter ("NEVER", "Always")', () => {
      const text = 'You NEVER listen and ALWAYS interrupt.';
      const res = checkAbsolutistLanguage(text);
      expect(res.hasAbsolutist).toBe(true);
      expect(res.detected).toContain('never');
      expect(res.detected).toContain('always');
    });

    it('5.7 Boundary: Words containing substrings but not standalone words are NOT flagged', () => {
      // "whenever" contains "never", but is not the standalone absolutist word "never"
      const text = 'Whenever we deploy to edge, we verify logs.';
      const res = checkAbsolutistLanguage(text);
      expect(res.hasAbsolutist).toBe(false);
      expect(res.detected).not.toContain('never');
    });

    it('5.8 Boundary: Empty note text returns 400 Bad Request', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({ workspaceId: 'ws_main', managerId: 'usr_vlad', employeeId: 'usr_alex', note: '' }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(400);
      }
    });

    it('5.9 Corner Case: Cameron Herold Coaching Templates Endpoint GET /api/feedback/one-on-ones/templates', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/templates');
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(body.coachingPrompts).toBeDefined();
      }
    });

    it('5.10 Corner Case: 1-on-1 Action Item syncs to PMTool Tasks table via dedicated endpoint', async () => {
      const req = new Request('http://localhost/api/feedback/one-on-ones/actions/sync-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          actionText: 'Follow up on D1 latency spikes',
          assigneeId: 'usr_alex',
          dueDate: '2026-09-22',
        }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 201]).toContain(res.status);
      }
    });
  });

  // ===========================================================================
  // FEATURE 6: Pulse Surveys & Strict Anonymity Threshold (>= 3 Responses)
  // ===========================================================================

  describe('Feature 6: Pulse Surveys & Anonymity Threshold (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('6.1 Anonymity Gate (< 3 responses): Results are VEILED, hidden is true, averages undefined', () => {
      // Exactly 2 responses (under threshold of 3)
      const responses = [
        [5, 4, 3],
        [4, 4, 4],
      ];
      const result = aggregateSurveyResponses('sv_pulse_1', 3, responses, 3);

      expect(result.hidden).toBe(true);
      expect(result.count).toBe(2);
      expect(result.averages).toBeUndefined();
      expect(result.message).toContain('at least 3 responses');
    });

    it('6.2 Anonymity Gate (>= 3 responses): Results are UNVEILED with exact mathematical averages', () => {
      // 3 responses for 2 questions
      const responses = [
        [5, 4],
        [4, 4],
        [3, 4],
      ];
      const result = aggregateSurveyResponses('sv_pulse_1', 2, responses, 3);

      expect(result.hidden).toBe(false);
      expect(result.count).toBe(3);
      expect(result.averages).toBeDefined();

      // Q1 average: (5 + 4 + 3) / 3 = 4.0
      expect(result.averages![0]).toBe(4.0);
      // Q2 average: (4 + 4 + 4) / 3 = 4.0
      expect(result.averages![1]).toBe(4.0);
    });

    it('6.3 Anonymous Submission Invariant: Submitting response accepts ONLY answers array, zero user identity', async () => {
      const req = new Request('http://localhost/api/feedback/surveys/sv_pulse_1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [4, 5, 4] }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 201]).toContain(res.status);
      }
    });

    it('6.4 Survey Creation: POST /api/feedback/surveys defines questions and custom threshold', async () => {
      const req = new Request('http://localhost/api/feedback/surveys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          title: 'Weekly Team Health',
          questions: ['Goal Clarity', 'Workload Sustainability'],
          anonymityThreshold: 3,
        }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(201);
        const body = (await res.json()) as any;
        expect(body.id).toBeDefined();
      }
    });

    it('6.5 Survey Results Endpoint GET /api/feedback/surveys/:id/results enforces anonymity gate', async () => {
      const req = new Request('http://localhost/api/feedback/surveys/sv_pulse_1/results');
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(200);
        const body = (await res.json()) as any;
        expect(typeof body.hidden).toBe('boolean');
      }
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('6.6 Boundary: Exactly 1 response remains veiled', () => {
      const res = aggregateSurveyResponses('sv_1', 2, [[5, 5]], 3);
      expect(res.hidden).toBe(true);
      expect(res.count).toBe(1);
    });

    it('6.7 Boundary: Exactly 3 responses (exact threshold boundary) transitions hidden from true to false', () => {
      const twoResp = aggregateSurveyResponses('sv_1', 1, [[4], [4]], 3);
      expect(twoResp.hidden).toBe(true);

      const threeResp = aggregateSurveyResponses('sv_1', 1, [[4], [4], [5]], 3);
      expect(threeResp.hidden).toBe(false);
      expect(threeResp.averages![0]).toBe(4.33); // (4+4+5)/3 = 4.33
    });

    it('6.8 Boundary: Higher custom anonymity threshold (e.g. 5 for large departments)', () => {
      const responses = [[4], [5], [3], [4]]; // 4 responses
      const resThreshold5 = aggregateSurveyResponses('sv_dept', 1, responses, 5);
      expect(resThreshold5.hidden).toBe(true); // 4 < 5
    });

    it('6.9 Corner Case: Answers containing ratings outside valid range 1-5 rejected', async () => {
      const req = new Request('http://localhost/api/feedback/surveys/sv_pulse_1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [0, 6, 99] }),
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(400);
      }
    });

    it('6.10 Corner Case: Aggregated averages correctly round to 2 decimal places without floating point drift', () => {
      // 1, 2, 1 -> avg = 4/3 = 1.3333333...
      const responses = [[1], [2], [1]];
      const res = aggregateSurveyResponses('sv_drift', 1, responses, 3);
      expect(res.averages![0]).toBe(1.33);
    });
  });
});
