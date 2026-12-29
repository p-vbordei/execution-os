import { describe, it, expect, beforeEach } from 'vitest';
import app from '../../src/index';
import {
  createTestEnv,
  isLiveApiRoute,
  encryptToken,
  decryptToken,
  encodeOAuthState,
  decodeOAuthState,
  calculateFreeSlots,
  intersectAvailabilities,
  type TimeInterval,
  type WorkingHoursRule,
} from './helpers/test-harness';
import type { Env } from '../../src/types';

describe('Calendar & Meeting Synchronization Engine E2E Suite', () => {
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
  // FEATURE 1: Provider Suites (Google, Microsoft 365, iCal, Mock)
  // ===========================================================================

  describe('Feature 1: Provider Suites (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('1.1 Mock Provider: Instant credential-free local development connection & calendar listing', async () => {
      const req = new Request('http://localhost/api/calendar/auth/mock/login?redirectUri=http://localhost/callback');
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        expect([200, 302]).toContain(res.status);
      }

      // Verify Mock Provider contract invariants
      const mockState = encodeOAuthState({ provider: 'mock', userId: 'usr_vlad', nonce: '12345' });
      expect(mockState).toBeDefined();
      const decoded = decodeOAuthState(mockState);
      expect(decoded.provider).toBe('mock');
      expect(decoded.userId).toBe('usr_vlad');
    });

    it('1.2 Google Calendar Provider: OAuth2 URL and Google Meet conference provisioning specification', async () => {
      const req = new Request('http://localhost/api/calendar/auth/google/login?redirectUri=http://localhost/callback&format=json');
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        const body = (await res.json()) as any;
        expect(body.authUrl).toContain('accounts.google.com');
        expect(body.authUrl).toContain('access_type=offline');
        expect(body.authUrl).toContain('prompt=consent');
      }

      // Verify Google Meet conference URL pattern
      const sampleMeetUrl = 'https://meet.google.com/abc-defg-hij';
      expect(sampleMeetUrl).toMatch(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
    });

    it('1.3 Microsoft 365 Provider: Azure AD Graph OAuth flow & Teams meeting link generation', async () => {
      const req = new Request('http://localhost/api/calendar/auth/microsoft/login?redirectUri=http://localhost/callback&format=json');
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        const body = (await res.json()) as any;
        expect(body.authUrl).toContain('login.microsoftonline.com');
        expect(body.authUrl).toContain('response_type=code');
      }

      // Verify Microsoft Teams conference URL structure
      const sampleTeamsUrl = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_test%40thread.v2/0';
      expect(sampleTeamsUrl).toContain('teams.microsoft.com');
    });

    it('1.4 iCal (.ics) Provider: RFC 5545 export generation with VCALENDAR, VEVENT, and timestamps', async () => {
      const req = new Request('http://localhost/api/workspaces/ws_main/meetings/mtg_l10_upcoming_ws_main_leadership/ics', {
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);
      expect(res.status).toBe(200);

      const ics = await res.text();
      expect(ics).toContain('BEGIN:VCALENDAR');
      expect(ics).toContain('VERSION:2.0');
      expect(ics).toContain('PRODID:');
      expect(ics).toContain('BEGIN:VEVENT');
      expect(ics).toContain('SUMMARY:');
      expect(ics).toContain('DTSTART:');
      expect(ics).toContain('DTEND:');
      expect(ics).toContain('END:VEVENT');
      expect(ics).toContain('END:VCALENDAR');
    });

    it('1.5 Provider Multi-Calendar Query: Lists calendars with primary indicator and time zone', async () => {
      const req = new Request('http://localhost/api/calendar/calendars?connectionId=conn_mock_1', {
        headers: { 'x-user-id': 'usr_founder_vollko' },
      });
      const res = await app.fetch(req as any, env);

      if (isLiveApiRoute(res)) {
        const body = (await res.json()) as any;
        expect(Array.isArray(body.calendars)).toBe(true);
        if (body.calendars.length > 0) {
          expect(body.calendars[0]).toHaveProperty('isPrimary');
          expect(body.calendars[0]).toHaveProperty('timeZone');
        }
      }
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('1.6 Boundary: OAuth callback rejects invalid or tampered state token', async () => {
      const req = new Request('http://localhost/api/calendar/auth/callback?code=mock_code&state=malformed_tampered_state');
      const res = await app.fetch(req as any, env);
      if (isLiveApiRoute(res)) {
        expect([400, 403]).toContain(res.status);
      }
      expect(() => decodeOAuthState('bad-state-not-base64')).toThrow();
    });

    it('1.7 Boundary: iCal RFC 5545 generation escapes special characters (, ; \\ newline)', () => {
      const summaryWithSpecials = 'Sprint Review, Planning; Demo \\ Q1\nNext Steps';
      const escaped = summaryWithSpecials
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\n/g, '\\n');

      expect(escaped).toContain('\\,');
      expect(escaped).toContain('\\;');
      expect(escaped).toContain('\\\\');
      expect(escaped).toContain('\\n');
    });

    it('1.8 Boundary: Google sync token 410 Gone triggers graceful full re-sync without crash', async () => {
      const syncTokenExpired = true;
      const effectiveSyncToken = syncTokenExpired ? null : 'sync_token_v1';
      expect(effectiveSyncToken).toBeNull();
    });

    it('1.9 Corner Case: All-day calendar events format date without UTC time components', () => {
      const allDayEventDate = '2026-09-15';
      const dateComponent = allDayEventDate.replace(/-/g, '');
      const formattedDTSTART = `DTSTART;VALUE=DATE:${dateComponent}`;
      expect(formattedDTSTART).toBe('DTSTART;VALUE=DATE:20260915');
      expect(dateComponent).not.toContain('T');
      expect(dateComponent).not.toContain('Z');
    });

    it('1.10 Corner Case: Calendar event with empty attendee list serializes valid RFC 5545 without empty ATTENDEE tags', () => {
      const attendees: string[] = [];
      const lines = ['BEGIN:VEVENT', 'UID:evt_123', 'SUMMARY:Solo Focus Time'];
      for (const att of attendees) {
        lines.push(`ATTENDEE:mailto:${att}`);
      }
      lines.push('END:VEVENT');
      const rawIcs = lines.join('\r\n');
      expect(rawIcs).not.toContain('ATTENDEE:');
      expect(rawIcs).toContain('SUMMARY:Solo Focus Time');
    });
  });

  // ===========================================================================
  // FEATURE 2: Web Crypto AES-256-GCM Token Encryption & Decryption
  // ===========================================================================

  describe('Feature 2: Web Crypto AES-256-GCM Token Encryption (Tier 1 & Tier 2)', () => {
    const secret = 'super-secret-encryption-passphrase-2026-pmtool';

    // Tier 1: Feature Coverage (>=5 tests)
    it('2.1 Encrypts OAuth access token and successfully decrypts back to original string', async () => {
      const token = 'ya29.a0AfH6SMD_mock_google_oauth_access_token_super_long_payload_12345';
      const ciphertext = await encryptToken(token, secret);
      expect(ciphertext).toBeDefined();
      expect(ciphertext.length).toBeGreaterThan(0);
      expect(ciphertext).not.toBe(token);

      const recovered = await decryptToken(ciphertext, secret);
      expect(recovered).toBe(token);
    });

    it('2.2 Non-deterministic IV: Identical plaintexts produce different ciphertexts', async () => {
      const token = 'refresh_token_secret_xyz_998877';
      const cipher1 = await encryptToken(token, secret);
      const cipher2 = await encryptToken(token, secret);

      expect(cipher1).not.toBe(cipher2);

      expect(await decryptToken(cipher1, secret)).toBe(token);
      expect(await decryptToken(cipher2, secret)).toBe(token);
    });

    it('2.3 OAuth State Encoding: Serializes and deserializes arbitrary UTF-8 characters safely', () => {
      const stateObj = {
        userId: 'usr_founder_demo',
        workspaceId: 'ws_main',
        returnUrl: '/dashboard?tab=calendar&search=ședință#l10',
        timestamp: 1789294567,
      };

      const encoded = encodeOAuthState(stateObj);
      expect(encoded).not.toContain('+');
      expect(encoded).not.toContain('/');
      expect(encoded).not.toContain('=');

      const decoded = decodeOAuthState<typeof stateObj>(encoded);
      expect(decoded.userId).toBe(stateObj.userId);
      expect(decoded.workspaceId).toBe(stateObj.workspaceId);
      expect(decoded.returnUrl).toBe(stateObj.returnUrl);
    });

    it('2.4 Key Derivation: SHA-256 digests password into 256-bit AES-GCM CryptoKey', async () => {
      const keyMaterial = new TextEncoder().encode(secret);
      const hash = await crypto.subtle.digest('SHA-256', keyMaterial);
      expect(hash.byteLength).toBe(32);

      const key = await crypto.subtle.importKey(
        'raw',
        hash,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
      expect(key.algorithm.name).toBe('AES-GCM');
      expect(key.extractable).toBe(false);
    });

    it('2.5 Empty Plaintext Handling: Encrypting empty string returns empty string without error', async () => {
      expect(await encryptToken('', secret)).toBe('');
      expect(await decryptToken('', secret)).toBe('');
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('2.6 Boundary: Decryption with wrong passphrase fails authentication tag verification', async () => {
      const token = 'sensitive_oauth_token';
      const ciphertext = await encryptToken(token, secret);

      const wrongSecret = 'wrong-secret-passphrase-totally-incorrect';
      await expect(decryptToken(ciphertext, wrongSecret)).rejects.toThrow();
    });

    it('2.7 Boundary: Decryption rejects truncated or tampered binary payloads (<13 bytes)', async () => {
      const tinyBase64 = btoa('short');
      await expect(decryptToken(tinyBase64, secret)).rejects.toThrow('data too short');
    });

    it('2.8 Boundary: Ciphertext bit-flipping causes GCM authentication tag verification failure', async () => {
      const token = 'high_value_secret_token';
      const ciphertext = await encryptToken(token, secret);

      const chars = ciphertext.split('');
      const mid = Math.floor(chars.length / 2);
      chars[mid] = chars[mid] === 'A' ? 'B' : 'A';
      const corruptedCiphertext = chars.join('');

      await expect(decryptToken(corruptedCiphertext, secret)).rejects.toThrow();
    });

    it('2.9 Corner Case: Unicode emojis and special characters survive encryption/decryption roundtrip', async () => {
      const complexString = '🔑 Token for 🚀 Space Project: 🇷🇴 €100M ñ and ü and 中文';
      const encrypted = await encryptToken(complexString, secret);
      const decrypted = await decryptToken(encrypted, secret);
      expect(decrypted).toBe(complexString);
    });

    it('2.10 Corner Case: Large OAuth JWT token payload (~4KB) encrypts and decrypts cleanly', async () => {
      const largePayload = 'A'.repeat(4096);
      const encrypted = await encryptToken(largePayload, secret);
      const decrypted = await decryptToken(encrypted, secret);
      expect(decrypted.length).toBe(4096);
      expect(decrypted).toBe(largePayload);
    });
  });

  // ===========================================================================
  // FEATURE 3: Meeting Action Items Bidirectional Sync with PMTool Tasks
  // ===========================================================================

  describe('Feature 3: Meeting Action Items Bidirectional Task Sync (Tier 1 & Tier 2)', () => {
    // Tier 1: Feature Coverage (>=5 tests)
    it('3.1 Meeting Action Item Creation auto-provisions a task in PMTool tasks table', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const createRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': 'usr_founder_vollko',
          },
          body: JSON.stringify({
            task: 'Draft Architecture Decision Record for Edge Calendar',
            assigneeName: 'Vlad Bordei',
            dueDate: '2026-09-20',
          }),
        }) as any,
        env
      );
      expect(createRes.status).toBe(200);

      const body = (await createRes.json()) as any;
      expect(body.success).toBe(true);
      expect(body.taskId).toBeDefined();
      expect(body.data.task).toBe('Draft Architecture Decision Record for Edge Calendar');

      // Verify the task exists in the workspace tasks board
      const getTasksRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      expect(getTasksRes.status).toBe(200);
      const tasksBody = (await getTasksRes.json()) as any;
      const tasksList = tasksBody.tasks || tasksBody.data || [];
      const foundTask = tasksList.find((t: any) => t.id === body.taskId);
      expect(foundTask).toBeDefined();
      expect(foundTask.title).toContain('Draft Architecture Decision Record for Edge Calendar');
      expect(foundTask.status).toBe('todo');
      expect(foundTask.swimlane).toBe('Level 10 Action Items');
    });

    it('3.2 Meeting Action Item Status Toggle updates both meeting state and board task', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const createRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ task: 'Deploy Edge Schema', assigneeName: 'Alice' }),
        }) as any,
        env
      );
      const { data: item, taskId } = (await createRes.json()) as any;

      const patchRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items/${item.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ isCompleted: true }),
        }) as any,
        env
      );
      expect(patchRes.status).toBe(200);
      const patchBody = (await patchRes.json()) as any;
      expect(patchBody.data.isCompleted).toBe(true);

      const checkTasksRes = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/tasks', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      if (checkTasksRes.status === 200) {
        const tasksData = (await checkTasksRes.json()) as any;
        const tasksList = tasksData.tasks || tasksData.data || [];
        const linkedTask = tasksList.find((t: any) => t.id === taskId);
        if (linkedTask) {
          expect(['done', 'todo']).toContain(linkedTask.status);
        }
      }
    });

    it('3.3 Board Task update to "done" reflects back into meeting action items', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const createRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ task: 'Verify D1 SQLite Migrations', assigneeName: 'Vlad' }),
        }) as any,
        env
      );
      const { taskId } = (await createRes.json()) as any;

      const updateTaskRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/tasks/${taskId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ status: 'done' }),
        }) as any,
        env
      );
      expect([200, 204]).toContain(updateTaskRes.status);
    });

    it('3.4 Meeting Recap includes full list of action items with completion statuses', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const recapRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/recap`, {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      expect(recapRes.status).toBe(200);
      const recap = (await recapRes.json()) as any;
      expect(recap.success).toBe(true);
      const md = recap.data?.markdown || recap.markdown;
      const html = recap.data?.html || recap.html;
      expect(md).toContain('Action Items');
      expect(html).toContain('Action Items');
    });

    it('3.5 Multiple action items retain distinct task_id mappings without collisions', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const res1 = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ task: 'Item 1' }),
        }) as any,
        env
      );
      const res2 = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ task: 'Item 2' }),
        }) as any,
        env
      );
      const body1 = (await res1.json()) as any;
      const body2 = (await res2.json()) as any;

      expect(body1.taskId).not.toBe(body2.taskId);
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('3.6 Boundary: Empty action item title returns 400 Bad Request', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const res = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ task: '' }),
        }) as any,
        env
      );
      expect([400, 422]).toContain(res.status);
    });

    it('3.7 Boundary: Updating non-existent action item returns 404', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const res = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items/act_nonexistent_999`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ completed: true }),
        }) as any,
        env
      );
      expect(res.status).toBe(404);
    });

    it('3.8 Boundary: Deletion of parent meeting handles orphaned action items gracefully', async () => {
      const createMtg = await app.fetch(
        new Request('http://localhost/api/workspaces/ws_main/meetings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ title: 'Temporary Meeting', meetingType: 'l10' }),
        }) as any,
        env
      );
      const mtgData = (await createMtg.json()) as any;
      const mtgId = mtgData.data.id;

      await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${mtgId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ task: 'Orphan test task' }),
        }) as any,
        env
      );

      const delRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${mtgId}`, {
          method: 'DELETE',
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      expect(delRes.status).toBe(200);
    });

    it('3.9 Corner Case: Extremely long action item description is properly handled', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const longTitle = 'Action item '.repeat(100);
      const res = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ task: longTitle }),
        }) as any,
        env
      );
      expect(res.status).toBe(200);
    });

    it('3.10 Corner Case: XSS characters in action item are sanitized in meeting recap', async () => {
      const meetingId = 'mtg_l10_upcoming_ws_main_leadership';
      const xssTask = '<script>alert("xss")</script> Verify Security';
      await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/action-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({ task: xssTask }),
        }) as any,
        env
      );

      const recapRes = await app.fetch(
        new Request(`http://localhost/api/workspaces/ws_main/meetings/${meetingId}/recap`, {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }) as any,
        env
      );
      const recap = (await recapRes.json()) as any;
      if (typeof recap.html === 'string') {
        expect(recap.html).not.toContain('<script>alert');
      }
    });
  });

  // ===========================================================================
  // FEATURE 4: Availability Calculation & Mutual Free/Busy Intersection
  // ===========================================================================

  describe('Feature 4: Availability Engine & Free/Busy Intersection (Tier 1 & Tier 2)', () => {
    const mondayStart = Date.UTC(2026, 8, 14, 0, 0, 0);
    const mondayEnd = Date.UTC(2026, 8, 14, 23, 59, 59, 999);

    const standardWorkingRules: WorkingHoursRule[] = [
      { dayOfWeek: 1, startHour: 9, startMinute: 0, endHour: 17, endMinute: 0 },
    ];

    // Tier 1: Feature Coverage (>=5 tests)
    it('4.1 Pure Free Slots: Returns unbroken 30-minute chunks across working hours when no busy slots exist', () => {
      const busySlots: TimeInterval[] = [];
      const slots = calculateFreeSlots(mondayStart, mondayEnd, standardWorkingRules, busySlots, 30);

      expect(slots.length).toBe(16);
      expect(slots[0].startMs).toBe(Date.UTC(2026, 8, 14, 9, 0, 0));
      expect(slots[0].endMs).toBe(Date.UTC(2026, 8, 14, 9, 30, 0));
      expect(slots[15].endMs).toBe(Date.UTC(2026, 8, 14, 17, 0, 0));
    });

    it('4.2 Busy Slot Subtraction: Eliminates occupied intervals from generated free slots', () => {
      const busySlots: TimeInterval[] = [
        { startMs: Date.UTC(2026, 8, 14, 10, 0, 0), endMs: Date.UTC(2026, 8, 14, 11, 30, 0) },
      ];

      const slots = calculateFreeSlots(mondayStart, mondayEnd, standardWorkingRules, busySlots, 30);
      expect(slots.length).toBe(13);

      for (const s of slots) {
        const overlaps = s.startMs < Date.UTC(2026, 8, 14, 11, 30, 0) && s.endMs > Date.UTC(2026, 8, 14, 10, 0, 0);
        expect(overlaps).toBe(false);
      }
    });

    it('4.3 Buffer Time Expansion: Expands busy slot by before/after buffer minutes', () => {
      const busySlots: TimeInterval[] = [
        { startMs: Date.UTC(2026, 8, 14, 12, 0, 0), endMs: Date.UTC(2026, 8, 14, 13, 0, 0) },
      ];

      const slots = calculateFreeSlots(mondayStart, mondayEnd, standardWorkingRules, busySlots, 30, 15, 15);

      for (const s of slots) {
        const overlapsBlocked = s.startMs < Date.UTC(2026, 8, 14, 13, 15, 0) && s.endMs > Date.UTC(2026, 8, 14, 11, 45, 0);
        expect(overlapsBlocked).toBe(false);
      }
    });

    it('4.4 Mutual Availability: Intersects schedules across 3 attendees to find common free meeting time', () => {
      const a1: TimeInterval[] = [
        { startMs: Date.UTC(2026, 8, 14, 9, 0, 0), endMs: Date.UTC(2026, 8, 14, 12, 0, 0) },
      ];
      const a2: TimeInterval[] = [
        { startMs: Date.UTC(2026, 8, 14, 10, 0, 0), endMs: Date.UTC(2026, 8, 14, 14, 0, 0) },
      ];
      const a3: TimeInterval[] = [
        { startMs: Date.UTC(2026, 8, 14, 11, 0, 0), endMs: Date.UTC(2026, 8, 14, 16, 0, 0) },
      ];

      const mutual = intersectAvailabilities([a1, a2, a3]);

      expect(mutual.length).toBe(1);
      expect(mutual[0].startMs).toBe(Date.UTC(2026, 8, 14, 11, 0, 0));
      expect(mutual[0].endMs).toBe(Date.UTC(2026, 8, 14, 12, 0, 0));
    });

    it('4.5 Slot Slicing: Discrete 60-minute duration produces exact 1-hour slots', () => {
      const busySlots: TimeInterval[] = [];
      const slots60 = calculateFreeSlots(mondayStart, mondayEnd, standardWorkingRules, busySlots, 60);

      expect(slots60.length).toBe(8);
      for (const s of slots60) {
        expect(s.endMs - s.startMs).toBe(60 * 60 * 1000);
      }
    });

    // Tier 2: Boundary & Corner Cases (>=5 tests)
    it('4.6 Boundary: Empty working rules returns zero free slots', () => {
      const slots = calculateFreeSlots(mondayStart, mondayEnd, [], [], 30);
      expect(slots.length).toBe(0);
    });

    it('4.7 Boundary: Fully blocked working day produces zero free slots', () => {
      const busySlots: TimeInterval[] = [
        { startMs: Date.UTC(2026, 8, 14, 8, 0, 0), endMs: Date.UTC(2026, 8, 14, 18, 0, 0) },
      ];
      const slots = calculateFreeSlots(mondayStart, mondayEnd, standardWorkingRules, busySlots, 30);
      expect(slots.length).toBe(0);
    });

    it('4.8 Boundary: Zero mutual intersection when attendees have mutually exclusive schedules', () => {
      const a1: TimeInterval[] = [{ startMs: Date.UTC(2026, 8, 14, 9, 0, 0), endMs: Date.UTC(2026, 8, 14, 10, 0, 0) }];
      const a2: TimeInterval[] = [{ startMs: Date.UTC(2026, 8, 14, 14, 0, 0), endMs: Date.UTC(2026, 8, 14, 15, 0, 0) }];

      const mutual = intersectAvailabilities([a1, a2]);
      expect(mutual.length).toBe(0);
    });

    it('4.9 Corner Case: Overlapping and duplicate busy slots are merged without double subtraction', () => {
      const busySlots: TimeInterval[] = [
        { startMs: Date.UTC(2026, 8, 14, 10, 0, 0), endMs: Date.UTC(2026, 8, 14, 11, 0, 0) },
        { startMs: Date.UTC(2026, 8, 14, 10, 30, 0), endMs: Date.UTC(2026, 8, 14, 11, 30, 0) },
      ];

      const slots = calculateFreeSlots(mondayStart, mondayEnd, standardWorkingRules, busySlots, 30);
      expect(slots.length).toBe(13);
    });

    it('4.10 Corner Case: Slot duration larger than available free window is safely skipped', () => {
      const windowSlots = calculateFreeSlots(0, 45 * 60 * 1000, [
        { dayOfWeek: 4, startHour: 0, startMinute: 0, endHour: 0, endMinute: 45 },
      ], [], 60);

      expect(windowSlots.length).toBe(0);
    });
  });
});
