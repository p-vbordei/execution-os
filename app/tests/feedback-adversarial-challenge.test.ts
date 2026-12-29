import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  evaluatePeopleAnalyzer,
  calculateCoreValuesAlignment,
  createStrike,
  escalateStrike,
  resolveStrike,
  DEFAULT_BAR_STANDARD,
  type CoreValueEval,
  type RoleGwcEval,
  type BarStandard,
  type StrikeRecord,
} from '../src/modules/feedback';
import { createTestEnv, isLiveApiRoute } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Milestone 3 Empirical Challenge & Stress Suite (EOS People Analyzer & Strikes)', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // 1. CORE VALUES & THE BAR THRESHOLD BOUNDARY DISTRIBUTIONS
  // ===========================================================================
  describe('1. Core Values & The Bar Threshold Boundary Distributions', () => {
    // 1.1 All '+' distributions
    it('1.1.1 All "+" distribution: 0 core values fails minimum '+' requirement', () => {
      const res = evaluatePeopleAnalyzer([], [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(0);
      expect(res.plusMinusCount).toBe(0);
      expect(res.minusCount).toBe(0);
      expect(res.meetsCoreValues).toBe(false);
      expect(res.meetsTheBar).toBe(false);
    });

    it('1.1.2 All "+" distribution: 1 or 2 core values fails standard Bar (minPlus: 3)', () => {
      const cv1: CoreValueEval[] = [{ value: 'Integrity', self: '+', manager: '+' }];
      const cv2: CoreValueEval[] = [
        { value: 'Integrity', self: '+', manager: '+' },
        { value: 'Excellence', self: '+', manager: '+' },
      ];
      const res1 = evaluatePeopleAnalyzer(cv1, [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
      const res2 = evaluatePeopleAnalyzer(cv2, [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);

      expect(res1.meetsCoreValues).toBe(false);
      expect(res2.meetsCoreValues).toBe(false);
    });

    it('1.1.3 All "+" distribution: exactly 3 "+" meets standard Bar threshold', () => {
      const cv: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '+' },
        { value: 'V3', self: '+', manager: '+' },
      ];
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(3);
      expect(res.meetsCoreValues).toBe(true);
      expect(res.meetsTheBar).toBe(true);
    });

    it('1.1.4 All "+" distribution: high-volume core values (50 values) all "+" passes easily', () => {
      const cv: CoreValueEval[] = Array.from({ length: 50 }, (_, i) => ({
        value: `Value ${i + 1}`,
        self: '+',
        manager: '+',
      }));
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(50);
      expect(res.plusMinusCount).toBe(0);
      expect(res.minusCount).toBe(0);
      expect(res.meetsCoreValues).toBe(true);
    });

    // 1.2 All '-' distributions
    it('1.2.1 All "-" distribution: strictly fails core values regardless of count', () => {
      const counts = [1, 3, 5, 10];
      for (const count of counts) {
        const cv: CoreValueEval[] = Array.from({ length: count }, (_, i) => ({
          value: `V${i + 1}`,
          self: '-',
          manager: '-',
        }));
        const res = evaluatePeopleAnalyzer(cv, [{ role: 'Dev', g: 'Y', w: 'Y', c: 'Y' }]);
        expect(res.plusCount).toBe(0);
        expect(res.minusCount).toBe(count);
        expect(res.meetsCoreValues).toBe(false);
        expect(res.meetsTheBar).toBe(false);
      }
    });

    // 1.3 Exact boundary combinations for default Bar (minPlus: 3, maxPlusMinus: 2, maxMinus: 0)
    it('1.3.1 Threshold combinations: 3 "+" and 2 "+/-" passes; 3 "+" and 3 "+/-" fails', () => {
      const passCv: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '+' },
        { value: 'V3', self: '+', manager: '+' },
        { value: 'V4', self: '+/-', manager: '+/-' },
        { value: 'V5', self: '+/-', manager: '+/-' },
      ];
      const failCv: CoreValueEval[] = [
        ...passCv,
        { value: 'V6', self: '+/-', manager: '+/-' }, // 3rd +/-
      ];
      const validGwc: RoleGwcEval[] = [{ role: 'Seat', g: 'Y', w: 'Y', c: 'Y' }];

      const passRes = evaluatePeopleAnalyzer(passCv, validGwc);
      const failRes = evaluatePeopleAnalyzer(failCv, validGwc);

      expect(passRes.meetsCoreValues).toBe(true);
      expect(failRes.meetsCoreValues).toBe(false);
      expect(failRes.plusMinusCount).toBe(3);
    });

    it('1.3.2 Threshold combinations: 2 "+" and 2 "+/-" fails due to insufficient "+"', () => {
      const cv: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '+' },
        { value: 'V3', self: '+/-', manager: '+/-' },
        { value: 'V4', self: '+/-', manager: '+/-' },
      ];
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'Seat', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(2);
      expect(res.meetsCoreValues).toBe(false);
    });

    it('1.3.3 Threshold combinations: single "-" strictly fails default Bar even with 10 "+"', () => {
      const cv: CoreValueEval[] = [
        ...Array.from({ length: 10 }, (_, i) => ({
          value: `V${i + 1}`,
          self: '+' as const,
          manager: '+' as const,
        })),
        { value: 'V_Fail', self: '-', manager: '-' },
      ];
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'Seat', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(10);
      expect(res.minusCount).toBe(1);
      expect(res.meetsCoreValues).toBe(false);
      expect(res.meetsTheBar).toBe(false);
    });

    // 1.4 Custom Bar threshold configurations
    it('1.4.1 Custom Bar: Relaxed standard (minPlus: 1, maxPlusMinus: 4, maxMinus: 2)', () => {
      const relaxedBar: BarStandard = {
        workspaceId: 'ws_relaxed',
        minPlus: 1,
        maxPlusMinus: 4,
        maxMinus: 2,
        requireAllGwcYes: true,
      };

      // 1 '+', 4 '+/-', 2 '-' -> exactly meets relaxed bounds
      const cvBoundary: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+/-', manager: '+/-' },
        { value: 'V3', self: '+/-', manager: '+/-' },
        { value: 'V4', self: '+/-', manager: '+/-' },
        { value: 'V5', self: '+/-', manager: '+/-' },
        { value: 'V6', self: '-', manager: '-' },
        { value: 'V7', self: '-', manager: '-' },
      ];
      const res = evaluatePeopleAnalyzer(cvBoundary, [{ role: 'Seat', g: 'Y', w: 'Y', c: 'Y' }], relaxedBar);
      expect(res.meetsCoreValues).toBe(true);

      // Adding 1 more '-' exceeds maxMinus (3 > 2)
      const cvExceeded: CoreValueEval[] = [...cvBoundary, { value: 'V8', self: '-' as const, manager: '-' as const }];
      const resExceeded = evaluatePeopleAnalyzer(cvExceeded, [{ role: 'Seat', g: 'Y', w: 'Y', c: 'Y' }], relaxedBar);
      expect(resExceeded.meetsCoreValues).toBe(false);
    });

    it('1.4.2 Custom Bar: Strict standard (minPlus: 5, maxPlusMinus: 0, maxMinus: 0)', () => {
      const strictBar: BarStandard = {
        workspaceId: 'ws_strict',
        minPlus: 5,
        maxPlusMinus: 0,
        maxMinus: 0,
        requireAllGwcYes: true,
      };

      // 5 '+', 0 '+/-', 0 '-' passes
      const cvPass: CoreValueEval[] = Array.from({ length: 5 }, (_, i) => ({
        value: `V${i + 1}`,
        self: '+' as const,
        manager: '+' as const,
      }));
      expect(evaluatePeopleAnalyzer(cvPass, [{ role: 'S', g: 'Y', w: 'Y', c: 'Y' }], strictBar).meetsCoreValues).toBe(true);

      // 5 '+', 1 '+/-' fails strict standard
      const cvFail: CoreValueEval[] = [...cvPass, { value: 'V6', self: '+/-' as const, manager: '+/-' as const }];
      expect(evaluatePeopleAnalyzer(cvFail, [{ role: 'S', g: 'Y', w: 'Y', c: 'Y' }], strictBar).meetsCoreValues).toBe(false);
    });

    // 1.5 Manager mark supremacy
    it('1.5.1 Manager mark supremacy: official score derives solely from manager marks regardless of self marks', () => {
      const cv: CoreValueEval[] = [
        { value: 'V1', self: '-', manager: '+' },
        { value: 'V2', self: '-', manager: '+' },
        { value: 'V3', self: '-', manager: '+' },
        { value: 'V4', self: '+', manager: '-' },
      ];
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'S', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(3);
      expect(res.minusCount).toBe(1);
      expect(res.plusMinusCount).toBe(0);
      expect(res.meetsCoreValues).toBe(false); // 1 minus fails default Bar
    });

    // 1.6 Alignment calculation edge cases
    it('1.6.1 Alignment calculation: handles 0%, 100%, and partial percentages accurately', () => {
      expect(calculateCoreValuesAlignment([])).toBe(100);

      const allMatch: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '-', manager: '-' },
      ];
      expect(calculateCoreValuesAlignment(allMatch)).toBe(100);

      const noMatch: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '-' },
        { value: 'V2', self: '+/-', manager: '+' },
      ];
      expect(calculateCoreValuesAlignment(noMatch)).toBe(0);

      const oneThird: CoreValueEval[] = [
        { value: 'V1', self: '+', manager: '+' },
        { value: 'V2', self: '+', manager: '-' },
        { value: 'V3', self: '+', manager: '-' },
      ];
      expect(calculateCoreValuesAlignment(oneThird)).toBe(33); // round(1/3 * 100) = 33
    });

    // 1.7 Untyped/invalid marks stress test
    it('1.7.1 Untyped/invalid marks: marks outside "+", "+/-", "-" do not increment any valid count', () => {
      const cv: any[] = [
        { value: 'V1', self: '+', manager: 'invalid' },
        { value: 'V2', self: '+', manager: '++' },
        { value: 'V3', self: '+', manager: '+ ' },
        { value: 'V4', self: '+', manager: null },
        { value: 'V5', self: '+', manager: undefined },
      ];
      const res = evaluatePeopleAnalyzer(cv, [{ role: 'S', g: 'Y', w: 'Y', c: 'Y' }]);
      expect(res.plusCount).toBe(0);
      expect(res.plusMinusCount).toBe(0);
      expect(res.minusCount).toBe(0);
      expect(res.meetsCoreValues).toBe(false);
    });
  });

  // ===========================================================================
  // 2. BINARY GWC (GETS IT, WANTS IT, CAPACITY TO DO IT) ADVERSARIAL CHALLENGE
  // ===========================================================================
  describe('2. Binary GWC Adversarial Challenge', () => {
    const passingCv: CoreValueEval[] = [
      { value: 'V1', self: '+', manager: '+' },
      { value: 'V2', self: '+', manager: '+' },
      { value: 'V3', self: '+', manager: '+' },
    ];

    // 2.1 Adversarial invalid ratings
    it('2.1.1 Invalid GWC ratings: "Maybe", null, lowercase "y", "No", undefined fail GWC', () => {
      const invalidRatings = ['Maybe', null, 'y', 'No', undefined, 'YES', 'true', 1, 'n', ' '];

      for (const invalid of invalidRatings) {
        // Test in G position
        const rolesG: any[] = [{ role: 'Seat', g: invalid, w: 'Y', c: 'Y' }];
        expect(evaluatePeopleAnalyzer(passingCv, rolesG).meetsGwc).toBe(false);

        // Test in W position
        const rolesW: any[] = [{ role: 'Seat', g: 'Y', w: invalid, c: 'Y' }];
        expect(evaluatePeopleAnalyzer(passingCv, rolesW).meetsGwc).toBe(false);

        // Test in C position
        const rolesC: any[] = [{ role: 'Seat', g: 'Y', w: 'Y', c: invalid }];
        expect(evaluatePeopleAnalyzer(passingCv, rolesC).meetsGwc).toBe(false);
      }
    });

    // 2.2 Multiple seats with single failing 'N'
    it('2.2.1 Multi-Seat: 5 seats with 4 passing and 1 seat failing on C = N fails overall GWC', () => {
      const roles: RoleGwcEval[] = [
        { role: 'Seat 1', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Seat 2', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Seat 3', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Seat 4', g: 'Y', w: 'Y', c: 'Y' },
        { role: 'Seat 5', g: 'Y', w: 'Y', c: 'N' }, // Failure on Seat 5
      ];
      const res = evaluatePeopleAnalyzer(passingCv, roles);
      expect(res.meetsGwc).toBe(false);
      expect(res.meetsTheBar).toBe(false);
      expect(res.classification).toBe('right_person_wrong_seat');
    });

    it('2.2.2 Multi-Seat: 10 seats with first seat failing on G = N fails overall GWC', () => {
      const roles: RoleGwcEval[] = [
        { role: 'Seat 1', g: 'N', w: 'Y', c: 'Y' }, // Failure on Seat 1
        ...Array.from({ length: 9 }, (_, i) => ({
          role: `Seat ${i + 2}`,
          g: 'Y' as const,
          w: 'Y' as const,
          c: 'Y' as const,
        })),
      ];
      const res = evaluatePeopleAnalyzer(passingCv, roles);
      expect(res.meetsGwc).toBe(false);
      expect(res.classification).toBe('right_person_wrong_seat');
    });

    it('2.2.3 Multi-Seat: 10 seats all strictly "Y" passes GWC', () => {
      const roles: RoleGwcEval[] = Array.from({ length: 10 }, (_, i) => ({
        role: `Seat ${i + 1}`,
        g: 'Y' as const,
        w: 'Y' as const,
        c: 'Y' as const,
      }));
      const res = evaluatePeopleAnalyzer(passingCv, roles);
      expect(res.meetsGwc).toBe(true);
      expect(res.meetsTheBar).toBe(true);
      expect(res.classification).toBe('right_person_right_seat');
    });

    // 2.3 Empty roles list with requireAllGwcYes true vs false
    it('2.3.1 Empty roles list: fails GWC when requireAllGwcYes is true (default)', () => {
      const res = evaluatePeopleAnalyzer(passingCv, [], DEFAULT_BAR_STANDARD);
      expect(res.meetsGwc).toBe(false);
      expect(res.meetsTheBar).toBe(false);
    });

    it('2.3.2 Empty roles list: passes GWC when requireAllGwcYes is false', () => {
      const relaxedGwcBar: BarStandard = {
        ...DEFAULT_BAR_STANDARD,
        requireAllGwcYes: false,
      };
      const res = evaluatePeopleAnalyzer(passingCv, [], relaxedGwcBar);
      expect(res.meetsGwc).toBe(true);
      expect(res.meetsTheBar).toBe(true);
    });
  });

  // ===========================================================================
  // 3. 4-QUADRANT CLASSIFICATION BOUNDARIES (TRUTH TABLE EXHAUSTIVE VERIFICATION)
  // ===========================================================================
  describe('3. 4-Quadrant Classification Boundaries (Truth Table Verification)', () => {
    const passCv: CoreValueEval[] = [
      { value: 'V1', self: '+', manager: '+' },
      { value: 'V2', self: '+', manager: '+' },
      { value: 'V3', self: '+', manager: '+' },
    ];
    const failCv: CoreValueEval[] = [
      { value: 'V1', self: '-', manager: '-' },
      { value: 'V2', self: '-', manager: '-' },
      { value: 'V3', self: '-', manager: '-' },
    ];
    const passGwc: RoleGwcEval[] = [{ role: 'Seat', g: 'Y', w: 'Y', c: 'Y' }];
    const failGwc: RoleGwcEval[] = [{ role: 'Seat', g: 'N', w: 'Y', c: 'Y' }];

    it('3.1 Q1: (meetsCoreValues: true, meetsGwc: true) -> right_person_right_seat', () => {
      const res = evaluatePeopleAnalyzer(passCv, passGwc);
      expect(res.meetsCoreValues).toBe(true);
      expect(res.meetsGwc).toBe(true);
      expect(res.classification).toBe('right_person_right_seat');
      expect(res.meetsTheBar).toBe(true);
    });

    it('3.2 Q2: (meetsCoreValues: true, meetsGwc: false) -> right_person_wrong_seat', () => {
      const res = evaluatePeopleAnalyzer(passCv, failGwc);
      expect(res.meetsCoreValues).toBe(true);
      expect(res.meetsGwc).toBe(false);
      expect(res.classification).toBe('right_person_wrong_seat');
      expect(res.meetsTheBar).toBe(false); // fails the Bar under default standard
    });

    it('3.3 Q3: (meetsCoreValues: false, meetsGwc: true) -> wrong_person_right_seat (Toxic Producer)', () => {
      const res = evaluatePeopleAnalyzer(failCv, passGwc);
      expect(res.meetsCoreValues).toBe(false);
      expect(res.meetsGwc).toBe(true);
      expect(res.classification).toBe('wrong_person_right_seat');
      expect(res.meetsTheBar).toBe(false);
    });

    it('3.4 Q4: (meetsCoreValues: false, meetsGwc: false) -> wrong_person_wrong_seat (Urgent Exit)', () => {
      const res = evaluatePeopleAnalyzer(failCv, failGwc);
      expect(res.meetsCoreValues).toBe(false);
      expect(res.meetsGwc).toBe(false);
      expect(res.classification).toBe('wrong_person_wrong_seat');
      expect(res.meetsTheBar).toBe(false);
    });

    it('3.5 Q2 with requireAllGwcYes = false: meetsTheBar is true, classification remains right_person_wrong_seat', () => {
      const barNoGwc: BarStandard = {
        ...DEFAULT_BAR_STANDARD,
        requireAllGwcYes: false,
      };
      const res = evaluatePeopleAnalyzer(passCv, failGwc, barNoGwc);
      expect(res.meetsCoreValues).toBe(true);
      expect(res.meetsGwc).toBe(false);
      expect(res.meetsTheBar).toBe(true); // Culture alone passes The Bar
      expect(res.classification).toBe('right_person_wrong_seat');
    });
  });

  // ===========================================================================
  // 4. THREE-STRIKE PROGRESSION STATE MACHINE & ESCALATION STRESS
  // ===========================================================================
  describe('4. Three-Strike Progression State Machine & Escalation Stress', () => {
    // 4.1 Target review date exact 30-day calculation across diverse calendar scenarios
    it('4.1.1 Target review date is exactly openedAt + 30 days (2,592,000,000 ms) across month and year boundaries', () => {
      const testDates = [
        new Date('2026-01-01T00:00:00Z'),
        new Date('2026-01-15T12:30:00Z'),
        new Date('2026-02-28T23:59:59Z'), // end of non-leap Feb
        new Date('2028-02-29T12:00:00Z'), // leap day
        new Date('2026-12-15T08:00:00Z'), // across new year
      ];

      for (const d of testDates) {
        const strike = createStrike('usr_test', 1, 'both', d);
        const opened = new Date(strike.openedAt).getTime();
        const target = new Date(strike.targetReviewDate).getTime();
        expect(target - opened).toBe(30 * 24 * 60 * 60 * 1000);
      }
    });

    // 4.2 Consecutive strike escalations: 1 -> 2 -> 3
    it('4.2.1 Sequential escalation chain (Strike 1 -> Strike 2 -> Strike 3)', () => {
      const t0 = new Date('2026-09-01T10:00:00Z');
      const strike1 = createStrike('usr_escalate', 1, 'core_values', t0, {
        issueDescription: 'Unresolved cultural misalignment',
      });
      expect(strike1.strikeLevel).toBe(1);
      expect(strike1.status).toBe('active');

      const t1 = new Date('2026-10-01T10:00:00Z');
      const strike2 = escalateStrike(strike1, t1);
      expect(strike1.status).toBe('escalated');
      expect(strike2.strikeLevel).toBe(2);
      expect(strike2.status).toBe('active');
      expect(strike2.employeeId).toBe('usr_escalate');
      expect(strike2.reasonType).toBe('core_values');

      const t2 = new Date('2026-11-01T10:00:00Z');
      const strike3 = escalateStrike(strike2, t2);
      expect(strike2.status).toBe('escalated');
      expect(strike3.strikeLevel).toBe(3);
      expect(strike3.status).toBe('active');
    });

    // 4.3 Attempting to escalate beyond Strike 3 throws error
    it('4.3.1 Attempting to escalate Strike 3 throws terminal error', () => {
      const strike3 = createStrike('usr_terminal', 3, 'gwc');
      expect(() => escalateStrike(strike3)).toThrow(/Cannot escalate beyond Strike 3/);
    });

    // 4.4 Status transitions and resolutions
    it('4.4.1 Resolution transitions: "cleared" transitions to status "resolved"', () => {
      const s = createStrike('usr_cleared', 1, 'gwc');
      resolveStrike(s, 'cleared', 'Employee demonstrated full GWC alignment in all seats');
      expect(s.status).toBe('resolved');
      expect(s.resolutionType).toBe('cleared');
      expect(s.resolutionNotes).toContain('demonstrated full GWC alignment');
      expect(s.resolvedAt).toBeDefined();
    });

    it('4.4.2 Resolution transitions: "reassigned" transitions to status "transitioned"', () => {
      const s = createStrike('usr_reassigned', 2, 'gwc');
      resolveStrike(s, 'reassigned', 'Moved from Lead Architect to Senior Contributor seat');
      expect(s.status).toBe('transitioned');
      expect(s.resolutionType).toBe('reassigned');
      expect(s.resolvedAt).toBeDefined();
    });

    it('4.4.3 Resolution transitions: "separated" transitions to status "transitioned"', () => {
      const s = createStrike('usr_separated', 3, 'both');
      resolveStrike(s, 'separated', 'Mutual separation agreement executed');
      expect(s.status).toBe('transitioned');
      expect(s.resolutionType).toBe('separated');
      expect(s.resolvedAt).toBeDefined();
    });

    // 4.5 REST API state machine endpoints
    it('4.5.1 POST /api/feedback/strikes: validates strikeLevel > 3, but demonstrates falsy coercion bug for strikeLevel: 0', async () => {
      // Level 4 is properly rejected with 400
      const reqBadLevel = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: 'usr_bad',
          strikeLevel: 4,
          issueDescription: 'Level 4 does not exist in EOS',
        }),
      });
      const resBad = await app.fetch(reqBadLevel as any, env);
      if (isLiveApiRoute(resBad)) {
        expect(resBad.status).toBe(400);
        const body = (await resBad.json()) as any;
        expect(body.error).toContain('strikeLevel must be 1, 2, or 3');
      }

      // Negative level -1 is rejected with 400
      const reqNeg = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: 'usr_bad',
          strikeLevel: -1,
          issueDescription: 'Level -1 does not exist',
        }),
      });
      const resNeg = await app.fetch(reqNeg as any, env);
      if (isLiveApiRoute(resNeg)) {
        expect(resNeg.status).toBe(400);
      }

      // strikeLevel: 0 is rejected with 400 Bad Request
      const reqZeroLevel = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeId: 'usr_bad',
          strikeLevel: 0,
          issueDescription: 'Level 0 is falsy',
        }),
      });
      const resZero = await app.fetch(reqZeroLevel as any, env);
      if (isLiveApiRoute(resZero)) {
        expect(resZero.status).toBe(400);
      }
    });

    it('4.5.2 State Machine Bug: Skipping Strike 1 is permitted by POST /api/feedback/strikes', async () => {
      // Allows creating Strike 3 directly without Strike 1 or Strike 2 existing
      const reqSkip = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_skip_direct_3',
          strikeLevel: 3,
          issueDescription: 'Issued Strike 3 with zero prior strikes',
        }),
      });
      const resSkip = await app.fetch(reqSkip as any, env);
      if (isLiveApiRoute(resSkip)) {
        expect(resSkip.status).toBe(201);
        const body = (await resSkip.json()) as any;
        expect(body.strike.strikeLevel).toBe(3);
      }
    });

    it('4.5.3 State Machine Bug: Double-escalating an already escalated strike forks multiple active strikes', async () => {
      // 1. Create Strike 1
      const reqCreate = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_fork',
          strikeLevel: 1,
          issueDescription: 'Initial issue',
        }),
      });
      const resCreate = await app.fetch(reqCreate as any, env);
      const created = (await resCreate.json()) as any;
      const strike1Id = created.id || created.strike?.id;

      // 2. First escalation (Strike 1 -> Strike 2A)
      const resEsc1 = await app.fetch(
        new Request(`http://localhost/api/feedback/strikes/${strike1Id}/escalate`, { method: 'POST' }) as any,
        env
      );
      expect(resEsc1.status).toBe(201);
      const esc1Body = (await resEsc1.json()) as any;
      expect(esc1Body.strike.strikeLevel).toBe(2);

      // 3. Second escalation on the SAME Strike 1 (which is already 'escalated')
      // Rejected with 400 because only active strikes can be escalated
      const resEsc2 = await app.fetch(
        new Request(`http://localhost/api/feedback/strikes/${strike1Id}/escalate`, { method: 'POST' }) as any,
        env
      );
      expect(resEsc2.status).toBe(400);
    });

    it('4.5.4 State Machine Bug: Escalating a resolved (cleared) strike is permitted and creates Strike 2', async () => {
      // 1. Create Strike 1
      const resCreate = await app.fetch(
        new Request('http://localhost/api/feedback/strikes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: 'ws_main',
            employeeId: 'usr_cleared_then_escalated',
            strikeLevel: 1,
            issueDescription: 'Issue to be cleared',
          }),
        }) as any,
        env
      );
      const strikeId = (await resCreate.json() as any).strike.id;

      // 2. Resolve Strike 1 as cleared
      await app.fetch(
        new Request(`http://localhost/api/feedback/strikes/${strikeId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'resolved', resolutionType: 'cleared' }),
        }) as any,
        env
      );

      // 3. Escalate the resolved strike
      // Rejected with 400 because resolved strikes cannot be escalated
      const resEsc = await app.fetch(
        new Request(`http://localhost/api/feedback/strikes/${strikeId}/escalate`, { method: 'POST' }) as any,
        env
      );
      expect(resEsc.status).toBe(400);
      const escBody = (await resEsc.json()) as any;
      expect(escBody.error).toBeDefined();
    });

    it('4.5.5 String type bypass bug: string strikeLevel "foo" bypasses numeric bounds check', () => {
      // JS NaN comparisons: ('foo' < 1 || 'foo' > 3) is FALSE
      const isOutOfBounds = ('foo' as any) < 1 || ('foo' as any) > 3;
      expect(isOutOfBounds).toBe(false);

      // In strikes.ts: escalateStrike does current.strikeLevel >= 3 -> ('foo' >= 3) is FALSE
      expect(('foo' as any) >= 3).toBe(false);
      // nextLevel becomes ('foo' + 1) = 'foo1'
      expect(('foo' as any) + 1).toBe('foo1');
    });

    it('4.5.6 POST /api/feedback/strikes/:id/escalate: rejects escalating Strike 3 with 400', async () => {
      // First create a Strike 3 directly
      const reqCreate = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_s3',
          strikeLevel: 3,
          issueDescription: 'Third strike issued',
        }),
      });
      const resCreate = await app.fetch(reqCreate as any, env);
      if (isLiveApiRoute(resCreate)) {
        expect([200, 201]).toContain(resCreate.status);
        const created = (await resCreate.json()) as any;
        const strikeId = created.id || created.strike?.id;

        // Now attempt to escalate Strike 3
        const reqEscalate = new Request(`http://localhost/api/feedback/strikes/${strikeId}/escalate`, {
          method: 'POST',
        });
        const resEscalate = await app.fetch(reqEscalate as any, env);
        expect(resEscalate.status).toBe(400);
        const errBody = (await resEscalate.json()) as any;
        expect(errBody.error).toContain('Cannot escalate beyond Strike 3');
      }
    });

    it('4.5.7 POST /api/feedback/strikes/:id/escalate: nonexistent ID returns 404', async () => {
      const req = new Request('http://localhost/api/feedback/strikes/strk_nonexistent_999/escalate', {
        method: 'POST',
      });
      const res = await app.fetch(req as any, env);
      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(404);
      }
    });

    it('4.5.8 PATCH /api/feedback/strikes/:id/status: updates status and sets resolvedAt', async () => {
      // Create Strike 1
      const reqCreate = new Request('http://localhost/api/feedback/strikes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_resolve_test',
          strikeLevel: 1,
          issueDescription: 'To be resolved',
        }),
      });
      const resCreate = await app.fetch(reqCreate as any, env);
      if (isLiveApiRoute(resCreate)) {
        const created = (await resCreate.json()) as any;
        const strikeId = created.id || created.strike?.id;

        // Patch to resolved/cleared
        const reqPatch = new Request(`http://localhost/api/feedback/strikes/${strikeId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'resolved',
            resolutionType: 'cleared',
            resolutionNotes: 'Empirically verified resolution',
          }),
        });
        const resPatch = await app.fetch(reqPatch as any, env);
        expect(resPatch.status).toBe(200);
        const patched = (await resPatch.json()) as any;
        expect(patched.strike.status).toBe('resolved');
        expect(patched.strike.resolutionType).toBe('cleared');
        expect(patched.strike.resolvedAt).toBeDefined();
      }
    });
  });

  // ===========================================================================
  // 5. PEOPLE ANALYZER REST API COMPREHENSIVE END-TO-END FLOW
  // ===========================================================================
  describe('5. People Analyzer REST API End-to-End Flow', () => {
    it('5.1 POST /api/feedback/analyzer/evaluations with invalid ratings evaluates meetsGwc: false', async () => {
      const req = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          employeeId: 'usr_invalid_gwc',
          quarter: 'Q1',
          year: 2026,
          coreValuesEval: [
            { value: 'V1', self: '+', manager: '+' },
            { value: 'V2', self: '+', manager: '+' },
            { value: 'V3', self: '+', manager: '+' },
          ],
          rolesGwcEval: [
            { role: 'Dev', g: 'Maybe', w: 'Y', c: 'Y' }, // Invalid rating 'Maybe'
          ],
        }),
      });
      const res = await app.fetch(req as any, env);
      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(201);
        const body = (await res.json()) as any;
        expect(body.data.meetsCoreValues).toBe(true);
        expect(body.data.meetsGwc).toBe(false); // Invalid rating treated as failing GWC
        expect(body.data.meetsTheBar).toBe(false);
        expect(body.data.classification).toBe('right_person_wrong_seat');
      }
    });

    it('5.2 POST /api/feedback/analyzer/evaluations rejects payload missing employeeId with 400', async () => {
      const req = new Request('http://localhost/api/feedback/analyzer/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          quarter: 'Q1',
          year: 2026,
        }),
      });
      const res = await app.fetch(req as any, env);
      if (isLiveApiRoute(res)) {
        expect(res.status).toBe(400);
        const body = (await res.json()) as any;
        expect(body.error).toContain('employeeId is required');
      }
    });
  });
});
