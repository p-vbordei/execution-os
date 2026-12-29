import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import app from '../src/index';
import {
  escapeIcsText,
  unescapeIcsText,
  formatIcsDate,
  parseIcsDate,
  generateIcs,
  generateCalendarIcs,
  parseIcs,
  IcalCalendarProvider,
  GoogleCalendarProvider,
  MicrosoftGraphProvider,
  MockCalendarProvider,
  CalendarEngine,
  MemoryCalendarRepository,
  calendarRouter,
} from '../src/modules/calendar';
import { createTestEnv } from './e2e/helpers/test-harness';
import type { Env } from '../src/types';

describe('Milestone 2 Challenger 2 Empirical Stress Test Suite', () => {
  let env: Env;
  const masterSecret = 'super-secret-challenger-m2-encryption-key-32b!';

  beforeEach(() => {
    const ctx = createTestEnv();
    env = ctx.env;
    env.CALENDAR_ENCRYPTION_KEY = masterSecret;
  });

  // ===========================================================================
  // Part 1: RFC 5545 iCal Parser & Generator Fuzzing
  // ===========================================================================
  describe('Part 1: RFC 5545 iCal Parser & Generator Fuzzing', () => {
    describe('1.1 Multiline Folding & Unfolding', () => {
      it('correctly unfolds CRLF + space and CRLF + tab continuations in DESCRIPTION', () => {
        const foldedIcs = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'PRODID:-//PMTool Test//EN',
          'BEGIN:VEVENT',
          'UID:folded-event-1@pmtool.test',
          'DTSTAMP:20260913T100000Z',
          'DTSTART:20260913T100000Z',
          'DTEND:20260913T110000Z',
          'SUMMARY:Folded Summary Line 1',
          ' That Was Folded',
          'DESCRIPTION:This is a very long description that was intentionally split into',
          '\tmultiple lines according to RFC 5545 section 3.1 line folding conventions',
          '  with both spaces and tabs.',
          'END:VEVENT',
          'END:VCALENDAR',
        ].join('\r\n');

        const events = parseIcs(foldedIcs);
        expect(events).toHaveLength(1);
        expect(events[0].title).toBe('Folded Summary Line 1That Was Folded');
        expect(events[0].description).toBe(
          'This is a very long description that was intentionally split intomultiple lines according to RFC 5545 section 3.1 line folding conventions with both spaces and tabs.'
        );
      });

      it('checks whether generateIcs / generateCalendarIcs complies with RFC 5545 line folding (<= 75 octets)', () => {
        const longTitle = 'A'.repeat(120);
        const longDesc = 'B'.repeat(200);
        const ics = generateIcs({
          id: 'test_evt_long',
          calendarId: 'cal_1',
          externalId: 'ext_long',
          title: longTitle,
          description: longDesc,
          startTime: '2026-09-13T10:00:00.000Z',
          endTime: '2026-09-13T11:00:00.000Z',
          isAllDay: false,
          status: 'confirmed',
        });

        const lines = ics.split('\r\n');
        const longLines = lines.filter((l) => l.length > 75);

        // Verify RFC 5545 §3.1 compliance: all lines must be <= 75 octets
        expect(longLines).toHaveLength(0);

        // Verify that unfolding and parsing reconstructs the original long content
        const [parsed] = parseIcs(ics);
        expect(parsed.title).toBe(longTitle);
        expect(parsed.description).toBe(longDesc);
      });
    });

    describe('1.2 Special Characters Escaping & Round-tripping', () => {
      it('round-trips backslashes, semicolons, commas, and newlines through escape/unescape', () => {
        const complexInput = 'Path: C:\\Users\\Admin; Agenda: 1, 2, 3\nSecond Line\rThird Line';
        const escaped = escapeIcsText(complexInput);

        expect(escaped).toContain('\\\\');
        expect(escaped).toContain('\\;');
        expect(escaped).toContain('\\,');
        expect(escaped).toContain('\\n');
        expect(escaped).not.toContain('\r');

        const unescaped = unescapeIcsText(escaped);
        // \r is stripped during escaping, remaining text must be preserved
        expect(unescaped).toBe('Path: C:\\Users\\Admin; Agenda: 1, 2, 3\nSecond LineThird Line');
      });

      it('evaluates parsing of ATTENDEE CN parameter containing semicolons and colons', () => {
        const icsWithSpecialAttendee = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'BEGIN:VEVENT',
          'UID:special-att-1',
          'DTSTAMP:20260913T100000Z',
          'DTSTART:20260913T100000Z',
          'DTEND:20260913T110000Z',
          'SUMMARY:Meeting with Special Attendee',
          'ATTENDEE;CN="Doe, Jane":mailto:jane.doe@example.com',
          'END:VEVENT',
          'END:VCALENDAR',
        ].join('\r\n');

        const events = parseIcs(icsWithSpecialAttendee);
        expect(events).toHaveLength(1);
        expect(events[0].attendees).toHaveLength(1);
        expect(events[0].attendees?.[0].name).toBe('Doe, Jane');
        expect(events[0].attendees?.[0].email).toBe('jane.doe@example.com');
      });

      it('correctly parses ATTENDEE CN parameter containing a semicolon inside quotes', () => {
        // RFC 5545 allows quoted parameter values: CN="Doe; Jane"
        const icsWithSemicolonCN = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'BEGIN:VEVENT',
          'UID:semicolon-att-1',
          'DTSTAMP:20260913T100000Z',
          'DTSTART:20260913T100000Z',
          'DTEND:20260913T110000Z',
          'SUMMARY:Meeting with Semicolon in Name',
          'ATTENDEE;CN="Doe; Jane":mailto:jane.doe@example.com',
          'END:VEVENT',
          'END:VCALENDAR',
        ].join('\r\n');

        const events = parseIcs(icsWithSemicolonCN);
        expect(events).toHaveLength(1);
        const parsedName = events[0].attendees?.[0]?.name;
        expect(parsedName).toBe('Doe; Jane');
      });
    });

    describe('1.3 UTC vs Local Timestamps and Timezone (TZID) Handling', () => {
      it('parses UTC Z timestamp correctly', () => {
        const parsed = parseIcsDate(':20260913T153000Z');
        expect(parsed.iso).toBe('2026-09-13T15:30:00.000Z');
        expect(parsed.isAllDay).toBe(false);
      });

      it('parses floating local timestamp (without Z)', () => {
        const parsed = parseIcsDate(':20260913T090000');
        expect(parsed.iso).toBe('2026-09-13T09:00:00.000Z');
        expect(parsed.isAllDay).toBe(false);
      });

      it('parses all-day date-only format (VALUE=DATE:YYYYMMDD)', () => {
        const parsed = parseIcsDate(';VALUE=DATE:20260913');
        expect(parsed.iso).toBe('2026-09-13T00:00:00.000Z');
        expect(parsed.isAllDay).toBe(true);
      });

      it('parses iCal with standard TZID parameter (DTSTART;TZID=...) and preserves exact timestamp', () => {
        // Industry-standard iCal feeds from Google Calendar, Outlook, and Apple use TZID:
        // DTSTART;TZID=America/New_York:20260913T090000
        const icsWithTzid = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'BEGIN:VEVENT',
          'UID:tzid-event-1',
          'DTSTAMP:20260913T100000Z',
          'DTSTART;TZID=America/New_York:20260913T090000',
          'DTEND;TZID=America/New_York:20260913T100000',
          'SUMMARY:TZID Strategy Meeting',
          'END:VEVENT',
          'END:VCALENDAR',
        ].join('\r\n');

        const events = parseIcs(icsWithTzid);
        expect(events).toHaveLength(1);
        expect(events[0].startTime).toBe('2026-09-13T09:00:00.000Z');
        expect(events[0].endTime).toBe('2026-09-13T10:00:00.000Z');
      });
    });

    describe('1.4 Missing Required Fields & Malformed iCal', () => {
      it('handles event when DTEND is missing by defaulting duration (e.g. 1 day for all-day event)', () => {
        const icsMissingDtend = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'BEGIN:VEVENT',
          'UID:no-dtend-event-1',
          'DTSTAMP:20260913T100000Z',
          'DTSTART;VALUE=DATE:20260913',
          'SUMMARY:All-Day Event Without DTEND',
          'END:VEVENT',
          'END:VCALENDAR',
        ].join('\r\n');

        const events = parseIcs(icsMissingDtend);
        expect(events).toHaveLength(1);
        expect(events[0].title).toBe('All-Day Event Without DTEND');
        expect(events[0].isAllDay).toBe(true);
        expect(events[0].startTime).toBe('2026-09-13T00:00:00.000Z');
        expect(events[0].endTime).toBe('2026-09-14T00:00:00.000Z');
      });

      it('safely handles non-iCal garbage content without throwing uncaught exceptions', () => {
        const garbage = '<!DOCTYPE html><html><body>Error 404 Not Found</body></html>';
        const events = parseIcs(garbage);
        expect(events).toEqual([]);
      });

      it('safely handles empty string and whitespace-only input', () => {
        expect(parseIcs('')).toEqual([]);
        expect(parseIcs('   \r\n\n   ')).toEqual([]);
      });

      it('parses multiple VEVENT blocks in a single VCALENDAR feed', () => {
        const multiIcs = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'BEGIN:VEVENT',
          'UID:event-1',
          'DTSTAMP:20260913T100000Z',
          'DTSTART:20260913T100000Z',
          'DTEND:20260913T110000Z',
          'SUMMARY:Event 1',
          'END:VEVENT',
          'BEGIN:VEVENT',
          'UID:event-2',
          'DTSTAMP:20260913T100000Z',
          'DTSTART:20260913T140000Z',
          'DTEND:20260913T150000Z',
          'SUMMARY:Event 2',
          'END:VEVENT',
          'END:VCALENDAR',
        ].join('\r\n');

        const events = parseIcs(multiIcs);
        expect(events).toHaveLength(2);
        expect(events[0].title).toBe('Event 1');
        expect(events[1].title).toBe('Event 2');
      });
    });
  });

  // ===========================================================================
  // Part 2: Provider Error Recovery & Isolation
  // ===========================================================================
  describe('Part 2: Provider Error Recovery & State Isolation', () => {
    describe('2.1 Google Calendar 410 Gone syncToken Recovery', () => {
      it('recovers from HTTP 410 Gone on expired syncToken by clearing token and re-fetching full sync', async () => {
        const provider = new GoogleCalendarProvider({
          clientId: 'test-google-client',
          clientSecret: 'test-google-secret',
        });

        let callCount = 0;
        const requestedUrls: string[] = [];

        const originalFetch = global.fetch;
        global.fetch = vi.fn(async (url: any, init: any) => {
          callCount++;
          const urlStr = url.toString();
          requestedUrls.push(urlStr);

          // First call with syncToken returns 410 Gone
          if (callCount === 1) {
            expect(urlStr).toContain('syncToken=expired_token_xyz');
            return new Response(JSON.stringify({ error: { code: 410, message: 'Sync token is expired' } }), {
              status: 410,
              statusText: 'Gone',
              headers: { 'Content-Type': 'application/json' },
            });
          }

          // Second call (recovery) must not have syncToken, should have singleEvents=true
          expect(urlStr).not.toContain('syncToken');
          expect(urlStr).toContain('singleEvents=true');
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: 'recovered_evt_1',
                  summary: 'Recovered Event After 410 Gone',
                  start: { dateTime: '2026-09-13T10:00:00Z' },
                  end: { dateTime: '2026-09-13T11:00:00Z' },
                },
              ],
              nextSyncToken: 'fresh_sync_token_abc',
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        });

        try {
          const result = await provider.listEvents('fake_access_token', 'primary', {
            syncToken: 'expired_token_xyz',
          });

          expect(callCount).toBe(2);
          expect(result.events).toHaveLength(1);
          expect(result.events[0].title).toBe('Recovered Event After 410 Gone');
          expect(result.nextSyncToken).toBe('fresh_sync_token_abc');
        } finally {
          global.fetch = originalFetch;
        }
      });

      it('verifies that CalendarEngine.syncEvents does NOT forward or store syncToken', async () => {
        const memoryRepo = new MemoryCalendarRepository(masterSecret);
        await memoryRepo.saveConnection({
          id: 'conn_gcal_test',
          userId: 'usr_test',
          provider: 'google',
          accountEmail: 'user@gmail.com',
          accessToken: 'valid_access_token',
          expiresAt: Math.floor(Date.now() / 1000) + 3600,
          scopes: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });

        await memoryRepo.saveCalendars([
          {
            id: 'cal_gcal_1',
            connectionId: 'conn_gcal_test',
            externalId: 'primary',
            name: 'Primary Google Calendar',
            isPrimary: true,
            timeZone: 'UTC',
            readOnly: false,
          },
        ]);

        let capturedOptions: any = null;
        const mockGoogleProvider = {
          providerType: 'google' as const,
          listEvents: vi.fn(async (token: string, calId: string, options: any) => {
            capturedOptions = options;
            return { events: [], nextSyncToken: 'new_token_123' };
          }),
        } as any;

        const engine = new CalendarEngine({
          repository: memoryRepo,
          providers: { google: mockGoogleProvider },
        });

        await engine.syncEvents('cal_gcal_1', { timeMin: '2026-09-01T00:00:00Z' });

        // syncEvents only forwards timeMin and timeMax, never syncToken!
        expect(capturedOptions).toEqual({ timeMin: '2026-09-01T00:00:00Z' });
        expect(capturedOptions?.syncToken).toBeUndefined();
      });
    });

    describe('2.2 Microsoft Delta Link Handling & Expiration', () => {
      it('queries using options.syncToken when delta token is provided to MicrosoftGraphProvider.listEvents', async () => {
        const provider = new MicrosoftGraphProvider({
          clientId: 'test-ms-client',
          clientSecret: 'test-ms-secret',
        });

        let requestedUrl = '';
        const originalFetch = global.fetch;
        global.fetch = vi.fn(async (url: any) => {
          requestedUrl = url.toString();
          return new Response(
            JSON.stringify({
              value: [],
              '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=fresh_delta_123',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        });

        try {
          const deltaToken = 'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=old_expired_delta';
          const result = await provider.listEvents('fake_ms_token', 'primary', {
            syncToken: deltaToken,
          });

          // Verify that listEvents uses options.syncToken as the delta query URL
          expect(requestedUrl).toBe(deltaToken);
          expect(requestedUrl).toContain('deltatoken=old_expired_delta');
          expect(result.nextSyncToken).toBe(
            'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=fresh_delta_123'
          );
        } finally {
          global.fetch = originalFetch;
        }
      });

      it('recovers from HTTP 410 Gone on expired syncToken by clearing delta token and re-fetching full sync', async () => {
        const provider = new MicrosoftGraphProvider({
          clientId: 'test-ms-client',
          clientSecret: 'test-ms-secret',
        });

        let callCount = 0;
        const requestedUrls: string[] = [];
        const originalFetch = global.fetch;
        global.fetch = vi.fn(async (url: any) => {
          callCount++;
          const urlStr = url.toString();
          requestedUrls.push(urlStr);

          // First call with delta token returns 410 Gone
          if (callCount === 1) {
            return new Response(
              JSON.stringify({
                error: {
                  code: 'resyncRequired',
                  message: 'Delta token expired or invalid. Full resync required.',
                },
              }),
              { status: 410, statusText: 'Gone', headers: { 'Content-Type': 'application/json' } }
            );
          }

          // Second call (recovery) queries full sync without delta token
          return new Response(
            JSON.stringify({
              value: [
                {
                  id: 'ms_recovered_evt_1',
                  subject: 'Recovered MS Event After 410 Gone',
                  start: { dateTime: '2026-09-13T10:00:00Z', timeZone: 'UTC' },
                  end: { dateTime: '2026-09-13T11:00:00Z', timeZone: 'UTC' },
                },
              ],
              '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=fresh_token_123',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        });

        try {
          const result = await provider.listEvents('fake_ms_token', 'primary', {
            syncToken: 'https://graph.microsoft.com/v1.0/me/calendarView/delta?$deltatoken=expired_delta_token',
          });

          expect(callCount).toBe(2);
          expect(requestedUrls[0]).toContain('expired_delta_token');
          expect(requestedUrls[1]).toContain('/events?$top=100');
          expect(result.events).toHaveLength(1);
          expect(result.events[0].title).toBe('Recovered MS Event After 410 Gone');
          expect(result.nextSyncToken).toContain('fresh_token_123');
        } finally {
          global.fetch = originalFetch;
        }
      });
    });

    describe('2.3 Mock Calendar Provider Concurrency & State Isolation', () => {
      it('reveals shared state leakage: mock-primary-cal is shared across all connection IDs in the same provider', async () => {
        const mockProv = new MockCalendarProvider();

        // User 1 creates an event in 'mock-primary-cal'
        const evt1 = await mockProv.createEvent('token1', 'mock-primary-cal', {
          calendarId: 'mock-primary-cal',
          title: 'Confidential Strategy (User 1)',
          startTime: '2026-09-13T10:00:00Z',
          endTime: '2026-09-13T11:00:00Z',
        });

        // User 2 lists events on 'mock-primary-cal'
        const user2Events = await mockProv.listEvents('token2', 'mock-primary-cal');

        // Demonstrates that 'mock-primary-cal' is not isolated between users/connections
        expect(user2Events.events.some((e) => e.title === 'Confidential Strategy (User 1)')).toBe(true);
      });

      it('reveals shared object reference between conn_mock_1 and mock-conn-1 in MockCalendarProvider', async () => {
        const mockProv = new MockCalendarProvider();

        const cals1 = await mockProv.listCalendars('', 'conn_mock_1');
        const cals2 = await mockProv.listCalendars('', 'mock-conn-1');

        // In constructor, this.calendars.set('conn_mock_1', [defaultCal]); this.calendars.set('mock-conn-1', [defaultCal]);
        // They refer to the exact same array element in memory!
        expect(cals1[0]).toBe(cals2[0]);

        // Modifying cals1[0] mutates cals2[0]
        cals1[0].name = 'Mutated Calendar Name';
        expect(cals2[0].name).toBe('Mutated Calendar Name');
      });

      it('stress-tests concurrent event creations on MockCalendarProvider with Promise.all', async () => {
        const mockProv = new MockCalendarProvider();
        const concurrentCount = 50;

        const promises = Array.from({ length: concurrentCount }, (_, i) =>
          mockProv.createEvent('token', 'concurrent_cal_test', {
            calendarId: 'concurrent_cal_test',
            title: `Concurrent Event #${i}`,
            startTime: `2026-09-13T${String(10 + Math.floor(i / 10)).padStart(2, '0')}:00:00Z`,
            endTime: `2026-09-13T${String(10 + Math.floor(i / 10)).padStart(2, '0')}:30:00Z`,
          })
        );

        const created = await Promise.all(promises);
        expect(created).toHaveLength(concurrentCount);

        const list = await mockProv.listEvents('token', 'concurrent_cal_test');
        expect(list.events).toHaveLength(concurrentCount);

        // Verify all 50 unique events are present
        const uniqueTitles = new Set(list.events.map((e) => e.title));
        expect(uniqueTitles.size).toBe(concurrentCount);
      });
    });
  });

  // ===========================================================================
  // Part 3: REST API Routing & HTTP Status Codes on /api/calendar
  // ===========================================================================
  describe('Part 3: REST API Routing & HTTP Status Codes on /api/calendar', () => {
    describe('3.1 Authorization & User Extraction', () => {
      it('demonstrates absence of 401 Unauthorized: GET /api/calendar/connections succeeds without auth header', async () => {
        const res = await app.request('/api/calendar/connections', {
          method: 'GET',
        }, env);

        // In production secure REST APIs, unauthenticated requests should receive 401.
        // In this implementation, getUserId falls back to 'usr_founder_vollko' or 'usr_anonymous'
        // and returns 200 with an empty list.
        expect(res.status).toBe(200);
        const data = await res.json<any>();
        expect(data).toHaveProperty('connections');
        expect(Array.isArray(data.connections)).toBe(true);
      });

      it('returns HTTP 404 when DELETE /api/calendar/connections/:id is invoked for non-existent connection', async () => {
        const res = await app.request('/api/calendar/connections/conn_victim_123', {
          method: 'DELETE',
        }, env);

        expect(res.status).toBe(404);
        const data = await res.json<any>();
        expect(data.error).toContain('Connection conn_victim_123 not found');
      });
    });

    describe('3.2 Malformed Payloads & Input Validation', () => {
      it('returns HTTP 400 when POST /api/calendar/events is sent non-JSON body', async () => {
        const res = await app.request('/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: 'not-valid-json{{{',
        }, env);

        expect(res.status).toBe(400);
        const data = await res.json<any>();
        expect(data).toHaveProperty('error');
      });

      it('returns HTTP 400 when required fields (title, startTime, endTime) are missing', async () => {
        const res = await app.request('/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ calendarId: 'cal_1' }),
        }, env);

        expect(res.status).toBe(400);
        const data = await res.json<any>();
        expect(data.error).toContain('required');
      });

      it('validates ISO 8601 date syntax: POST /api/calendar/events rejects invalid date strings and returns 400', async () => {
        const res = await app.request('/api/calendar/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            calendarId: 'mock-primary-cal',
            title: 'Invalid Date Event',
            startTime: 'completely-invalid-date',
            endTime: '2026-09-13T11:00:00Z',
          }),
        }, env);

        expect(res.status).toBe(400);
        const data = await res.json<any>();
        expect(data.error).toContain('ISO 8601');
      });

      it('returns HTTP 400 when POST /api/calendar/import/ics is missing required parameters', async () => {
        const res = await app.request('/api/calendar/import/ics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ calendarId: 'cal_1' }), // missing icsContent
        }, env);

        expect(res.status).toBe(400);
        const data = await res.json<any>();
        expect(data.error).toContain('required');
      });
    });

    describe('3.3 Non-existent Resource IDs & Status Code Analysis', () => {
      it('returns HTTP 404 on PATCH /api/calendar/events/:id when event does not exist', async () => {
        const res = await app.request('/api/calendar/events/non_existent_evt_9999', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'New Title' }),
        }, env);

        expect(res.status).toBe(404);
        const data = await res.json<any>();
        expect(data.error).toContain('Event non_existent_evt_9999 not found');
      });

      it('returns HTTP 404 on DELETE /api/calendar/events/:id when event does not exist', async () => {
        const res = await app.request('/api/calendar/events/non_existent_evt_9999', {
          method: 'DELETE',
        }, env);

        expect(res.status).toBe(404);
        const data = await res.json<any>();
        expect(data.error).toContain('Event non_existent_evt_9999 not found');
      });

      it('returns HTTP 404 on POST /api/calendar/calendars/:id/sync when calendar does not exist', async () => {
        const res = await app.request('/api/calendar/calendars/non_existent_cal_9999/sync', {
          method: 'POST',
        }, env);

        expect(res.status).toBe(404);
        const data = await res.json<any>();
        expect(data.error).toContain('Calendar non_existent_cal_9999 not found');
      });

      it('demonstrates that GET /api/calendar/calendars?connectionId=unknown synthesizes a mock calendar instead of returning 404', async () => {
        const res = await app.request('/api/calendar/calendars?connectionId=totally_unknown_conn', {
          method: 'GET',
        }, env);

        expect(res.status).toBe(200);
        const data = await res.json<any>();
        expect(data.calendars).toHaveLength(1);
        expect(data.calendars[0].id).toBe('cal_totally_unknown_conn_primary');
        expect(data.calendars[0].name).toBe('Primary Calendar');
      });
    });
  });
});
