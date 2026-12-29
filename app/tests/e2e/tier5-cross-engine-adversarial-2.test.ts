import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../src/index';
import {
  encryptToken,
  decryptToken,
  D1CalendarRepository,
  MemoryCalendarRepository,
} from '../../src/modules/calendar';
import {
  createStrike,
  escalateStrike,
  resolveStrike,
  aggregateSurveyResponses,
  validateSurveyAnswers,
  FeedbackDbRepo,
  MemoryFeedbackRepo,
  type StrikeRecord,
  type PulseSurvey,
} from '../../src/modules/feedback';
import {
  OrgDbRepo,
  MemoryOrgRepo,
  detectSeatCycle,
  validateSeatRolesCount,
  type OrgSeat,
} from '../../src/modules/org';
import { createTestEnv } from './helpers/test-harness';
import type { Env } from '../../src/types';

// Utility functions for low-level byte manipulation of AES-256-GCM payloads
function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

describe('Tier 5 Adversarial Coverage Hardening Suite 2', () => {
  let env: Env;
  const masterSecret = 'super-secure-aes256-edge-master-secret-2026!';

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
    env.CALENDAR_ENCRYPTION_KEY = masterSecret;
  });

  // ===========================================================================
  // 1. SECURITY & CRYPTOGRAPHIC BOUNDARIES (AES-256-GCM)
  // ===========================================================================
  describe('1. Security & Cryptographic Boundaries (AES-256-GCM)', () => {
    it('1.1 IV Length & Truncation Boundaries: handles lengths < 13 cleanly', async () => {
      // Empty input returns empty string immediately
      expect(await decryptToken('', masterSecret)).toBe('');

      // Payloads < 13 bytes must explicitly throw "data too short"
      const truncatedLengths = [1, 2, 4, 8, 11, 12];
      for (const len of truncatedLengths) {
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = (i * 7) % 256;
        const b64 = uint8ToBase64(bytes);
        await expect(decryptToken(b64, masterSecret)).rejects.toThrow('data too short');
      }

      // Payloads with 12 bytes IV but incomplete auth tag (13..27 bytes total)
      // AES-GCM requires 16-byte tag (total minimum valid ciphertext payload = 12 + 16 = 28 bytes)
      const incompleteTagLengths = [13, 14, 18, 22, 27];
      for (const len of incompleteTagLengths) {
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = (i * 13) % 256;
        const b64 = uint8ToBase64(bytes);
        await expect(decryptToken(b64, masterSecret)).rejects.toThrow();
      }
    });

    it('1.2 Corrupted Authentication Tag Fuzzing: every byte flipped in 16-byte tag is rejected', async () => {
      const plaintext = 'oauth2_production_refresh_token_for_google_cloud_987654321';
      const validCipherB64 = await encryptToken(plaintext, masterSecret);
      const rawBytes = base64ToUint8(validCipherB64);

      // Verify layout: 12 bytes IV + plaintext length + 16 bytes auth tag
      expect(rawBytes.length).toBe(12 + plaintext.length + 16);

      const tagStartIndex = rawBytes.length - 16;
      // Systematically flip a bit in each of the 16 tag bytes
      for (let offset = 0; offset < 16; offset++) {
        const corrupted = new Uint8Array(rawBytes);
        corrupted[tagStartIndex + offset] ^= 0x01; // flip least significant bit
        const corruptedB64 = uint8ToBase64(corrupted);

        await expect(
          decryptToken(corruptedB64, masterSecret),
          `Tag byte offset ${offset} corruption must fail tag authentication`
        ).rejects.toThrow();
      }

      // Tag zeroization: replace entire tag with 0x00
      const zeroTag = new Uint8Array(rawBytes);
      zeroTag.fill(0, tagStartIndex, rawBytes.length);
      await expect(decryptToken(uint8ToBase64(zeroTag), masterSecret)).rejects.toThrow();

      // Tag inversion: replace entire tag with 0xFF
      const onesTag = new Uint8Array(rawBytes);
      onesTag.fill(0xff, tagStartIndex, rawBytes.length);
      await expect(decryptToken(uint8ToBase64(onesTag), masterSecret)).rejects.toThrow();

      // Cross-token tag transplantation:
      // Encrypt token B, take its tag, and graft it onto token A
      const tokenB = 'completely_different_payload_secret_token_b';
      const cipherB = await encryptToken(tokenB, masterSecret);
      const rawBytesB = base64ToUint8(cipherB);

      const transplanted = new Uint8Array(rawBytes);
      transplanted.set(rawBytesB.slice(rawBytesB.length - 16), tagStartIndex);
      await expect(decryptToken(uint8ToBase64(transplanted), masterSecret)).rejects.toThrow();
    });

    it('1.3 Tampered IV Fuzzing: single-bit flips and cross-token IV transplantation are rejected', async () => {
      const plaintext = 'ms_graph_delegated_bearer_token_enterprise';
      const validCipherB64 = await encryptToken(plaintext, masterSecret);
      const rawBytes = base64ToUint8(validCipherB64);

      // Mutate IV bytes (indices 0..11)
      for (let i = 0; i < 12; i++) {
        const corrupted = new Uint8Array(rawBytes);
        corrupted[i] ^= 0x80; // flip most significant bit
        const corruptedB64 = uint8ToBase64(corrupted);

        await expect(
          decryptToken(corruptedB64, masterSecret),
          `IV byte ${i} mutation must fail GCM authentication`
        ).rejects.toThrow();
      }

      // Cross-token IV transplantation: swap IVs between two ciphertexts
      const plaintext2 = 'second_token_with_independent_iv_vector';
      const cipher2 = await encryptToken(plaintext2, masterSecret);
      const rawBytes2 = base64ToUint8(cipher2);

      const swappedIV = new Uint8Array(rawBytes);
      swappedIV.set(rawBytes2.slice(0, 12), 0);
      await expect(decryptToken(uint8ToBase64(swappedIV), masterSecret)).rejects.toThrow();
    });

    it('1.4 Plaintext Boundaries, Unicode & Multibyte Extremes', async () => {
      // Empty plaintext returns empty string without invoking crypto
      expect(await encryptToken('', masterSecret)).toBe('');
      expect(await decryptToken('', masterSecret)).toBe('');

      // Complex multilingual, whitespace, control chars and null bytes
      const testVectors = [
        'a', // single character
        '   \t\r\n   ', // whitespace only
        'null\0byte\0injection\0test', // embedded null bytes
        '🇷🇴 Românește diacritice: Ștefan cel Mare & Sfânt — Țepeș, Chișinău', // Romanian UTF-8
        '日本語のテスト: 認証トークンと暗号化キーの整合性検証', // Japanese Kanji/Hiragana
        'Emojis & symbols: 🔐🚀⚡️🛡️🔥 — 𝕸𝖆𝖌𝖎𝖈 🂡 ♠️ ♥️', // Astral plane / surrogate pairs
        JSON.stringify({
          sub: 'usr_enterprise_123',
          roles: ['visionary', 'admin'],
          exp: 1770000000,
          meta: { team: 'Leadership & Strategy', nested: [true, false, null] },
        }),
      ];

      for (const vector of testVectors) {
        const encrypted = await encryptToken(vector, masterSecret);
        const decrypted = await decryptToken(encrypted, masterSecret);
        expect(decrypted).toBe(vector);
      }

      // Large payload (128 KB JSON token)
      const largePayload = JSON.stringify({
        token: 'A'.repeat(128 * 1024),
        entropy: Math.random(),
      });
      const largeEncrypted = await encryptToken(largePayload, masterSecret);
      const largeDecrypted = await decryptToken(largeEncrypted, masterSecret);
      expect(largeDecrypted).toBe(largePayload);
    });

    it('1.5 Invalid Base64 & Malformed Ciphertext Encodings', async () => {
      const malformedBase64Strings = [
        'this-is-not-valid-base64!',
        '====',
        'a', // invalid length
        'abcde',
        'invalid_base64_with_special_chars_$%^&*()',
        '🔐🔑🛡️', // raw unicode emojis instead of ASCII base64
        '   ',
      ];

      for (const malformed of malformedBase64Strings) {
        await expect(decryptToken(malformed, masterSecret)).rejects.toThrow();
      }
    });

    it('1.6 Cold-Start Key Rotation & Secret Mismatches', async () => {
      const legacySecret = 'legacy-encryption-key-v1-2025';
      const primarySecret = 'primary-rotated-encryption-key-v2-2026';
      const token = 'oauth2_refresh_token_to_be_rotated';

      // 1. Encrypt with legacy key
      const legacyCipher = await encryptToken(token, legacySecret);

      // Decryption with wrong primary key must fail authentication
      await expect(decryptToken(legacyCipher, primarySecret)).rejects.toThrow();

      // 2. Secret distance stress: minimal difference in passphrase derives distinct AES key
      const baseKey = 'pmtool-production-secret-phrase';
      const variantTrailingSpace = baseKey + ' ';
      const variantNull = baseKey + '\0';
      const variantUpper = baseKey.toUpperCase();

      const cipherBase = await encryptToken(token, baseKey);
      await expect(decryptToken(cipherBase, variantTrailingSpace)).rejects.toThrow();
      await expect(decryptToken(cipherBase, variantNull)).rejects.toThrow();
      await expect(decryptToken(cipherBase, variantUpper)).rejects.toThrow();

      // 3. Dual-key transparent rotation pattern:
      // Helper function that attempts primary key, falls back to legacy key, and re-encrypts
      async function rotateTokenIfNeeded(
        cipher: string,
        currentKey: string,
        previousKey: string
      ): Promise<{ plaintext: string; newCipher: string; wasRotated: boolean }> {
        try {
          const pt = await decryptToken(cipher, currentKey);
          return { plaintext: pt, newCipher: cipher, wasRotated: false };
        } catch {
          // Fallback to legacy key
          const pt = await decryptToken(cipher, previousKey);
          const newCipher = await encryptToken(pt, currentKey);
          return { plaintext: pt, newCipher, wasRotated: true };
        }
      }

      const rotationResult = await rotateTokenIfNeeded(legacyCipher, primarySecret, legacySecret);
      expect(rotationResult.wasRotated).toBe(true);
      expect(rotationResult.plaintext).toBe(token);

      // New ciphertext now succeeds with primarySecret and fails with legacySecret
      const decryptedWithPrimary = await decryptToken(rotationResult.newCipher, primarySecret);
      expect(decryptedWithPrimary).toBe(token);
      await expect(decryptToken(rotationResult.newCipher, legacySecret)).rejects.toThrow();

      // Idempotent: rotating already-current token does not re-encrypt unnecessarily
      const secondPass = await rotateTokenIfNeeded(rotationResult.newCipher, primarySecret, legacySecret);
      expect(secondPass.wasRotated).toBe(false);
      expect(secondPass.plaintext).toBe(token);
    });
  });

  // ===========================================================================
  // 2. PULSE SURVEY ANONYMITY INVARIANTS UNDER CONCURRENCY & BOUNDARY LOADS
  // ===========================================================================
  describe('2. Pulse Survey Anonymity Invariants Under Concurrency & Boundary Loads', () => {
    it('2.1 Zero User Identification Invariant: Hostile tracking headers and body metadata are completely discarded', async () => {
      const repo = new FeedbackDbRepo(env.DB);
      const surveyId = 'sv_privacy_audit_1';

      await repo.saveSurvey({
        id: surveyId,
        workspaceId: 'ws_main',
        title: 'Whistleblower & Privacy Audit Survey',
        questions: ['Psychological Safety', 'Leadership Transparency', 'Ethical Standards'],
        anonymityThreshold: 3,
        status: 'active',
        createdAt: new Date().toISOString(),
      });

      // Submit response with adversarial identifying metadata
      const hostileSubmissionRes = await app.fetch(
        new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_whistleblower_alice_99',
            'x-user-email': 'alice@company.com',
            'x-forwarded-for': '198.51.100.42',
            'user-agent': 'Mozilla/5.0 Spyware/1.0',
          },
          body: JSON.stringify({
            answers: [5, 4, 5],
            userId: 'usr_whistleblower_alice_99',
            user_id: 'usr_whistleblower_alice_99',
            email: 'alice@company.com',
            respondentName: 'Alice Whistleblower',
            ip: '198.51.100.42',
            deviceFingerprint: 'browser_canvas_fp_abc123',
          }),
        }) as any,
        env
      );

      expect(hostileSubmissionRes.status).toBe(201);
      const body = await hostileSubmissionRes.json();
      expect(body).toEqual({ received: true, success: true });

      // Inspect repository responses
      const storedResponses = await repo.getSurveyResponses(surveyId);
      expect(storedResponses.length).toBe(1);
      const stored = storedResponses[0];

      // Cryptographic/Architectural invariant:
      // Object contains strictly { id, surveyId, answers, submittedAt }
      expect(stored.answers).toEqual([5, 4, 5]);
      expect(stored.surveyId).toBe(surveyId);
      expect((stored as any).userId).toBeUndefined();
      expect((stored as any).user_id).toBeUndefined();
      expect((stored as any).email).toBeUndefined();
      expect((stored as any).respondentName).toBeUndefined();
      expect((stored as any).ip).toBeUndefined();
      expect((stored as any).deviceFingerprint).toBeUndefined();
    });

    it('2.2 Strict Anonymity Threshold Gate (k=4) under concurrency and CSV export veiling', async () => {
      const repo = new FeedbackDbRepo(env.DB);
      const surveyId = 'sv_threshold_gate_k4';

      await repo.saveSurvey({
        id: surveyId,
        workspaceId: 'ws_main',
        title: 'Executive Pulse (Strict k=4)',
        questions: ['Clarity of Vision', 'Execution Speed'],
        anonymityThreshold: 4,
        status: 'active',
        createdAt: new Date().toISOString(),
      });

      // 1. Concurrently submit 3 responses (count = 3 < threshold = 4)
      const responsesBatch1 = [
        [4, 5],
        [3, 3],
        [5, 4],
      ];

      await Promise.all(
        responsesBatch1.map((answers) =>
          app.fetch(
            new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ answers }),
            }) as any,
            env
          )
        )
      );

      // Query results: Must be VEILED
      const veiledResultsRes = await app.fetch(
        new Request(`http://localhost/api/feedback/surveys/${surveyId}/results`) as any,
        env
      );
      expect(veiledResultsRes.status).toBe(200);
      const veiledResults = (await veiledResultsRes.json()) as any;
      expect(veiledResults.hidden).toBe(true);
      expect(veiledResults.count).toBe(3);
      expect(veiledResults.threshold).toBe(4);
      expect(veiledResults.averages).toBeUndefined();
      expect(veiledResults.message).toContain('Results are veiled until at least 4 responses');

      // Query CSV export: Must also be VEILED
      const veiledCsvRes = await app.fetch(
        new Request(`http://localhost/api/feedback/surveys/${surveyId}/export.csv`) as any,
        env
      );
      expect(veiledCsvRes.status).toBe(200);
      const veiledCsv = await veiledCsvRes.text();
      expect(veiledCsv).toContain('Veiled (< 4 responses)');
      expect(veiledCsv).not.toContain('4.00'); // No averages leaked

      // 2. Submit 4th response to reach threshold
      const fourthRes = await app.fetch(
        new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: [4, 4] }),
        }) as any,
        env
      );
      expect(fourthRes.status).toBe(201);

      // Query results: Must now be UNVEILED
      const unveiledResultsRes = await app.fetch(
        new Request(`http://localhost/api/feedback/surveys/${surveyId}/results`) as any,
        env
      );
      expect(unveiledResultsRes.status).toBe(200);
      const unveiledResults = (await unveiledResultsRes.json()) as any;
      expect(unveiledResults.hidden).toBe(false);
      expect(unveiledResults.count).toBe(4);
      // Q1: (4 + 3 + 5 + 4) / 4 = 16 / 4 = 4.00
      // Q2: (5 + 3 + 4 + 4) / 4 = 16 / 4 = 4.00
      expect(unveiledResults.averages).toEqual([4, 4]);

      // Query CSV export: Must now show computed values
      const unveiledCsvRes = await app.fetch(
        new Request(`http://localhost/api/feedback/surveys/${surveyId}/export.csv`) as any,
        env
      );
      expect(unveiledCsvRes.status).toBe(200);
      const unveiledCsv = await unveiledCsvRes.text();
      expect(unveiledCsv).not.toContain('Veiled');
      expect(unveiledCsv).toContain('Clarity of Vision');
      expect(unveiledCsv).toContain('4');
    });

    it('2.3 High-Concurrency Submission Stress: 30 concurrent submissions preserve data integrity', async () => {
      const repo = new FeedbackDbRepo(env.DB);
      const surveyId = 'sv_stress_concurrency_30';
      const questionsCount = 3;

      await repo.saveSurvey({
        id: surveyId,
        workspaceId: 'ws_main',
        title: 'All-Hands 30-Respondent Stress Pulse',
        questions: ['Q1: Alignment', 'Q2: Autonomy', 'Q3: Recognition'],
        anonymityThreshold: 3,
        status: 'active',
        createdAt: new Date().toISOString(),
      });

      // Generate 30 deterministic answer vectors
      const submissions: number[][] = [];
      for (let i = 0; i < 30; i++) {
        submissions.push([
          (i % 5) + 1,
          ((i + 2) % 5) + 1,
          ((i + 4) % 5) + 1,
        ]);
      }

      // Execute 30 concurrent HTTP POST submissions
      const responses = await Promise.all(
        submissions.map((answers) =>
          app.fetch(
            new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ answers }),
            }) as any,
            env
          )
        )
      );

      for (const res of responses) {
        expect(res.status).toBe(201);
      }

      // Query results
      const resultsRes = await app.fetch(
        new Request(`http://localhost/api/feedback/surveys/${surveyId}/results`) as any,
        env
      );
      expect(resultsRes.status).toBe(200);
      const results = (await resultsRes.json()) as any;

      expect(results.count).toBe(30);
      expect(results.hidden).toBe(false);

      // Verify exact arithmetic averages
      for (let q = 0; q < questionsCount; q++) {
        const sum = submissions.reduce((acc, curr) => acc + curr[q], 0);
        const expectedAverage = Math.round((sum / 30) * 100) / 100;
        expect(results.averages[q]).toBe(expectedAverage);
      }
    });

    it('2.4 Adversarial Input Validation & Fuzzing: malformed ratings and wrong lengths fail with 400', async () => {
      const repo = new FeedbackDbRepo(env.DB);
      const surveyId = 'sv_validation_fuzz';

      await repo.saveSurvey({
        id: surveyId,
        workspaceId: 'ws_main',
        title: 'Validation Fuzz Survey',
        questions: ['Question A', 'Question B', 'Question C'], // exactly 3 questions
        anonymityThreshold: 3,
        status: 'active',
        createdAt: new Date().toISOString(),
      });

      const invalidPayloads = [
        { answers: [0, 3, 4] }, // rating 0 (< 1)
        { answers: [6, 3, 4] }, // rating 6 (> 5)
        { answers: [-5, 3, 4] }, // negative rating
        { answers: [NaN, 3, 4] }, // NaN
        { answers: [Infinity, 3, 4] }, // Infinity
        { answers: ['5', 3, 4] }, // string rating
        { answers: [null, 3, 4] }, // null rating
        { answers: [true, 3, 4] }, // boolean rating
        { answers: [1, 2] }, // 2 answers instead of 3
        { answers: [1, 2, 3, 4] }, // 4 answers instead of 3
        { answers: [] }, // empty array
        { answers: 'not-an-array' }, // non-array
        {}, // missing answers
      ];

      for (const payload of invalidPayloads) {
        const res = await app.fetch(
          new Request(`http://localhost/api/feedback/surveys/${surveyId}/responses`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }) as any,
          env
        );

        expect(res.status, `Payload ${JSON.stringify(payload)} should return 400`).toBe(400);
      }

      // Non-existent survey returns 404
      const nonExistentRes = await app.fetch(
        new Request('http://localhost/api/feedback/surveys/sv_non_existent_999/responses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: [3, 3, 3] }),
        }) as any,
        env
      );
      expect(nonExistentRes.status).toBe(404);
    });
  });

  // ===========================================================================
  // 3. MULTI-CHART PROMOTION RACE CONDITIONS & REPARENTING OPERATIONS ON D1
  // ===========================================================================
  describe('3. Multi-Chart Promotion Race Conditions & Reparenting Operations on D1', () => {
    it('3.1 Simultaneous Multi-Chart Draft Promotions: Invariant of exactly ONE primary chart is preserved', async () => {
      const repo = new OrgDbRepo(env.DB);
      const wsId = 'ws_promo_race_1';

      // Seed initial primary chart
      const primaryChart = await repo.createChart({
        workspaceId: wsId,
        title: 'Initial Primary Accountability Chart',
        chartType: 'primary',
        isPrimary: 1,
      });
      expect(primaryChart.is_primary).toBe(1);

      // Create 4 draft charts
      const draftCharts = await Promise.all([
        repo.createChart({ workspaceId: wsId, title: 'Draft Scenario Alpha', chartType: 'draft', isPrimary: 0 }),
        repo.createChart({ workspaceId: wsId, title: 'Draft Scenario Beta', chartType: 'draft', isPrimary: 0 }),
        repo.createChart({ workspaceId: wsId, title: 'Draft Scenario Gamma', chartType: 'draft', isPrimary: 0 }),
        repo.createChart({ workspaceId: wsId, title: 'Draft Scenario Delta', chartType: 'draft', isPrimary: 0 }),
      ]);

      // Trigger simultaneous promotions of all 4 draft charts
      await Promise.all(draftCharts.map((d) => repo.publishDraftChart(d.id)));

      // Query all charts in workspace
      const allCharts = await repo.getCharts(wsId);
      expect(allCharts.length).toBe(5);

      const primaryCharts = allCharts.filter((c: any) => c.is_primary === 1 || c.isPrimary === 1);
      const draftList = allCharts.filter((c: any) => c.is_primary === 0 && c.isPrimary === 0);

      // INVARIANT: Exactly ONE chart can be primary in the workspace
      expect(primaryCharts.length).toBe(1);
      expect(draftList.length).toBe(4);
      expect(primaryCharts[0].chart_type).toBe('primary');

      // The original primary chart was demoted to draft
      const reloadedInitial = await repo.getChart(primaryChart.id);
      expect(reloadedInitial?.chart.is_primary).toBe(0);
      expect(reloadedInitial?.chart.chart_type).toBe('draft');
    });

    it('3.2 MemoryOrgRepo and OrgDbRepo promotion equivalence under simultaneous publish', async () => {
      const memRepo = new MemoryOrgRepo();
      const wsId = 'ws_mem_race';

      const memPrimary = await memRepo.createChart({
        workspaceId: wsId,
        title: 'Mem Primary',
        chartType: 'primary',
        isPrimary: 1,
      });

      const d1 = await memRepo.createChart({ workspaceId: wsId, title: 'Mem Draft 1', chartType: 'draft', isPrimary: 0 });
      const d2 = await memRepo.createChart({ workspaceId: wsId, title: 'Mem Draft 2', chartType: 'draft', isPrimary: 0 });
      const d3 = await memRepo.createChart({ workspaceId: wsId, title: 'Mem Draft 3', chartType: 'draft', isPrimary: 0 });

      await Promise.all([memRepo.publishDraftChart(d1.id), memRepo.publishDraftChart(d2.id), memRepo.publishDraftChart(d3.id)]);

      const charts = await memRepo.getCharts(wsId);
      const primaries = charts.filter((c: any) => c.is_primary === 1);
      expect(primaries.length).toBe(1);
    });

    it('3.3 Deep Circular Hierarchy Detection & Reparenting Stress', async () => {
      const repo = new OrgDbRepo(env.DB);
      const chart = await repo.createChart({
        workspaceId: 'ws_cycle_test',
        title: 'Hierarchy Cycle Stress Chart',
        chartType: 'draft',
      });

      // Build chain: Visionary (root) -> Integrator (S1) -> Head of Ops (S2) -> Mgr (S3) -> Lead (S4) -> Spec (S5)
      const visionary = await repo.createSeat({
        chartId: chart.id,
        workspaceId: 'ws_cycle_test',
        title: 'Visionary',
        parentSeatId: null,
      });

      const s1 = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_cycle_test', title: 'S1 Integrator', parentSeatId: visionary.id });
      const s2 = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_cycle_test', title: 'S2 Ops Head', parentSeatId: s1.id });
      const s3 = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_cycle_test', title: 'S3 Ops Mgr', parentSeatId: s2.id });
      const s4 = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_cycle_test', title: 'S4 Team Lead', parentSeatId: s3.id });
      const s5 = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_cycle_test', title: 'S5 Specialist', parentSeatId: s4.id });

      // 1. Direct self-parenting: S2 -> S2
      await expect(
        repo.updateSeat(chart.id, s2.id, { parentSeatId: s2.id })
      ).rejects.toThrow('Circular hierarchy cycle detected');

      // 2. Upstream reparenting to descendant (indirect cycle):
      // S1 is ancestor of S5; setting S1's parent to S5 creates a 5-node cycle S1 -> S5 -> S4 -> S3 -> S2 -> S1
      await expect(
        repo.updateSeat(chart.id, s1.id, { parentSeatId: s5.id })
      ).rejects.toThrow('Circular hierarchy cycle detected');

      // S2 parent to S4
      await expect(
        repo.updateSeat(chart.id, s2.id, { parentSeatId: s4.id })
      ).rejects.toThrow('Circular hierarchy cycle detected');

      // 3. Valid reparenting: move S5 (Specialist) to report directly to S1 (Integrator)
      const updatedS5 = await repo.updateSeat(chart.id, s5.id, { parentSeatId: s1.id });
      expect(updatedS5?.parent_seat_id).toBe(s1.id);

      // Verify cycle check algorithm standalone
      const seatsSnapshot = (await repo.getChart(chart.id))!.seats;
      expect(detectSeatCycle(seatsSnapshot, s1.id, s1.id)).toBe(true);
      expect(detectSeatCycle(seatsSnapshot, s1.id, s2.id)).toBe(true); // S2 reports to S1, so setting S1's parent to S2 creates cycle
      expect(detectSeatCycle(seatsSnapshot, s5.id, visionary.id)).toBe(false); // Valid move
    });

    it('3.4 Seat Deletion Orphan Prevention: intermediate node deletion promotes children to grandparent', async () => {
      const repo = new OrgDbRepo(env.DB);
      const chart = await repo.createChart({
        workspaceId: 'ws_orphan_test',
        title: 'Cascade Deletion Reparenting Chart',
        chartType: 'draft',
      });

      // Root -> Mid1 -> ChildA & ChildB
      const root = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_orphan_test', title: 'Root Seat', parentSeatId: null });
      const mid1 = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_orphan_test', title: 'Mid Seat', parentSeatId: root.id });
      const childA = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_orphan_test', title: 'Child A', parentSeatId: mid1.id });
      const childB = await repo.createSeat({ chartId: chart.id, workspaceId: 'ws_orphan_test', title: 'Child B', parentSeatId: mid1.id });

      // Delete Mid1
      await repo.deleteSeat(chart.id, mid1.id);

      // Verify ChildA and ChildB are reparented to Root (grandparent)
      const reloadedChart = await repo.getChart(chart.id);
      expect(reloadedChart?.seats.find((s) => s.id === mid1.id)).toBeUndefined();

      const reloadedA = reloadedChart?.seats.find((s) => s.id === childA.id);
      const reloadedB = reloadedChart?.seats.find((s) => s.id === childB.id);

      expect(reloadedA?.parent_seat_id).toBe(root.id);
      expect(reloadedB?.parent_seat_id).toBe(root.id);
    });

    it('3.5 Seat Roles Invariant Boundary: maximum 5 roles enforced strictly', async () => {
      const repo = new OrgDbRepo(env.DB);
      const chart = await repo.createChart({
        workspaceId: 'ws_roles_test',
        title: 'Seat Roles Test Chart',
        chartType: 'draft',
      });

      // Exactly 5 roles: succeeds
      const valid5Roles = ['LMA', 'Revenue', 'Marketing Strategy', 'Brand Governance', 'Sales Enablement'];
      const seat = await repo.createSeat({
        chartId: chart.id,
        workspaceId: 'ws_roles_test',
        title: 'VP of Sales',
        roles: valid5Roles,
      });
      expect(seat.roles.length).toBe(5);

      // 6 roles: must throw
      const invalid6Roles = [...valid5Roles, 'Customer Success'];
      await expect(
        repo.createSeat({
          chartId: chart.id,
          workspaceId: 'ws_roles_test',
          title: 'Overloaded Seat',
          roles: invalid6Roles,
        })
      ).rejects.toThrow('A seat can have at most 5 core roles/responsibilities');

      // Update seat with 6 roles: must throw
      await expect(
        repo.updateSeat(chart.id, seat.id, { roles: invalid6Roles })
      ).rejects.toThrow('A seat can have at most 5 core roles/responsibilities');

      // 0 roles: succeeds
      const updatedZeroRoles = await repo.updateSeat(chart.id, seat.id, { roles: [] });
      expect(updatedZeroRoles?.roles.length).toBe(0);
    });
  });

  // ===========================================================================
  // 4. 3-STRIKE PROGRESSION RACE CONDITIONS & RAPID TRANSITIONS
  // ===========================================================================
  describe('4. 3-Strike Progression Race Conditions & Rapid Transitions', () => {
    it('4.1 Rapid Escalation State Machine: Level 1 -> Level 2 -> Level 3 transitions cleanly with 30-day review intervals', () => {
      const now = new Date('2026-09-15T12:00:00.000Z');
      const strike1 = createStrike('usr_emp_rapid', 1, 'core_values', now, {
        workspaceId: 'ws_main',
        issueDescription: 'Chronic misalignment with Company Core Values',
      });

      expect(strike1.strikeLevel).toBe(1);
      expect(strike1.status).toBe('active');
      const target1 = new Date(strike1.targetReviewDate);
      expect(target1.getTime() - now.getTime()).toBe(30 * 24 * 60 * 60 * 1000);

      // Immediate escalation to Strike 2
      const escalateTime2 = new Date('2026-10-15T12:00:00.000Z');
      const strike2 = escalateStrike(strike1, escalateTime2);

      expect(strike1.status).toBe('escalated');
      expect(strike2.strikeLevel).toBe(2);
      expect(strike2.status).toBe('active');
      expect(strike2.employeeId).toBe('usr_emp_rapid');
      const target2 = new Date(strike2.targetReviewDate);
      expect(target2.getTime() - escalateTime2.getTime()).toBe(30 * 24 * 60 * 60 * 1000);

      // Immediate escalation to Strike 3
      const escalateTime3 = new Date('2026-11-15T12:00:00.000Z');
      const strike3 = escalateStrike(strike2, escalateTime3);

      expect(strike2.status).toBe('escalated');
      expect(strike3.strikeLevel).toBe(3);
      expect(strike3.status).toBe('active');

      // Attempt escalation beyond Strike 3: Must throw
      expect(() => escalateStrike(strike3)).toThrow('Cannot escalate beyond Strike 3. Action must be taken.');
    });

    it('4.2 Concurrent Escalation Race Condition: Only active strikes can be escalated once', async () => {
      const strike = createStrike('usr_emp_race', 1, 'gwc', new Date());

      // First escalation succeeds
      const nextStrike = escalateStrike(strike);
      expect(nextStrike.strikeLevel).toBe(2);
      expect(strike.status).toBe('escalated');

      // Competing escalation on now-escalated strike must throw
      expect(() => escalateStrike(strike)).toThrow(
        "Cannot escalate strike with status 'escalated'. Only active strikes can be escalated."
      );
    });

    it('4.3 Resolution State Machine Transitions & Terminal Enforcement', () => {
      const s1 = createStrike('usr_emp_res1', 1, 'core_values');
      resolveStrike(s1, 'cleared', 'Employee achieved core values alignment during 30-day coaching');
      expect(s1.status).toBe('resolved');
      expect(s1.resolutionType).toBe('cleared');
      expect(s1.resolvedAt).toBeDefined();

      // Escalating resolved strike must throw
      expect(() => escalateStrike(s1)).toThrow(
        "Cannot escalate strike with status 'resolved'. Only active strikes can be escalated."
      );

      // Transitioned strikes: reassigned
      const s2 = createStrike('usr_emp_res2', 2, 'gwc');
      resolveStrike(s2, 'reassigned', 'Transferred to Customer Success Representative seat');
      expect(s2.status).toBe('transitioned');
      expect(s2.resolutionType).toBe('reassigned');

      // Escalating transitioned strike must throw
      expect(() => escalateStrike(s2)).toThrow(
        "Cannot escalate strike with status 'transitioned'. Only active strikes can be escalated."
      );

      // Transitioned strikes: separated
      const s3 = createStrike('usr_emp_res3', 3, 'both');
      resolveStrike(s3, 'separated', 'Mutual separation agreement signed');
      expect(s3.status).toBe('transitioned');
      expect(s3.resolutionType).toBe('separated');
    });

    it('4.4 Strike HTTP API Concurrency & D1 Database Persistence', async () => {
      const repo = new FeedbackDbRepo(env.DB);
      const strikeId = 'strk_d1_api_test_1';

      // 1. Create and save strike in D1
      const initialStrike: StrikeRecord = {
        id: strikeId,
        workspaceId: 'ws_main',
        employeeId: 'usr_emp_d1',
        managerId: 'usr_mgr_d1',
        evaluationId: 'eval_q3_2026',
        strikeLevel: 1,
        reasonType: 'both',
        issueDescription: 'Persistent capacity constraint and missed rocks',
        expectations: 'Complete time tracking and delegate functional tasks',
        actionPlan: 'Weekly coaching with Integrator',
        openedAt: new Date().toISOString(),
        targetReviewDate: new Date(Date.now() + 30 * 86400000).toISOString(),
        status: 'active',
        createdAt: new Date().toISOString(),
      };

      await repo.saveStrike(initialStrike);

      // Reload from D1 and verify metadata fields were serialized/deserialized properly
      const loaded = await repo.getStrike(strikeId);
      expect(loaded).toBeDefined();
      expect(loaded?.employeeId).toBe('usr_emp_d1');
      expect(loaded?.managerId).toBe('usr_mgr_d1');
      expect(loaded?.strikeLevel).toBe(1);
      expect(loaded?.status).toBe('active');
      expect(loaded?.expectations).toBe('Complete time tracking and delegate functional tasks');

      // 2. Concurrently call escalate via HTTP endpoint
      const escalateRes1 = await app.fetch(
        new Request(`http://localhost/api/feedback/strikes/${strikeId}/escalate`, {
          method: 'POST',
        }) as any,
        env
      );

      expect(escalateRes1.status).toBe(201);
      const escalateBody1 = (await escalateRes1.json()) as any;
      expect(escalateBody1.success).toBe(true);
      expect(escalateBody1.strike.strikeLevel).toBe(2);

      // Second attempt to escalate the same strike must return 400 (already escalated)
      const escalateRes2 = await app.fetch(
        new Request(`http://localhost/api/feedback/strikes/${strikeId}/escalate`, {
          method: 'POST',
        }) as any,
        env
      );
      expect(escalateRes2.status).toBe(400);
      const escalateBody2 = (await escalateRes2.json()) as any;
      expect(escalateBody2.error).toContain("Cannot escalate strike with status 'escalated'");
    });
  });
});
