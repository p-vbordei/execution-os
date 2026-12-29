import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import {
  encryptToken,
  decryptToken,
  encodeOAuthState,
  decodeOAuthState,
  calculateFreeSlots,
  intersectAvailabilities,
  AgendaEngine,
  TaskSyncService,
  MockCalendarProvider,
  GoogleCalendarProvider,
  MicrosoftGraphProvider,
  IcalCalendarProvider,
  MemoryCalendarRepository,
  createCalendarEngine,
  escapeIcsText,
  unescapeIcsText,
  generateIcs,
  parseIcs,
} from '../src/modules/calendar';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Calendar Engine Unit & Modular Integration Test Suite', () => {
  let env: Env;
  const masterSecret = 'super-secret-passphrase-calendar-engine-2026';

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
    env.CALENDAR_ENCRYPTION_KEY = masterSecret;
  });

  // ===========================================================================
  // 1. Web Crypto AES-256-GCM Token Encryption
  // ===========================================================================
  describe('1. Web Crypto AES-256-GCM Token Encryption', () => {
    it('encrypts and decrypts sensitive OAuth tokens successfully', async () => {
      const plaintext = 'ya29.google_oauth_token_enterprise_scale_testing_98765';
      const ciphertext = await encryptToken(plaintext, masterSecret);

      expect(ciphertext).toBeDefined();
      expect(ciphertext).not.toBe(plaintext);

      const recovered = await decryptToken(ciphertext, masterSecret);
      expect(recovered).toBe(plaintext);
    });

    it('generates unique ciphertexts for identical plaintext due to random 12-byte IV', async () => {
      const token = 'ms_graph_token_12345';
      const c1 = await encryptToken(token, masterSecret);
      const c2 = await encryptToken(token, masterSecret);
      expect(c1).not.toBe(c2);

      expect(await decryptToken(c1, masterSecret)).toBe(token);
      expect(await decryptToken(c2, masterSecret)).toBe(token);
    });

    it('rejects decryption with incorrect passphrase', async () => {
      const ciphertext = await encryptToken('secret_token', masterSecret);
      await expect(decryptToken(ciphertext, 'wrong-password-123')).rejects.toThrow();
    });

    it('rejects truncated or malformed payloads', async () => {
      await expect(decryptToken(btoa('tiny'), masterSecret)).rejects.toThrow('data too short');
    });

    it('encodes and decodes OAuth state with arbitrary UTF-8 characters safely', () => {
      const state = {
        userId: 'usr_founder_demo',
        workspaceId: 'ws_main',
        provider: 'google',
        search: 'ședință & întâlnire 🇷🇴',
      };
      const encoded = encodeOAuthState(state);
      expect(encoded).not.toContain('+');
      expect(encoded).not.toContain('/');
      expect(encoded).not.toContain('=');

      const decoded = decodeOAuthState<typeof state>(encoded);
      expect(decoded.userId).toBe(state.userId);
      expect(decoded.search).toBe(state.search);
    });
  });

  // ===========================================================================
  // 2. Providers: Mock, Google, Microsoft, iCal
  // ===========================================================================
  describe('2. Providers Suite', () => {
    it('MockCalendarProvider: executes complete event lifecycle without network calls', async () => {
      const mock = new MockCalendarProvider();
      const calendars = await mock.listCalendars('');
      expect(calendars.length).toBeGreaterThan(0);
      const calId = calendars[0].id;

      // Create event with conference
      const created = await mock.createEvent('', calId, {
        calendarId: calId,
        title: 'Mock Strategy Sync',
        startTime: '2026-09-15T10:00:00Z',
        endTime: '2026-09-15T11:00:00Z',
        createConference: true,
      });
      expect(created.id).toBeDefined();
      expect(created.conferenceUrl).toContain('meet.google.com');

      // Update event
      const updated = await mock.updateEvent('', calId, created.id, {
        title: 'Updated Strategy Sync',
      });
      expect(updated.title).toBe('Updated Strategy Sync');

      // List events
      const list = await mock.listEvents('', calId);
      expect(list.events.some((e) => e.id === created.id)).toBe(true);

      // Free/Busy
      const busy = await mock.getFreeBusy('', [calId], '2026-09-15T09:00:00Z', '2026-09-15T12:00:00Z');
      expect(busy.length).toBe(1);

      // Delete event
      await mock.deleteEvent('', calId, created.id);
      const listAfter = await mock.listEvents('', calId);
      expect(listAfter.events.some((e) => e.id === created.id)).toBe(false);
    });

    it('GoogleCalendarProvider: generates correct auth URL and offline access params', async () => {
      const google = new GoogleCalendarProvider({
        clientId: 'g_client_id_123',
        clientSecret: 'g_client_secret_xyz',
      });
      const url = await google.getAuthUrl({
        state: 'st_123',
        redirectUri: 'https://execution-os.example.com/callback',
      });
      expect(url).toContain('accounts.google.com');
      expect(url).toContain('access_type=offline');
      expect(url).toContain('prompt=consent');
      expect(url).toContain('client_id=g_client_id_123');
    });

    it('MicrosoftGraphProvider: generates correct Azure AD OAuth URL', async () => {
      const ms = new MicrosoftGraphProvider({
        clientId: 'ms_client_id_456',
        clientSecret: 'ms_client_secret_abc',
        tenantId: 'my_tenant',
      });
      const url = await ms.getAuthUrl({
        state: 'st_456',
        redirectUri: 'https://execution-os.example.com/callback',
      });
      expect(url).toContain('login.microsoftonline.com/my_tenant/oauth2/v2.0/authorize');
      expect(url).toContain('client_id=ms_client_id_456');
    });

    it('IcalCalendarProvider: escapes RFC 5545 special characters correctly', () => {
      const raw = 'Meeting, Planning; Note \\ Details\nLine 2';
      const escaped = escapeIcsText(raw);
      expect(escaped).toContain('\\,');
      expect(escaped).toContain('\\;');
      expect(escaped).toContain('\\\\');
      expect(escaped).toContain('\\n');

      const unescaped = unescapeIcsText(escaped);
      expect(unescaped).toBe(raw);
    });

    it('IcalCalendarProvider: serializes event to valid RFC 5545 format', () => {
      const ics = generateIcs({
        id: 'evt_test_1',
        calendarId: 'cal_1',
        externalId: 'ext_1',
        title: 'Executive Level 10',
        description: 'Quarterly review',
        startTime: '2026-09-15T14:00:00Z',
        endTime: '2026-09-15T15:30:00Z',
        isAllDay: false,
        attendees: [{ email: 'founder@vollko.example', name: 'Vlad Bordei' }],
        status: 'confirmed',
      });

      expect(ics).toContain('BEGIN:VCALENDAR');
      expect(ics).toContain('VERSION:2.0');
      expect(ics).toContain('BEGIN:VEVENT');
      expect(ics).toContain('SUMMARY:Executive Level 10');
      expect(ics).toContain('DTSTART:20260915T140000Z');
      expect(ics).toContain('ATTENDEE;CN=Vlad Bordei');
      expect(ics).toContain('END:VEVENT');
      expect(ics).toContain('END:VCALENDAR');
    });

    it('IcalCalendarProvider: roundtrips parsing from raw .ics string', () => {
      const rawIcs = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VEVENT',
        'UID:roundtrip_evt_001',
        'DTSTART:20260915T090000Z',
        'DTEND:20260915T100000Z',
        'SUMMARY:Edge Worker Scaffolding',
        'DESCRIPTION:Deep dive on D1 indexes',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');

      const events = parseIcs(rawIcs, 'imported_cal');
      expect(events.length).toBe(1);
      expect(events[0].title).toBe('Edge Worker Scaffolding');
      expect(events[0].startTime).toContain('2026-09-15T09:00:00');
    });
  });

  // ===========================================================================
  // 3. Availability & Free/Busy Math
  // ===========================================================================
  describe('3. Availability & Free/Busy Math', () => {
    const mondayStart = Date.UTC(2026, 8, 14, 0, 0, 0);
    const mondayEnd = Date.UTC(2026, 8, 14, 23, 59, 59, 999);
    const workingRules = [{ dayOfWeek: 1, startHour: 9, startMinute: 0, endHour: 17, endMinute: 0 }];

    it('calculates unbroken 30-min slots during working hours', () => {
      const slots = calculateFreeSlots(mondayStart, mondayEnd, workingRules, [], 30);
      expect(slots.length).toBe(16);
      expect(slots[0].startMs).toBe(Date.UTC(2026, 8, 14, 9, 0, 0));
      expect(slots[15].endMs).toBe(Date.UTC(2026, 8, 14, 17, 0, 0));
    });

    it('subtracts busy intervals and applies buffer times', () => {
      const busy = [{ startMs: Date.UTC(2026, 8, 14, 11, 0, 0), endMs: Date.UTC(2026, 8, 14, 12, 0, 0) }];
      const slots = calculateFreeSlots(mondayStart, mondayEnd, workingRules, busy, 30, 15, 15);
      // Busy 11:00-12:00 with 15m buffer -> blocked 10:45-12:15
      for (const s of slots) {
        const overlaps = s.startMs < Date.UTC(2026, 8, 14, 12, 15, 0) && s.endMs > Date.UTC(2026, 8, 14, 10, 45, 0);
        expect(overlaps).toBe(false);
      }
    });

    it('intersects availabilities across attendees to find mutual meeting window', () => {
      const a1 = [{ startMs: Date.UTC(2026, 8, 14, 9, 0, 0), endMs: Date.UTC(2026, 8, 14, 13, 0, 0) }];
      const a2 = [{ startMs: Date.UTC(2026, 8, 14, 11, 0, 0), endMs: Date.UTC(2026, 8, 14, 16, 0, 0) }];
      const mutual = intersectAvailabilities([a1, a2]);

      expect(mutual.length).toBe(1);
      expect(mutual[0].startMs).toBe(Date.UTC(2026, 8, 14, 11, 0, 0));
      expect(mutual[0].endMs).toBe(Date.UTC(2026, 8, 14, 13, 0, 0));
    });
  });

  // ===========================================================================
  // 4. EOS L10 Meetings & Agenda Engine
  // ===========================================================================
  describe('4. EOS Meetings & Agenda Engine', () => {
    it('creates EOS L10 meeting with 7 standard sections and 90m total duration', () => {
      const agenda = AgendaEngine.createAgenda({
        userId: 'usr_vlad',
        title: 'Weekly Leadership L10',
        meetingType: 'l10',
      });

      expect(agenda.sections.length).toBe(7);
      const totalMinutes = agenda.sections.reduce((acc, s) => acc + s.allocatedMinutes, 0);
      expect(totalMinutes).toBe(90);
    });

    it('starts meeting, advances sections, and completes meeting', () => {
      let agenda = AgendaEngine.createAgenda({
        userId: 'usr_vlad',
        title: '1-on-1 Alignment',
        meetingType: 'one_on_one',
      });

      agenda = AgendaEngine.startMeeting(agenda);
      expect(agenda.status).toBe('in_progress');
      expect(agenda.startedAt).toBeDefined();

      agenda = AgendaEngine.advanceSection(agenda, 'Reviewed direct report achievements');
      expect(agenda.currentSectionIndex).toBe(1);
      expect(agenda.sections[0].isCompleted).toBe(true);
      expect(agenda.sections[0].notes).toBe('Reviewed direct report achievements');

      agenda = AgendaEngine.completeMeeting(agenda);
      expect(agenda.status).toBe('completed');
      expect(agenda.completedAt).toBeDefined();
    });

    it('records attendee ratings and clamps values between 1 and 10', () => {
      let agenda = AgendaEngine.createAgenda({
        userId: 'usr_vlad',
        title: 'Quarterly Pulse',
        meetingType: 'quarterly_pulsing',
      });

      agenda = AgendaEngine.recordRating(agenda, {
        attendeeEmail: 'cofounder@vollko.example',
        score: 15, // Out of bounds -> clamped to 10
        feedback: 'Fantastic alignment',
      });
      agenda = AgendaEngine.recordRating(agenda, {
        attendeeEmail: 'bob@vollko.example',
        score: -2, // Out of bounds -> clamped to 1
        feedback: 'Too long',
      });

      expect(agenda.ratings.find((r) => r.attendeeEmail === 'cofounder@vollko.example')?.score).toBe(10);
      expect(agenda.ratings.find((r) => r.attendeeEmail === 'bob@vollko.example')?.score).toBe(1);
    });

    it('generates Markdown and HTML meeting recaps with sanitized content', () => {
      let agenda = AgendaEngine.createAgenda({
        userId: 'usr_vlad',
        title: 'Executive Sync',
        meetingType: 'l10',
      });
      const { updatedAgenda } = AgendaEngine.addActionItem(agenda, {
        task: '<script>malicious()</script>Deploy Edge DB',
        assigneeName: 'Vlad Bordei',
        dueDate: '2026-09-20',
      });

      const summary = AgendaEngine.generateSummary(updatedAgenda);
      expect(summary.markdownContent).toContain('Executive Sync');
      expect(summary.htmlContent).toContain('Executive Sync');
      expect(summary.htmlContent).not.toContain('<script>malicious');
      expect(summary.htmlContent).toContain('&lt;script&gt;malicious()&lt;/script&gt;Deploy Edge DB');
    });
  });

  // ===========================================================================
  // 5. REST API Endpoints (/api/calendar/*)
  // ===========================================================================
  describe('5. REST API Endpoints (/api/calendar/*)', () => {
    it('GET /api/calendar/health returns 200 OK', async () => {
      const res = await app.fetch(new Request('http://localhost/api/calendar/health'), env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(body.status).toBe('ok');
    });

    it('GET /api/calendar/auth/mock/login handles format=json and redirect', async () => {
      const jsonRes = await app.fetch(
        new Request('http://localhost/api/calendar/auth/mock/login?redirectUri=http://localhost/callback&format=json'),
        env
      );
      expect(jsonRes.status).toBe(200);
      const body = (await jsonRes.json()) as any;
      expect(body.authUrl).toContain('mock_auth_code');

      const redRes = await app.fetch(
        new Request('http://localhost/api/calendar/auth/mock/login?redirectUri=http://localhost/callback'),
        env
      );
      expect([200, 302]).toContain(redRes.status);
    });

    it('GET /api/calendar/calendars returns calendar list', async () => {
      const res = await app.fetch(
        new Request('http://localhost/api/calendar/calendars?connectionId=conn_mock_1', {
          headers: { 'x-user-id': 'usr_founder_vollko' },
        }),
        env
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(Array.isArray(body.calendars)).toBe(true);
      expect(body.calendars.length).toBeGreaterThan(0);
      expect(body.calendars[0].isPrimary).toBe(true);
      expect(body.calendars[0].timeZone).toBe('UTC');
    });

    it('POST /api/calendar/events creates and returns calendar event', async () => {
      const res = await app.fetch(
        new Request('http://localhost/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            calendarId: 'mock-primary-cal',
            title: 'Q4 Product Review',
            startTime: '2026-09-18T14:00:00Z',
            endTime: '2026-09-18T15:00:00Z',
            createConference: true,
          }),
        }),
        env
      );

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.success).toBe(true);
      expect(body.event.title).toBe('Q4 Product Review');
      expect(body.event.conferenceUrl).toBeDefined();
    });

    it('POST /api/calendar/availability computes free time slots', async () => {
      const res = await app.fetch(
        new Request('http://localhost/api/calendar/availability', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            startRange: '2026-09-15T09:00:00Z',
            endRange: '2026-09-15T17:00:00Z',
            slotDurationMinutes: 60,
          }),
        }),
        env
      );

      expect(res.status).toBe(200);
      const body = (await res.json()) as any;
      expect(Array.isArray(body.slots)).toBe(true);
      expect(body.slots.length).toBe(8);
    });

    it('POST /api/calendar/meetings/agendas creates EOS meeting agenda', async () => {
      const res = await app.fetch(
        new Request('http://localhost/api/calendar/meetings/agendas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user-id': 'usr_founder_vollko' },
          body: JSON.stringify({
            title: 'Weekly Leadership L10',
            meetingType: 'l10',
          }),
        }),
        env
      );

      expect(res.status).toBe(201);
      const body = (await res.json()) as any;
      expect(body.agenda).toBeDefined();
      expect(body.agenda.sections.length).toBe(7);
    });

    it('GET /api/calendar/export/ics returns RFC 5545 calendar', async () => {
      const res = await app.fetch(new Request('http://localhost/api/calendar/export/ics?calendarId=mock-primary-cal'), env);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/calendar');
      const text = await res.text();
      expect(text).toContain('BEGIN:VCALENDAR');
      expect(text).toContain('END:VCALENDAR');
    });
  });
});
