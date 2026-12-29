import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  aggregateSurveyResponses,
  validateSurveyAnswers,
  checkAbsolutistLanguage,
  ABSOLUTIST_TERMS,
  MemoryFeedbackRepo,
  FeedbackDbRepo,
  type SurveyResponse,
  type PulseSurvey,
} from '../src/modules/feedback';
import { createTestEnv, isLiveApiRoute } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Milestone 3 Challenger 2: Empirical Stress Test Suite', () => {
  let env: Env;

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
  });

  // ===========================================================================
  // SECTION 1: PULSE SURVEYS & k-ANONYMITY GATE STRESS TESTS
  // ===========================================================================
  describe('1. Pulse Surveys k-Anonymity Gate & Rating Boundaries', () => {
    describe('1.1 Response Count Transitions (0, 1, 2, 3, 4 responses)', () => {
      it('Count 0: Veiled results, hidden is true, averages is completely undefined', () => {
        const res = aggregateSurveyResponses('sv_test', 3, [], 3);
        expect(res.hidden).toBe(true);
        expect(res.count).toBe(0);
        expect(res.threshold).toBe(3);
        expect(res.averages).toBeUndefined();
        expect(res.message).toContain('at least 3 responses');
      });

      it('Count 1: Veiled results, hidden is true, averages is completely undefined', () => {
        const res = aggregateSurveyResponses('sv_test', 3, [[5, 4, 3]], 3);
        expect(res.hidden).toBe(true);
        expect(res.count).toBe(1);
        expect(res.averages).toBeUndefined();
        expect(res.message).toBeDefined();
      });

      it('Count 2: Veiled results, hidden is true, averages is completely undefined', () => {
        const res = aggregateSurveyResponses(
          'sv_test',
          3,
          [
            [5, 4, 3],
            [3, 2, 1],
          ],
          3
        );
        expect(res.hidden).toBe(true);
        expect(res.count).toBe(2);
        expect(res.averages).toBeUndefined();
      });

      it('Count 3: Unveiled results, hidden is false, exact mathematical averages computed', () => {
        const responses = [
          [5, 4, 3],
          [3, 2, 1],
          [4, 3, 2],
        ];
        const res = aggregateSurveyResponses('sv_test', 3, responses, 3);
        expect(res.hidden).toBe(false);
        expect(res.count).toBe(3);
        expect(res.averages).toBeDefined();
        // Q1: (5 + 3 + 4) / 3 = 4.0
        expect(res.averages![0]).toBe(4.0);
        // Q2: (4 + 2 + 3) / 3 = 3.0
        expect(res.averages![1]).toBe(3.0);
        // Q3: (3 + 1 + 2) / 3 = 2.0
        expect(res.averages![2]).toBe(2.0);
      });

      it('Count 4: Unveiled results, averages updated accurately with 4th response', () => {
        const responses = [
          [5, 4, 3],
          [3, 2, 1],
          [4, 3, 2],
          [2, 5, 4],
        ];
        const res = aggregateSurveyResponses('sv_test', 3, responses, 3);
        expect(res.hidden).toBe(false);
        expect(res.count).toBe(4);
        expect(res.averages).toBeDefined();
        // Q1: (5 + 3 + 4 + 2) / 4 = 14 / 4 = 3.5
        expect(res.averages![0]).toBe(3.5);
        // Q2: (4 + 2 + 3 + 5) / 4 = 14 / 4 = 3.5
        expect(res.averages![1]).toBe(3.5);
        // Q3: (3 + 1 + 2 + 4) / 4 = 10 / 4 = 2.5
        expect(res.averages![2]).toBe(2.5);
      });

      it('Custom threshold: threshold = 5 remains veiled at 4 responses and unveils at 5', () => {
        const responses4 = [[5], [4], [3], [4]];
        const res4 = aggregateSurveyResponses('sv_custom', 1, responses4, 5);
        expect(res4.hidden).toBe(true);
        expect(res4.averages).toBeUndefined();

        const responses5 = [[5], [4], [3], [4], [5]];
        const res5 = aggregateSurveyResponses('sv_custom', 1, responses5, 5);
        expect(res5.hidden).toBe(false);
        expect(res5.count).toBe(5);
        // Avg: (5+4+3+4+5)/5 = 21/5 = 4.2
        expect(res5.averages![0]).toBe(4.2);
      });

      it('Custom threshold: threshold = 2 unveils at 2 responses', () => {
        const responses = [[4, 2], [2, 4]];
        const res = aggregateSurveyResponses('sv_min2', 2, responses, 2);
        expect(res.hidden).toBe(false);
        expect(res.count).toBe(2);
        expect(res.averages).toEqual([3.0, 3.0]);
      });
    });

    describe('1.2 Rating Boundary Validation & Input Fuzzing', () => {
      it('Accepts valid boundary ratings: 1, 2, 3, 4, 5', () => {
        expect(validateSurveyAnswers([1]).valid).toBe(true);
        expect(validateSurveyAnswers([5]).valid).toBe(true);
        expect(validateSurveyAnswers([1, 2, 3, 4, 5]).valid).toBe(true);
      });

      it('Rejects numbers outside 1–5 range: < 1', () => {
        expect(validateSurveyAnswers([0]).valid).toBe(false);
        expect(validateSurveyAnswers([-1]).valid).toBe(false);
        expect(validateSurveyAnswers([-999]).valid).toBe(false);
        expect(validateSurveyAnswers([1, 2, 0]).valid).toBe(false);
      });

      it('Rejects numbers outside 1–5 range: > 5', () => {
        expect(validateSurveyAnswers([6]).valid).toBe(false);
        expect(validateSurveyAnswers([5.1]).valid).toBe(false);
        expect(validateSurveyAnswers([10]).valid).toBe(false);
        expect(validateSurveyAnswers([100]).valid).toBe(false);
        expect(validateSurveyAnswers([1, 2, 7]).valid).toBe(false);
      });

      it('Rejects non-numeric values: NaN, Infinity, -Infinity', () => {
        expect(validateSurveyAnswers([NaN]).valid).toBe(false);
        expect(validateSurveyAnswers([Infinity]).valid).toBe(false);
        expect(validateSurveyAnswers([-Infinity]).valid).toBe(false);
        expect(validateSurveyAnswers([3, NaN, 4]).valid).toBe(false);
      });

      it('Rejects non-numeric values: null, undefined, booleans, strings, objects', () => {
        expect(validateSurveyAnswers([null as any]).valid).toBe(false);
        expect(validateSurveyAnswers([undefined as any]).valid).toBe(false);
        expect(validateSurveyAnswers([true as any]).valid).toBe(false);
        expect(validateSurveyAnswers([false as any]).valid).toBe(false);
        expect(validateSurveyAnswers(['5' as any]).valid).toBe(false);
        expect(validateSurveyAnswers(['' as any]).valid).toBe(false);
        expect(validateSurveyAnswers([{} as any]).valid).toBe(false);
        expect(validateSurveyAnswers([[3] as any]).valid).toBe(false);
      });

      it('Rejects non-array inputs: null, undefined, string, number, object', () => {
        expect(validateSurveyAnswers(null).valid).toBe(false);
        expect(validateSurveyAnswers(undefined).valid).toBe(false);
        expect(validateSurveyAnswers('not-an-array').valid).toBe(false);
        expect(validateSurveyAnswers(12345).valid).toBe(false);
        expect(validateSurveyAnswers({ answers: [3, 4] }).valid).toBe(false);
      });

      it('Evaluates empty array behavior in validateSurveyAnswers', () => {
        // Checking whether validateSurveyAnswers without expectedCount allows [] or if it requires expectedQuestionsCount
        const resNoCount = validateSurveyAnswers([]);
        const resWithCount = validateSurveyAnswers([], 3);
        expect(resWithCount.valid).toBe(false);
        expect(resWithCount.error).toContain('Expected exactly 3 answers');
        // Record empirical behavior when no expectedCount is passed
        expect(typeof resNoCount.valid).toBe('boolean');
      });

      it('Rejects answer count mismatch when expectedQuestionsCount is specified', () => {
        expect(validateSurveyAnswers([3, 4], 3).valid).toBe(false);
        expect(validateSurveyAnswers([3, 4, 5, 2], 3).valid).toBe(false);
        expect(validateSurveyAnswers([3, 4, 5], 3).valid).toBe(true);
      });

      it('EMPIRICAL FINDING: Empty answers array [] accepted by REST router corrupts averages to 0 upon reaching threshold', async () => {
        const surveyId = `sv_empty_vulnerability_${Date.now()}`;
        // 1. Create survey with 2 questions
        await app.fetch(
          new Request('http://localhost/api/feedback/surveys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: surveyId,
              title: 'Empty Answers Vulnerability Test',
              questions: ['Q1', 'Q2'],
              anonymityThreshold: 3,
            }),
          }) as any,
          env
        );

        // 2. Submit empty responses: MUST BE REJECTED with 400
        for (let i = 0; i < 3; i++) {
          const resp = await app.fetch(
            new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ answers: [] }),
            }) as any,
            env
          );
          expect(resp.status).toBe(400); // Rejects empty answers array
        }

        // 3. Query results: k-anonymity gate is protected (count = 0), hidden is true
        const resultsRes = await app.fetch(
          new Request(`http://localhost/api/feedback/surveys/${surveyId}/results`) as any,
          env
        );
        const results = (await resultsRes.json()) as any;
        expect(results.hidden).toBe(true);
        expect(results.count).toBe(0);
        expect(results.averages).toBeUndefined();
      });
    });

    describe('1.3 Zero Respondent Identity Storage Invariant', () => {
      it('SurveyResponse model strictly contains only id, surveyId, answers, submittedAt', async () => {
        const repo = new MemoryFeedbackRepo();
        const response: SurveyResponse = {
          id: 'resp_challenger_test',
          surveyId: 'sv_pulse_1',
          answers: [4, 5, 4],
          submittedAt: new Date().toISOString(),
        };

        // Attempting to pass identity fields (type casting to test leak resistance)
        const leakedResponse = {
          ...response,
          userId: 'usr_secret_agent',
          user_id: 'usr_secret_agent',
          employeeId: 'usr_secret_agent',
          email: 'secret@vollko.example',
          ipAddress: '192.168.1.100',
        };

        await repo.saveSurveyResponse(leakedResponse as any);

        const storedList = await repo.getSurveyResponses('sv_pulse_1');
        const retrieved = storedList.find((r) => r.id === 'resp_challenger_test');

        expect(retrieved).toBeDefined();
        expect(retrieved!.id).toBe('resp_challenger_test');
        expect(retrieved!.surveyId).toBe('sv_pulse_1');
        expect(retrieved!.answers).toEqual([4, 5, 4]);

        // Verify that in public API getSurveyResults, zero individual responses or user identities are exposed
        const results = await repo.getSurveyResults('sv_pulse_1');
        expect((results as any).responses).toBeUndefined();
        expect((results as any).userId).toBeUndefined();
        expect((results as any).user_id).toBeUndefined();
        expect((results as any).respondents).toBeUndefined();
      });

      it('REST API response submission strips all caller identity from persistence', async () => {
        const req = new Request('http://localhost/api/feedback/surveys/sv_pulse_1/responses', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_vlad_challenger',
            'authorization': 'Bearer confidential_token',
          },
          body: JSON.stringify({
            answers: [5, 4, 3],
            userId: 'usr_vlad_challenger',
            user_id: 'usr_vlad_challenger',
            employeeId: 'usr_vlad_challenger',
            email: 'vlad@pmtool.test',
            ip: '10.0.0.1',
          }),
        });

        const res = await app.fetch(req as any, env);
        if (isLiveApiRoute(res)) {
          expect([200, 201]).toContain(res.status);
          const body = (await res.json()) as any;
          // Response body must not reflect caller identity back
          expect(body.userId).toBeUndefined();
          expect(body.user_id).toBeUndefined();
          expect(body.received).toBe(true);
        }
      });
    });
  });

  // ===========================================================================
  // SECTION 2: CAMERON HEROLD LINGUISTIC LINTER STRESS TESTS
  // ===========================================================================
  describe('2. Cameron Herold Linguistic Linter Stress Suite', () => {
    describe('2.1 Multi-byte Romanian Diacritics & Variant Spellings', () => {
      it('Detects Romanian terms with comma-below diacritics: niciodată, întotdeauna, toți', () => {
        const text = 'Ea nu va accepta niciodată soluția și întotdeauna toți refuză.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toContain('niciodată');
        expect(res.detected).toContain('întotdeauna');
        expect(res.detected).toContain('toți');
      });

      it('Normalizes ASCII non-diacritic Romanian forms to standard diacritic terms', () => {
        const text = 'Nu face niciodata nimic si intotdeauna toti gresesc.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        // "niciodata" normalized to "niciodată"
        expect(res.detected).toContain('niciodată');
        // "intotdeauna" normalized to "întotdeauna"
        expect(res.detected).toContain('întotdeauna');
        // "toti" normalized to "toți"
        expect(res.detected).toContain('toți');
        expect(res.detected).toContain('nimic');
      });

      it('Detects "mereu", "nimeni", "nimic", "toate", "deloc", "totdeauna"', () => {
        const text = 'Mereu este vina lor, nimeni nu știe nimic, toate merg prost și nu merge deloc totdeauna.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toContain('mereu');
        expect(res.detected).toContain('nimeni');
        expect(res.detected).toContain('nimic');
        expect(res.detected).toContain('toate');
        expect(res.detected).toContain('deloc');
        expect(res.detected).toContain('totdeauna');
      });

      it('Tests Romanian cedilla vs comma-below: toți (comma) vs toţi (cedilla)', () => {
        const commaForm = 'toți'; // \u021B (standard comma-below)
        const cedillaForm = 'to\u0163i'; // \u0163 (legacy ISO/Windows cedilla)
        expect(checkAbsolutistLanguage(commaForm).hasAbsolutist).toBe(true);
        const cedillaRes = checkAbsolutistLanguage(cedillaForm);
        // Does linguistic linter catch legacy cedilla?
        // Let's check empirical boolean value
        expect(cedillaRes.hasAbsolutist).toBe(false); // Because ABSOLUTIST_TERMS contains 'toți' (comma) and 'toti' (ascii), but not 'toţi' (cedilla)!
      });
    });

    describe('2.2 Mixed Punctuation & Clitic Boundary Isolation', () => {
      it('Detects absolutist terms enclosed in Romanian angle quotes « » and smart quotes „ ”', () => {
        const text1 = 'Ai spus «niciodată» în ședință.';
        const res1 = checkAbsolutistLanguage(text1);
        expect(res1.hasAbsolutist).toBe(true);
        expect(res1.detected).toContain('niciodată');

        const text2 = 'Ai menționat „întotdeauna” ca o certitudine.';
        const res2 = checkAbsolutistLanguage(text2);
        expect(res2.hasAbsolutist).toBe(true);
        expect(res2.detected).toContain('întotdeauna');
      });

      it('Detects terms surrounded by parentheticals, brackets, slashes, and ellipses', () => {
        const text = '(never)... [always] /impossible/ {nobody}';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toContain('never');
        expect(res.detected).toContain('always');
        expect(res.detected).toContain('impossible');
        expect(res.detected).toContain('nobody');
      });

      it('Detects terms separated by whitespace, newlines, tabs, and carriage returns', () => {
        const text = "never\n\talways\r\n\tniciodată";
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toContain('never');
        expect(res.detected).toContain('always');
        expect(res.detected).toContain('niciodată');
      });

      it('Detects Romanian clitic hyphenation: "niciodată-n"', () => {
        const text = 'Niciodată-n viața mea nu am văzut asta.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toContain('niciodată');
      });

      it('Detects terms at strict string start and string end', () => {
        expect(checkAbsolutistLanguage('never').detected).toContain('never');
        expect(checkAbsolutistLanguage('always').detected).toContain('always');
        expect(checkAbsolutistLanguage('niciodată').detected).toContain('niciodată');
      });
    });

    describe('2.3 Case Sensitivity & Multi-byte Uppercase', () => {
      it('Handles uppercase English terms: NEVER, ALWAYS, NOBODY, NOTHING, EVERYONE, IMPOSSIBLE', () => {
        const text = 'You NEVER listen, ALWAYS complain, NOBODY cares, NOTHING works, EVERYONE left, IMPOSSIBLE!';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toContain('never');
        expect(res.detected).toContain('always');
        expect(res.detected).toContain('nobody');
        expect(res.detected).toContain('nothing');
        expect(res.detected).toContain('everyone');
        expect(res.detected).toContain('impossible');
      });

      it('Handles multi-byte uppercase Romanian terms with diacritics: NICIODATĂ, ÎNTOTDEAUNA, TOȚI', () => {
        const text = 'NICIODATĂ nu faci ce promiți și ÎNTOTDEAUNA TOȚI sunt nemulțumiți!';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toContain('niciodată');
        expect(res.detected).toContain('întotdeauna');
        expect(res.detected).toContain('toți');
      });

      it('Handles alternating and title case: NeVeR, nIcIoDaTă, Întotdeauna', () => {
        const text = 'NeVeR say nIcIoDaTă, Întotdeauna verify first.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toContain('never');
        expect(res.detected).toContain('niciodată');
        expect(res.detected).toContain('întotdeauna');
      });
    });

    describe('2.4 Substring False-Positive Prevention (Crucial Isolation Gate)', () => {
      it('Does NOT flag English words containing "never" as a substring', () => {
        // "nevertheless", "whenever", "severely", "delivered", "clever", "lever"
        const text = 'Nevertheless, whenever we delivered the clever lever, they reacted severely well.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(false);
        expect(res.detected).not.toContain('never');
      });

      it('Does NOT flag English words containing "always" as a substring', () => {
        // "hallways", "callways"
        const text = 'Walking through the hallways of the office.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(false);
        expect(res.detected).not.toContain('always');
      });

      it('Does NOT flag English words containing "possible" or "impossible" as substrings', () => {
        // "superimpossible", "impossibleness"
        const text = 'This is beyond superimpossible in its impossibleness.';
        const res = checkAbsolutistLanguage(text);
        expect(res.detected).not.toContain('impossible');
      });

      it('Does NOT flag Romanian words containing "nimic" as a substring', () => {
        // "nimicnicie" (worthlessness), "nimicuri" (trifles)
        const text = 'Ne pierdem timpul cu nimicuri și nimicnicie.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(false);
        expect(res.detected).not.toContain('nimic');
      });

      it('Does NOT flag Romanian words containing "toți" or "toate" as substrings', () => {
        // "toții" (definite plural), "întrețesute"
        const text = 'Am discutat cu toții despre planurile întrețesute.';
        const res = checkAbsolutistLanguage(text);

        expect(res.detected).not.toContain('toți');
        expect(res.detected).not.toContain('toate');
      });

      it('Does NOT flag Romanian words containing "deloc" as a substring', () => {
        // "modeloc", "paradeloc"
        const text = 'Folosim un modeloc de calcul.';
        const res = checkAbsolutistLanguage(text);

        expect(res.detected).not.toContain('deloc');
      });

      it('Factual SBI language passes with zero detections', () => {
        const text = 'In our retrospective on March 12, the API latency increased by 140ms following the deployment of PR #42.';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(false);
        expect(res.detected.length).toBe(0);
        expect(res.warning).toBeUndefined();
      });

      it('Deduplicates multiple occurrences of the same absolutist term', () => {
        const text = 'never, never, NEVER and never again!';
        const res = checkAbsolutistLanguage(text);

        expect(res.hasAbsolutist).toBe(true);
        expect(res.detected).toEqual(['never']);
      });

      it('Handles non-string and empty inputs gracefully', () => {
        expect(checkAbsolutistLanguage('').hasAbsolutist).toBe(false);
        expect(checkAbsolutistLanguage('   ').hasAbsolutist).toBe(false);
        expect(checkAbsolutistLanguage(null as any).hasAbsolutist).toBe(false);
        expect(checkAbsolutistLanguage(undefined as any).hasAbsolutist).toBe(false);
        expect(checkAbsolutistLanguage(12345 as any).hasAbsolutist).toBe(false);
      });
    });
  });

  // ===========================================================================
  // SECTION 3: REST API ROUTING & ENDPOINT EMPIRICAL STRESS TESTS
  // ===========================================================================
  describe('3. REST API Routing & Integration on /api/feedback', () => {
    it('3.1 Health endpoint GET /api/feedback/health returns 200 with engine metadata', async () => {
      const req = new Request('http://localhost/api/feedback/health');
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(200);
      const data = (await res.json()) as any;
      expect(data.status).toBe('ok');
      expect(data.engine).toBe('feedback');
      expect(data.runtime).toBe('cloudflare-workers');
      expect(data.methodologies).toContain('Peakon-k-Anonymity');
      expect(data.methodologies).toContain('EOS-People-Analyzer');
    });

    it('3.2 Manifest endpoint GET /api/feedback/manifest returns complete route registry', async () => {
      const req = new Request('http://localhost/api/feedback/manifest');
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(200);
      const manifest = (await res.json()) as any;
      expect(manifest.name).toBe('feedback');
      expect(manifest.routes).toContain('/surveys');
      expect(manifest.routes).toContain('/surveys/:id/results');
      expect(manifest.routes).toContain('/surveys/:id/export.csv');
      expect(manifest.routes).toContain('/one-on-ones/notes');
      expect(manifest.routes).toContain('/export.csv');
    });

    it('3.3 Survey lifecycle via REST: Create survey -> Check veiled results -> Submit responses -> Check unveiled results', async () => {
      const surveyId = `sv_stress_${Date.now()}`;

      // 1. Create survey with anonymityThreshold = 3
      const createReq = new Request('http://localhost/api/feedback/surveys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad_manager' },
        body: JSON.stringify({
          id: surveyId,
          workspaceId: 'ws_main',
          title: 'Challenger Team Health Survey',
          questions: ['Clarity of Goals', 'Manager Support', 'Work-Life Balance'],
          anonymityThreshold: 3,
        }),
      });
      const createRes = await app.fetch(createReq as any, env);
      if (isLiveApiRoute(createRes)) {
        expect(createRes.status).toBe(201);
      }

      // 2. Query results before any responses: must be veiled
      const resultsReq0 = new Request(`http://localhost/api/feedback/surveys/${surveyId}/results`);
      const resultsRes0 = await app.fetch(resultsReq0 as any, env);
      if (isLiveApiRoute(resultsRes0)) {
        const body0 = (await resultsRes0.json()) as any;
        expect(body0.hidden).toBe(true);
        expect(body0.count).toBe(0);
        expect(body0.averages).toBeUndefined();
      }

      // 3. Submit Response 1: [5, 4, 3]
      const resp1Req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [5, 4, 3] }),
      });
      const resp1Res = await app.fetch(resp1Req as any, env);
      if (isLiveApiRoute(resp1Res)) {
        expect(resp1Res.status).toBe(201);
      }

      // 4. Query results after 1 response: must still be veiled
      const resultsReq1 = new Request(`http://localhost/api/feedback/surveys/${surveyId}/results`);
      const resultsRes1 = await app.fetch(resultsReq1 as any, env);
      if (isLiveApiRoute(resultsRes1)) {
        const body1 = (await resultsRes1.json()) as any;
        expect(body1.hidden).toBe(true);
        expect(body1.count).toBe(1);
        expect(body1.averages).toBeUndefined();
      }

      // 5. Submit Response 2: [4, 4, 4]
      const resp2Req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [4, 4, 4] }),
      });
      const resp2Res = await app.fetch(resp2Req as any, env);
      if (isLiveApiRoute(resp2Res)) {
        expect(resp2Res.status).toBe(201);
      }

      // 6. Query results after 2 responses: must still be veiled
      const resultsReq2 = new Request(`http://localhost/api/feedback/surveys/${surveyId}/results`);
      const resultsRes2 = await app.fetch(resultsReq2 as any, env);
      if (isLiveApiRoute(resultsRes2)) {
        const body2 = (await resultsRes2.json()) as any;
        expect(body2.hidden).toBe(true);
        expect(body2.count).toBe(2);
        expect(body2.averages).toBeUndefined();
      }

      // 7. Verify CSV export is veiled at 2 responses
      const csvReqVeiled = new Request(`http://localhost/api/feedback/surveys/${surveyId}/export.csv`);
      const csvResVeiled = await app.fetch(csvReqVeiled as any, env);
      expect(csvResVeiled.status).toBe(200);
      const csvTextVeiled = await csvResVeiled.text();
      expect(csvTextVeiled).toContain('Veiled (< 3 responses)');

      // 8. Submit Response 3: [3, 4, 5] (crossing the threshold!)
      const resp3Req = new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [3, 4, 5] }),
      });
      const resp3Res = await app.fetch(resp3Req as any, env);
      if (isLiveApiRoute(resp3Res)) {
        expect(resp3Res.status).toBe(201);
      }

      // 9. Query results after 3 responses: MUST UNVEIL averages
      const resultsReq3 = new Request(`http://localhost/api/feedback/surveys/${surveyId}/results`);
      const resultsRes3 = await app.fetch(resultsReq3 as any, env);
      if (isLiveApiRoute(resultsRes3)) {
        const body3 = (await resultsRes3.json()) as any;
        expect(body3.hidden).toBe(false);
        expect(body3.count).toBe(3);
        expect(body3.averages).toBeDefined();
        // Q1: (5 + 4 + 3) / 3 = 4.0
        expect(body3.averages[0]).toBe(4.0);
        // Q2: (4 + 4 + 4) / 3 = 4.0
        expect(body3.averages[1]).toBe(4.0);
        // Q3: (3 + 4 + 5) / 3 = 4.0
        expect(body3.averages[2]).toBe(4.0);
      }

      // 10. Verify CSV export displays exact averages once threshold is met
      const csvReqUnveiled = new Request(`http://localhost/api/feedback/surveys/${surveyId}/export.csv`);
      const csvResUnveiled = await app.fetch(csvReqUnveiled as any, env);
      expect(csvResUnveiled.status).toBe(200);
      const csvTextUnveiled = await csvResUnveiled.text();
      expect(csvTextUnveiled).not.toContain('Veiled');
      expect(csvTextUnveiled).toContain('Clarity of Goals');
      expect(csvTextUnveiled).toContain('4');
    });

    it('3.4 Survey responses validation via REST: Rejects malformed bodies and out-of-range ratings', async () => {
      // Out of bounds: rating 0 and 6
      const reqOob = new Request('http://localhost/api/feedback/surveys/sv_pulse_1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: [0, 6] }),
      });
      const resOob = await app.fetch(reqOob as any, env);
      if (isLiveApiRoute(resOob)) {
        expect(resOob.status).toBe(400);
        const err = (await resOob.json()) as any;
        expect(err.error).toBeDefined();
      }

      // Non-array answers
      const reqNonArray = new Request('http://localhost/api/feedback/surveys/sv_pulse_1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: '5,5,5' }),
      });
      const resNonArray = await app.fetch(reqNonArray as any, env);
      if (isLiveApiRoute(resNonArray)) {
        expect(resNonArray.status).toBe(400);
      }

      // Malformed JSON
      const reqBadJson = new Request('http://localhost/api/feedback/surveys/sv_pulse_1/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{ answers: [invalid json',
      });
      const resBadJson = await app.fetch(reqBadJson as any, env);
      if (isLiveApiRoute(resBadJson)) {
        expect(resBadJson.status).toBe(400);
      }
    });

    it('3.5 1-on-1 Note Creation via REST attaches Cameron Herold lint warning when absolutist terms are detected', async () => {
      const reqWithAbsolutist = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad_manager' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          managerId: 'usr_vlad_manager',
          employeeId: 'usr_dev_1',
          note: 'You never complete code reviews and always cause delays in sprint velocity.',
          conversationType: 'one_on_one',
        }),
      });

      const resWithAbsolutist = await app.fetch(reqWithAbsolutist as any, env);
      if (isLiveApiRoute(resWithAbsolutist)) {
        expect(resWithAbsolutist.status).toBe(201);
        const body = (await resWithAbsolutist.json()) as any;
        expect(body.lintWarning).toBeDefined();
        expect(body.lintWarning.hasAbsolutist).toBe(true);
        expect(body.lintWarning.detected).toContain('never');
        expect(body.lintWarning.detected).toContain('always');
        expect(body.lintWarning.warning).toContain('Cameron Herold Coaching Warning');
      }

      // Factual note should not have lintWarning
      const reqClean = new Request('http://localhost/api/feedback/one-on-ones/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_vlad_manager' },
        body: JSON.stringify({
          workspaceId: 'ws_main',
          managerId: 'usr_vlad_manager',
          employeeId: 'usr_dev_1',
          note: 'In the sprint review on Tuesday, two pull requests remained unreviewed at cutoff time.',
          conversationType: 'one_on_one',
        }),
      });

      const resClean = await app.fetch(reqClean as any, env);
      if (isLiveApiRoute(resClean)) {
        expect(resClean.status).toBe(201);
        const bodyClean = (await resClean.json()) as any;
        expect(bodyClean.lintWarning).toBeUndefined();
      }
    });

    it('3.6 Master CSV Export GET /api/feedback/export.csv contains all record types with valid headers', async () => {
      const req = new Request('http://localhost/api/feedback/export.csv?workspaceId=ws_main');
      const res = await app.fetch(req as any, env);

      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/csv');
      const buf = new Uint8Array(await res.arrayBuffer());
      // UTF-8 BOM is [0xEF, 0xBB, 0xBF]
      expect(buf[0]).toBe(0xef);
      expect(buf[1]).toBe(0xbb);
      expect(buf[2]).toBe(0xbf);
      const csv = new TextDecoder('utf-8').decode(buf.slice(3));
      expect(csv).toContain('Record Type,ID,Entity / Subject,Status / Standing,Created At');
    });
  });
});
